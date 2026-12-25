/* NV-5 màn nhân viên kỹ thuật ("DUYỆT WIREFRAME NV-5" + "đồng ý", wireframe nv-5.html): đăng nhập vào thẳng, 3 thẻ Món của tôi · Sửa chữa / BH · Soạn đơn.
   Được: tiếp nhận, ảnh, tem, kiểm tra, đề nghị linh kiện (không giá), sửa xong, không sửa được, gọi khách, trả món không còn tiền, "Tôi làm", "Đề nghị gửi ngoài".
   Không báo giá, không thu tiền, không thấy số tiền, không thấy nơi gửi ngoài (máy chủ không gửi; lệnh cấm bị chặn ở máy chủ). Không tải danh mục có giá. */
import { sure } from '../ui/Sure';
import { tbC } from '../ui/tab';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Lock, Printer, UserRoundCog } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSession } from '../auth/Auth';
import { api } from '../lib/api';
import { shrink } from '../lib/photo';
import { sendPrint } from '../lib/printq';
import { atShop, stTxt, agoT, ktLv, code, ddm, DONE, henT, scApi, SHUT, ST, type Look, type Sc, type ScItem, type ScPart } from '../lib/sc';
import { byRank, match } from '../lib/search';
import type { Product } from '../lib/types';
import { vn } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { SoanPage, type SdProd } from '../sd/SoanPage';
import { Fld } from '../ui/FreeList';
import { Modal, Need } from '../ui/Modal';
import { temBody, temHtml, temMay } from './scPrint';

type Tab = 'mine' | 'sc' | 'sd';
type Dlg = { k: 'de' | 'dng' | 'tra'; s: Sc; it: ScItem } | { k: 'new' } | null;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const asP = (p: SdProd) => p as unknown as Product;

/* trạng thái hiện cho kỹ thuật (không số tiền, không nơi gửi) */
export function ktSt(it: ScItem) {
  const t = !it.who && !DONE.includes(it.st) ? 'Chưa có người làm' : it.st === 'cho' ? 'Chờ quầy báo giá' : it.st === 'bg' ? 'Chờ khách duyệt (quầy báo)'
    : atShop(it) ? stTxt(it) : it.st === 'hang' ? `Đang gửi ngoài${it.ext?.d ? ' · gửi ' + ddm(it.ext.d) : ''}` : ST[it.st];
  return t + (ktLv(it) ? ` · ${it.st === 'nhan' ? 'chờ kiểm' : 'đang kiểm'} ${agoT(it)}${ktLv(it) === 'r' ? ' (qua ngày)' : ktLv(it) === 'y' ? ' (quá hạn)' : ''}` : '') /* SCX-1 */ + (it.dng?.at && it.st !== 'hang' ? ' · đã đề nghị gửi ngoài, chờ Chủ' : '');
}

export function KtPage() {
  const s = useSession(), me = s.me!, pos = usePos(), qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('mine'), [q, setQ] = useState(''), [dlg, setDlg] = useState<Dlg>(null), [busy, setBusy] = useState(false);
  const list = useQuery({ queryKey: ['kt-sc'], queryFn: () => scApi.list(), refetchInterval: 15_000 });
  const cat = useQuery({ queryKey: ['sd-cat', me.id], queryFn: () => api.get<{ products: SdProd[] }>('sd/cat'), staleTime: 60_000 });
  const scs = list.data ?? [], mine = `u:${me.id}`;
  const put = (x: Sc) => qc.setQueryData<Sc[]>(['kt-sc'], (l) => (l ?? []).some((y) => y.no === x.no) ? (l ?? []).map((y) => (y.no === x.no ? x : y)) : [x, ...(l ?? [])]);
  const run = async (p: Promise<Sc>, ok: string) => {
    if (busy) return false;
    setBusy(true);
    try { put(await p); pos.toast(ok); return true; } catch (e) { pos.toast(msg(e)); return false; } finally { setBusy(false); }
  };
  const step = (sc: Sc, it: ScItem, a: string, ok: string, b: Record<string, unknown> = {}) => run(scApi.step(sc.no, { i: it.i, a, ...b }), ok);
  const LV = { r: 0, y: 1, g: 2, '': 3 } as const; /* SCX-1 C1: món quá hạn kiểm tra lên đầu (đỏ → vàng) */
  const items = scs.flatMap((x) => x.items.filter((it) => !SHUT.includes(it.st) && (it.who === mine || !it.who)).map((it) => ({ s: x, it }))).sort((a, b) => LV[ktLv(a.it)] - LV[ktLv(b.it)]);
  const qs = q.trim(), shown = qs ? scs.filter((x) => match(qs, `${x.no} ${x.name} ${x.phone} ${x.items.map((i) => i.name).join(' ')}`)) : scs;
  const tabs = (
    <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-line bg-surface" data-testid="kt-top">
      <b className="flex-1 min-w-0 truncate">{me.name} · Kỹ thuật</b>
      <button className="btn sm ghost" onClick={s.switchUser} title="Đổi người dùng (Alt+U)" aria-label="Đổi người"><UserRoundCog /><span className="max-[419px]:hidden">Đổi người</span></button>
      <button className="btn sm ghost" onClick={s.lock} title="Khoá máy (Alt+L)" aria-label="Khoá máy"><Lock /><span className="max-[419px]:hidden">Khoá</span></button>
      <div className="basis-full flex flex-wrap gap-1" role="tablist" aria-label="Màn kỹ thuật">
        {([['mine', 'Món của tôi'], ['sc', 'Sửa chữa / BH'], ['sd', 'Soạn đơn']] as const).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} data-testid={'kt-t-' + k} className={tbC(tab === k)} onClick={() => setTab(k)}>
            {t}{k === 'mine' && <b className="badge" data-testid="kt-n">{items.filter((x) => x.it.who === mine && !DONE.includes(x.it.st)).length}</b>}</button>))}
      </div>
    </div>
  );
  if (tab === 'sd') return <SoanPage top={tabs} />;
  const card = (x: Sc, it: ScItem) => <Card key={x.no + '-' + it.i} s={x} it={it} me={mine} busy={busy} onStep={(a, ok, b) => void step(x, it, a, ok, b)} onDlg={(k) => setDlg({ k, s: x, it })}
    onPhoto={(fs) => void (async () => { try { const bs = await Promise.all(fs.map((f) => shrink(f))); await scApi.photo(x.no, it.i, bs); void list.refetch(); pos.toast(`Đã lưu ${bs.length} ảnh ${code(x.no, it.i)}`); } catch (e) { pos.toast(msg(e)); } })()}
    onTem={() => { const m = temMay(); if (m === '0') { pos.toast('Máy này tắt in tem (Mẫu in › Sửa chữa)'); return; } void sendPrint({ html: temHtml(temBody(x, [{ ...it, pid: null }], { mau: 'noi', pk: true }), m), dev: m, title: 'tem ' + code(x.no, it.i), ref: code(x.no, it.i) + '-tem' }, pos.toast).then(pos.toast, (e) => pos.toast(msg(e))); void scApi.tem(x.no, { mau: 'noi', may: m }); }} />;
  return (
    <div className="min-h-dvh flex flex-col bg-bg" data-testid="kt">
      {tabs}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-3 py-2 flex flex-col gap-2 min-w-0">
        {list.isError && <div className="alert warn">Không tải được phiếu sửa: {msg(list.error)} <button className="btn sm" onClick={() => void list.refetch()}>Thử lại</button></div>}
        {tab === 'mine' ? <>
          <p className="m-0 text-[12px] text-muted">Món giao cho {me.name} và món chưa có người làm · cập nhật 15 giây / lần</p>
          {!items.length && !list.isPending && <div className="text-center text-muted py-8" data-testid="kt-empty">Chưa có món nào. Tiếp nhận ở thẻ Sửa chữa / BH.</div>}
          <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))]" data-testid="kt-mine">{items.map((x) => card(x.s, x.it))}</div>
        </> : <>
          <div className="flex flex-wrap gap-2">
            <button className="btn pri" id="kt-new" onClick={() => setDlg({ k: 'new' })}>+ Tiếp nhận</button>
            <input className="fld flex-[1_1_200px] min-w-0" id="kt-q" placeholder="Quét tem / số phiếu, tên khách, SĐT, tên món" aria-label="Tìm phiếu sửa" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {shown.slice(0, 60).map((x) => <section key={x.no} className="rounded-lg border border-line p-2 min-w-0" data-testid="kt-sc" data-no={x.no}>
            <div className="flex flex-wrap gap-x-2 text-[12.5px] mb-1.5"><b>{x.no}</b><span className="min-w-0 truncate">{x.name}</span><span className="text-muted">nhận {ddm(x.at)} · hẹn {henT(x.hen)}</span></div>
            <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))]">{x.items.filter((it) => !SHUT.includes(it.st)).map((it) => card(x, it))}</div>
            {x.items.every((it) => SHUT.includes(it.st)) && <p className="m-0 text-[12px] text-muted">Đã trả hết món</p>}
          </section>)}
        </>}
      </main>
      {dlg?.k === 'de' && <DeBox s={dlg.s} it={dlg.it} ps={cat.data?.products ?? []} onClose={() => setDlg(null)} onOk={(b) => run(scApi.step(dlg.s.no, { i: dlg.it.i, a: 'de', ...b }), 'Đã gửi quầy báo giá').then((ok) => ok && setDlg(null))} />}
      {dlg?.k === 'dng' && <DngBox s={dlg.s} it={dlg.it} onClose={() => setDlg(null)} onOk={(why) => run(scApi.step(dlg.s.no, { i: dlg.it.i, a: 'dng', why }), 'Đã gửi đề nghị gửi ngoài cho Chủ / Người nhà').then((ok) => ok && setDlg(null))} />}
      {dlg?.k === 'tra' && <TraBox s={dlg.s} it={dlg.it} onClose={() => setDlg(null)} onOk={(b) => run(scApi.tra(dlg.s.no, b), `Đã trả khách ${code(dlg.s.no, dlg.it.i)}`).then((ok) => ok && setDlg(null))} />}
      {dlg?.k === 'new' && <NewBox me={me.id} onClose={() => setDlg(null)} onOk={(b) => run(scApi.add(b), 'Đã tiếp nhận').then((ok) => { if (ok) { setDlg(null); setTab('mine'); } })} />}
    </div>
  );
}

function Card({ s, it, me, busy, onStep, onDlg, onPhoto, onTem }: { s: Sc; it: ScItem; me: string; busy: boolean; onStep: (a: string, ok: string, b?: Record<string, unknown>) => void;
  onDlg: (k: 'de' | 'dng' | 'tra') => void; onPhoto: (fs: File[]) => void; onTem: () => void }) {
  const f = useRef<HTMLInputElement>(null), c = code(s.no, it.i), sc = it.kind === 'sc', done = DONE.includes(it.st), dng = !it.dng?.at && (it.st === 'kiem' || it.st === 'xl');
  const B = (t: string, fn: () => void, pri = false, tid?: string) => <button key={t} type="button" className={`btn sm ${pri ? 'pri' : ''}`} disabled={busy} data-testid={tid} onClick={fn}>{t}</button>;
  const acts = !it.who ? [B('Tôi làm', () => onStep('nhan', `Đã nhận làm ${c}`), true, 'kt-toi')]
    : it.who !== me ? []
    : it.st === 'nhan' ? [B('Kiểm tra', () => onStep('kiem', `${c}: đang kiểm tra`), true)]
    : it.st === 'kiem' ? [...(sc ? [B('Ghi lỗi + đề nghị linh kiện', () => onDlg('de'), true, 'kt-de')] : [B('Bắt đầu sửa', () => onStep('sua', `${c}: đang sửa`, { who: me }), true, 'kt-sua'), B('Đề nghị linh kiện', () => onDlg('de'))]),
      ...(dng ? [B('Đề nghị gửi ngoài', () => onDlg('dng'), false, 'kt-dng')] : []), B('Không sửa được', () => void sure(`${c}: không sửa được?`, { d: 'Món chuyển sang Không sửa được, chờ trả lại khách.', ok: 'Không sửa được', no: 'Kiểm tra lại', bad: true }).then((y) => { if (y) onStep('kh', `${c}: không sửa được`); }))]
    : it.st === 'cho' ? [B('Sửa đề nghị', () => onDlg('de'))]
    : it.st === 'xl' ? [B('Sửa xong', () => onStep('xong', `${c}: đã xong`), true, 'kt-xong'), B('Đề nghị linh kiện thêm', () => onDlg('de')), ...(dng ? [B('Đề nghị gửi ngoài', () => onDlg('dng'), false, 'kt-dng')] : [])]
    : it.st === 'lk' ? [B('Đã có linh kiện', () => onStep('colk', `${c}: đang sửa`), true)]
    : done ? [B(it.goi ? 'Đã gọi lại khách' : 'Đã gọi khách', () => onStep('goi', `${c}: đã gọi khách`), !it.pay), ...(it.pay ? [] : [B('Trả khách', () => onDlg('tra'), true, 'kt-tra')])]
    : [];
  return (
    <div className="rounded-lg border border-line bg-surface p-2.5 flex flex-col gap-1 min-w-0 text-[12.5px]" data-testid="kt-card" data-c={c}>
      <div className="flex items-baseline gap-1.5 min-w-0"><b className="flex-1 min-w-0 truncate text-[13.5px]" title={it.name}>{it.name}</b><span className="tag flex-none">{sc ? 'Sửa chữa' : 'Bảo hành'}</span></div>
      <div className="text-muted">{c} · {s.name} · hẹn {henT(s.hen)}</div>
      <div className="font-semibold" data-testid="kt-st">{ktSt(it)}{done && it.pay && <span className="tag warn ml-1" data-testid="kt-pay">Chờ quầy thu tiền</span>}</div>
      {it.tt && <div className="text-muted [overflow-wrap:anywhere]">Lúc nhận: {it.tt}{it.loi ? ' · khách báo: ' + it.loi : ''}</div>}
      {it.de?.ret && it.st === 'kiem' && <div className="text-warning [overflow-wrap:anywhere]">Quầy trả lại đề nghị: {it.de.ret}</div>}
      <div className="flex flex-wrap gap-1.5 mt-0.5">
        {acts}
        {done && it.pay && <span className="text-muted self-center">Mời khách ra quầy thanh toán</span>}
        <button type="button" className="btn sm ghost" aria-label={`Chụp ảnh ${c}`} title="Chụp / chọn ảnh tình trạng" onClick={() => f.current?.click()}><Camera />Ảnh</button>
        <button type="button" className="btn sm ghost" aria-label={`In tem ${c}`} title="In tem nội bộ" onClick={onTem}><Printer />Tem</button>
        <input ref={f} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) onPhoto(fs); }} />
      </div>
    </div>
  );
}

/* đề nghị linh kiện (không giá): chọn trong danh mục soạn đơn */
function DeBox({ s, it, ps, onClose, onOk }: { s: Sc; it: ScItem; ps: SdProd[]; onClose: () => void; onOk: (b: { loi: string; note: string; lk: ScPart[] }) => void }) {
  const xl = it.st === 'xl', [loi, setLoi] = useState(xl ? '' : it.de?.loi || it.kt || it.loi), [note, setNote] = useState(xl ? '' : it.de?.note ?? ''), [lk, setLk] = useState<ScPart[]>(xl ? [] : it.de?.lk ?? []), [q, setQ] = useState('');
  const P = (id: string) => ps.find((p) => p.id === id), nm = (x: ScPart) => { const p = P(x.pid); return p ? p.name + (x.vid ? ' · ' + vn(asP(p), x.vid) : '') : x.name ?? x.pid; };
  const hits = q.trim() ? byRank(q.trim(), ps.filter((p) => match(q.trim(), `${p.name} ${p.alias} ${p.code} ${p.spec}`) || p.barcode === q.trim()), (p) => p.name, (p) => p.name + ' ' + p.alias).slice(0, 8) : [];
  const add = (p: SdProd) => { setLk([...lk, { pid: p.id, vid: p.variants ? p.variants.keys[0] ?? null : null, unit: p.saleUnit || p.units[0]?.n, q: 1 }]); setQ(''); };
  const up = (j: number, x: Partial<ScPart>) => setLk(lk.map((y, k) => (k === j ? { ...y, ...x } : y)));
  const ok = () => { if (xl && !loi.trim()) { document.getElementById('de-loi')?.focus(); return; } if (lk.length) onOk({ loi, note, lk }); };
  return (
    <Modal ce title={`${code(s.no, it.i)} · ${it.name} · đề nghị linh kiện`} onClose={onClose} size="md" sheet
      footer={<>{!lk.length && <Need t="Chưa chọn linh kiện nào" />}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="de-ok" disabled={!lk.length} onClick={ok}>Gửi quầy báo giá</button></>}>
      <div className="grid gap-2 min-w-0" data-testid="kt-debox">
        <Fld label={xl ? 'Lỗi phát sinh * (khách đọc trên phiếu báo giá)' : 'Lỗi kiểm tra được'} id="de-loi"><input id="de-loi" className="fld" autoFocus value={loi} onChange={(e) => setLoi(e.target.value)} maxLength={200} /></Fld>
        <Fld label="Ghi chú cho quầy" id="de-note"><input id="de-note" className="fld" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></Fld>
        <b className="text-[12.5px]">Linh kiện đề nghị (không giá)</b>
        {lk.map((x, j) => { const p = P(x.pid); return (
          <div key={j} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 items-center border-b border-dotted border-line pb-1" data-testid="de-row">
            <span className="min-w-0 truncate" title={nm(x)}>{nm(x)}</span>
            <span className="flex gap-1 items-center">
              <input className="fld !w-16 text-right num" aria-label={'Số lượng ' + nm(x)} inputMode="decimal" value={x.q} onChange={(e) => up(j, { q: +e.target.value.replace(',', '.') || 0 })} />
              {p && p.units.length > 1 ? <select className="fld !w-auto" aria-label="Đơn vị" value={x.unit} onChange={(e) => up(j, { unit: e.target.value })}>{p.units.map((u) => <option key={u.n}>{u.n}</option>)}</select> : <span className="text-muted">{x.unit}</span>}
              <button className="btn sm ghost" aria-label={'Bỏ ' + nm(x)} onClick={() => setLk(lk.filter((_, k) => k !== j))}>Bỏ</button></span>
            {p?.variants && <select className="fld col-span-full" aria-label="Loại" value={x.vid ?? ''} onChange={(e) => up(j, { vid: e.target.value })}>{p.variants.keys.map((k) => <option key={k} value={k}>{vn(asP(p), k)}</option>)}</select>}
          </div>); })}
        <input className="fld" id="de-q" placeholder="Gõ tìm / quét linh kiện trong danh mục · Enter thêm" aria-label="Tìm linh kiện" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); e.stopPropagation(); add(hits[0]); } }} />
        {hits.length > 0 && <div className="flex flex-col border border-line rounded-md" role="listbox" aria-label="Kết quả tìm linh kiện">
          {hits.map((p) => <button key={p.id} type="button" role="option" aria-selected={false} className="text-left px-2 py-1.5 border-b border-line last:border-0 min-h-10 hover:bg-surface-2 cursor-pointer" onClick={() => add(p)}>
            <b className="block truncate">{p.name}</b><span className="text-[11.5px] text-muted">{p.code}{p.spec ? ' · ' + p.spec : ''}</span></button>)}</div>}
        <p className="m-0 text-[11.5px] text-muted">Gửi xong: món sang "Chờ quầy báo giá". Quầy báo giá, ghi khách đồng ý → món về lại bạn ở bước Đang sửa.</p>
      </div>
    </Modal>
  );
}

export function DngBox({ s, it, onClose, onOk }: { s: Sc; it: ScItem; onClose: () => void; onOk: (why: string) => void }) {
  const [why, setWhy] = useState('');
  return (
    <Modal ce title={`${code(s.no, it.i)} · đề nghị gửi ngoài`} onClose={onClose} size="sm" sheet
      footer={<>{!why.trim() && <Need t="Ghi lý do" />}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="dng-ok" disabled={!why.trim()} onClick={() => onOk(why.trim())}>Gửi đề nghị</button></>}>
      <Fld label="Lý do cần gửi ngoài *" id="dng-why"><textarea id="dng-why" className="fld !h-20 py-1.5" autoFocus maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} /></Fld>
      <p className="mt-2 mb-0 text-[11.5px] text-muted">Đề nghị vào Việc cần làm của Chủ / Người nhà. Chủ chọn nơi gửi; bạn chỉ thấy "Đang gửi ngoài".</p>
    </Modal>
  );
}

/* trả món không còn tiền: quét tem / gõ số phiếu để đối chiếu; nhận hộ ghi tên + SĐT; khách không mang phiếu → quầy */
function TraBox({ s, it, onClose, onOk }: { s: Sc; it: ScItem; onClose: () => void; onOk: (b: unknown) => void }) {
  const [scan, setScan] = useState(''), [ho, setHo] = useState(false), [nm, setNm] = useState(''), [ph, setPh] = useState(''), hit = scan.trim().toUpperCase().startsWith(s.no);
  const ok = () => { if (!hit) { document.getElementById('tr-scan')?.focus(); return; } onOk({ items: [it.i], scans: { [it.i]: 'q' }, recv: ho ? { k: 'ho', scan: s.no, name: nm.trim(), phone: ph.trim() } : { k: 'co', scan: s.no } }); };
  return (
    <Modal ce title={`${code(s.no, it.i)} · trả khách`} onClose={onClose} size="sm" sheet
      footer={<>{(!hit ? <Need t="Chưa khớp phiếu / món" /> : ho && (!nm.trim() || ph.replace(/\D/g, '').length < 9) ? <Need t="Cần tên và SĐT người nhận hộ" /> : null)}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="tr-ok" disabled={!hit || (ho && (!nm.trim() || ph.replace(/\D/g, '').length < 9))} onClick={ok}>Xác nhận trả</button></>}>
      <div className="grid gap-2" data-testid="kt-trabox">
        <Fld label="Quét tem món / phiếu tiếp nhận *" id="tr-scan" err={scan.trim() && !hit ? `Mã không khớp ${s.no}` : null}>
          <input id="tr-scan" className="fld" autoFocus autoComplete="off" value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }} /></Fld>
        <label className="flex items-center gap-2 min-h-10"><input type="checkbox" checked={ho} onChange={(e) => setHo(e.target.checked)} />Người khác nhận hộ (có phiếu)</label>
        {ho && <div className="grid grid-cols-2 gap-2"><Fld label="Tên người nhận *" id="tr-nm"><input id="tr-nm" className="fld" value={nm} onChange={(e) => setNm(e.target.value)} /></Fld>
          <Fld label="SĐT *" id="tr-ph"><input id="tr-ph" className="fld" inputMode="tel" value={ph} onChange={(e) => setPh(e.target.value)} /></Fld></div>}
        <p className="m-0 text-[11.5px] text-muted">Khách không mang phiếu: mời ra quầy (cần ảnh giấy xác nhận + PIN).</p>
      </div>
    </Modal>
  );
}

/* tiếp nhận: một món / phiếu · tra HĐ theo SĐT (bảo hành) · phí theo bảng giá cửa hàng (máy chủ tự ghi) */
function NewBox({ me, onClose, onOk }: { me: number; onClose: () => void; onOk: (b: unknown) => void }) {
  const [f, setF] = useState({ phone: '', name: '', item: '', tt: '', loi: '', hen: '' }), [hd, setHd] = useState<Look | null>(null), [look, setLook] = useState<Look[] | null>(null), [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const find = () => { const t = f.phone.trim(); if (t.replace(/\D/g, '').length < 4) { setErr('Gõ SĐT (≥ 4 số) để tra HĐ'); return; } setErr(''); void scApi.look(t).then((r) => { setLook(r); if (r[0] && !f.name) setF((x) => ({ ...x, name: r[0].who })); }, (e) => setErr(msg(e))); };
  const ok = () => {
    const miss = !f.phone.trim() ? 'kn-ph' : !f.name.trim() ? 'kn-nm' : !hd && !f.item.trim() ? 'kn-it' : !f.tt.trim() ? 'kn-tt' : '';
    if (miss) { setErr('Điền đủ ô có dấu *'); document.getElementById(miss)?.focus(); return; }
    const x = hd ? { hd: hd.hd, hdi: hd.hdi, vid: hd.vid, name: hd.name, kind: hd.ok ? 'bh' : 'sc' } : { name: f.item.trim(), kind: 'sc' };
    onOk({ cid: hd?.cid || undefined, name: f.name.trim(), phone: f.phone.trim(), hen: f.hen, items: [{ ...x, tt: f.tt.trim(), loi: f.loi.trim(), pk: '', ke: '' }], who: `u:${me}` });
  };
  return (
    <Modal ce title="Tiếp nhận sửa chữa / bảo hành" onClose={onClose} size="md" sheet
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="kn-ok" onClick={ok}>Lưu phiếu</button></>}>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2 min-w-0" data-testid="kt-new">
        <Fld label="SĐT khách *" id="kn-ph"><span className="flex gap-1"><input id="kn-ph" className="fld flex-1 min-w-0" inputMode="tel" autoFocus value={f.phone} onChange={set('phone')} /><button type="button" className="btn sm !h-9" id="kn-look" onClick={find}>Tra HĐ</button></span></Fld>
        <Fld label="Tên khách *" id="kn-nm"><input id="kn-nm" className="fld" value={f.name} onChange={set('name')} /></Fld>
        {look && <div className="col-span-full flex flex-col border border-line rounded-md max-h-48 overflow-auto" role="listbox" aria-label="Hàng đã mua">
          {!look.length && <span className="px-2 py-1.5 text-muted">Không thấy HĐ. Gõ tên món bên dưới (Sửa chữa).</span>}
          {look.map((l) => <button key={l.hd + l.hdi} type="button" role="option" aria-selected={hd === l} className={`text-left px-2 py-1.5 border-b border-line min-h-10 cursor-pointer ${hd === l ? 'bg-surface-2 font-semibold' : 'hover:bg-surface-2'}`} onClick={() => setHd(hd === l ? null : l)}>
            {l.name} · {l.hd} · {ddm(l.d)} · <span className={l.ok ? '' : 'text-muted'}>{l.ok ? 'còn bảo hành → Bảo hành' : 'hết bảo hành → Sửa chữa'}</span></button>)}</div>}
        {!hd && <Fld label="Món (tên, đời máy) *" id="kn-it" full><input id="kn-it" className="fld" value={f.item} onChange={set('item')} /></Fld>}
        <Fld label="Tình trạng lúc nhận *" id="kn-tt" full><input id="kn-tt" className="fld" placeholder="VD: trầy nắp, không lên điện" value={f.tt} onChange={set('tt')} /></Fld>
        <Fld label="Khách báo lỗi" id="kn-loi"><input id="kn-loi" className="fld" value={f.loi} onChange={set('loi')} /></Fld>
        <Fld label="Hẹn trả" id="kn-hen"><input id="kn-hen" type="date" className="fld" value={f.hen} onChange={set('hen')} /></Fld>
        {err && <p className="col-span-full m-0 text-danger text-[12px]" role="alert">{err}</p>}
        <p className="col-span-full m-0 text-[11.5px] text-muted">Phí kiểm tra / bảo hành theo bảng giá cửa hàng (quầy báo khách). Người làm: bạn. Chụp ảnh, in tem trên thẻ món sau khi lưu.</p>
      </div>
    </Modal>
  );
}
