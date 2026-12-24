// Trang chỉnh xu: cảnh thả xu vào khay + bảng thông số (lil-gui). Thông số lưu trong trình duyệt (localStorage).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import GUI from "lil-gui";
import { DEFAULT_CFG, PRESETS, cfgJson, loadCfg, mergeCfg, saveCfg, type CoinCfg } from "./coin/config";
import { CoinWorld, TRAY } from "./coin/physics";

let cfg: CoinCfg = loadCfg();

// ---------------------------------------------------------------- Renderer — cùng cài đặt với app hũ
const canvas = document.getElementById("view") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.LinearToneMapping;   // ACES làm màu xu bạc đi
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#f5f9ff");
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

// Đèn như app (rim + fill), thêm key có đổ bóng để thấy xu chồng nhau trên khay
const key = new THREE.DirectionalLight(0xfffaf3, 0.6);
key.position.set(0.25, 0.9, 0.55); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.15, bottom: -0.15, right: 0.15, top: 0.15, near: 0.1, far: 3 });
key.shadow.radius = 6; key.shadow.bias = -0.0004;
const rim = new THREE.DirectionalLight(0xdfe9ff, 0.8); rim.position.set(-0.45, 0.45, -0.6);
const fill = new THREE.HemisphereLight(0xffffff, 0xe8d8cf, 0.3);
scene.add(key, rim, fill);

const floor = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.ShadowMaterial({ color: 0x28324a, opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ring = new THREE.Mesh(new THREE.RingGeometry(TRAY.radius, TRAY.radius + 0.0015, 96), new THREE.MeshBasicMaterial({ color: 0xc9d3e3 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0002; scene.add(ring);

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
const VIEWS = {
  tray: { pos: [0.22, 0.27, 0.46], target: [0, 0.05, 0] } as { pos: number[]; target: number[] },
  close: { pos: [0.0, 0.05, 0.13], target: [0, 0.03, 0] } as { pos: number[]; target: number[] },
} as const;
function setView(v: keyof typeof VIEWS) {
  camera.position.fromArray(VIEWS[v].pos); controls.target.fromArray(VIEWS[v].target); controls.update();
}

// ---------------------------------------------------------------- Xu
const coins = new CoinWorld(cfg);
scene.add(coins.mesh);
let single: THREE.Mesh | null = null;   // chế độ "Xem 1 xu"
const state = { mode: "Thả xu" as "Thả xu" | "Xem 1 xu", spin: true };

function rebuildSingle() {
  if (single) { scene.remove(single); single.geometry.dispose(); (single.material as THREE.Material[]).forEach((m) => m.dispose()); single = null; }
  if (state.mode !== "Xem 1 xu") return;
  single = coins.makeSingle();
  single.position.set(0, 0.03, 0);
  single.rotation.x = Math.PI / 2;   // mặt hướng camera
  single.castShadow = true;
  scene.add(single);
}

// Hàng đợi thả: các xu cách nhau 110 ms như app (không va nhau trên khe)
let queue = 0, nextDrop = 0;
function enqueue(n: number) { queue += n; }

// ---------------------------------------------------------------- Áp + lưu thông số
function changed(opts: { recolor?: boolean } = {}) {
  const before = coins.count;
  coins.apply(cfg);
  if (coins.count === 0 && before > 0) enqueue(before);   // đổi kích thước -> đổ lại đúng số xu cũ
  if (opts.recolor) coins.recolor();
  rebuildSingle();
  saveCfg(cfg);
}

// ---------------------------------------------------------------- Bảng thông số
const gui = new GUI({ title: "Xu · Config", width: 320 });

const act = {
  "Thả 1 xu": () => enqueue(1),
  "Thả 10 xu": () => enqueue(10),
  "Thả 50 xu": () => enqueue(50),
  "Xoá hết": () => { queue = 0; coins.clear(); },
  "Camera khay": () => setView("tray"),
  "Camera cận": () => setView("close"),
};
const fAct = gui.addFolder("Thao tác");
fAct.add(state, "mode", ["Thả xu", "Xem 1 xu"]).name("Chế độ").onChange(() => {
  coins.mesh.visible = state.mode === "Thả xu";
  setView(state.mode === "Thả xu" ? "tray" : "close");
  rebuildSingle();
});
fAct.add(state, "spin").name("Xu mẫu tự xoay");
for (const k of Object.keys(act) as (keyof typeof act)[]) fAct.add(act, k);

const presetPick = { preset: "" };
gui.add(presetPick, "preset", ["", ...Object.keys(PRESETS)]).name("Nạp mẫu xu").onChange((k: string) => {
  if (!k) return;
  cfg.coin = structuredClone(PRESETS[k as keyof typeof PRESETS]);
  presetPick.preset = "";
  buildGui(); changed({ recolor: true });
});

let fLook: GUI | null = null, fPhys: GUI | null = null, fSound: GUI | null = null;
function buildGui() {
  [fLook, fPhys, fSound].forEach((f) => f?.destroy());
  const C = cfg.coin, P = cfg.coinPhys, S = cfg.sound;

  fLook = gui.addFolder("Hình dáng · mặt xu");
  const geo = () => changed();
  fLook.add(C, "diameterMm", 10, 40, 0.1).name("Đường kính (mm)").onFinishChange(geo);
  fLook.add(C, "thicknessMm", 1, 8, 0.1).name("Dày ở vành (mm, ≤ 8)").onFinishChange(geo);
  fLook.add(C, "rimMm", 0.5, 6, 0.1).name("Bề rộng vành (mm)").onFinishChange(geo);
  fLook.add(C, "recessMm", 0, 2, 0.05).name("Mặt lõm (mm)").onFinishChange(geo);
  fLook.add(C, "bevelMm", 0, 3, 0.05).name("Bo mép (mm)").onFinishChange(geo);
  fLook.add(C, "reeding", 0, 300, 1).name("Số khía cạnh (0 = trơn)").onChange(geo);
  fLook.add(C, "reedSegments", 0, 12, 1).name("Đoạn khía (0 = liền)").onChange(geo);
  const face = { face: C.face ?? "emboss", mark: C.mark ?? "không" };
  fLook.add(face, "face", ["emboss", "plain"]).name("Kiểu mặt").onChange((v: "emboss" | "plain") => { C.face = v; buildGui(); geo(); });
  if ((C.face ?? "emboss") === "emboss") {
    fLook.add(C, "symbol").name("Ký hiệu giữa mặt").onFinishChange(geo);
    fLook.add(C, "dots", 0, 60, 1).name("Chấm quanh mặt").onChange(geo);
    fLook.addColor(C, "fieldTone").name("Tông nền mặt").onChange(geo);
  } else {
    fLook.add(face, "mark", ["không", "z"]).name("Dấu giữa mặt").onChange((v: string) => { C.mark = v === "z" ? "z" : undefined; geo(); });
    const edge = { edge: C.edge ?? "#c9c9c9" };
    fLook.addColor(edge, "edge").name("Sắc mép").onChange((v: string) => { C.edge = v; geo(); });
    fLook.addColor(C, "fieldTone").name("Tông cạnh").onChange(geo);
  }
  fLook.add(C, "relief", 0, 3, 0.05).name("Độ nổi hoa văn").onChange(geo);

  const fMat = fLook.addFolder("Chất liệu · màu");
  fMat.add(C, "metalness", 0, 1, 0.01).name("Kim loại").onChange(geo);
  fMat.add(C, "roughness", 0, 1, 0.01).name("Nhám").onChange(geo);
  const env = { auto: C.envMapIntensity === undefined, v: C.envMapIntensity ?? 0.75 };
  fMat.add(env, "auto").name("Phản chiếu tự động").onChange((a: boolean) => { C.envMapIntensity = a ? undefined : env.v; geo(); });
  fMat.add(env, "v", 0, 2, 0.01).name("Phản chiếu").onChange((v: number) => { env.auto = false; C.envMapIntensity = v; fMat.controllersRecursive().forEach((c) => c.updateDisplay()); geo(); });
  fMat.add(C, "tintVar", 0, 0.3, 0.005).name("Lệch sáng giữa xu").onChange(() => changed({ recolor: true }));
  fMat.add(C, "massG", 1, 15, 0.1).name("Khối lượng (g)").onChange(geo);
  if (C.palette?.length) {
    C.palette.forEach((row, i) => {
      const o = { c: row[0], w: row[1] };
      fMat.addColor(o, "c").name(`Màu ${i + 1}`).onChange((v: string) => { row[0] = v; changed({ recolor: true }); });
      fMat.add(o, "w", 0, 10, 0.1).name(`  trọng số ${i + 1}`).onChange((v: number) => { row[1] = v; changed({ recolor: true }); });
    });
    fMat.add({ add: () => { C.palette!.push([C.palette![C.palette!.length - 1][0], 1]); buildGui(); changed({ recolor: true }); } }, "add").name("+ Thêm màu");
    fMat.add({ off: () => { C.palette = undefined; buildGui(); changed({ recolor: true }); } }, "off").name("Bỏ bảng màu → vàng/bạc/đồng");
  } else {
    fMat.addColor(C, "gold").name("Vàng").onChange(() => changed({ recolor: true }));
    fMat.add(C, "wGold", 0, 5, 0.1).name("  trọng số").onChange(() => changed({ recolor: true }));
    fMat.addColor(C, "silver").name("Bạc").onChange(() => changed({ recolor: true }));
    fMat.add(C, "wSilver", 0, 5, 0.1).name("  trọng số").onChange(() => changed({ recolor: true }));
    fMat.addColor(C, "copper").name("Đồng").onChange(() => changed({ recolor: true }));
    fMat.add(C, "wCopper", 0, 5, 0.1).name("  trọng số").onChange(() => changed({ recolor: true }));
    fMat.add({ on: () => { C.palette = [[C.gold, 1]]; buildGui(); changed({ recolor: true }); } }, "on").name("Dùng bảng màu tự do");
  }

  fPhys = gui.addFolder("Vật lý rơi");
  const ph = () => changed();
  fPhys.add(P, "gravity", 1, 15, 0.01).name("Trọng lực (m/s², thật 9.81)").onChange(ph);
  fPhys.add(P, "dropSpeed", 0, 2, 0.01).name("Vận tốc thả (m/s)").onChange(ph);
  fPhys.add(P, "spinRad", 0, 10, 0.1).name("Xoay lúc thả (±rad/s)").onChange(ph);
  fPhys.add(P, "tumbleRad", 0, 30, 0.1).name("Lật khi ra khe (±rad/s)").onChange(ph);
  fPhys.add(P, "sideKick", 0, 0.3, 0.005).name("Văng ngang (±m/s)").onChange(ph);
  fPhys.add(P, "restitutionGlass", 0, 1, 0.01).name("Nảy trên kính/sàn").onChange(ph);
  fPhys.add(P, "restitutionCoin", 0, 1, 0.01).name("Nảy xu với xu").onChange(ph);
  fPhys.add(P, "friction", 0, 1, 0.01).name("Ma sát").onChange(ph);
  fPhys.add(P, "linearDamping", 0, 0.5, 0.005).name("Cản không khí").onChange(ph);
  fPhys.add(P, "angularDamping", 0, 0.9, 0.005).name("Cản quay lúc bay").onChange(ph);
  fPhys.add(P, "pileDamping", 0, 0.99, 0.01).name("Cản quay trong đống").onChange(ph);
  fPhys.add(P, "stepHz", 60, 360, 10).name("Bước vật lý (Hz)").onChange(ph);

  fSound = gui.addFolder("Tiếng leng keng");
  fSound.add(S, "enabled").name("Bật").onChange(ph);
  fSound.add(S, "volume", 0, 1, 0.01).name("Âm lượng").onChange(ph);
  fSound.add(S, "minImpact", 0, 1, 0.01).name("Va tối thiểu (m/s)").onChange(ph);
  fSound.add(S, "pitchHz", 500, 6000, 10).name("Cao độ (Hz, xu 30 mm)").onChange(ph);
  fLook.close(); fPhys.close(); fSound.close();
  fLook.open();
}
buildGui();

// ---------------------------------------------------------------- Xuất / nạp
function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fileIn = document.createElement("input");
fileIn.type = "file"; fileIn.accept = "application/json,.json";
fileIn.onchange = async () => {
  const f = fileIn.files?.[0]; if (!f) return;
  try { cfg = mergeCfg(JSON.parse(await f.text()) as Partial<CoinCfg>); buildGui(); changed({ recolor: true }); }
  catch (e) { console.error("config.json không đọc được", e); }
  fileIn.value = "";
};
const io = {
  "Copy JSON (dán vào app)": () => { void navigator.clipboard?.writeText(cfgJson(cfg)); flash("Đã copy JSON"); },
  "Tải coin-config.json": () => download("coin-config.json", cfgJson(cfg), "application/json"),
  "Nạp coin-config.json": () => fileIn.click(),
  "Tải coin.glb": () => {
    const m = coins.makeSingle();
    new GLTFExporter().parse(m, (glb) => download("coin.glb", glb as ArrayBuffer, "model/gltf-binary"),
      (err) => console.error(err), { binary: true });
  },
  "Về mặc định": () => { cfg = structuredClone(DEFAULT_CFG); buildGui(); changed({ recolor: true }); },
};
const fIo = gui.addFolder("Xuất · nạp");
for (const k of Object.keys(io) as (keyof typeof io)[]) fIo.add(io, k);

const toast = document.getElementById("toast")!;
let toastT = 0;
function flash(s: string) { toast.textContent = s; toast.style.opacity = "1"; clearTimeout(toastT); toastT = window.setTimeout(() => (toast.style.opacity = "0"), 1400); }

// Âm thanh: trình duyệt cần 1 thao tác trước khi phát
window.addEventListener("pointerdown", () => coins.clinker.unlock(cfg.sound));
// Phím tắt: Space = thả 1 xu
window.addEventListener("keydown", (e) => { if (e.code === "Space" && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); enqueue(1); } });

// Font ký hiệu (Nunito) tải xong mới vẽ đúng -> vẽ lại mặt xu
void document.fonts?.ready.then(() => changed());

// ---------------------------------------------------------------- Vòng lặp
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();
setView(state.mode === "Thả xu" ? "tray" : "close");

const hud = document.getElementById("hud")!;
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (queue > 0 && now >= nextDrop && state.mode === "Thả xu") { if (coins.drop()) queue--; else queue = 0; nextDrop = now + 110; }
  coins.step(dt);
  if (single && state.spin) single.rotation.z += dt * 0.8;
  controls.update();
  renderer.render(scene, camera);
  hud.textContent = `${coins.count} xu · Space = thả 1 xu`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Cho test tự động / console
Object.assign(window, { coinLab: { coins, get cfg() { return cfg; }, enqueue, setView } });

// URL: ?drop=30 thả sẵn 30 xu · ?view=close xem 1 xu cận cảnh · ?preset=1 nạp mẫu thứ 2 (chụp ảnh / so sánh nhanh)
const qp = new URLSearchParams(location.search);
const qPreset = Number(qp.get("preset"));
if (qp.has("preset") && Object.values(PRESETS)[qPreset]) { cfg = mergeCfg({ ...cfg, coin: structuredClone(Object.values(PRESETS)[qPreset]) }); buildGui(); changed({ recolor: true }); }
if (qp.get("view") === "close") { state.mode = "Xem 1 xu"; coins.mesh.visible = false; setView("close"); rebuildSingle(); gui.controllersRecursive().forEach((c) => c.updateDisplay()); }
const s1 = single as THREE.Mesh | null;
if (qp.has("still") || qp.has("back")) state.spin = false;
if (qp.has("back") && s1) s1.rotation.z = Math.PI;   // ?back: xem mặt dưới
gui.controllersRecursive().forEach((c) => c.updateDisplay());
if (qp.has("drop")) enqueue(Math.max(0, Number(qp.get("drop")) || 0));
