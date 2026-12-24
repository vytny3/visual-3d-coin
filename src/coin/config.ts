// Thông số đồng xu. Tên trường GIỐNG HỆT `MoneyCfg["coin"]`, `["coinPhys"]`, `["sound"]` trong
// visual-3d-app/src/SavingsJar/money.ts -> chỉnh ở đây xong, copy JSON dán ngược vào app được ngay.

export interface CoinLook {
  /** thicknessMm = độ dày ở vành (dày nhất); ≤ 8 mm để lọt khe 9 mm của hũ. */
  diameterMm: number; thicknessMm: number; rimMm: number;
  /** Mặt lõm so với vành · bo mép (mm). */
  recessMm: number; bevelMm: number;
  /** Số khía trên cạnh xu (0 = cạnh trơn). Khi reedSegments > 0: tổng số khía nếu khía kín cả vòng. */
  reeding: number;
  /** Số đoạn khía xen đoạn trơn quanh cạnh (0 = khía liên tục; 6 = kiểu xu 500đ). */
  reedSegments: number;
  /** Số chấm trang trí quanh mặt xu (0 = không chấm). Chỉ dùng với face "emboss". */
  dots: number;
  /** Tông nền mặt + vành + cạnh (nhân với màu xu). Ký hiệu vẽ trắng -> sáng hơn nền đúng tỉ lệ này. */
  fieldTone: string;
  /** Độ nổi hoa văn mặt xu (bump). */
  relief: number;
  massG: number; metalness: number; roughness: number;
  /** Lệch độ sáng ngẫu nhiên giữa các xu (0 = y hệt nhau). */
  tintVar: number;
  /** Độ phản chiếu môi trường; bỏ trống = tự tính theo metalness. */
  envMapIntensity?: number;
  /** Ký hiệu giữa mặt khi face = "emboss". */
  symbol: string;
  /** Bảng màu xu + trọng số xuất hiện (0 = tắt). Bị thay bởi `palette` nếu có. */
  gold: string; wGold: number;
  silver: string; wSilver: number;
  copper: string; wCopper: number;
  /** "emboss" (mặc định): ký hiệu + vòng chấm nổi. "plain": mặt trơn, vành sáng, mép tối hơn (kiểu xu Monzo). */
  face?: "emboss" | "plain";
  /** Bảng màu [màu sRGB, trọng số] — có thì thay cho vàng/bạc/đồng. */
  palette?: [string, number][];
  /** Mặt "plain": màu nhân lên mép xu (đổi sắc mép). */
  edge?: string;
  /** Mặt "plain": dấu nổi giữa mặt. "z" = chữ Z logo Zalopay (assets/coin-z.svg). */
  mark?: "z";
}

export interface CoinPhys {
  /** Trọng lực (m/s²) — thật 9.81. */
  gravity: number;
  /** Vận tốc rơi lúc thả (m/s) · xoay trong mặt phẳng xu lúc thả (±rad/s). */
  dropSpeed: number; spinRad: number;
  /** Ra khỏi khe: lật quanh trục khe (±rad/s) + văng ngang (±m/s). */
  tumbleRad: number; sideKick: number;
  restitutionGlass: number; restitutionCoin: number; friction: number;
  linearDamping: number; angularDamping: number;
  /** Cản quay khi đã nằm trong đống (thấp = còn lăn/xoay trên mép trước khi nằm yên). */
  pileDamping: number;
  /** Tần số bước vật lý (Hz) — xu rơi nhanh cần bước nhỏ để không xuyên đáy. */
  stepHz: number;
}

export interface CoinSound { enabled: boolean; volume: number; minImpact: number; pitchHz: number }

export interface CoinCfg { v: 1; coin: CoinLook; coinPhys: CoinPhys; sound: CoinSound }

/** Xu đồng thau cam vàng — đang dùng trong app (DEFAULT_MONEY.coin, chốt trên Spline 11–12/2026). */
export const BRASS: CoinLook = {
  diameterMm: 30, thicknessMm: 3.6, rimMm: 2.6, recessMm: 0.6, bevelMm: 0.7,
  reeding: 180, reedSegments: 6, dots: 0, fieldTone: "#ffebac", relief: 1,
  massG: 4.5, metalness: 0.45, roughness: 0.58, tintVar: 0.03, envMapIntensity: 0.6,
  symbol: "₫",
  gold: "#ffcf72", wGold: 1,
  silver: "#d5dbe3", wSilver: 0,
  copper: "#e0895a", wCopper: 0,
};

/** Xu "Hũ chuỗi góp" (concept streak): mặt trơn + chữ Z, nhám, nhiều sắc cam theo DS Zalopay. */
export const STREAK: CoinLook = {
  ...BRASS,
  face: "plain", mark: "z", thicknessMm: 4, rimMm: 2.4, bevelMm: 1.6, recessMm: 0.9,
  relief: 0.8, metalness: 0, roughness: 0.5, tintVar: 0.07, envMapIntensity: undefined,
  edge: "#d9a184",
  palette: [["#ffd96d", 2], ["#ffbc32", 3], ["#ffa50a", 4], ["#ff8d00", 2]],
};

export const PRESETS = { "Đồng thau (mặc định app)": BRASS, "Chuỗi góp (chữ Z)": STREAK } as const;

export const DEFAULT_CFG: CoinCfg = {
  v: 1,
  coin: BRASS,
  coinPhys: {
    gravity: 9.81, dropSpeed: 0.35, spinRad: 2, tumbleRad: 8, sideKick: 0.06,
    restitutionGlass: 0.42, restitutionCoin: 0.3, friction: 0.3,
    linearDamping: 0.02, angularDamping: 0.05, pileDamping: 0.3, stepHz: 180,
  },
  sound: { enabled: true, volume: 0.35, minImpact: 0.12, pitchHz: 2300 },
};

// ---------------------------------------------------------------- Lưu trữ (trình duyệt)
const LS_KEY = "coin-lab.v1";

export function mergeCfg(p: Partial<CoinCfg> | null | undefined): CoinCfg {
  const d = structuredClone(DEFAULT_CFG);
  if (!p) return d;
  return {
    v: 1,
    coin: { ...d.coin, ...(p.coin ?? {}) },
    coinPhys: { ...d.coinPhys, ...(p.coinPhys ?? {}) },
    sound: { ...d.sound, ...(p.sound ?? {}) },
  };
}
export function loadCfg(): CoinCfg {
  try { const s = localStorage.getItem(LS_KEY); return mergeCfg(s ? (JSON.parse(s) as Partial<CoinCfg>) : null); }
  catch { return mergeCfg(null); }
}
export function saveCfg(c: CoinCfg) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(c)); } catch { /* hết quota / chế độ riêng tư */ }
}

/** JSON gọn để dán vào app: bỏ trường undefined. */
export function cfgJson(c: CoinCfg) {
  return JSON.stringify({ coin: c.coin, coinPhys: c.coinPhys, sound: c.sound }, null, 2);
}
