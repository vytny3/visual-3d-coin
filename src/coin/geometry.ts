import * as THREE from "three";
import type { CoinLook } from "./config";

const MM = 0.001;

/**
 * Xu dày: tiện tròn (lathe) — mặt lõm, vành nổi, mép bo, cạnh thẳng đứng. Trục Y (khớp cannon-es Cylinder).
 * Đơn vị mét, tâm xu ở gốc.
 * 2 nhóm vật liệu: 0 = hai mặt + mép bo (UV phẳng từ trên xuống, texture mặt xu),
 * 1 = cạnh đứng (u chạy quanh xu, texture khía — xem paintCoinEdge).
 * `seg`: số đoạn quanh xu (64 cho xu rơi; topper nhỏ dùng ~40 cho nhẹ).
 */
export function coinGeometry(C: CoinLook, seg = 64): THREE.BufferGeometry {
  const R = C.diameterMm * MM / 2, h = C.thicknessMm * MM / 2;
  const e = Math.min(C.bevelMm * MM, h * 0.8, R * 0.25);
  const rim = Math.min(Math.max(C.rimMm * MM, e + 0.0003), R * 0.5);
  const dip = Math.min(C.recessMm * MM, h * 0.6), rIn = R - rim, ramp = Math.min(rim * 0.3, 0.0012);
  // nửa dưới: tâm mặt -> mặt lõm -> dốc lên vành -> vành phẳng -> mép bo -> chân cạnh đứng (y = -h + e)
  const half: [number, number][] = [[0, -(h - dip)], [rIn - ramp, -(h - dip)]];
  for (let i = 1; i <= 4; i++) { const t = i / 4, s = t * t * (3 - 2 * t); half.push([rIn - ramp + ramp * 2 * t, -(h - dip) - dip * s]); }
  half.push([R - e, -h]);
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; half.push([R - e + Math.cos(a) * e, -h + e + Math.sin(a) * e]); }
  const v2 = (pts: [number, number][]) => pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y));
  const bottom = new THREE.LatheGeometry(v2(half), seg);
  const top = new THREE.LatheGeometry(v2(half.slice().reverse().map(([x, y]) => [x, -y])), seg);
  const edge = new THREE.LatheGeometry(v2([[R, -h + e], [R, h - e]]), seg);
  for (const g of [bottom, top]) {
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Cả 2 mặt đọc xuôi (không soi gương): mặt trên lật v, mặt dưới lật u (texture canvas có flipY).
      // Khác app (money.ts): app chỉ lật u mặt dưới -> mặt trên hiện chữ ngược, chữ Z phải lật bù trong paintMark.
      uv.setXY(i, (y < 0 ? -x : x) / (2 * R) + 0.5, (y < 0 ? z : -z) / (2 * R) + 0.5);
    }
  }
  // edge: uv.x = i/seg quanh xu (giữ của LatheGeometry), texture lặp theo số khía
  const parts = [bottom, top, edge].map((g) => g.toNonIndexed());
  const n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    P.set(g.attributes.position.array as Float32Array, o * 3); N.set(g.attributes.normal.array as Float32Array, o * 3); U.set(g.attributes.uv.array as Float32Array, o * 2);
    o += g.attributes.position.count;
  }
  [bottom, top, edge, ...parts].forEach((g) => g.dispose());
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(U, 2));
  const faceCount = parts[0].attributes.position.count + parts[1].attributes.position.count;
  out.addGroup(0, faceCount, 0);
  out.addGroup(faceCount, n - faceCount, 1);
  return out;
}
