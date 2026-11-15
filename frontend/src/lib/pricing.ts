/* Pipeline giá giả lập (chuyển từ docs/wireframes/_shared/logic.js). Giá thật tính ở backend (PRC-*); đây chỉ để dựng UI. */
import { byId, drivers, pointRule, shop } from '../data/mock';
import type { Bill, Customer, Kh, Line, Product, Tiers, Unit } from './types';
import { mkOf, mkPrice, pourOpen, smallCalc, up1000 } from './small';
import { codeOf } from './codes';

export const GM: Record<string, number> = { 'Lẻ': 1, 'Thợ': 0.95, 'Đại lý': 0.9, 'Nhân viên': 0.85 };
export const r100 = (n: number) => Math.round(n / 100) * 100;
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');

export const baseOf = (p: Product, vid: string | null) => (vid ? p.variants!.price[vid] : p.base);
export const floorOf = (p: Product, vid: string | null) => (vid ? r100(baseOf(p, vid) * 0.85) : p.floor);
export const stockOf = (p: Product, vid: string | null): number => (p.svc ? Infinity /* HH-5b dịch vụ: không tồn */ : p.cb && !p.cb.pack ? canMake(p).n : vid ? p.variants!.stock[vid] ?? 0 : p.stock);
/* HH-5a combo: thành phần (base = số đơn vị nhỏ nhất / 1 bộ). Bộ bán kèm: tồn = số bộ ghép được từ thành phần còn ít nhất, vốn = tổng vốn thành phần */
export const kidsOf = (p: Product, svc = false) => (p.cb?.items ?? []).map((k) => { const c = byId(k.pid), v = k.vid || null; return { k, c, v, base: k.q * unitOf(c, k.unit, v).f }; })
  .filter((x) => svc || !x.c.svc); /* HH-5b: thành phần dịch vụ không tồn, vốn theo người làm (svcCost) → chỉ lấy khi svc */
export function canMake(p: Product, used: Record<string, number> = {}) {
  let n = Infinity, lim = '';
  for (const x of kidsOf(p)) { const m = Math.floor(Math.max(0, stockOf(x.c, x.v) - holdOf(x.c.id, x.v) - (used[pkey(x.c.id, x.v)] ?? 0)) / x.base); if (m < n) { n = m; lim = x.c.name + (x.v ? ' ' + x.v.replace(/-/g, '/') : ''); } }
  return { n: n === Infinity ? (kidsOf(p).length ? 0 : 9999) : n, lim };
}
/* MH-2: hàng đã đóng gói chờ trả NCC {"pid|loại": SL gốc} (máy chủ gửi kèm danh mục / mỗi lần chuyển bước phiếu trả) — tồn bán được = tồn − giữ */
export const hold: Record<string, number> = {};
export const holdOf = (pid: string, vid: string | null) => hold[pid + '|' + (vid ?? '')] ?? 0;
export const setHold = (h: Record<string, number> = {}) => { for (const k of Object.keys(hold)) delete hold[k]; Object.assign(hold, h); };
/* Chỉ Người nhà/Chủ được xem (backend kiểm tra quyền): vốn, giá nhập gần nhất, giá báo NCC */
/* ponytail: giá nhập gần nhất sau phiếu nhập ghi trong bộ nhớ (dữ liệu giả, theo đơn vị gốc); backend lưu khi có API */
export const over = { last: {} as Record<string, number> };
export const pkey = (pid: string, vid: string | null) => pid + '|' + (vid ?? '');
/* ITM-19 · PUR-15: vốn hiện tại lưu MỘT chỗ (costFix hàng một loại, variants.cost từng loại), dù CĐ hay BQ: Hàng hoá sửa tay (CĐ) và phiếu nhập đều ghi vào đây.
   Đổi cách tính không đổi vốn hiện tại. Chưa có thì vốn giả lập theo tỷ lệ (dữ liệu mẫu) */
export const costOf = (p: Product, vid: string | null): number => {
  if (p.cb && !p.cb.pack) return kidsOf(p).reduce((a, x) => a + costOf(x.c, x.v) * x.base, 0);
  const fx = vid ? p.variants?.cost?.[vid] : p.costFix;
  return fx != null ? fx : r100((baseOf(p, vid) || 0) * p.costR);
};
export const lastOf = (p: Product, vid: string | null) => { const o = over.last[pkey(p.id, vid)]; return o != null ? Math.round(o) : r100(baseOf(p, vid) * p.lastR); };
export const quoteOf = (p: Product, vid: string | null) => r100(baseOf(p, vid) * p.quoteR);
/* GRD-08: mã SP; hàng ma trận mỗi loại một mã = mã gốc + mã từng giá trị (PVC-BM-21-16, BL-LG-M8-30-IN) */
export const skuOf = (p: Product, vid: string | null) =>
  vid ? [p.code, ...vid.split('-').map((v, i) => codeOf(p.variants?.attrs[i] ?? { values: [] }, v))].join('-') : p.code;
/* Lát V-2: đơn vị của LOẠI (hệ số riêng ov.u; 0 = không dùng). Mọi chỗ tính số lượng / giá theo đơn vị đi qua đây.
   vid = null (hàng một loại, hoặc chưa chọn loại): đơn vị chung có hệ số > 0 */
export const ovOf = (p: Product, vid: string | null | undefined) => (vid ? p.variants?.ov?.[vid] : undefined);
/* thông số của loại (VarBox "Thông số" riêng); bỏ tick chung = mỗi loại tự điền; thiếu = theo hàng (người dùng 2026-10-31: loại không hiện thông số riêng) */
export const specV = (p: Product, vid: string | null | undefined) => (vid && p.variants ? (p.ch?.spec === false ? ovOf(p, vid)?.spec ?? '' : ovOf(p, vid)?.spec || p.spec) : p.spec) ?? '';
export const unitsOf = (p: Product, vid?: string | null): Unit[] => {
  /* Hồ sơ v3 U-1: bỏ tick chung đơn vị → đơn vị chính chung + đơn vị phụ riêng của loại (tên, hệ số, % giảm) */
  if (vid && p.ch?.u === false && p.variants) return [p.units[0], ...(ovOf(p, vid)?.us ?? []).map((u) => ({ ...u }))].filter((u) => u.f > 0);
  const o = ovOf(p, vid)?.u;
  return p.units.map((u, i) => (!i ? u : o && o[u.n] != null ? { ...u, f: o[u.n] } : u)).filter((u) => u.f > 0);
};
/* U-2: đơn vị bán / mua mặc định của loại (đơn vị riêng: ov.su / ov.bu; chung: của hàng, loại không dùng đơn vị đó thì đơn vị chính) */
const defU = (p: Product, vid: string | null | undefined, own: string | undefined, chung: string) => {
  const us = unitsOf(p, vid).map((u) => u.n), x = vid && p.ch?.u === false && p.variants ? own ?? p.units[0].n : chung;
  return us.includes(x) ? x : p.units[0].n;
};
export const suOf = (p: Product, vid?: string | null) => defU(p, vid, ovOf(p, vid)?.su, p.saleUnit);
export const buOf = (p: Product, vid?: string | null) => defU(p, vid, ovOf(p, vid)?.bu, p.buyUnit);
export const unitOf = (p: Product, n: string, vid?: string | null) => { const us = unitsOf(p, vid); return us.find((u) => u.n === n) ?? us[0]; };
/* Hồ sơ v3: bậc thang của loại = riêng (ov.tiers có khoá; {} = không bậc) | chung (bỏ tick chung = không bậc) */
export const tiersOf = (p: Product, vid: string | null): Tiers => {
  const o = ovOf(p, vid)?.tiers;
  return o ?? (vid && p.ch?.tier === false ? {} : p.tiers ?? {});
};
export const tierN = (t: Tiers | undefined, g?: string) =>
  Object.entries(t ?? {}).reduce((n, [k, by]) => (g && k !== g ? n : n + Object.values(by).reduce((m, xs) => m + xs.length, 0)), 0);
/* bậc áp cho (nhóm, đơn vị) khi mua q đơn vị đó; price = giá 1 đơn vị trước bậc */
export function tierAt(p: Product, vid: string | null, g: string, un: string, q: number, price: number) {
  const st = [...(tiersOf(p, vid)[g]?.[un] ?? [])].sort((a, b) => b.min - a.min).find((t) => q >= t.min);
  if (!st) return null;
  return { price: st.t === '%' ? r100(price * (1 - st.v / 100)) : st.v, rule: `Luật 2 · ${g} ≥ ${st.min} ${un}${st.t === '%' ? ' −' + st.v + '%' : ''}` };
}

/* ITM-17 giá nhóm theo TỪNG HÀNG (p.gp[g] = {p: giá} | {pct: % giảm so lẻ} | {} = hệ số gợi ý). Hàng không có nhóm g → null = bán GIÁ LẺ.
   Hàng chưa khai gp → hệ số GM như trước */
export function gpOf(p: Product, vid: string | null, group: string): number | null {
  const b = baseOf(p, vid) || 0;
  if (!group || group === 'Lẻ') return b;
  if (isNa(p, 0, group)) return null;
  const og = ovOf(p, vid)?.gp?.[group]; /* Lát V7: giá nhóm riêng của loại (nhóm chung hoặc nhóm riêng gx); 0 = loại không áp nhóm này */
  if (og === 0) return null;
  if (og != null) return og;
  if (vid && p.ch?.gp === false) return null; /* bỏ tick chung giá nhóm: loại chỉ có nhóm đã đặt giá riêng */
  if (!p.gp) return r100(b * (GM[group] ?? 1));
  const x = p.gp[group];
  if (!x) return null;
  if (x.p != null && !vid) return x.p;
  if (x.pct != null) return r100(b * (1 - x.pct / 100));
  return r100(b * (GM[group] ?? 1));
}
/* ô giá "—": units[i].no. Ô Lẻ của đơn vị chính (giá gốc) không bao giờ là "—" */
export const isNa = (p: Product, i: number, g: string) => (i > 0 || g !== 'Lẻ') && !!p.units[i]?.no?.includes(g);
/* Luật 2 (bậc thang) trên giá nhóm khách; Luật 1 (giá đơn vị phụ) xử lý ở calc */
export function groupPrice(p: Product, vid: string | null, group: string, qtyBase: number) {
  const g = gpOf(p, vid, group), fb = g == null, gk = fb ? 'Lẻ' : group;
  let price = fb ? baseOf(p, vid) || 0 : g;
  let rule = fb ? `Chưa có giá ${group} → giá lẻ` : 'Nhóm giá ' + group;
  const t = tierAt(p, vid, gk, p.units[0].n, qtyBase, price); /* bậc của đơn vị chính */
  if (t) { price = t.price; rule = t.rule; }
  return { price, rule, fb: fb && group !== 'Lẻ' };
}
/* Luật 1 theo (đơn vị, nhóm) (ITM-18): hàng một loại = giá cố định đơn vị phụ (ô nhóm trống = giá Lẻ của đơn vị × tỉ lệ nhóm ÷ lẻ ở đơn vị chính);
   hàng nhiều loại = giá lẻ từng loại × hệ số − % giảm (disc / gd theo nhóm). 0 = không có giá riêng, tính theo đơn vị chính */
export function unitFixed(p: Product, u: Unit, group: string, vid: string | null): number {
  if (u.f === 1) return 0; /* đơn vị chính; hệ số < 1 (lạng = 0,1 kg) vẫn có giá gõ riêng (trước đây f ≤ 1 bị ép về giá đơn vị chính × hệ số) */
  if (group !== 'Lẻ' && u.no?.includes(group)) return unitFixed(p, u, 'Lẻ', vid); /* "—": giá lẻ của đơn vị */
  const b = baseOf(p, vid) || 0, g = gpOf(p, vid, group), le = group === 'Lẻ' || g == null;
  /* giá nhóm đặt riêng ở đơn vị này vẫn dùng khi đơn vị chính là "—" cho nhóm đó */
  const own = group !== 'Lẻ' && (g != null || isNa(p, 0, group));
  if (vid) {
    /* Lát V: hàng nhiều loại = giá loại × hệ số CỦA LOẠI − % giảm (không dùng giá ĐV cố định của hàng cha: trước đây mọi cỡ cùng một giá bó).
       Hồ sơ v3: ô ĐV × nhóm gõ riêng của loại (ugp; 0 = không bán giá nhóm này → giá lẻ của đơn vị); bỏ công tắc V5: % riêng ĐV × nhóm (gd) có là dùng */
    const ug = ovOf(p, vid)?.ugp?.[u.n]?.[group];
    if (ug === 0) return group === 'Lẻ' ? 0 : unitFixed(p, u, 'Lẻ', vid);
    if (ug != null) return ug;
    const og = own && u.gd?.[group] != null, d = og ? u.gd![group] : u.disc ?? 0;
    return r100((le || og ? b : g!) * u.f * (1 - d / 100));
  }
  /* hàng một loại: giá Lẻ của đơn vị = giá cố định, hoặc % giảm (Hồ sơ v3: gõ % ở ô Lẻ của đơn vị phụ) */
  const fx = u.fixed || (u.disc ? r100(b * u.f * (1 - u.disc / 100)) : 0);
  if (!fx && !u.gp?.[group]) return 0;
  if (own && u.gp?.[group]) return u.gp[group];
  if (le) return fx;
  return !b ? fx : r100((fx * g!) / b);
}

type LineIn = Pick<Line, 'pid' | 'vid' | 'unit' | 'qty' | 'override'> & { di?: number; pour?: { size: number }; as?: string | null; step?: { q: number }; mp?: boolean; pk?: boolean; wm?: number };
export function calc(l: LineIn, group: string) {
  const p = byId(l.pid), u = unitOf(p, l.unit, l.vid), na = group !== 'Lẻ' && !!u.no?.includes(group), g0 = na ? 'Lẻ' : group;
  const qtyBase = l.wm ?? l.qty * u.f, gp = groupPrice(p, l.vid, g0, qtyBase), uf = unitFixed(p, u, group, l.vid);
  let total: number, rule: string, sm: ReturnType<typeof smallCalc>;
  const gTxt = g0 !== 'Lẻ' && !gp.fb ? ' · ' + group : '';
  const mk = l.override == null && (l.pour || u.f === 1) && l.qty < 1 - 1e-9 ? mkOf(p, l) : null; /* POS-6: từ 1 đơn vị gốc trở lên = giá thường */
  if (l.override != null) { total = l.override * l.qty; rule = l.di != null ? 'Giá chốt theo phiếu' : 'Giá sửa tay'; }
  else if (mk) { /* POS-3: n mốc × giá một mốc (nhân thẳng) · mp: giá đơn vị chính × lượng mốc, làm tròn lên 1.000đ */
    const per = l.pour ? gp.price / l.pour.size : gp.price, mu = l.pour ? 'lít' : p.units[0].n;
    if (l.mp) { total = mk.n * up1000(mk.a.at * per); rule = 'Lượng nhỏ · theo giá ' + mu + gTxt; }
    else { const x = mkPrice(p, mk, per, g0); total = x.total; rule = x.rule + gTxt; }
  }
  else if (l.pour) { /* VAR-10 đong lẻ: giá / lít = giá loại (cỡ lon) ÷ dung tích, rồi áp mốc lượng nhỏ */
    const perL = gp.price / l.pour.size; sm = smallCalc(p, l.qty, perL, g0);
    total = sm ? sm.total : up1000(l.qty * perL); rule = (sm ? sm.rule : 'Đong lẻ theo giá lít') + gTxt;
  }
  else if (u.f === 1 && (sm = smallCalc(p, qtyBase, gp.price, g0))) { total = sm.total; rule = sm.rule + gTxt; } /* UOM-16 */
  else if (uf) { /* Hồ sơ v3: bậc thang của đơn vị phụ (theo số đơn vị đó) */
    const t = tierAt(p, l.vid, gp.fb ? 'Lẻ' : g0, u.n, l.qty, uf);
    total = (t ? t.price : uf) * l.qty; rule = t ? t.rule + gTxt : 'Luật 1 · giá ' + u.n + gTxt;
  }
  else {
    /* POS-5: giá gói chỉ áp khi người bán bấm "Áp giá gói" (l.pk; trước: tự áp âm thầm) — gợi ý ở packHint */
    const packs = unitsOf(p, l.vid).filter((x) => x.f > 1 && !x.w).map((x) => ({ ...x, fixed: unitFixed(p, x, group, l.vid) })).filter((x) => x.fixed).sort((a, b) => b.f - a.f);
    if (l.pk && u.f === 1 && packs.length && l.qty >= packs[packs.length - 1].f) {
      let rest = l.qty;
      const parts: string[] = [];
      total = 0;
      for (const pk of packs) {
        const k = Math.floor(rest / pk.f);
        if (k > 0) { total += k * pk.fixed!; rest = r3(rest - k * pk.f); parts.push(`${k} ${pk.n}`); }
      }
      if (rest > 0) { total += rest * gp.price; parts.push(`${String(rest).replace('.', ',')} ${u.n}`); }
      rule = 'Giá sỉ theo gói · ' + parts.join(' + ');
      if (gp.price * qtyBase < total) { total = gp.price * qtyBase; rule = gp.rule; } /* Hồ sơ v3: bậc thang rẻ hơn gói thì lấy bậc (có lợi cho khách) */
    } else { total = gp.price * qtyBase; rule = gp.rule; } /* đơn vị phụ chưa có giá riêng: giá đơn vị chính × lượng quy đổi */
  }
  if (na && l.override == null) { const t = `Chưa có giá ${group} cho ${u.n} → giá lẻ`; rule = rule === 'Nhóm giá Lẻ' ? t : rule + ' · ' + t; }
  /* đong lẻ: số lượng là lít; còn = lít lon đang khui + lon nguyên × dung tích; giá sàn / vốn theo lít */
  const sz = l.pour?.size ?? 1, perBase = qtyBase ? total / qtyBase : 0, floor = floorOf(p, l.vid) / sz;
  const held = holdOf(l.pid, l.vid), stock = l.pour && l.vid ? Math.round((pourOpen(p, l.vid) + (stockOf(p, l.vid) - held) * sz) * 100) / 100 : stockOf(p, l.vid) - held;
  return {
    total: Math.round(total), rule, fb: gp.fb && l.override == null, floor, below: perBase < floor - 0.5,
    unitPrice: l.qty ? Math.round(total / l.qty) : 0, mainPrice: Math.round(perBase), mainUnit: l.pour ? 'lít' : p.units[0].n, isMain: u.f === 1,
    qtyBase, stock, held, neg: qtyBase > stock, short: Math.max(0, qtyBase - stock),
  };
}

/* Dòng giỏ v3 (DUYỆT WIREFRAME POS · Dòng giỏ v3): luật giá ghi đủ chữ ở hàng 3 của dòng giỏ; đơn vị, mốc bậc, mốc lượng nhỏ đều lấy từ chuỗi luật (dữ liệu của hàng).
   warn = giá nhóm chưa có → giá lẻ (fb: bậc thang ghi đè chữ luật nhưng vẫn là giá lẻ) */
export function ruleTxt(rule: string, group: string, fb = false) {
  if (/sửa tay/.test(rule)) return { txt: 'Giá sửa tay', warn: '' };
  if (/theo phiếu/.test(rule)) return { txt: 'Giá theo phiếu', warn: '' };
  let m: RegExpExecArray | null, txt = '';
  if (/lượng nhỏ/.test(rule)) txt = (m = /theo giá ([^·]+)/.exec(rule)) ? 'Lượng nhỏ: theo giá ' + m[1].trim() : 'Giá lượng nhỏ'; /* POS-6: giữ "(bằng 1 m)" khi chạm trần */
  else if ((m = / ≥ ([^·−]+)/.exec(rule))) txt = 'Bậc ≥ ' + m[1].trim();
  else if ((m = /Luật 1 · giá ([^·]+)/.exec(rule))) txt = 'Giá ' + m[1].trim();
  else if (/sỉ theo gói/.test(rule)) txt = rule; /* POS-5: "Giá sỉ theo gói · 1 bó + 2 cây" */
  else if (/Đong lẻ/.test(rule)) txt = 'Đong lẻ theo giá lít';
  const w = /Chưa có giá ([^·→]+?) → giá lẻ/.exec(rule);
  return { txt, warn: w || fb ? `⚠ Chưa có giá ${w ? w[1] : group} → giá lẻ` : '' };
}

export const groupOf = (b: Bill) => b.group ?? b.cust.group;
/* KH-1: bên chịu nợ (mặc định khách hàng) · bên nhận điểm (mặc định cùng bên chịu nợ, chuyển sang bên kia khi bên kia là thành viên) */
export const payerOf = (b: Bill) => (b.payer === 'buyer' && b.buyer ? b.buyer : b.cust);
export const ptsOf = (b: Bill) => { const p = payerOf(b), o = p === b.buyer ? b.cust : b.buyer; return b.ptsTo === 'other' && o?.member ? o : p; };
/* KH-1C5 hoa hồng giới thiệu: % (Hệ thống › Bán hàng, chốt lúc bán) × tiền hàng sau giảm, làm tròn tới đồng */
export const hhOf = (b: Bill, pct: number) => { if (!b.ref || !pct) return 0; const t = totals(b); return Math.round(((t.sub - t.disc) * pct) / 100); };

/* POS-5: gợi ý giá gói khi dòng (đơn vị chính, chưa sửa giá) đủ ít nhất một gói và giá gói rẻ hơn cách tính hiện tại.
   POS-5b: chữ ngắn "1 bó + 2 cây" + giá tương đương (tip) · đơn vị "Cân" (kg): đổi cả dòng sang kg ước tính (w), không tách "kg + m" */
export function packHint(l: LineIn, group: string) {
  if (l.override != null || l.as || l.pour || l.wm != null) return null;
  const p = byId(l.pid), us = unitsOf(p, l.vid), mu = p.units[0].n, a = calc({ ...l, pk: false }, group);
  if (unitOf(p, l.unit, l.vid).f !== 1) return null;
  const per = (v: number, f: number) => `${fmt(Math.round(v / f))}đ/${mu}`, le = ` · lẻ ${fmt(a.mainPrice)}đ/${mu}`;
  for (const x of us.filter((y) => y.w && y.f > 1 && a.qtyBase >= y.f)) {
    const q = Math.round((a.qtyBase / x.f) * 10) / 10, c = calc({ ...l, unit: x.n, qty: q, pk: false }, group);
    if (c.total < a.total) return { save: a.total - c.total, lab: `≈ ${String(q).replace('.', ',')} ${x.n}`, parts: `${String(q).replace('.', ',')} ${x.n}`, un: x.n, w: { n: x.n, q }, tip: `Giá ${x.n} ${fmt(c.unitPrice)}đ ≈ ${per(c.unitPrice, x.f)}${le}` };
  }
  const b = calc({ ...l, pk: true }, group);
  if (!/^Giá sỉ theo gói/.test(b.rule) || b.total >= a.total) return null;
  const parts = b.rule.split(' · ')[1], un = parts.split(' + ')[0].replace(/^[\d,]+ /, ''), big = us.find((x) => x.n === un)!, bp = unitFixed(p, big, group, l.vid) ?? 0;
  return { save: a.total - b.total, lab: parts, parts, un, w: null, tip: `Giá ${un} ${fmt(bp)}đ ≈ ${per(bp, big.f)}${le}` };
}

export function discOf(sub: number, d: Bill['discount']) {
  if (!d.val) return 0;
  return Math.min(sub, d.type === 'pct' ? Math.round((sub * Math.min(100, d.val)) / 100) : d.val);
}

export function totals(b: Bill) {
  const g = groupOf(b);
  const sub = b.lines.reduce((s, l) => s + calc(l, g).total, 0);
  const disc = discOf(sub, b.discount);
  const pts = b.usePoints ? Math.min(ptsOf(b).points * pointRule.valuePerPoint, sub - disc) : 0;
  const fee = b.delivery.on && b.delivery.feeBy === 'Khách' ? b.delivery.fee : 0;
  /* ORD-09: cọc trừ dần, tối đa bằng số tiền bill */
  const dep = Math.min(b.src?.dep ?? 0, Math.max(0, sub - disc - pts + fee));
  /* P22: bill đổi hàng trừ hàng khách trả; âm = cửa hàng hoàn khách */
  const ret = b.ret?.total ?? 0;
  return { sub, disc, pts, fee, dep, ret, grand: Math.max(0, sub - disc - pts + fee - dep) - ret };
}

/* mode: none | up | down | near ; step: 500 | 1000 ... */
/* Bớt lẻ (DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn): tự bớt số lẻ dưới mức cửa hàng (shop.bot, mặc định 1.000đ) cho MỌI hình thức trả.
   Máy chủ tính lại đúng như vậy (catalog/services.py bot_of) */
export const botOf = (x: number, bot = shop.bot ?? 1000) => (bot && x > 0 ? x - (x % bot) : x);
/* Bớt nhanh: số tròn thấp hơn CẦN THU (bước 5.000 / 10.000 / 50.000 / 100.000), bớt tối đa 10% hoặc 10.000đ (lấy mức lớn hơn), tối đa 2 nút */
export const botTargets = (need: number) => [...new Set([5000, 10000, 50000, 100000].map((s) => Math.floor(need / s) * s))]
  .filter((t) => t > 0 && t < need && need - t <= Math.max(10000, need * 0.1)).sort((a, b) => b - a).slice(0, 2);

/* Vốn/lãi cả hoá đơn. Lãi = tiền hàng sau giảm + phí giao thu khách − phí trả xe ngoài − vốn (nhân viên giao: cửa hàng giữ phí) */
/* HH-5b dòng công: dịch vụ lẻ (khoá '') + thành phần dịch vụ của combo bán kèm (khoá = mã hàng); q = số lần */
export const svcParts = (l: Pick<Line, 'pid' | 'qty'>) => {
  const p = byId(l.pid);
  return p.svc ? [{ k: '', p, q: l.qty }] : p.cb && !p.cb.pack ? p.cb.items.filter((k) => byId(k.pid).svc).map((k) => ({ k: k.pid, p: byId(k.pid), q: k.q * l.qty })) : [];
};
/* vốn công: đối tác = tiền trả (sửa hoặc mặc định) · nhân viên = 0 · để sau = mặc định (như máy chủ, sales/work.py) */
export const svcCost = (l: Pick<Line, 'pid' | 'qty' | 'who'>) =>
  svcParts(l).reduce((a, s) => { const w = l.who?.[s.k]; return a + (w?.w.startsWith('x:') ? w.pay ?? costOf(s.p, null) : w?.v != null ? w.v : w?.w.startsWith('u:') ? 0 : w?.pay ?? costOf(s.p, null)) * s.q; }, 0); /* DV-12: vốn gõ / gợi ý ở hộp Thêm công */
/* vốn cả dòng (hàng + công) */
export const lineCost = (l: Line, g: string) => (byId(l.pid).svc ? 0 : (costOf(byId(l.pid), l.vid) * calc(l, g).qtyBase) / (l.pour?.size ?? 1)) + svcCost(l);
/* HH-5b giao xe ngoài: trả xe (thiếu = phí thu khách); bản thật người giao 'x:…', bản giả theo danh sách mẫu */
export const xeOut = (d: Bill['delivery']) => d.driver.startsWith('x:') || drivers.find((x) => x.id === d.driver)?.kind === 'Xe ngoài';
export function billCost(b: Bill) {
  const g = groupOf(b), d = b.delivery;
  const cost = b.lines.reduce((s, l) => s + lineCost(l, g), 0);
  const feeIn = d.on && d.feeBy === 'Khách' ? d.fee : 0;
  const feeOut = d.on && xeOut(d) ? d.xfee ?? d.fee : 0;
  const t = totals(b), rev = t.sub - t.disc, prof = rev + feeIn - feeOut - cost;
  return { cost, prof, feeIn, feeOut, pct: rev + feeIn ? Math.round((prof * 100) / (rev + feeIn)) : 0 };
}

/* Hỗ trợ giá v2 (HG-3): khung giá của dòng khi thanh toán, lấy từ chính cách tính giá dòng. Dòng từ báo giá / đơn đặt: máy chủ tự ghi */
/* T5 · POS-10 duyệt theo mức: khoá dòng như máy chủ (core/auth.lv_key) · giá v còn trong mức đã duyệt thì không hỏi PIN lại */
export const lvKey = (l: { pid: string; vid: string | null; unit: string }) => `${l.pid}|${l.vid ?? ''}|${l.unit}`;
export const apvOk = (l: Pick<Line, 'approved' | 'apv'>, v: number) => l.approved && l.apv != null && v >= l.apv;
export function khLine(l: Line, g: string): Kh | undefined {
  if (l.di != null) return undefined;
  if (l.override != null) return { t: 'tay', lp: calc({ ...l, override: null }, g).unitPrice };
  const m = /Luật 2 · .*?≥ ([\d.]+)/.exec(calc(l, g).rule);
  return m ? { t: 'bac', min: parseFloat(m[1]) } : { t: 'nhom' };
}
/* PMM-05/06: số liệu hỗ trợ ra giá một dòng (theo đơn vị của dòng). Gợi ý giữ tỷ suất = vốn nay / (1 − tỷ suất lần bán trước),
   làm tròn lên bậc step, không dưới giá sàn; khách chưa mua thì dùng tỷ suất giá niêm yết */
const up = (x: number, step: number) => Math.ceil(x / step - 1e-9) * step;
export function support(c: Customer, l: Pick<Line, 'pid' | 'vid' | 'unit'>, group: string, step = 100) {
  const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f;
  const mem = c.type !== 'walk' ? c.pm?.[`${l.pid}|${l.vid ?? ''}|${l.unit}`] ?? [] : [];
  const list = calc({ pid: l.pid, vid: l.vid, unit: l.unit, qty: 1, override: null }, group).unitPrice, floor = floorOf(p, l.vid) * f;
  const cost = costOf(p, l.vid) * f, quote = quoteOf(p, l.vid) * f, last = lastOf(p, l.vid) * f, t = mem[0] ?? null;
  const cThen = t ? t.c ?? cost : null;
  const m = t ? (t.p - cThen!) / t.p : list ? (list - cost) / list : 0;
  const keep = (base: number) => (base && m < 1 ? Math.max(up(base / (1 - m), step), up(floor, step)) : null);
  return {
    mem, t, list, floor, cost, quote, last, cThen, m, sug: keep(cost), sugQ: quote > cost ? keep(quote) : null,
    sugD: t ? Math.max(up(cost + t.p - cThen!, step), up(floor, step)) : null,
    chg: t && cThen ? cost / cThen - 1 : 0, loss: !!t && t.p < cost,
  };
}
