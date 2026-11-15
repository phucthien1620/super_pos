import { useState } from 'react';
import { nowOf } from '../lib/merge';
import { byId, products, store } from '../data/mock';
import { MOCK } from '../lib/api';
import { onSale } from '../lib/items';
import { calc, fmt, groupOf } from '../lib/pricing';
import { match } from '../lib/search';
import { qtyTxt } from '../lib/small';
import type { Line } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { carry, usePos } from './usePos';

/* POS-12 sao chép giỏ · POS-13 giỏ mẫu · Q2 lập báo giá từ giỏ mẫu (DUYỆT WIREFRAME POS · gọn giao diện).
   Giỏ mẫu chỉ lưu hàng / loại / đơn vị / SL (cả lượng nhỏ), KHÔNG lưu giá: dùng lúc nào tính giá lúc đó; không đụng tồn kho.
   ponytail: giỏ mẫu lưu ở máy này (localStorage); "Dùng chung cửa hàng" lên máy chủ cùng T1 (bước 7) */
type TL = Pick<Line, 'pid' | 'vid' | 'unit' | 'qty' | 'as' | 'pour'>;
interface Tpl { id: string; name: string; note: string; scope: 'chung' | 'khach' | 'rieng'; cust?: string; by: string; used: number; lines: TL[] }
const TK = 'spos.tpl.v1';
const l0 = (pid: string, vid: string | null, unit: string, qty: number, as?: string): TL => ({ pid, vid, unit, qty, as: as ?? null });
const TPL0: Tpl[] = [
  { id: 't1', name: 'Bộ ống nước nhà tắm', note: 'ống Ø21 + co, van, keo, băng keo', scope: 'chung', by: 'Chủ', used: 12, lines: [l0('ong', '21-1.6', 'cây', 4), l0('co', null, 'cái', 6), l0('van', null, 'cái', 2), l0('keo', null, 'lon', 1), l0('bang', null, 'cuộn', 2)] },
  { id: 't2', name: 'Sơn lại 1 phòng 20 m²', note: 'sơn chống thấm + xăng pha + bóng PU', scope: 'chung', by: 'Người nhà', used: 5, lines: [l0('son', null, 'thùng', 1), l0('xang', null, 'lít', 0.5, '½ lít'), l0('pu', null, 'kg', 0.3, '300 g')] },
  { id: 't3', name: 'Đồ điện công trình (Anh Tùng)', note: 'mỗi lần nhận phòng mới', scope: 'khach', cust: 'c1', by: 'Lan', used: 3, lines: [l0('den', null, 'cái', 10), l0('oc', null, 'con', 50)] },
];
const load = (): Tpl[] => { try { const x = localStorage.getItem(TK); if (x) return JSON.parse(x); } catch { /* riêng tư */ } return MOCK ? structuredClone(TPL0) : []; };
const keep = (t: Tpl[]) => { try { localStorage.setItem(TK, JSON.stringify(t)); } catch { /* riêng tư */ } };
const lineOf = (l: Line): TL => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, as: l.as ?? null, ...(l.pour ? { pour: l.pour } : {}) });
const qtyLbl = (l: TL) => l.as || String(l.qty).replace('.', ',') + ' ' + l.unit;
/* chữ báo khách (dán Zalo): tên · lượng · thành tiền · tạm tính · ngày giá */
const asText = (rows: { l: TL; total: number }[], head: string) =>
  [head, ...rows.map((x) => `- ${fullName(x.l)}: ${qtyLbl(x.l)} = ${fmt(x.total)}đ`), `Tạm tính: ${fmt(rows.reduce((s, x) => s + x.total, 0))}đ (giá ngày ${new Date().toLocaleDateString('vi-VN')}, có thể thay đổi)`].join('\n');
const copy = (t: string, toast: (s: string) => void) => navigator.clipboard?.writeText(t).then(() => toast('Đã sao chép: dán vào Zalo / tin nhắn'), () => toast('Trình duyệt chặn sao chép: chọn chữ rồi Ctrl+C'));

/* POS-12: nhân bản sang bill mới (giá tính lại; giá sửa tay / đã duyệt PIN không mang theo; mặc định không giữ khách) · sao chép dạng chữ */
export function CopyModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [kc, setKc] = useState(false);
  const txt = asText(b.lines.map((l) => ({ l, total: calc(l, g).total })), `${b.cust.type === 'walk' ? 'Báo giá tạm' : 'Gửi ' + b.cust.name}:`);
  const hasOv = b.lines.some((l) => l.override != null), hasCut = b.lines.some((l) => pos.isCut(l.pid));
  return (
    <Modal size="sm" title={`Sao chép giỏ B${b.no} · ${b.lines.length} dòng`} onClose={onClose}
      footer={<><button className="btn" onClick={() => copy(txt, pos.toast)}>Sao chép chữ</button>
        <button className="btn pri xl" data-testid="cp-dup" onClick={() => { const n = pos.copyBill(kc); onClose(); pos.toast(`Đã nhân bản sang B${n.no}${kc ? ' (giữ khách)' : ''} · giá tính lại theo hiện tại`); }}>NHÂN BẢN SANG BILL MỚI</button></>}>
      <label className="flex items-center gap-2 min-h-10"><input type="checkbox" checked={kc} onChange={(e) => setKc(e.target.checked)} data-testid="cp-keep" />Giữ khách {b.cust.type === 'walk' ? 'lẻ' : b.cust.name}</label>
      <p className="text-[12px] text-muted mt-1">Bill mới cùng hàng / loại / đơn vị / số lượng, <b>giá tính lại theo hiện tại</b>{hasOv && ' (giá sửa tay, giá đã duyệt PIN không mang theo)'}{hasCut && '; hàng cắt lẻ chọn lại đoạn'}. Mặc định không giữ khách để tránh lẫn bill.</p>
      <label className="lbl mt-2" htmlFor="cp-txt">Dạng chữ (dán Zalo)</label>
      <textarea id="cp-txt" readOnly className="fld !h-44 num text-[12.5px]" value={txt} onFocus={(e) => e.target.select()} />
    </Modal>
  );
}

/* POS-13 lưu giỏ mẫu từ giỏ đang mở */
export function TplSaveModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill;
  const [name, setName] = useState(''), [note, setNote] = useState('');
  const [scope, setScope] = useState<Tpl['scope']>(pos.canCost ? 'chung' : b.cust.type !== 'walk' ? 'khach' : 'rieng');
  const save = () => {
    if (!name.trim()) { pos.toast('Gõ tên giỏ mẫu'); document.getElementById('ts-name')?.focus(); return; }
    const all = load(); all.push({ id: 't' + Date.now(), name: name.trim(), note: note.trim(), scope, ...(scope === 'khach' ? { cust: b.cust.id } : {}), by: store.user, used: 0, lines: b.lines.map(lineOf) }); keep(all);
    onClose(); pos.toast(`Đã lưu giỏ mẫu "${name.trim()}" (${b.lines.length} dòng) · mở bằng Giỏ mẫu (Alt+K)`);
  };
  const sc: [Tpl['scope'], string, boolean][] = [['chung', 'Dùng chung cửa hàng', pos.canCost], ['khach', 'Riêng khách ' + b.cust.name.split(' – ')[0], b.cust.type !== 'walk'], ['rieng', 'Riêng tôi', true]];
  return (
    <Modal size="sm" title={`Lưu giỏ mẫu · ${b.lines.length} dòng`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="ts-ok" onClick={save}>LƯU GIỎ MẪU</button></>}>
      <label className="lbl" htmlFor="ts-name">Tên giỏ mẫu *</label>
      <input id="ts-name" autoFocus className="fld" placeholder="VD: Bộ ống nước nhà tắm" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <label className="lbl mt-2" htmlFor="ts-note">Ghi chú</label>
      <input id="ts-note" className="fld" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-col mt-2" role="radiogroup" aria-label="Phạm vi">
        {sc.filter((x) => x[2]).map(([k, t]) => <label key={k} className="flex items-center gap-2 min-h-10"><input type="radio" name="ts-sc" checked={scope === k} onChange={() => setScope(k)} />{t}</label>)}
      </div>
      <p className="text-[11.5px] text-muted mb-0">Chỉ lưu hàng, loại, đơn vị, số lượng (cả lượng nhỏ); <b>không lưu giá</b>. Mẫu dùng chung chỉ Chủ / Người nhà sửa. Lưu ở máy này (dùng chung nhiều máy sau bước 7).</p>
    </Modal>
  );
}

/* POS-13 dùng giỏ mẫu: tìm mẫu (mẫu riêng của khách đang chọn lên đầu, rồi theo số lần dùng); xem trước tích / bỏ dòng, sửa SL, nhân n lần,
   báo ngừng bán, tạm tính theo nhóm giá khách, chữ báo khách; Thêm vào giỏ (Ctrl+Enter) · Thay giỏ (hỏi trước) · Q2 Lập báo giá từ mẫu */
export function TplModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [all, setAll] = useState(load), [q, setQ] = useState(''), [sel, setSel] = useState<string | null>(null);
  const [mult, setMult] = useState(1), [off, setOff] = useState<Record<number, boolean>>({}), [qty, setQty] = useState<Record<number, number>>({});
  const put = (x: Tpl[]) => { setAll(x); keep(x); };
  const vis = all.filter((t) => t.scope === 'chung' || (t.scope === 'khach' ? t.cust === b.cust.id || pos.canCost : t.by === store.user))
    .filter((t) => match(q, t.name + ' ' + t.note + ' ' + t.lines.map((l) => byId(l.pid).name).join(' ')))
    .sort((x, y) => +(y.cust === b.cust.id) - +(x.cust === b.cust.id) || y.used - x.used);
  const t = vis.find((x) => x.id === sel) ?? vis[0];
  const can = (x: Tpl) => (x.scope === 'chung' ? pos.canCost : pos.canCost || x.by === store.user);
  const ok = (l: TL) => { const p = products.find((x) => x.id === l.pid); return !!p && onSale(p); };
  const rows = (t?.lines ?? []).map((l0, i) => {
    const n = nowOf(l0.pid, l0.vid), l: TL = n ? { ...l0, pid: n.p.id, vid: n.k || null } : l0; /* Gộp hàng: giỏ mẫu lưu ở máy có hàng đã gộp → hàng / loại đích */
    const q1 = (qty[i] ?? l.qty) * mult, as = l.as && mult === 1 && qty[i] == null ? l.as : l.as ? qtyTxt(l.pour ? 'lít' : byId(l.pid).units[0].n, q1) : null;
    const x: TL = { ...l, qty: q1, as }, good = ok(l);
    return { i, l: x, on: good && !off[i], good, total: good ? calc({ ...x, override: null }, g).total : 0 };
  });
  const sum = rows.filter((r) => r.on).reduce((s, r) => s + r.total, 0);
  const lines = () => rows.filter((r) => r.on).map((r) => carry(r.l));
  const use = (how: 'add' | 'replace' | 'new') => {
    if (!t) return;
    const ls = lines(); if (!ls.length) { pos.toast('Chưa tích dòng nào'); return; }
    if (how === 'replace' && b.lines.length && !confirm(`Thay ${b.lines.length} dòng đang có trong giỏ bằng giỏ mẫu?`)) return;
    put(all.map((x) => (x.id === t.id ? { ...x, used: x.used + 1 } : x)));
    const nb = pos.putLines(ls, how); onClose();
    if (how === 'new' && nb) { pos.toQuote(nb); return; }
    pos.toast(`${how === 'replace' ? 'Đã thay giỏ bằng' : 'Đã thêm'} ${ls.length} dòng từ "${t.name}" · giá tính theo hiện tại`);
  };
  const scopeTxt = (x: Tpl) => (x.scope === 'chung' ? 'Dùng chung' : x.scope === 'khach' ? 'Riêng khách' : 'Riêng ' + x.by);
  return (
    <Modal size="lg" title={`Giỏ mẫu · giá theo nhóm ${g} (${b.cust.name})`} onClose={onClose}
      footer={<>
        <button className="btn" data-testid="t-quote" disabled={!t} onClick={() => use('new')} title="Bill mới cùng khách từ mẫu này rồi mở hộp lập báo giá">Lập báo giá từ mẫu</button>
        <button className="btn" disabled={!t} onClick={() => use('replace')}>Thay giỏ</button>
        <button className="btn pri xl" data-testid="t-add" disabled={!t} onClick={() => use('add')}>THÊM VÀO GIỎ</button>
      </>}>
      <div className="grid gap-3 md:grid-cols-[260px_minmax(0,1fr)] h-full min-h-0">
        <div className="flex flex-col gap-1.5 min-h-0">
          <input autoFocus className="fld" aria-label="Tìm giỏ mẫu" placeholder="Tìm tên mẫu / tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-col overflow-auto min-h-0 max-md:max-h-[26dvh]" data-testid="t-list">
            {vis.map((x) => (
              <button key={x.id} onClick={() => { setSel(x.id); setMult(1); setOff({}); setQty({}); }} className={`text-left p-2 border-b border-line cursor-pointer ${x === t ? 'bg-primary/12' : 'hover:bg-surface-2'}`}>
                <b>{x.name}</b><br /><span className="text-[11.5px] text-muted">{scopeTxt(x)} · {x.lines.length} dòng · dùng {x.used} lần</span>
              </button>
            ))}
            {!vis.length && <p className="text-muted text-center py-6 m-0">Chưa có giỏ mẫu. Lưu từ giỏ: ⋯ Thêm › Lưu giỏ mẫu</p>}
          </div>
        </div>
        {t ? (
          <div className="min-w-0 flex flex-col gap-2" data-testid="t-prev">
            <div className="flex flex-wrap items-center gap-2"><div className="flex-1 min-w-0"><b className="text-[15px]">{t.name}</b><div className="text-[11.5px] text-muted">{t.note}</div></div>
              <label className="flex items-center gap-1 text-[12.5px]">Nhân <NumInput className="fld !h-8 !w-14 text-right num" aria-label="Nhân số lần" value={mult} onCommit={(v) => setMult(v && v > 0 ? v : 1)} /> lần</label></div>
            <table className="w-full text-[12.5px] num"><tbody>{rows.map((r) => (
              <tr key={r.i} className={`border-t border-line ${r.on ? '' : 'text-muted'}`}>
                <td className="w-6"><input type="checkbox" aria-label={'Lấy ' + fullName(r.l)} disabled={!r.good} checked={r.on} onChange={() => setOff({ ...off, [r.i]: !off[r.i] })} /></td>
                <td>{fullName(r.l)}{!r.good && <span className="tag bad ml-1">ngừng bán / không còn</span>}</td>
                <td className="w-20">{r.l.as ? r.l.as : <NumInput className="fld !h-7 !w-16 text-right num" aria-label={'SL ' + fullName(r.l)} value={qty[r.i] ?? t.lines[r.i].qty} onCommit={(v) => setQty({ ...qty, [r.i]: v ?? 0 })} />}</td>
                <td className="w-12 text-muted">{r.l.as ? '' : r.l.unit}</td><td className="text-right w-24">{r.good ? fmt(r.total) : '—'}</td></tr>
            ))}</tbody></table>
            <div className="flex items-baseline justify-between"><span className="text-[11.5px] text-muted">Tạm tính theo giá hiện tại · nhóm {g}</span><b className="text-[17px] num" data-testid="t-sum">{fmt(sum)}đ</b></div>
            <div className="flex flex-wrap gap-1.5">
              <button className="btn sm" onClick={() => copy(asText(rows.filter((r) => r.on), `${t.name} (${b.cust.type === 'walk' ? 'báo giá tạm' : b.cust.name}):`), pos.toast)}>Chữ báo khách (Zalo)</button>
              {can(t) && <>
                <button className="btn sm ghost" onClick={() => { const n = prompt('Tên mới', t.name)?.trim(); if (n) put(all.map((x) => (x.id === t.id ? { ...x, name: n } : x))); }}>Đổi tên</button>
                <button className="btn sm ghost" disabled={!b.lines.length} onClick={() => { put(all.map((x) => (x.id === t.id ? { ...x, lines: b.lines.map(lineOf) } : x))); pos.toast(`Đã cập nhật "${t.name}" từ giỏ đang mở (${b.lines.length} dòng)`); }}>Cập nhật từ giỏ</button>
                <button className="btn sm ghost" onClick={() => { const old = all; put(all.filter((x) => x.id !== t.id)); setSel(null); pos.toast(`Đã xoá giỏ mẫu "${t.name}"`, { label: 'Hoàn tác', ms: 10000, fn: () => { setAll(old); keep(old); } }); }}>Xoá</button>
              </>}
            </div>
          </div>
        ) : <p className="text-muted">Chọn một giỏ mẫu bên trái</p>}
      </div>
    </Modal>
  );
}
