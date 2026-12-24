// Hình trụ va chạm (lăng trụ N cạnh của cannon-es) với 2 tối ưu KHÔNG đổi kết quả va chạm.
//
// Đo 2026-11-12 (M2, hũ 30% = 54 xu): đổ sẵn tiền lúc tải mất 7,4 s, trong đó 85% là narrowphase và gần hết số đó là
// phép thử trục tách (SAT) giữa hai xu đang chạm nhau: 22 + 22×22 trục, mỗi trục chiếu đủ 40 + 40 đỉnh.
//  1. Bỏ cạnh trùng phương: cannon-es định bỏ cạnh đối nhau (song song ngược chiều) nhưng so nhầm 2 lần cùng chiều, nên
//     trụ 20 cạnh giữ 22 "cạnh duy nhất" thay vì 11 -> 484 tích có hướng thay vì 121. Trục ngược dấu cho đúng cùng độ lún,
//     nên bỏ đi thì đống xu ra y hệt từng bit. 7,4 s -> 3,1 s.
//  2. Chiếu lăng trụ đều lên một trục bằng công thức (đỉnh gần hướng trục nhất) thay cho vòng lặp qua mọi đỉnh.
//     Lệch so với vòng lặp ~1e-16 (sai số dấu phẩy động). 3,1 s -> 2,0 s.
import * as CANNON from "cannon-es";

type Prism = { R: number; hh: number; step: number };
type FastCylinder = CANNON.Cylinder & { prism?: Prism };

const la = new CANNON.Vec3();
let patched = false;

/** Gắn đường chiếu nhanh vào ConvexPolyhedron.project (static, mọi phép thử trục tách đều gọi qua đây). Hình không có `prism` đi đường cũ. */
function patchProject() {
  if (patched) return;
  patched = true;
  const CP = CANNON.ConvexPolyhedron;
  const generic = CP.project;
  CP.project = (shape, axis, pos, quat, result) => {
    const P = (shape as FastCylinder).prism;
    if (!P) { generic(shape, axis, pos, quat, result); return; }
    CANNON.Transform.vectorToLocalFrame(pos, quat, axis, la);
    // đỉnh i ở (-R sin θi, ±hh, R cos θi), θi = i·step: phần vành = R·ρ·cos(θi − φ), lớn nhất ở đỉnh gần φ nhất
    const rho = Math.sqrt(la.x * la.x + la.z * la.z);
    let v = P.hh * Math.abs(la.y);
    if (rho > 1e-12) { const phi = Math.atan2(-la.x, la.z); v += P.R * rho * Math.cos(phi - Math.round(phi / P.step) * P.step); }
    const c = pos.dot(axis);
    result[0] = c + v; result[1] = c - v;
  };
}

/** Như `new CANNON.Cylinder(radius, radius, height, segments)` nhưng thử va chạm nhanh hơn ~3,7 lần, kết quả như cũ. */
export function fastCylinder(radius: number, height: number, segments: number): CANNON.Cylinder {
  const sh: FastCylinder = new CANNON.Cylinder(radius, radius, height, segments);
  const edges: CANNON.Vec3[] = [];
  for (const e of sh.uniqueEdges) if (!edges.some((u) => Math.abs(u.dot(e)) > 1 - 1e-9)) edges.push(e);
  sh.uniqueEdges = edges;
  // công thức chiếu coi min = −max: chỉ đúng khi số cạnh chẵn (đỉnh nào cũng có đỉnh đối xứng qua trục)
  if (segments % 2 === 0) { sh.prism = { R: radius, hh: height / 2, step: 2 * Math.PI / segments }; patchProject(); }
  return sh;
}
