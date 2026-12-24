import * as THREE from "three";
import type { CoinLook } from "./config";
import coinZSvg from "../../assets/coin-z.svg?raw";

// ---------------------------------------------------------------- Texture mặt xu (canvas)
/** Màu: trắng trung tính (màu kim loại đến từ instanceColor -> 1 texture cho mọi màu xu). Bump: nổi = sáng. */
export function paintCoin(color: HTMLCanvasElement, bump: HTMLCanvasElement, C: CoinLook) {
  const S = 512, cx = S / 2;
  for (const cv of [color, bump]) { cv.width = cv.height = S; }
  const c = color.getContext("2d"), b = bump.getContext("2d");
  if (!c || !b) return;
  if (C.face === "plain") {
    // UV chiếu từ trên xuống: tâm -> mặt, bán kính cx -> cạnh dày. Màu thật đến từ instanceColor (nhân với texture),
    // nên mặt hơi xám để vòng chỉ trắng nổi lên được, mép tối hơn mặt.
    // mép: màu C.edge nhân với màu xu -> sắc đậm hơn và đổi sắc (không chỉ tối đi) — tách mặt/cạnh rõ khối
    c.fillStyle = C.edge ?? "#c9c9c9"; c.fillRect(0, 0, S, S);
    // vành (mặt trên vành nổi): sáng nhất — vành bắt sáng là dấu hiệu "xu" rõ nhất
    const rimIn = cx * (1 - C.rimMm / (C.diameterMm / 2));
    c.beginPath(); c.arc(cx, cx, cx * 0.95, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill();
    // mặt lõm: tối hơn vành một chút, sáng dần vào tâm — chuyển sắc nhẹ thay vì một mảng màu phẳng
    const g = c.createRadialGradient(cx * 0.85, cx * 0.85, 0, cx, cx, rimIn);
    g.addColorStop(0, "#f4f4f4"); g.addColorStop(1, "#dcdcdc");
    c.beginPath(); c.arc(cx, cx, rimIn, 0, Math.PI * 2); c.fillStyle = g; c.fill();
    b.fillStyle = "#808080"; b.fillRect(0, 0, S, S);
    if (C.mark === "z") paintMark(c, b, S, rimIn * 2 * 0.45);
    return;
  }
  const rimR = cx * (1 - C.rimMm / (C.diameterMm / 2));
  const font = `900 ${Math.round(S * 0.46)}px "Nunito", "Inter", system-ui, sans-serif`;
  // màu: nền mặt + vành = fieldTone, chữ trắng (sáng hơn nền nhẹ), viền chân chữ / chân vành tối nhẹ như AO
  const tone = C.fieldTone || "#f2f2f2";
  c.fillStyle = tone; c.fillRect(0, 0, S, S);
  c.beginPath(); c.arc(cx, cx, rimR, 0, Math.PI * 2); c.fillStyle = tone; c.fill();
  c.lineWidth = S * 0.012; c.strokeStyle = shade(tone, -0.05); c.stroke();
  c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = font;
  c.lineWidth = S * 0.02; c.strokeStyle = shade(tone, -0.06); c.strokeText(C.symbol, cx, cx + S * 0.02); c.fillText(C.symbol, cx, cx + S * 0.02);
  // bump: nền 50%, chữ + vòng chấm nổi, vành nổi cao nhất
  b.fillStyle = "#ffffff"; b.fillRect(0, 0, S, S);
  b.beginPath(); b.arc(cx, cx, rimR, 0, Math.PI * 2); b.fillStyle = "#808080"; b.fill();
  b.filter = `blur(${S * 0.006}px)`;
  b.fillStyle = "#e6e6e6"; b.textAlign = "center"; b.textBaseline = "middle"; b.font = font;
  b.fillText(C.symbol, cx, cx + S * 0.02);
  const n = Math.max(0, Math.round(C.dots ?? 0)), dotR = rimR * 0.86;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.beginPath(); b.arc(cx + Math.cos(a) * dotR, cx + Math.sin(a) * dotR, S * 0.012, 0, Math.PI * 2); b.fill();
    c.beginPath(); c.arc(cx + Math.cos(a) * dotR, cx + Math.sin(a) * dotR, S * 0.012, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill();
    b.fillStyle = "#e6e6e6";
  }
  b.filter = "none";
}

// Chữ Z: path lấy nguyên từ logo (không vẽ tay) -> Path2D, căn giữa theo viewBox.
const Z_MARK = (() => {
  const d = coinZSvg.match(/\bd="([^"]+)"/)?.[1] ?? "";
  const [x, y, w, h] = (coinZSvg.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 1 1").split(/\s+/).map(Number);
  return { path: new Path2D(d), x, y, w, h };
})();
/**
 * Dấu nổi kiểu đúc: cùng tông với mặt (sáng hơn), có bóng đổ mềm + bump nổi.
 * Vẽ xuôi như ảnh thường: coinGeometry đã chỉnh UV để cả 2 mặt đọc xuôi.
 */
function paintMark(c: CanvasRenderingContext2D, b: CanvasRenderingContext2D, S: number, height: number) {
  const Z = Z_MARK, k = height / Z.h;
  const place = (ctx: CanvasRenderingContext2D) => {
    ctx.translate(S / 2, S / 2); ctx.scale(k, k); ctx.translate(-(Z.x + Z.w / 2), -(Z.y + Z.h / 2));
  };
  c.save(); place(c);
  c.shadowColor = "rgba(0,0,0,0.22)"; c.shadowBlur = S * 0.02; c.shadowOffsetY = S * 0.008;   // bóng rơi xuống dưới Z
  c.fillStyle = "#ffffff"; c.fill(Z.path);
  c.restore();
  b.save(); place(b);
  b.filter = `blur(${S * 0.004}px)`; b.fillStyle = "#e8e8e8"; b.fill(Z.path);
  b.restore();
}

export function shade(hex: string, k: number) {
  const col = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 }; col.getHSL(hsl);
  col.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + k)));
  return "#" + col.getHexString();
}

/**
 * Texture cạnh xu. reedSegments = 0: 1 khía, lặp `reeding` lần quanh cạnh (texture.repeat — xem material.ts).
 * reedSegments > 0: vẽ trọn 1 vòng (repeat = 1) — 2·reedSegments đoạn, đoạn chẵn có khía, đoạn lẻ trơn, mờ dần ở 2 đầu.
 * Màu nền = fieldTone (khớp mặt xu), rãnh tối nhẹ; bump: rãnh = lõm.
 */
export function paintCoinEdge(color: HTMLCanvasElement, bump: HTMLCanvasElement, C?: CoinLook) {
  const segs = Math.max(0, Math.round(C?.reedSegments ?? 0)), tone = C?.fieldTone || "#ffffff";
  const W = 2048, H = 4;   // cố định: đổi kích thước canvas sau lần upload đầu có thể lỗi texStorage
  for (const cv of [color, bump]) { cv.width = W; cv.height = H; }
  const c = color.getContext("2d"), b = bump.getContext("2d");
  if (!c || !b) return;
  if (C && C.reeding <= 0) {   // cạnh trơn: phẳng một màu fieldTone, bump phẳng
    c.fillStyle = tone; c.fillRect(0, 0, W, H);
    b.fillStyle = "#ffffff"; b.fillRect(0, 0, W, H);
    return;
  }
  if (segs === 0) {
    const gc = c.createLinearGradient(0, 0, W, 0), gb = b.createLinearGradient(0, 0, W, 0);
    [[0, tone, "#ffffff"], [0.35, shade(tone, -0.02), "#d0d0d0"], [0.5, shade(tone, -0.12), "#202020"], [0.65, shade(tone, -0.02), "#d0d0d0"], [1, tone, "#ffffff"]]
      .forEach(([t, col, bm]) => { gc.addColorStop(t as number, col as string); gb.addColorStop(t as number, bm as string); });
    c.fillStyle = gc; c.fillRect(0, 0, W, H);
    b.fillStyle = gb; b.fillRect(0, 0, W, H);
    return;
  }
  const ridges = Math.max(1, Math.round(C?.reeding ?? 180)), lo = new THREE.Color(shade(tone, -0.1)), hi = new THREE.Color(tone);
  const img = c.createImageData(W, H), bimg = b.createImageData(W, H), col = new THREE.Color();
  const segW = 1 / (2 * segs);
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, si = Math.floor(u / segW), local = (u - si * segW) / segW;
    const fade = si % 2 === 0 ? Math.min(1, Math.min(local, 1 - local) * 12) : 0;
    const g = fade * (0.5 - 0.5 * Math.cos(u * ridges * Math.PI * 2));   // 0 = gờ, 1 = đáy rãnh
    col.copy(hi).lerp(lo, g);
    const bv = Math.round(255 * (1 - g * 0.85));
    for (let y = 0; y < H; y++) {
      const k = (y * W + x) * 4;
      img.data[k] = Math.round(col.r * 255); img.data[k + 1] = Math.round(col.g * 255); img.data[k + 2] = Math.round(col.b * 255); img.data[k + 3] = 255;
      bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = bv; bimg.data[k + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0); b.putImageData(bimg, 0, 0);
}
