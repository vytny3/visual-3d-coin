import * as THREE from "three";
import * as CANNON from "cannon-es";
import type { CoinCfg } from "./config";
import { coinGeometry } from "./geometry";
import { CoinMaterials, pickCoinColor } from "./material";
import { fastCylinder } from "./fastCylinder";
import { Clinker } from "./sound";

const MM = 0.001, DEG = Math.PI / 180;
const rnd = (a: number) => (Math.random() * 2 - 1) * a;

/** Khay thử: đáy tròn + thành thấp (vô hình). Trong app xu rơi vào hũ kính — ở đây chỉ để thử cảm giác rơi + chồng. */
export const TRAY = { radius: 0.09, wallH: 0.05, wallSegs: 24 };
/** Điểm thả = đáy khe ảo. Qua mức SLOT_Y thì xu "ra khỏi khe" -> lật + văng ngang (tumbleRad, sideKick). */
export const DROP_Y = 0.22, SLOT_Y = 0.17;
/** Khe 9 mm × 48 mm như nắp hũ (dùng để giới hạn nghiêng lúc thả). */
const SLOT_HALF_LEN = 0.024, SLOT_HALF_W = 0.0045;
/** Giống app (CFG.physics): cản trong đống + nghiêng lúc thả. */
const PILE_LINEAR_DAMPING = 0.25, TILT_SLOT_DEG = 6, TILT_VERT_DEG = 5, JITTER_X_MM = 12;
const MAX_COINS = 300;

interface Coin { body: CANNON.Body; index: number; kicked: boolean; landed: boolean; lastClink: number }

/**
 * Cảnh vật lý xu: cannon-es + InstancedMesh. Hằng số tiếp xúc, cản, khía, tiếng chép từ JarEngine của app,
 * trừ một chỗ: app chạy thế giới ở g = 3 (cho tờ tiền lượn) rồi cộng lực bù cho xu; ở đây thế giới chạy thẳng g của xu.
 */
export class CoinWorld {
  readonly world = new CANNON.World();
  readonly mats: CoinMaterials;
  readonly mesh: THREE.InstancedMesh;
  readonly clinker = new Clinker();
  private matGlass = new CANNON.Material("glass");
  private matCoin = new CANNON.Material("coin");
  private cmGlass = new CANNON.ContactMaterial(this.matGlass, this.matCoin, {});
  private cmCoin = new CANNON.ContactMaterial(this.matCoin, this.matCoin, {});
  private shape!: CANNON.Cylinder;
  private coins: Coin[] = [];
  private col = new THREE.Color();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private qa = new THREE.Quaternion(); private qb = new THREE.Quaternion();
  private s1 = new THREE.Vector3(1, 1, 1);

  constructor(private cfg: CoinCfg) {
    const w = this.world;
    w.broadphase = new CANNON.SAPBroadphase(w);
    w.allowSleep = false;
    (w.solver as CANNON.GSSolver).iterations = 8;
    for (const cm of [this.cmGlass, this.cmCoin]) {
      cm.contactEquationStiffness = 2e6; cm.contactEquationRelaxation = 4;   // mềm như app
      w.addContactMaterial(cm);
    }
    // đáy dày (xu rơi g thật không xuyên) + thành vòng
    const floor = new CANNON.Body({ mass: 0, material: this.matGlass });
    floor.addShape(new CANNON.Box(new CANNON.Vec3(0.3, 0.02, 0.3)));
    floor.position.set(0, -0.02, 0);
    w.addBody(floor);
    const { radius: R, wallH: H, wallSegs: N } = TRAY;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, wb = new CANNON.Body({ mass: 0, material: this.matGlass });
      wb.addShape(new CANNON.Box(new CANNON.Vec3(R * Math.tan(Math.PI / N) + 0.002, H / 2, 0.005)));
      wb.position.set(Math.sin(a) * (R + 0.005), H / 2, Math.cos(a) * (R + 0.005));
      wb.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), a);
      w.addBody(wb);
    }

    this.mats = new CoinMaterials(cfg.coin);
    this.mesh = new THREE.InstancedMesh(coinGeometry(cfg.coin), this.mats.list, MAX_COINS);
    this.mesh.count = 0; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.col.setRGB(1, 1, 1));   // tạo instanceColor trước lần biên dịch shader đầu
    this.apply(cfg, true);
  }

  get count() { return this.coins.length; }

  /** Áp cấu hình mới. Đổi kích thước xu -> dựng lại hình + hình va chạm (xu cũ bị xoá). */
  apply(cfg: CoinCfg, rebuild = false) {
    const prev = this.cfg.coin;
    this.cfg = cfg;
    const C = cfg.coin, P = cfg.coinPhys;
    if (rebuild || C.diameterMm !== prev.diameterMm || C.thicknessMm !== prev.thicknessMm || C.rimMm !== prev.rimMm
      || C.recessMm !== prev.recessMm || C.bevelMm !== prev.bevelMm) {
      this.clear();
      this.mesh.geometry.dispose();
      this.mesh.geometry = coinGeometry(C);
      this.shape = fastCylinder(C.diameterMm * MM / 2, C.thicknessMm * MM, 20);   // 20 cạnh: lăn trên mép mượt hơn
    }
    this.mats.update(C);
    this.world.gravity.set(0, -P.gravity, 0);
    this.cmGlass.friction = this.cmCoin.friction = P.friction;
    this.cmGlass.restitution = P.restitutionGlass; this.cmCoin.restitution = P.restitutionCoin;
    for (const c of this.coins) {
      c.body.mass = C.massG * 0.001; c.body.updateMassProperties();
      c.body.linearDamping = c.landed ? Math.max(P.linearDamping, PILE_LINEAR_DAMPING) : P.linearDamping;
      c.body.angularDamping = c.landed ? Math.max(P.angularDamping, P.pileDamping) : P.angularDamping;
    }
  }

  /** Tô lại màu mọi xu (sau khi đổi bảng màu). */
  recolor() {
    for (const c of this.coins) this.mesh.setColorAt(c.index, pickCoinColor(this.cfg.coin, this.col));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Thả 1 xu như qua khe nắp hũ: dựng đứng, mặt hướng +Z, nghiêng nhẹ, xoay trong mặt phẳng. */
  drop(): boolean {
    if (this.coins.length >= MAX_COINS) return false;
    const C = this.cfg.coin, P = this.cfg.coinPhys;
    const d = C.diameterMm * MM, h = C.thicknessMm * MM;
    let ta = rnd(TILT_SLOT_DEG * DEG), tb = rnd(TILT_VERT_DEG * DEG);
    const spare = 2 * SLOT_HALF_W - h - 0.0008, need = d * (Math.abs(Math.sin(ta)) + Math.abs(Math.sin(tb)));
    if (need > spare) { const k = Math.max(0, spare) / need; ta *= k; tb *= k; }
    const maxX = Math.max(0, SLOT_HALF_LEN - d / 2 - 0.001);
    this.qa.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + ta);
    this.qb.setFromAxisAngle(new THREE.Vector3(0, 1, 0), tb).multiply(this.qa);

    const b = new CANNON.Body({ mass: C.massG * 0.001, material: this.matCoin });
    b.addShape(this.shape);
    b.position.set(Math.max(-maxX, Math.min(maxX, rnd(JITTER_X_MM * MM))), DROP_Y + d / 2, 0);
    b.quaternion.set(this.qb.x, this.qb.y, this.qb.z, this.qb.w);
    b.velocity.set(0, -P.dropSpeed, 0);
    b.angularVelocity.set(0, 0, rnd(P.spinRad));
    b.linearDamping = P.linearDamping; b.angularDamping = P.angularDamping;
    const c: Coin = { body: b, index: this.coins.length, kicked: false, landed: false, lastClink: 0 };
    b.addEventListener("collide", (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => this.onHit(c, e));
    this.world.addBody(b);
    this.coins.push(c);
    this.mesh.count = this.coins.length;
    this.mesh.setColorAt(c.index, pickCoinColor(C, this.col));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.sync(c);
    return true;
  }

  clear() {
    for (const c of this.coins) this.world.removeBody(c.body);
    this.coins = [];
    this.mesh.count = 0;
  }

  step(dt: number) {
    if (!this.coins.length) return;
    const P = this.cfg.coinPhys, hz = Math.max(60, P.stepHz);
    this.world.step(1 / hz, dt, Math.ceil(hz * dt) + 1);   // dt đã kẹp ≤ 0.1 s ở vòng lặp
    for (const c of this.coins) {
      const b = c.body;
      // ra khỏi khe ảo: mép vấp miệng khe -> lật quanh trục khe + văng ngang nhẹ
      if (!c.kicked && b.position.y < SLOT_Y) {
        c.kicked = true;
        b.angularVelocity.x += rnd(P.tumbleRad); b.angularVelocity.y += rnd(P.tumbleRad * 0.25);
        b.velocity.z += rnd(P.sideKick); b.velocity.x += rnd(P.sideKick * 0.5);
      }
      this.sync(c);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private sync(c: Coin) {
    const b = c.body;
    this.q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    this.m4.compose(new THREE.Vector3(b.position.x, b.position.y, b.position.z), this.q, this.s1);
    this.mesh.setMatrixAt(c.index, this.m4);
  }

  private onHit(c: Coin, e: { body: CANNON.Body; contact: CANNON.ContactEquation }) {
    const P = this.cfg.coinPhys;
    if (!c.landed) {   // chạm đáy / đống lần đầu: cản quay của đống (xu còn lăn trên mép một chút rồi mới nằm)
      c.landed = true;
      c.body.angularDamping = Math.max(c.body.angularDamping, P.pileDamping);
      c.body.linearDamping = Math.max(c.body.linearDamping, PILE_LINEAR_DAMPING);
    }
    const now = performance.now();
    if (now - c.lastClink < 60) return;   // một xu không kêu dồn dập khi lăn
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (this.clinker.hit(this.cfg.sound, this.cfg.coin, v, e.body.material === this.matGlass)) c.lastClink = now;
  }

  /** 1 xu đứng riêng (Mesh thường, màu cố định) — để xuất GLB / xem cận. */
  makeSingle(): THREE.Mesh {
    const C = this.cfg.coin;
    const mats = this.mats.list.map((m) => m.clone());
    const col = pickCoinColor({ ...C, tintVar: 0 }, new THREE.Color(), () => 1e-6);   // màu đầu tiên có trọng số > 0
    mats[0].color.copy(col);
    mats[1].color.multiply(col);
    const mesh = new THREE.Mesh(coinGeometry(C), mats);
    mesh.name = "Coin";
    return mesh;
  }
}
