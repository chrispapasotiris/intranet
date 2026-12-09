/* Η μη-γραμμική ακοή, τεκμηριωμένα:
 * - ISO 226:2003 equal-loudness contours (φασματική ευαισθησία ανά στάθμη)
 * - Stevens: sones = 2^((phon-40)/10)  (αντιληπτή ένταση, διπλασιασμός ανά +10 phon)
 * - IEC 61672 A-weighting (κλειστός τύπος)
 * - WHO/ITU H.870: όριο 80 dBA / 40h εβδομάδα, exchange rate 3 dB */
export const ISO_F = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500];
const AF = [0.532, 0.506, 0.480, 0.455, 0.432, 0.409, 0.387, 0.367, 0.349, 0.330, 0.315, 0.301, 0.288, 0.276, 0.267, 0.259, 0.253, 0.250, 0.246, 0.244, 0.243, 0.243, 0.243, 0.242, 0.242, 0.245, 0.254, 0.271, 0.301];
const LU = [-31.6, -27.2, -23.0, -19.1, -15.9, -13.0, -10.3, -8.1, -6.2, -4.5, -3.1, -2.0, -1.1, -0.4, 0.0, 0.3, 0.5, 0.0, -2.7, -4.1, -1.0, 1.7, 2.5, 1.2, -2.1, -7.1, -11.2, -10.7, -3.1];
const TF = [78.5, 68.7, 59.5, 51.1, 44.0, 37.5, 31.5, 26.5, 22.1, 17.9, 14.4, 11.4, 8.6, 6.2, 4.4, 3.0, 2.2, 2.4, 3.5, 1.7, -1.3, -4.2, -6.0, -5.4, -1.5, 6.0, 12.6, 13.9, 12.3];
export function iso226Spl(f, phon) {
  let i = 0;
  while (i < ISO_F.length - 2 && ISO_F[i + 1] < f) i++;
  const t = Math.min(1, Math.max(0, (Math.log(f) - Math.log(ISO_F[i])) / (Math.log(ISO_F[i + 1]) - Math.log(ISO_F[i]))));
  const af = AF[i] + (AF[i + 1] - AF[i]) * t, lu = LU[i] + (LU[i + 1] - LU[i]) * t, tf = TF[i] + (TF[i + 1] - TF[i]) * t;
  const Af = 4.47e-3 * (Math.pow(10, 0.025 * phon) - 1.15) + Math.pow(0.4 * Math.pow(10, (tf + lu) / 10 - 9), af);
  return (10 / af) * Math.log10(Af) - lu + 94;
}
export function aWeightDb(f) {
  const f2 = f * f;
  const ra = (12194 * 12194 * f2 * f2) / ((f2 + 20.6 * 20.6) * Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9)) * (f2 + 12194 * 12194));
  return 20 * Math.log10(ra) + 2.0;
}
export const phonToSones = p => Math.pow(2, (p - 40) / 10);
export const sonesToPhon = s => 40 + 10 * Math.log2(Math.max(0.0625, s));
export function compGains(freqs, phon, ref = 80) {
  const cur1k = iso226Spl(1000, phon), ref1k = iso226Spl(1000, ref);
  return freqs.map(f => {
    const g = (iso226Spl(f, phon) - cur1k) - (iso226Spl(f, ref) - ref1k);
    return Math.max(-12, Math.min(12, g));
  });
}
export const allowedSeconds = (L, limit = 80, hours = 40) => hours * 3600 * Math.pow(2, (limit - L) / 3);
export const weekKey = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + '-W' + Math.ceil(((t - y0) / 86400000 + 1) / 7);
};
