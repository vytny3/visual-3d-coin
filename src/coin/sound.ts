import type { CoinLook, CoinSound } from "./config";

/**
 * Tiếng leng keng tổng hợp bằng WebAudio (không có file âm thanh): 3 hoạ âm không điều hoà tắt dần.
 * Chạm "kính" (sàn/thành) cao + ngắn hơn chạm xu khác. Chép từ JarEngine.onCoinHit() của app.
 * Trình duyệt chỉ cho phát sau 1 thao tác của người dùng -> gọi unlock() trong pointerdown.
 */
export class Clinker {
  private audio: AudioContext | null = null;
  private win = 0; private n = 0;

  unlock(S: CoinSound) {
    if (!S.enabled) return;
    if (this.audio) { if (this.audio.state === "suspended") void this.audio.resume(); return; }
    try { this.audio = new AudioContext(); } catch { this.audio = null; }
  }

  /** impact = |vận tốc va chạm theo pháp tuyến| (m/s). Trả false nếu bị bỏ qua. */
  hit(S: CoinSound, C: CoinLook, impact: number, glass: boolean): boolean {
    const A = this.audio;
    if (!A || !S.enabled || S.volume <= 0 || impact < S.minImpact) return false;
    const t = A.currentTime;
    if (t - this.win > 0.1) { this.win = t; this.n = 0; }
    if (this.n++ > 3) return false;                                       // tối đa ~4 tiếng / 100 ms
    const base = S.pitchHz * 30 / C.diameterMm * (glass ? 1.35 : 1) * (0.94 + Math.random() * 0.12);
    const dur = glass ? 0.22 : 0.38, vol = S.volume * Math.min(1, (impact - S.minImpact) / 1.2 + 0.15) * 0.5;
    const out = A.createGain(); out.connect(A.destination);
    out.gain.setValueAtTime(vol, t); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [r, g] of [[1, 0.6], [2.76, 0.3], [5.4, 0.14]]) {
      const o = A.createOscillator(), og = A.createGain();
      o.frequency.value = base * r; og.gain.value = g;
      o.connect(og); og.connect(out); o.start(t); o.stop(t + dur + 0.02);
    }
    return true;
  }
}
