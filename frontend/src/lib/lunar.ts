/* GY-C2 âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, GMT+7) — cùng hàm đã kiểm ở wireframe gop-y-1.html: tháng âm của một năm, can chi. */
const PI = Math.PI, TZ = 7;
const jdn = (d: number, m: number, y: number) => { const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3; return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045; };
function jd2d(j: number): Date {
  const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4), d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return new Date(b * 100 + d - 4800 + Math.floor(m / 10), m + 2 - 12 * Math.floor(m / 10), e - Math.floor((153 * m + 2) / 5) + 1);
}
function newMoon(k: number) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  const J = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3, Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3, F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  const C = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M) - 0.4068 * Math.sin(Mp * dr) + 0.0161 * Math.sin(dr * 2 * Mp) - 0.0004 * Math.sin(dr * 3 * Mp)
    + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mp)) - 0.0074 * Math.sin(dr * (M - Mp)) + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M))
    - 0.0006 * Math.sin(dr * (2 * F + Mp)) + 0.001 * Math.sin(dr * (2 * F - Mp)) + 0.0005 * Math.sin(dr * (2 * Mp + M));
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Math.floor(J + C - dt + 0.5 + TZ / 24);
}
function sunSeg(j: number) {
  const T = (j - 0.5 - TZ / 24 - 2451545) / 36525, T2 = T * T, dr = PI / 180, M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2, L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let L = (L0 + (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M)) * dr;
  L -= 2 * PI * Math.floor(L / (2 * PI));
  return Math.floor(L / PI * 6);
}
const m11 = (y: number) => { const k = Math.floor((jdn(31, 12, y) - 2415021) / 29.530588853), n = newMoon(k); return sunSeg(n) >= 9 ? newMoon(k - 1) : n; };

export interface LMonth { s: Date; m: number; leap: boolean }
/* tháng âm của năm y (12 hoặc 13 tháng), từ mùng 1 Tết tới trước Tết năm sau */
export function lunarYear(y: number): LMonth[] {
  const out: (LMonth & { yy: number })[] = [];
  for (const yy of [y - 1, y]) {
    const a = m11(yy), b = m11(yy + 1), k = Math.round((a - 2415021.076998695) / 29.530588853), n = Math.round((b - a) / 29.53);
    let lp = -1;
    if (n === 13) { let i = 1, last, arc = sunSeg(newMoon(k + 1)); do { last = arc; i++; arc = sunSeg(newMoon(k + i)); } while (arc !== last && i < 14); lp = i - 1; }
    for (let i = 0, m = 11; i < n; i++) { const leap = i === lp; if (i && !leap) m = m % 12 + 1; out.push({ s: jd2d(newMoon(k + i)), m, leap, yy: m >= 11 ? yy : yy + 1 }); }
  }
  return out.filter((x) => x.yy === y).map(({ s, m, leap }) => ({ s, m, leap }));
}
const CAN = ['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'], CHI = ['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'];
export const canChi = (y: number) => `${CAN[y % 10]} ${CHI[y % 12]}`;
/* năm âm lịch chứa ngày d (trước Tết = năm trước) */
export const lunarYearOf = (d: Date) => { const y = d.getFullYear(), t = lunarYear(y)[0].s; return d < t ? y - 1 : y; };
