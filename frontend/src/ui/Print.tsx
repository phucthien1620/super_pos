/* PRT-11..13: một bộ dựng in cho mọi phiếu, đủ 3 khổ K80 / A5 / A4 (wireframe duyệt: docs/wireframes/_shared/print.js).
   K80: mỗi món 2 dòng (cột main ở dòng 1; cột còn lại nối " · " ở dòng 2, cột tot canh phải). A5/A4: bảng đủ cột.
   Bước 8: bấm IN gửi lệnh in thật (lib/printq.tsx → máy chủ → Print Agent trên máy chính). */
import { useState, type ReactNode } from 'react';
import { shop, store } from '../data/mock';
import { MOCK } from '../lib/api';
import { devOf, sendPrint, sheetHtml } from '../lib/printq';
import { fmt } from '../lib/pricing';
import { nb, nbx } from '../lib/nb';
import { usePos } from '../pos/usePos';
import { Modal } from './Modal';
import './print.css';

export type Size = 'K80' | 'A5' | 'A4';
export type Opt = 'kmg' | 'kmq' | 'sub' | 'notes' | 'sign' | 'debt' | 'img' | 'store' | 'logo' | 'warl' | 'kids' | 'who' | 'al' | 'cut' | 'ph' | 'pv' | 'thu' | 'may';
export interface Col { k: string; t: string; main?: boolean; m?: boolean; tot?: boolean; check?: boolean; r?: boolean; p80?: string }
export type Cell = string | number | undefined;
export interface PrintDoc {
  type: string; title: string; no?: string; date?: string; def: Size; opts?: Opt[];
  parties?: [string, ReactNode, ('big' | 'ph' | 'hi' | 'cs')?][]; /* BKH-1: 'hi' dòng chào (cả dòng, không nhãn) · 'cs' dòng thu ngân / máy theo khối Thu ngân, Máy (dữ liệu ở cs) */ cs?: { u: string; q: string }; /* 'ph': KN-1 dòng SĐT khách (ẩn khi tắt "SĐT khách") */ cols?: Col[]; lines?: ({ gn?: string /* BHI-1 ghi chú BH dòng (in nghiêng) */; km?: string /* KM-1 dòng KM dưới hàng (luôn in) */; kg?: number; gl80?: string /* KM-1 dòng quà 0đ: giá trị quà + chữ khi tắt 'kmg' */; sub?: string; l80?: string; kids?: string; kt?: string /* DC-2 bảng con cột thẳng: dòng \n, cột \t (tên, SL ĐVT, đơn giá, thành tiền) */; who?: string; al?: string; cuts?: string; bar?: string /* GN-9 mã vạch nhỏ của dòng (svg) */ } & Record<string, Cell>)[]; /* cuts: IN-6 cách cắt, mỗi dòng một đoạn (lib/cut cutRows → cutTxt) */ /* al: HH-6 tên gọi khác của loại (chỉ phiếu gửi NCC, opts 'al') */ /* kids: HH-5a dòng con combo, mỗi dòng một hàng (\n) · who: HH-5b người làm */
  totals?: [string, number | string, ('big' | '')?][]; blocks?: { id?: Opt; title: string; kv: [string, number | string][] }[];
  notes?: string; signs?: string[]; foot?: string; kmq?: string; kmg?: number; kmgOn?: boolean; /* kmgOn: chọn lúc in (thiếu = theo Mẫu phiếu) */ /* KM-1 câu quà tặng (opts 'kmq') · tổng giá trị quà 0đ (opts 'kmg') */
  war?: string[]; warl?: boolean; /* POS đợt 24/10 · C12: dòng bảo hành trên bill; warl = chọn lúc in (bỏ trống = theo Mẫu in) */
  bar?: { svg: string; cap: string }; /* PSD-1 W3: mã vạch Code 128 số phiếu (phiếu soạn) dưới tiêu đề */
  qr?: { title: string; svg: string; cap: string[] }; /* Thanh toán · QR: khối mã VietQR (phiếu In QR, QR trả nợ trên bill) */
  raw?: (size: Size) => ReactNode; /* thân phiếu tự dựng (PRL-05 bảng giá chia theo hãng) */
}
export const SIZES: Size[] = ['K80', 'A5', 'A4'];
export const W: Record<Size, number> = { K80: 280, A5: 560, A4: 794 };
const H: Record<Size, number> = { K80: 0, A5: 794, A4: 1123 };
export const OPT: Record<Opt, string> = { kmg: 'Quà tặng 0đ: in giá trị quà (tắt = ghi "Quà tặng" 0đ, không tính vào Tạm tính)', kmq: 'Câu "được tặng quà trị giá …" (KM; tự tắt khi tắt in giá trị quà)', sub: 'Thông số / tên phụ dòng hàng', notes: 'Ghi chú', sign: 'Chỗ ký', debt: 'Nợ / điểm', img: 'Ảnh chính (A4)', store: 'Đầu phiếu cửa hàng', logo: 'Logo (trên tên cửa hàng)', warl: 'Dòng bảo hành trên bill (mặc định · đổi được lúc in)', kids: 'Dòng con combo (thành phần)', who: 'Tên người làm (dòng công)', al: 'Tên gọi khác của loại (VD Ø21 (DN15))' , cut: 'Cách cắt (hàng cắt lẻ)', ph: 'SĐT khách (dòng riêng dưới tên)', pv: 'Xem trước khi in (hộp Hoàn tất, Enter mới in)', thu: 'Thu ngân', may: 'Máy (tên máy / quầy)' };
export const DEF: Record<Opt, boolean> = { kmg: true, kmq: true, sub: true, notes: true, sign: true, debt: false, img: false, store: true, logo: true, warl: true, kids: true, who: false, al: true, cut: true, ph: true, pv: true, thu: true, may: true };
/* Mẫu in · cỡ chữ + logo (DUYỆT WIREFRAME Mẫu in · cỡ chữ + logo, "đồng ý LG-1…LG-4"): cỡ chữ theo khổ = phóng cả phiếu (zoom, bề ngang chia lại → giấy giữ khổ);
   logo trên tên cửa hàng (K80 lọc đen trắng như máy in nhiệt); khối "Logo" có ở mẫu có đầu phiếu cửa hàng */
export const FZS: [number, string][] = [[0.9, 'Nhỏ'], [1, 'Vừa'], [1.15, 'Lớn'], [1.3, 'Rất lớn']];
export const LW = { s: 30, m: 50, l: 80 } as const;
/* IN-C4: phông phiếu in (chọn ở Thông tin cửa hàng). '' = như cũ (K80 Courier New, A5/A4 Arial); chưa chọn = Lexend (người dùng chọn 2026-11-01).
   Lexend, Be Vietnam Pro đi kèm phần mềm (lib/printq.tsx gửi kèm phông trong lệnh in); Arial, Tahoma có sẵn trên Windows */
export const FONTS: [string, string][] = [['Lexend', 'Lexend (dễ đọc)'], ['Be Vietnam Pro', 'Be Vietnam Pro'], ['Arial', 'Arial'], ['Tahoma', 'Tahoma'], ['', 'Như cũ (K80 Courier New · A5/A4 Arial)']];
export const fontOf = (st?: typeof shop.store) => st?.font ?? 'Lexend';
/* IN-C3: nhiều số (ngăn , ; / hoặc " - ") */
export const phones = (t: string) => t.split(/\s*[,;/|]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
export const optsOf = (d: PrintDoc): Opt[] => (d.opts ?? []).flatMap((o) => (o === 'store' ? ['store', 'logo'] as Opt[] : [o]));
const v = (c: Col, l: Record<string, Cell>) => (c.m && typeof l[c.k] === 'number' ? fmt(l[c.k] as number) : l[c.k] ?? '');
/* IN-6: dòng cách cắt — mỗi đoạn một ô tick; dòng "(…)" là ghi chú không ô tick; "CHƯA CHỌN ĐOẠN…" đậm gạch chân */
const Cuts = ({ t }: { t: string }) => <>{t.split('\n').map((x, j) => <div key={j} className={`prt-cut${x.startsWith('(') ? ' nt' : ''}${x.startsWith('CHƯA CHỌN') ? ' bad' : ''}`} data-cut>{!x.startsWith('(') && '☐ '}{x}</div>)}</>;
const show = (x: Cell | ReactNode) => (typeof x === 'number' ? fmt(x) : x);

/* st: thông tin cửa hàng đang sửa (xem trước ở Mẫu in › Thông tin cửa hàng); mặc định = bản đã lưu */
export function Sheet({ d, size, opt = {}, st = shop.store }: { d: PrintDoc; size: Size; opt?: Partial<Record<Opt, boolean>>; st?: typeof shop.store }) {
  const on = (k: Opt) => opt[k] ?? DEF[k], k80 = size === 'K80', cols = d.cols ?? [], z = st?.fz?.[size] ?? 1;
  /* KM-1: tắt "Quà tặng 0đ: in giá trị quà" → dòng quà ghi 0 + "Quà tặng"; giá trị quà ra khỏi Tạm tính và dòng KM / tặng (còn phần giảm khác) */
  const gOff = !(d.kmgOn ?? on('kmg')) && !!d.kmg, lines = d.lines?.map((l) => (gOff && l.kg ? { ...l, price: 0, amt: 0, l80: l.gl80, km: k80 ? undefined : 'Quà tặng' } : l));
  const totals = gOff ? d.totals!.map((r) => (typeof r[1] === 'number' && (r[0] === 'Tạm tính' || r[0] === 'KM / tặng') ? [r[0], r[1] + (r[0] === 'Tạm tính' ? -d.kmg! : d.kmg!), r[2]] as typeof r : r)).filter((r) => !(r[0] === 'KM / tặng' && r[1] === 0)) : d.totals;
  const main = cols.find((c) => c.main), tot = cols.find((c) => c.tot), img = on('img') && size === 'A4' && d.opts?.includes('img');
  return (
    <div className={`prt prt-${size}`} style={{ width: W[size] / z, minHeight: H[size] / z || undefined, zoom: z === 1 ? undefined : z, fontFamily: fontOf(st) ? `'${fontOf(st)}', Arial, sans-serif` : undefined }} data-size={size} data-fz={z} data-font={fontOf(st)}>
      {on('store') && on('logo') && st?.logo && <div className="prt-lg" data-testid="prt-logo"><img alt="" src={st.logo} style={{ width: LW[st.logoW ?? 'm'] + '%', filter: k80 ? 'grayscale(1) contrast(1.8)' : undefined }} /></div>}
      {on('store') && (st?.name || MOCK) && <div className="prt-st"><b className="prt-nm" data-testid="prt-nm">{st?.name || store.name}</b>{/* IN-C3: địa chỉ một dòng, "ĐT:" một dòng */}
        {(st?.addr || !st?.name) && <div data-testid="prt-addr">{st?.addr || '123 Đường X, P.Y'}</div>}
        {(st?.phone || !st?.name) && <div data-testid="prt-tel">ĐT: {phones(st?.phone || '0900 000 000').map((x, i) => <span key={i}>{i > 0 && ' · '}<span className="nw">{x}</span></span>)}</div>}</div>} {/* bản thật chưa khai Thông tin cửa hàng: không in tên / địa chỉ mẫu */}
      <div className="prt-tt">{d.title}</div>
      {d.bar && <div className="prt-bar" data-testid="prt-bar" style={{ textAlign: 'center', margin: '2px 0 4px' }}>{d.bar.svg && <div style={{ height: 40, maxWidth: 240, margin: '0 auto' }} dangerouslySetInnerHTML={{ __html: d.bar.svg }} />}<div className="sb">{d.bar.cap}</div></div>}
      <div className="prt-no">{d.no && <>Số: <b>{nb(d.no)}</b> · </>}{d.date && nb(d.date)}</div>
      {!!d.parties?.length && <div className="prt-kv">{d.parties.filter(([, , c]) => c !== 'ph' || on('ph')).map(([k, x, c], i) => {
        if (c === 'hi') return <div key={'hi' + i}><span className="prt-hi" data-testid="prt-hi">{nbx(x)}</span></div>;
        if (c === 'cs') { /* BKH-1: Thu ngân · Máy bật / tắt (Mẫu in) */
          const t = on('thu') && d.cs?.u, m = on('may') && d.cs?.q, q = t ? d.cs!.q : d.cs!.q.replace(/^Máy\s+/i, '');
          return t || m ? <div key="cs"><span className="k">{t ? 'Thu ngân' : 'Máy'}</span><span data-testid="prt-cs">{t && m ? `${d.cs!.u} · ${q}` : t ? d.cs!.u : q}</span></div> : null;
        }
        return <div key={k}><span className="k">{k}</span><span className={c === 'big' ? 'prt-big' : undefined}>{nbx(x)}</span></div>; })}</div>}
      {d.raw?.(size)}
      {!!cols.length && (k80 ? (
        <div className="prt-l80">{lines?.map((l, i) => (
          <div key={i}>
            <div>{cols.some((c) => c.check) && '☐ '}{i + 1}. <b>{main && v(main, l)}{on('al') && l.al && ` (${l.al})`}</b>{on('sub') && l.sub && <span className="sb"> {l.sub}</span>}</div>
            {l.gn && <div className="sb" data-testid="prt-gn"><i>Ghi chú: {l.gn}</i></div>}
            {l.bar && <div className="prt-lbar" data-testid="prt-lbar" style={{ height: 24, maxWidth: 170 }} dangerouslySetInnerHTML={{ __html: l.bar }} />}
            {on('kids') && l.kids && l.kids.split('\n').map((x) => <div key={x} className="sb" style={{ paddingLeft: 10 }}>- {x}</div>)}
            {l.kt?.split('\n').map((y) => y.split('\t')).map((x, k) => <div key={k} className="sb" style={{ paddingLeft: 10 }}>- {x[1] ? `${x[0]} · ${x[1]} × ${x[2]} = ${x[3]}` : `${x[0]}: ${x[3]}`}</div>)}
            {on('who') && l.who && <div className="sb" style={{ paddingLeft: 10 }}>Làm: {l.who}</div>}
            <div className="r2"><span>{l.l80 ?? cols.filter((c) => !c.main && !c.tot && !c.check).map((c) => { const x = v(c, l); return x === '' ? '' : (c.p80 ? c.p80 + ' ' : '') + x; }).filter(Boolean).join(' · ')}</span>{tot && <b>{v(tot, l)}</b>}</div>
            {l.km && <div className="sb" style={{ paddingLeft: 10 }} data-testid="prt-km">* KM {l.km}</div>}{/* KM-1: dưới dòng giá */}
            {on('cut') && l.cuts && <Cuts t={l.cuts} />}{/* IN-6: dưới dòng SL, trước dòng hàng kế */}
          </div>
        ))}</div>
      ) : (
        <table className="prt-tb"><thead><tr><th>#</th>{img && <th>Ảnh</th>}{cols.map((c) => <th key={c.k} className={c.m || c.r ? 'nr' : ''}>{c.t}</th>)}</tr></thead>
          <tbody>{lines?.map((l, i) => (
            <tr key={i}><td>{i + 1}</td>{img && <td><div className="prt-im" /></td>}
              {cols.map((c) => <td key={c.k} className={c.m || c.r ? 'nr' : ''}>{c.check ? '☐' : c.main ? <><b>{v(c, l)}{on('al') && l.al && ` (${l.al})`}</b>{on('sub') && l.sub && <><br /><span className="sb">{l.sub}</span></>}{l.gn && <div className="sb" data-testid="prt-gn"><i>Ghi chú: {l.gn}</i></div>}{l.bar && <div className="prt-lbar" data-testid="prt-lbar" style={{ height: 24, maxWidth: 170 }} dangerouslySetInnerHTML={{ __html: l.bar }} />}{on('kids') && l.kids && l.kids.split('\n').map((x) => <div key={x} className="sb" style={{ paddingLeft: 10 }}>- {x}</div>)}{l.kt && <KT r={l.kt} />}{on('who') && l.who && <div className="sb" style={{ paddingLeft: 10 }}>Làm: {l.who}</div>}{on('cut') && l.cuts && <Cuts t={l.cuts} />}{l.km && <div className="sb" style={{ paddingLeft: 10 }} data-testid="prt-km">* KM {l.km}</div>}</> : v(c, l)}</td>)}</tr>
          ))}</tbody></table>
      ))}
      {!!totals?.length && <div className="prt-tot">{totals.map(([k, x, c]) => <div key={k} className={c ?? ''}><span>{k}</span><b>{show(x)}</b></div>)}</div>}
      {d.blocks?.filter((b) => !b.id || on(b.id)).map((b) => <div key={b.title} className="prt-blk"><b>{b.title}</b>{b.kv.map(([k, x]) => <div key={k}><span>{k}</span><b>{show(x)}</b></div>)}</div>)}
      {d.qr && <div className="prt-qr" data-testid="prt-qr" style={{ textAlign: 'center', margin: '6px 0' }}><b>{d.qr.title}</b><div dangerouslySetInnerHTML={{ __html: d.qr.svg }} />{d.qr.cap.map((x, i) => <div key={i} className={i ? 'sb' : ''}>{i ? x : <b>{x}</b>}</div>)}</div>}
      {!!d.war?.length && d.opts?.includes('warl') && <div className="prt-war" data-testid="prt-war">{(d.warl ?? on('warl')) ? d.war.map((x) => <div key={x}>{nb(x)}</div>) : 'Kèm phiếu bảo hành'}</div>}
      {on('kmq') && !gOff && d.kmq && <div className="prt-nt" data-testid="prt-kmq"><b>{d.kmq}</b></div>}{/* tắt in giá trị quà → câu "được tặng quà trị giá" tự tắt (người dùng 2026-11-30) */}
      {on('notes') && d.notes && <div className="prt-nt">{nb(d.notes)}</div>}
      {on('sign') && !!d.signs?.length && <div className={`prt-sg ${k80 ? 'k' : ''}`}>{d.signs.map((s) => <div key={s}>{s}<br /><span>(ký, ghi rõ họ tên)</span></div>)}</div>}
      {d.foot && <div className="prt-ft">{nb(d.foot)}</div>}
    </div>
  );
}

/* PRT-12/13: cấu hình mẫu in (khổ mặc định, khối hiển thị) lưu theo loại phiếu. ponytail: localStorage của máy này; chuyển về backend (Hệ thống › Mẫu in) khi có API */
type Cfg = Record<string, { def?: Size; show?: Partial<Record<Opt, boolean>> }>;
const KEY = 'spos.prt.v1';
export const loadCfg = (): Cfg => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export const saveCfg = (c: Cfg) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* bỏ qua: chế độ riêng tư */ } };

/* Hộp in dùng chung: khổ mặc định theo loại phiếu (★), đổi khổ không đóng hộp, số bản, bật/tắt khối */
export function PrintModal({ d, onClose, onPrint, onSent, extra }: { d: PrintDoc; onClose: () => void; onPrint: (msg: string) => void; onSent?: (size: string) => void; extra?: React.ReactNode }) {
  const pos = usePos(), c = loadCfg()[d.type] ?? {};
  const [size, setSize] = useState<Size>(c.def ?? d.def), [n, setN] = useState(1), [opt, setOpt] = useState(c.show ?? {});
  /* onSent (báo giá: In = đã gửi khách) chạy ngay khi bấm; lệnh in gửi sau, lỗi thì báo riêng */
  const go = () => {
    if (onSent) onSent(size);
    void sendPrint({ html: sheetHtml(d, size, opt), dev: devOf(size), title: `${d.type}${d.no ? ' ' + d.no : ''} · ${size}`, ref: d.no, copies: n }, pos.toast)
      .then((msg) => { if (!onSent) onPrint(msg); }, (e) => pos.toast('Chưa gửi được lệnh in: ' + (e instanceof Error ? e.message : String(e))));
  };
  return (
    <Modal size="lg" title={`In · ${d.type}${d.no ? ' · ' + d.no : ''}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" onClick={() => { go(); onClose(); }}>IN {size}{n > 1 ? ` × ${n}` : ''}</button></>}>
      <div className="flex flex-wrap items-center gap-1.5 mb-2" role="radiogroup" aria-label="Khổ giấy">
        {SIZES.map((s) => <button key={s} role="radio" aria-checked={size === s} className={`btn sm ${size === s ? 'pri' : ''}`} onClick={() => setSize(s)}>{s}{s === (c.def ?? d.def) ? ' ★' : ''}</button>)}
        <span className="text-[11.5px] text-muted">★ mặc định của loại phiếu</span>
        <label className="ml-auto text-[12px] flex items-center gap-1.5">Số bản<input type="number" min={1} max={5} className="fld !w-14 text-right" value={n} onChange={(e) => setN(Math.max(1, Math.min(5, +e.target.value || 1)))} /></label>
      </div>
      {!!d.opts?.length && <div className="flex flex-wrap gap-x-3 gap-y-1 mb-2 text-[12px] text-muted">{optsOf(d).map((o) => (
        <label key={o} className="flex items-center gap-1"><input type="checkbox" checked={opt[o] ?? DEF[o]} onChange={(e) => setOpt({ ...opt, [o]: e.target.checked })} />{OPT[o]}</label>
      ))}</div>}
      {extra}
      <div className="overflow-auto bg-surface-2 border border-line rounded-lg p-2"><Sheet d={d} size={size} opt={opt} /></div>
    </Modal>
  );
}

/* DC-2: món dưới chứng từ thành bảng con cột thẳng */
function KT({ r }: { r: string }) {
  return <table className="prt-kt"><thead><tr><td>Hàng</td><td className="nr">SL</td><td className="nr">Đơn giá</td><td className="nr">Thành tiền</td></tr></thead><tbody>{r.split('\n').map((y) => y.split('\t')).map((x, k) => <tr key={k}><td>{x[0]}</td><td className="nr">{x[1]}</td><td className="nr">{x[2]}</td><td className="nr">{x[3]}</td></tr>)}</tbody></table>;
}
