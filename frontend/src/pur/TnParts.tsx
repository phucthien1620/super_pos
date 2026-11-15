/* MH-2 Trả NCC theo bước (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C2"; wireframe nhap-hang.html › Phiếu nhập › Trả NCC):
   Đang gom → Đã đóng gói (giữ hàng, POS không bán) → Đã giao NCC (trừ kho, chờ NCC xác nhận) → Hoàn tất (NCC nhận bao nhiêu; phần không nhận về kho / xuất huỷ;
   trừ nợ / hoàn tiền / đổi hàng) · Huỷ khi chưa giao. Nhân viên: gom + đóng gói, không thấy giá. Máy chủ kiểm quyền, tồn, giá. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { products, store } from '../data/mock';
import { dm } from '../lib/docs';
import { bought, nameOf, supName, tnSt, type Tn, type TnItem, type TnSt } from '../lib/pur';
import { buOf, fmt, unitsOf } from '../lib/pricing';
import { match } from '../lib/search';
import { fullName } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { api, ApiErr, MOCK } from '../lib/api';

const msg = (x: unknown) => (x instanceof ApiErr || x instanceof Error ? x.message : String(x));
export const TNS: [TnSt, string][] = [['gom', 'Đang gom'], ['goi', 'Đã đóng gói'], ['giao', 'Đã giao NCC'], ['xong', 'Hoàn tất'], ['huy', 'Đã huỷ']];
export const tnName = (st: TnSt) => TNS.find((x) => x[0] === st)![1];
export const tnAge = (t: Tn) => -(t.stOff ?? t.off);
export const tnOpen = (t: Tn) => !['xong', 'huy'].includes(tnSt(t));
/* MH-6 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C6"): gửi nhà xe → Đã gửi xe → NCC đã lấy ở nhà xe → Hoàn tất; nhắc sau 2 ngày khi đóng gói / gửi xe mà NCC chưa lấy */
const xeWait = (t: Tn) => tnSt(t) === 'giao' && t.ship?.how === 'xe' && !t.ship.lay;
const due = (t: Tn) => (tnSt(t) === 'goi' || xeWait(t) ? 2 : 7);
const lbl = (t: Tn) => { const st = tnSt(t); return st === 'giao' && t.ship?.how === 'xe' ? (t.ship.lay ? 'NCC đã lấy ở nhà xe' : 'Đã gửi xe') : st === 'xong' ? 'Hoàn tất' : tnName(st); };
const late = (t: Tn) => { const n = tnAge(t); return !tnOpen(t) || n <= due(t) ? '' : tnSt(t) === 'goi' ? `đóng gói ${n} ngày, chưa giao NCC` : xeWait(t) ? `gửi xe ${n} ngày, NCC chưa lấy` : `dừng ${n} ngày`; };

export function TnChip({ t }: { t: Tn }) {
  const st = tnSt(t), l = late(t);
  return <span className="inline-flex flex-wrap gap-1 justify-end"><span className={`tag whitespace-nowrap ${st === 'huy' ? 'bad' : st === 'xong' ? 'ok' : 'warn'}`} data-testid="tn-st">{lbl(t)}</span>
    {l && <span className="tag bad whitespace-nowrap" data-testid="tn-late">{l}</span>}</span>;
}

/* chi tiết: dãy bước + bảng hàng + một nút chính mỗi bước */
export function TnDetail({ t, onEdit, onPrint, onStep }: { t: Tn; onEdit: () => void; onPrint: () => void; onStep: (st: TnSt) => void /* lọc theo bước đi theo phiếu */ }) {
  const pos = usePos(), mgr = pos.role !== 'nv', st = tnSt(t), S = pos.pur;
  const [dlg, setDlg] = useState<'' | 'giao' | 'xong'>(''), [busy, setBusy] = useState(false);
  const xe = t.ship?.how === 'xe', sh = t.ship ?? {};
  const steps: [string, string][] = xe ? [['gom', 'Đang gom'], ['goi', 'Đã đóng gói'], ['giao', 'Đã gửi xe'], ['lay', 'NCC đã lấy ở nhà xe'], ['xong', 'Hoàn tất']] : TNS.slice(0, 4);
  const cur = steps.findIndex((x) => x[0] === (xe && st === 'giao' && sh.lay ? 'lay' : st));
  const go = async (to: TnSt | 'lay', done: string) => {
    if (busy) return; setBusy(true);
    try { await pos.purTn(t.no, { do: to }); onStep(to === 'lay' ? 'giao' : to); pos.toast(`${t.no}: ${done}`); } catch (x) { pos.toast('Chưa lưu được: ' + msg(x)); }
    setBusy(false);
  };
  const ls = st === 'gom' || st === 'goi' ? (t.items ?? []).map((x) => ({ ...x, price: 0 } as Tn['lines'][number])) : t.lines;
  const money = mgr && !(st === 'gom' || st === 'goi');
  return <div className="flex flex-col gap-2" data-testid="tn-detail">
    <div className="flex flex-wrap items-center gap-2"><b className="text-[18px]">{t.no}</b><TnChip t={t} /></div>
    <ol className="flex flex-wrap items-center gap-1 text-[12px] m-0 p-0 list-none" aria-label="Các bước" data-testid="tn-steps">
      {steps.map(([k, n], i) => <li key={k} aria-current={i === cur ? 'step' : undefined} className={`whitespace-nowrap ${i === cur ? 'font-bold underline' : i < cur ? '' : 'text-muted'}`}>{i < cur ? '✓ ' : `${i + 1} `}{n}{i < steps.length - 1 && <span className="text-muted no-underline font-normal"> →</span>}</li>)}
      {st === 'huy' && <li className="font-bold">· Đã huỷ</li>}
    </ol>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px]">
      <span className="text-muted">NCC</span><span>{supName(S, t)}</span><span className="text-muted">Lý do</span><span>{t.why}</span>
      {t.from && <><span className="text-muted">Theo phiếu nhập</span><span>{t.from}</span></>}
      <span className="text-muted">Lập</span><span>{dm(t.off)}{tnOpen(t) && ` · ở bước này ${tnAge(t) ? tnAge(t) + ' ngày' : 'từ hôm nay'}`}</span>
      {sh.how && <><span className="text-muted">Cách giao</span><span data-testid="tn-ship">{xe ? <>Gửi nhà xe <b>{sh.xeName}</b>{sh.xePhone && <> · <span className="whitespace-nowrap">{sh.xePhone}</span></>}{sh.ben && ` · ${sh.ben}`}{sh.bn && <> · biên nhận <span className="whitespace-nowrap">{sh.bn}</span></>}
        {!!sh.cuoc && <> · cước <span className="num whitespace-nowrap">{fmt(sh.cuoc)}đ</span> ({sh.cuocBy === 'ncc' ? 'NCC trả khi nhận' : 'cửa hàng trả, đã lập phiếu chi'})</>}</> : sh.how === 'mang' ? 'Nhân viên mang tới NCC' : 'NCC tới lấy tại cửa hàng'}</span></>}
      {t.gBy && <><span className="text-muted">{xe ? 'Người gửi xe' : 'Người giao NCC'}</span><span>{t.gBy}</span></>}
    </div>
    {xeWait(t) && <div className="flex flex-wrap gap-1.5" data-testid="tn-call">{sh.xePhone && <a className="btn sm" href={'tel:' + sh.xePhone.replace(/\s/g, '')}><Phone />Gọi nhà xe <span className="num whitespace-nowrap">{sh.xePhone}</span></a>}
      {S.sup.find((x) => x.id === t.sid)?.phone && <a className="btn sm" href={'tel:' + S.sup.find((x) => x.id === t.sid)!.phone.replace(/\s/g, '')}><Phone />Gọi NCC <span className="num whitespace-nowrap">{S.sup.find((x) => x.id === t.sid)!.phone}</span></a>}</div>}
    <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line text-left text-muted"><th className="font-medium">Hàng</th><th className="font-medium text-right">SL trả</th>
      {st === 'xong' && <th className="font-medium text-right">NCC nhận</th>}{money && <><th className="font-medium text-right">Giá nhập thực</th><th className="font-medium text-right">Thành tiền</th></>}</tr></thead>
      <tbody>{ls.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{nameOf(l)}{l.src && <span className="text-[11px] text-muted"> · {l.src}</span>}</td><td className="text-right num">{l.qty} {l.unit}</td>
        {st === 'xong' && <td className="text-right num">{l.acc ?? l.qty}</td>}{money && <><td className="text-right num">{fmt(l.price)}</td><td className="text-right num">{fmt(l.price * (st === 'xong' ? l.acc ?? l.qty : l.qty))}</td></>}</tr>)}</tbody></table>
    {mgr && <p className="m-0 text-[12.5px]" data-testid="tn-val">Giá trị: <b className="num">{fmt(t.val ?? 0)}đ</b> · {st === 'gom' || st === 'goi' ? 'tạm tính, chưa trừ kho, chưa đụng nợ' : st === 'giao' ? <b>đã trừ kho · chờ NCC xác nhận, chưa trừ nợ</b>
      : st === 'huy' ? 'không ảnh hưởng kho, nợ' : t.how === 'debt' ? 'đã trừ vào nợ NCC' : t.how === 'cash' ? 'NCC đã hoàn tiền (phiếu thu)' : 'đổi hàng mới / không tính tiền'}
      {st === 'xong' && t.rej && t.lines.some((l) => (l.acc ?? l.qty) < l.qty) && ` · phần NCC không nhận: ${t.rej === 'kho' ? 'đã cộng lại kho' : 'xuất huỷ'}`}</p>}
    {st === 'goi' && <div className="alert warn" data-testid="tn-hold"><span>Hàng đang <b>giữ chờ trả NCC</b>: POS trừ ra khỏi tồn bán được.</span></div>}
    <div className="flex flex-wrap gap-1.5">
      {st === 'gom' && <><button className="btn pri xl" data-testid="tn-next" disabled={busy} onClick={() => void go('goi', 'đã đóng gói · hàng giữ lại, POS không bán')}>ĐÃ ĐÓNG GÓI</button>
        <button className="btn" data-testid="tn-edit" onClick={onEdit}>Thêm / sửa hàng</button></>}
      {st === 'goi' && <>{mgr ? <button className="btn pri xl" data-testid="tn-next" onClick={() => setDlg('giao')}>ĐÃ GIAO NCC</button> : <span className="text-[12px] text-muted self-center">Chờ Chủ / Người nhà bấm Đã giao NCC.</span>}
        <button className="btn" data-testid="tn-reopen" disabled={busy} onClick={() => void go('gom', 'mở lại để gom thêm · hết giữ hàng')}>Mở lại để gom</button></>}
      {st === 'giao' && mgr && (xeWait(t) ? <button className="btn pri xl" data-testid="tn-next" disabled={busy} onClick={() => void go('lay', 'NCC đã lấy hàng ở nhà xe · chờ NCC xác nhận số nhận để hoàn tất')}>NCC ĐÃ LẤY Ở NHÀ XE</button>
        : <button className="btn pri xl" data-testid="tn-next" onClick={() => setDlg('xong')}>NCC XÁC NHẬN → HOÀN TẤT</button>)}
      <button className="btn" onClick={onPrint}>In phiếu trả</button>
      {(st === 'gom' || st === 'goi') && <button className="btn ghost" data-testid="tn-huy" disabled={busy} onClick={() => void go('huy', 'đã huỷ · không ảnh hưởng kho, nợ')}>Huỷ phiếu trả</button>}
    </div>
    {dlg === 'giao' && <GiaoModal t={t} onClose={() => setDlg('')} onDone={() => onStep('giao')} />}
    {dlg === 'xong' && <XongModal t={t} onClose={() => setDlg('')} onDone={() => onStep('xong')} />}
  </div>;
}

/* MH-6 cách giao: NCC tới lấy · nhân viên mang tới · gửi nhà xe (danh sách dùng chung Giao nhận, thêm mới tại chỗ; biên nhận; cước + ai trả: cửa hàng → phiếu chi) */
type XeRow = { id: string; name: string; phone?: string; kind: string; ben?: string; tuyen?: string };
const useXes = () => useQuery({ queryKey: ['xes'], queryFn: async () => (await api.get<{ drivers: XeRow[] }>('sales/ships?days=1')).drivers.filter((d) => d.kind !== 'nv'), enabled: !MOCK });
/* MH-6 / MH-7: ô chọn nhà xe dùng chung (Trả NCC gửi xe · NCC gửi hàng cho cửa hàng qua xe); "+ Nhà xe mới" lưu khi xác nhận. pre = tiền tố id ô */
export function useXeSel(pre: string, v0 = '') {
  const qc = useQueryClient(), xs = useXes().data ?? [], nxs = [...xs.filter((x) => x.kind === 'nx'), ...xs.filter((x) => x.kind !== 'nx')];
  const [xe, setXe] = useState(v0), [nx, setNx] = useState<{ name: string; phone: string; ben: string } | null>(null);
  const xid = xe || nxs[0]?.id || '';
  const pick = async () => {
    if (nx) {
      if (!nx.name.trim()) { document.getElementById(pre + 'nx')?.focus(); throw new Error('Nhập tên nhà xe mới'); }
      const id = (await api.post<{ id: string }>('sales/drivers', { ...nx, kind: 'nx' })).id; void qc.invalidateQueries({ queryKey: ['xes'] }); setNx(null); setXe(id); return id;
    }
    if (!xid) throw new Error('Chọn nhà xe');
    return xid;
  };
  const el = <div className="min-w-0"><label className="lbl" htmlFor={pre + 'xe'}>Nhà xe <span className="text-muted">(dùng chung với Giao nhận)</span></label>
    <select id={pre + 'xe'} className="fld" value={nx ? 'new' : xid} onChange={(e) => { if (e.target.value === 'new') setNx({ name: '', phone: '', ben: '' }); else { setNx(null); setXe(e.target.value); } }}>
      {nxs.map((x) => <option key={x.id} value={x.id}>{x.name}{x.phone ? ' · ' + x.phone : ''}{x.tuyen ? ' · ' + x.tuyen : ''}</option>)}<option value="new">+ Nhà xe mới…</option></select>
    {nx && <div className="grid gap-1.5 mt-1.5" data-testid={pre + 'new'}>{(['name', 'phone', 'ben'] as const).map((f, i) => <input key={f} id={pre + ['nx', 'np', 'nb'][i]} className="fld" autoFocus={!i} placeholder={['Tên nhà xe *', 'SĐT', 'Bến / địa chỉ gửi'][i]} aria-label={['Tên nhà xe', 'SĐT nhà xe', 'Bến'][i]} value={nx[f]} onChange={(e) => setNx({ ...nx, [f]: e.target.value })} />)}</div>}</div>;
  return { el, pick };
}

function GiaoModal({ t, onClose, onDone }: { t: Tn; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), xs = useXeSel('tg-');
  const [how, setHow] = useState<'lay' | 'mang' | 'xe'>('lay'), [by, setBy] = useState(store.user), [bn, setBn] = useState(''), [cuoc, setCuoc] = useState<number | null>(null), [cb, setCb] = useState<'ch' | 'ncc'>('ch');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => {
    if (busy) return; setBusy(true); setErr('');
    try {
      const id = how === 'xe' ? await xs.pick() : '';
      const x = await pos.purTn(t.no, { do: 'giao', by: by.trim() || undefined, ship: { how, ...(how === 'xe' ? { xe: id, bn: bn.trim(), cuoc: cuoc ?? 0, cuocBy: cb } : {}) } });
      pos.toast(`${x.no}: ${how === 'xe' ? `đã gửi xe ${x.ship?.xeName ?? ''}${cuoc && cb === 'ch' ? ` · phiếu chi cước ${fmt(cuoc)}đ` : ''}` : 'đã giao NCC'} · đã trừ kho · chờ NCC xác nhận ${fmt(x.val)}đ`); onClose(); onDone();
    } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  const seg = <K extends string>(v: K, set: (k: K) => void, os: readonly (readonly [K, string])[], label: string, pre: string) => <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
    {os.map(([k, n]) => <button key={k} role="radio" aria-checked={v === k} id={pre + k} className={`btn sm ${v === k ? 'pri' : ''}`} onClick={() => set(k)}>{n}</button>)}</div>;
  return <Modal size="md" title={'Đã giao NCC · ' + t.no} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" id="tg-ok" disabled={busy} aria-busy={busy} onClick={() => void ok()}>{how === 'xe' ? 'XÁC NHẬN ĐÃ GỬI XE' : 'XÁC NHẬN ĐÃ GIAO'}</button></>}>
    {err && <div className="alert bad mb-2" role="alert">{err}</div>}
    <span className="lbl">Cách giao</span>{seg(how, setHow, [['lay', 'NCC tới lấy tại cửa hàng'], ['mang', 'Nhân viên mang tới NCC'], ['xe', 'Gửi nhà xe']] as const, 'Cách giao', 'tg-how-')}
    {how === 'xe' && <div className="grid gap-2 sm:grid-cols-2 mt-2">
      {xs.el}
      <div className="min-w-0"><label className="lbl" htmlFor="tg-bn">Số biên nhận gửi xe <span className="text-muted">(không bắt buộc)</span></label><input id="tg-bn" className="fld" value={bn} onChange={(e) => setBn(e.target.value)} /></div>
      <div className="min-w-0"><label className="lbl" htmlFor="tg-cuoc">Cước gửi xe</label><NumInput id="tg-cuoc" money className="fld text-right num" placeholder="0" value={cuoc} live={setCuoc} onCommit={setCuoc} /></div>
      <div className="min-w-0"><span className="lbl">Ai trả cước</span>{seg(cb, setCb, [['ch', 'Cửa hàng trả (phiếu chi)'], ['ncc', 'NCC trả khi nhận']] as const, 'Ai trả cước', 'tg-cb-')}</div>
    </div>}
    <label className="lbl mt-2" htmlFor="tg-by">{how === 'xe' ? 'Người gửi xe' : how === 'mang' ? 'Ai mang tới' : 'Người bàn giao'}</label>
    <input id="tg-by" className="fld" list="tg-bys" value={by} onChange={(e) => setBy(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void ok()} />
    <datalist id="tg-bys"><option value={store.user} /></datalist>
    <p className="text-[12px] text-muted mb-0">Bấm xác nhận: <b>trừ kho ngay</b> (tồn không đủ thì máy chặn), giá chốt theo phiếu nhập (mới trước). Khoản tiền “chờ NCC xác nhận”, <b>chưa trừ nợ</b>.{how === 'xe' && <> Gửi xe: Việc cần làm nhắc sau <b>2 ngày</b> nếu NCC chưa lấy.</>}</p>
  </Modal>;
}

function XongModal({ t, onClose, onDone }: { t: Tn; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), [acc, setAcc] = useState(() => t.lines.map((l) => l.qty)), [rej, setRej] = useState<'kho' | 'huy'>('kho'), [how, setHow] = useState<'debt' | 'cash' | 'doi'>(t.sid ? 'debt' : 'cash');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const val = t.lines.reduce((a, l, i) => a + acc[i] * l.price, 0), left = t.lines.reduce((a, l, i) => a + l.qty - acc[i], 0);
  const ok = async () => {
    if (busy) return; setBusy(true); setErr('');
    try { const x = await pos.purTn(t.no, { do: 'xong', acc, rej, how }); pos.toast(`${x.no}: hoàn tất · ${x.how === 'debt' ? 'trừ nợ NCC ' + fmt(x.val) + 'đ' : x.how === 'cash' ? 'NCC hoàn ' + fmt(x.val) + 'đ (phiếu thu)' : 'không tính tiền'}`); onClose(); onDone(); }
    catch (e) { setErr(msg(e)); setBusy(false); }
  };
  const seg = <K extends string>(v: K, set: (k: K) => void, os: [K, string][], label: string) => <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
    {os.map(([k, n]) => <button key={k} role="radio" aria-checked={v === k} data-testid={'tx-' + k} className={`btn sm ${v === k ? 'pri' : ''}`} onClick={() => set(k)}>{n}</button>)}</div>;
  return <Modal title={`NCC xác nhận · ${t.no} · ${supName(pos.pur, t)}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Để sau</button><button className="btn pri xl" id="tx-ok" disabled={busy} aria-busy={busy} onClick={() => void ok()}>HOÀN TẤT</button></>}>
    {err && <div className="alert bad mb-2" role="alert">{err}</div>}
    <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line text-left text-muted"><th className="font-medium">Hàng</th><th className="font-medium text-right">Đã giao</th><th className="font-medium text-right">NCC nhận</th><th className="font-medium text-right">Thành tiền</th></tr></thead>
      <tbody>{t.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{nameOf(l)}{l.src && <span className="text-[11px] text-muted"> · {l.src}</span>}</td><td className="text-right num">{l.qty} {l.unit}</td>
        <td className="text-right"><NumInput id={'tx-' + i} autoFocus={i === 0} className="fld !h-8 !w-20 text-right num" aria-label={'NCC nhận ' + nameOf(l)} value={acc[i]} onCommit={(v) => setAcc(acc.map((x, j) => (j === i ? Math.max(0, Math.min(l.qty, v ?? 0)) : x)))} /></td>
        <td className="text-right num">{fmt(acc[i] * l.price)}</td></tr>)}</tbody></table>
    {left > 0 && <div className="mt-2"><span className="lbl">Phần NCC không nhận ({left})</span>{seg(rej, setRej, [['kho', 'Mang về · cộng lại kho'], ['huy', 'Xuất huỷ']], 'Phần NCC không nhận')}</div>}
    <div className="mt-2"><span className="lbl">Xử lý tiền</span>{seg(how, setHow, [...(t.sid ? [['debt', 'Trừ vào nợ NCC']] as [typeof how, string][] : []), ['cash', 'NCC hoàn tiền mặt'], ['doi', 'Đổi hàng mới (không tính tiền)']], 'Xử lý tiền')}</div>
    <p className="mt-2 mb-0">NCC nhận: <b className="num text-[18px]" data-testid="tx-val">{fmt(val)}đ</b>{how === 'doi' && <span className="text-[11.5px] text-muted"> · đổi ngang, không ghi tiền (hàng mới vào bằng phiếu nhập)</span>}</p>
  </Modal>;
}

/* "＋ Trả NCC": gom hàng theo NCC (Chủ / Người nhà: hàng từng mua của NCC; nhân viên: cả danh mục, máy chủ kiểm còn trả được).
   Nút chính Lưu · Đang gom (chưa trừ kho / tiền). Trả ngay (xe NCC lấy luôn) = đi hết các bước một lần (Chủ / Người nhà). */
export function TnGomModal({ t, onClose, onDone }: { t?: Tn; onClose: () => void; onDone: (no: string) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const [sid, setSid] = useState(t?.sid ?? S.sup[0]?.id ?? ''), [q, setQ] = useState(''), [items, setItems] = useState<TnItem[]>(() => t?.items?.map((x) => ({ ...x })) ?? []);
  const [why, setWhy] = useState(t?.why ?? 'Hàng lỗi'), [how, setHow] = useState<'debt' | 'cash'>('debt'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pool: TnItem[] = mgr ? bought(S, sid).map((b) => ({ pid: b.pid, vid: b.vid, unit: b.unit, qty: 1 }))
    : products.flatMap((p) => (p.variants ? Object.keys(p.variants.stock) : [null]).map((k) => ({ pid: p.id, vid: k, unit: buOf(p, k), qty: 1 })));
  const hits = q.trim() ? pool.filter((x) => !items.some((y) => y.pid === x.pid && y.vid === x.vid && y.unit === x.unit) && match(q, fullName(x))).slice(0, 8) : [];
  const add = (x: TnItem) => { setItems([...items, x]); setQ(''); setTimeout(() => document.querySelector<HTMLInputElement>(`#rf-n-${items.length}`)?.select()); };
  const save = async (now: boolean) => {
    if (busy || !items.length) return; setBusy(true); setErr('');
    try {
      const x = await pos.purTn(null, { no: t?.no, sid, items, why, ...(now ? { now: { how } } : {}) });
      pos.toast(now ? `${x.no}: trả ngay ${fmt(x.val)}đ · ${x.how === 'debt' ? 'đã trừ nợ NCC' : 'NCC hoàn tiền'}` : `${x.no}: ${t ? 'đã cập nhật' : 'đang gom'} · ${items.length} món · chưa trừ kho`);
      onClose(); onDone(x.no);
    } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  return <Modal size="lg" title={t ? `Thêm / sửa hàng · ${t.no} (Đang gom)` : 'Trả hàng NCC'} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button>
      {mgr && !t && <button className="btn" id="rf-now" disabled={!items.length || busy} onClick={() => void save(true)} title="Xe NCC lấy luôn: trừ kho + xử lý tiền ngay">TRẢ NGAY (xe NCC lấy luôn)</button>}
      <button className="btn pri xl" id="rf-ok" disabled={!items.length || busy} aria-busy={busy} onClick={() => void save(false)}>{busy ? 'ĐANG LƯU…' : 'LƯU · ĐANG GOM'}</button></>}>
    {err && <div className="alert bad mb-2" role="alert">{err}</div>}
    <div className="grid gap-2 sm:grid-cols-2">
      <div><label className="lbl" htmlFor="rf-s">Nhà cung cấp</label><select id="rf-s" className="fld" value={sid} disabled={!!t} onChange={(e) => { setSid(e.target.value); setItems([]); }}>{S.sup.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div className="relative"><label className="lbl" htmlFor="rf-q">Thêm hàng{mgr ? ' (hàng từng mua của NCC này)' : ''}</label>
        <input id="rf-q" className="fld" autoFocus placeholder="Gõ tên / mã · Enter thêm" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); add(hits[0]); } }} />
        {hits.length > 0 && <div className="absolute z-10 left-0 right-0 bg-surface border border-line rounded-lg shadow-lg" data-testid="rf-hits">{hits.map((x) => <button key={x.pid + x.vid + x.unit} className="block w-full text-left px-2 py-1.5 hover:bg-surface-2 text-[12.5px]" onClick={() => add(x)}>{fullName(x)} <span className="text-muted">· {x.unit}</span></button>)}</div>}
        {q.trim() && !hits.length && <p className="text-[11.5px] text-muted m-0 mt-1">Không có hàng khớp{mgr ? ' trong các phiếu nhập của NCC này' : ''}</p>}</div>
    </div>
    <table className="w-full text-[12.5px] border-collapse mt-2"><thead><tr className="border-b border-line text-left text-muted"><th className="font-medium">Hàng</th><th className="font-medium text-right">SL trả</th><th className="font-medium">Đơn vị</th><th /></tr></thead>
      <tbody>{items.length ? items.map((x, i) => <tr key={x.pid + x.vid + x.unit} className="border-b border-line"><td className="py-1">{fullName(x)}</td>
        <td className="text-right"><NumInput id={'rf-n-' + i} className="fld !h-8 !w-20 text-right num" aria-label={'SL trả ' + fullName(x)} value={x.qty} onCommit={(v) => setItems(items.map((y, j) => (j === i ? { ...y, qty: Math.max(0, v ?? 0) } : y)))} /></td>
        <td><select className="fld !h-8 !w-auto" aria-label="Đơn vị" value={x.unit} onChange={(e) => setItems(items.map((y, j) => (j === i ? { ...y, unit: e.target.value } : y)))}>{unitsOf(products.find((p) => p.id === x.pid)!, x.vid).map((u) => <option key={u.n}>{u.n}</option>)}</select></td>
        <td className="text-right"><button className="btn sm ghost" aria-label={'Bỏ ' + fullName(x)} onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button></td></tr>)
        : <tr><td colSpan={4} className="text-muted py-2">Chưa có hàng: gõ tên ở ô trên</td></tr>}</tbody></table>
    <div className="grid gap-2 sm:grid-cols-2 mt-2">
      <div role="radiogroup" aria-label="Lý do"><span className="lbl">Lý do</span><div className="flex flex-wrap gap-1">{['Hàng lỗi', 'Giao thừa', 'Sai quy cách', 'Khác'].map((w) => <button key={w} role="radio" aria-checked={why === w} className={`btn sm ${why === w ? 'pri' : ''}`} onClick={() => setWhy(w)}>{w}</button>)}</div></div>
      {mgr && !t && <div role="radiogroup" aria-label="Xử lý tiền khi Trả ngay"><span className="lbl">Xử lý tiền <span className="text-muted">(chỉ khi Trả ngay)</span></span><div className="flex gap-1">{([['debt', 'Trừ vào nợ NCC'], ['cash', 'NCC hoàn tiền mặt']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={how === k} className={`btn sm ${how === k ? 'pri' : ''}`} onClick={() => setHow(k)}>{n}</button>)}</div></div>}
    </div>
    <p className="text-[11.5px] text-muted mt-2 mb-0" data-testid="rf-note"><b>Lưu · Đang gom</b>: chưa trừ kho, chưa đụng tiền; gom thêm dần rồi Đóng gói → Giao NCC → Hoàn tất. SL vượt phiếu nhập gần nhất thì máy chia sang phiếu cũ hơn (giá từng phiếu).{mgr && !t && <> <b>Trả ngay</b>: xe NCC lấy luôn → trừ kho + xử lý tiền ngay.</>}</p>
  </Modal>;
}
