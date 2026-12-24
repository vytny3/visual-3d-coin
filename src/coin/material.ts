import * as THREE from "three";
import type { CoinLook } from "./config";
import { paintCoin, paintCoinEdge } from "./textures";

/**
 * Hai vật liệu của xu (khớp 2 nhóm của coinGeometry): [mặt, cạnh].
 * Màu từng xu = instanceColor (InstancedMesh) hoặc material.color, nhân với texture trắng/xám -> 1 texture cho mọi màu.
 * Cách đặt thông số chép từ JarEngine.paintMoney() của app.
 */
export class CoinMaterials {
  private faceCanvas = document.createElement("canvas");
  private faceBumpCanvas = document.createElement("canvas");
  private edgeCanvas = document.createElement("canvas");
  private edgeBumpCanvas = document.createElement("canvas");
  readonly faceTex = new THREE.CanvasTexture(this.faceCanvas);
  readonly faceBump = new THREE.CanvasTexture(this.faceBumpCanvas);
  readonly edgeTex = new THREE.CanvasTexture(this.edgeCanvas);
  readonly edgeBump = new THREE.CanvasTexture(this.edgeBumpCanvas);
  readonly face = new THREE.MeshStandardMaterial({ name: "CoinFace", map: this.faceTex, bumpMap: this.faceBump });
  readonly edge = new THREE.MeshStandardMaterial({ name: "CoinEdge", map: this.edgeTex, bumpMap: this.edgeBump });
  get list() { return [this.face, this.edge]; }

  constructor(C: CoinLook) {
    this.faceTex.encoding = THREE.sRGBEncoding; this.faceTex.anisotropy = 8;
    this.edgeTex.encoding = THREE.sRGBEncoding;
    for (const t of [this.edgeTex, this.edgeBump]) { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; }
    this.update(C);
  }

  update(C: CoinLook) {
    paintCoin(this.faceCanvas, this.faceBumpCanvas, C);
    this.faceTex.needsUpdate = this.faceBump.needsUpdate = true;
    const F = this.face;
    F.metalness = C.metalness; F.roughness = C.roughness;
    F.envMapIntensity = C.envMapIntensity ?? (C.metalness > 0.5 ? 1.0 : 0.75);
    F.bumpScale = C.relief * 0.12;

    paintCoinEdge(this.edgeCanvas, this.edgeBumpCanvas, C);
    this.edgeTex.needsUpdate = this.edgeBump.needsUpdate = true;
    const E = this.edge, rep = C.reedSegments > 0 ? 1 : Math.max(1, Math.round(C.reeding));
    E.metalness = F.metalness; E.roughness = F.roughness; E.envMapIntensity = F.envMapIntensity;
    E.bumpScale = C.reeding > 0 ? 0.6 : 0;
    // mặt "plain": cạnh đổi sắc theo coin.edge (nhân với màu từng xu) — tách mặt/cạnh rõ khối
    E.color.setStyle(C.face === "plain" && C.edge ? C.edge : "#ffffff").convertSRGBToLinear();
    this.edgeTex.repeat.set(rep, 1); this.edgeBump.repeat.set(rep, 1);
    F.needsUpdate = E.needsUpdate = true;
  }

  dispose() {
    [this.faceTex, this.faceBump, this.edgeTex, this.edgeBump, this.face, this.edge].forEach((x) => x.dispose());
  }
}

/** Chọn màu xu theo trọng số (palette, hoặc vàng/bạc/đồng) + lệch nhẹ độ sáng. Ra màu linear. */
export function pickCoinColor(C: CoinLook, out: THREE.Color, random = Math.random) {
  const opts: [string, number][] = C.palette?.length ? C.palette : [[C.gold, C.wGold], [C.silver, C.wSilver], [C.copper, C.wCopper]];
  const sum = opts.reduce((s, [, w]) => s + Math.max(0, w), 0);
  let x = random() * (sum || 1), hex = opts[0][0];
  if (sum > 0) for (const [h, w] of opts) { x -= Math.max(0, w); if (x <= 0) { hex = h; break; } }
  out.setStyle(hex).convertSRGBToLinear();
  const k = 1 + (random() * 2 - 1) * C.tintVar;
  return out.multiplyScalar(Math.min(1.15, Math.max(0.5, k)));
}
