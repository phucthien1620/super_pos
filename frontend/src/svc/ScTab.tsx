/* DV-C1 Dịch vụ › Phiếu sửa / BH (wireframe sua-chua.html mục 2): danh sách (chip nhiều + Tất cả / Bỏ chọn tất cả, tìm SĐT / tên / số SC / HĐ / quét tem),
   thẻ món một nút chính mỗi bước, báo giá (công + linh kiện), người sửa (ô Người làm HH-5b), tem nội bộ / gửi ngoài, trả khách bắt quét đối chiếu
   (có tiền → giỏ POS thành 1 HĐ · không tiền → phiếu trả). DV-C2 (ScC2.tsx): gửi hãng / thợ ngoài, đổi mới, nhật ký liên hệ, khách bỏ, kiểm kệ. */
import { Empty } from '../ui/Empty';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, ClipboardCopy, Eye, Plus, Printer, RotateCcw, Tag, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { byId, customers, products, store, svcp } from '../data/mock';
import { ApiErr } from '../lib/api';
import { sendPrint } from '../lib/printq';
import { onSale } from '../lib/items';
import { calc, costOf, fmt, pkey, skuOf, stockOf, unitOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import { ago } from '../lib/mm';
import { GkForm } from './GkForm';
import { gkDue, gkMiss, kindTxt, askLeft, atShop, C6Lb, stTxt, agoT, ktLv, BAO, bgDiff, bgTxt, C6, C6_PRE, c6Late, XE_BY, type C6St, CALL, CH, lay, layTxt, lastMsg, fixBg, code, day, ddm, DONE, henT, lkN, NHAC, xeDue, type ScCall,  hasMoney, HOW, itName, partLbl, recvTxt, scApi, SHUT, telsOf, ST, warn, type Recv, type Sc, type ScItem, type ScPart, type ScBg, type ScSt, KQ } from '../lib/sc';
import { C6Form, Contacts, CostFixForm, CostForm, DoiForm, GuiForm, KiemBox, NccDoiForm, NhenEd, VeForm, XlForm } from './ScC2';
import { Strip } from './Photos';
import { zaloSend } from '../lib/photo';
import { usePos } from '../pos/usePos';
import { usePpl, WhoModal } from '../pos/WhoModal';
import { PinModal } from '../pos/Modals';
import { Combo } from '../ui/Combo';
import { Drop, Item } from '../ui/Drop';
import { useSession } from '../auth/Auth';
import { K, Modal, Need } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { pgMay, setTemMay, temBody, temHtml, temMay, traHtml, xnHtml, type Mau, type May } from './scPrint';
import { ScNew } from './ScNew';
import { DngBox } from './KtPage';
import { lowTxt, tvLow } from './TvEd';
import { phErr, phOut, ScPhones, type P } from './ScPhones';

/* FX-1: tiền linh kiện theo nhóm giá của khách phiếu (như giỏ POS lúc trả) */
const lkAmt = (x: ScPart, g: string) => (x.pid && x.gia == null ? calc({ pid: x.pid, vid: x.vid, unit: x.unit, qty: x.q, override: null }, g).total : Math.round((x.gia ?? 0) * x.q)); /* DV-10C5 mua ngoài: giá báo khách · DV-13C3 giá đã sửa */
/* DV-13C3 ô đơn giá linh kiện (báo giá Sửa chữa / duyệt Bảo hành): điền sẵn giá bán, sửa → "giá gốc …"; dưới vốn → báo (chỉ Chủ / Người nhà thấy vốn) */
const shopP = (x: ScPart, g: string) => Math.round(calc({ pid: x.pid, vid: x.vid, unit: x.unit, qty: 1, override: null }, g).total);
const setGia = (lk: ScPart[], x: ScPart, v: number | null, g: string) => lk.map((y) => { if (y !== x) return y; const o = shopP(y, g), { gia: _g, g0: _o, ...r } = y; return v == null || v === o ? r : { ...r, gia: v, g0: o }; });
function GiaTag({ x, g, mgr, set }: { x: ScPart; g: string; mgr: boolean; set: (v: number | null) => void }) {
  const p = byId(x.pid), o = shopP(x, g), v = x.gia ?? o, von = p ? costOf(p, x.vid) * unitOf(p, x.unit, x.vid).f : 0;
  return <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] font-normal mt-0.5" data-gia={x.pid}>Đơn giá
    <NumInput money className="fld !w-24 !h-7 text-right num" aria-label={'Đơn giá ' + lkN(x)} value={v} onCommit={(n) => set(n)} />{x.gia != null && Math.round(x.gia) !== x.gia && <span className="text-muted" title="Thành tiền giữ đúng số đã gõ">≈</span>}
    {x.gia != null && x.gia !== o && <button type="button" className="tag cursor-pointer !h-6 max-sm:!min-h-11" data-g0 aria-label={`Về giá niêm yết ${lkN(x)} ${fmt(o)}`} title="Bỏ giá sửa, về giá niêm yết" onClick={() => set(null)}><RotateCcw />Về giá niêm yết {fmt(o)}</button>}
    {mgr && von > 0 && v < von && <b className="text-danger" data-low>thấp hơn vốn {fmt(Math.round(von))}</b>}</span>;
}
const gOf = (s: Sc) => customers.find((c) => c.id === s.cid)?.group ?? 'Lẻ';
/* DV-9C1: lần báo giá lưu thiếu tiền linh kiện (trang cũ / trước DV-8) → tính theo giá hiện tại, đánh dấu ≈ */
const fixSc = (s: Sc): Sc => ({ ...s, items: s.items.map((it) => (it.bgs ? { ...it, bgs: it.bgs.map((b) => fixBg(b, (x) => lkAmt(x, gOf(s)))) } : it)) });
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const c6Next = (to: Exclude<C6St, 'cg'>, how?: string): C6St => (how === 'tay' && to === 'di' ? 'ncc' : to);
const plusD = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
/* DV-10C2 bên ngoài báo tình trạng + giá (chưa phải báo giá khách) → về bước lập báo giá */
function NgbgBox({ onOk, onCancel }: { onOk: (txt: string) => void; onCancel: () => void }) {
  const [t, setT] = useState(''), [err, setErr] = useState(''), ok = () => (t.trim() ? onOk(t.trim()) : (setErr('Ghi bên ngoài báo gì (tình trạng, giá)'), document.getElementById('ng-t')?.focus()));
  return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5 text-[12.5px]" data-testid="ng-form" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}>
    <label className="flex flex-col gap-0.5">Bên ngoài báo (tình trạng + giá) *<input id="ng-t" className="fld" autoFocus maxLength={200} aria-invalid={!!err || undefined} placeholder="VD: thay cuộn dây, công 250.000" value={t}
      onChange={(e) => { setT(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }} /></label>
    {err && <span className="text-danger" role="alert">{err}</span>}
    <span className="text-[11.5px] text-muted">Lưu xong món về bước lập báo giá khách (giá ngoài + phần cửa hàng), rồi báo khách.</span>
    <div className="flex gap-1.5"><button className="btn pri" id="ng-ok" onClick={ok}>LƯU<K>Enter</K></button><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div></div>;
}
/* DV-16 D7: đang thay thấy hư thêm → Sửa chữa (lỗi thấy thêm bắt buộc; vật tư + công đã ghi thành báo giá lần 1 để so) */
function TvscBox({ onOk, onCancel }: { onOk: (why: string) => void; onCancel: () => void }) {
  const [t, setT] = useState(''), [err, setErr] = useState(''), ok = () => (t.trim() ? onOk(t.trim()) : (setErr('Ghi lỗi thấy thêm (khách đọc trên báo giá sửa)'), document.getElementById('tvsc-t')?.focus()));
  return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5 text-[12.5px]" data-testid="tvsc-form" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}>
    <label className="flex flex-col gap-0.5">Lỗi thấy thêm *<input id="tvsc-t" className="fld" autoFocus maxLength={200} aria-invalid={!!err || undefined} placeholder="VD: cuộn dây cháy" value={t}
      onChange={(e) => { setT(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }} /></label>
    {err && <span className="text-danger" role="alert">{err}</span>}
    <span className="text-[11.5px] text-muted">Món chuyển sang Sửa chữa, về bước Kiểm tra. Vật tư + công đã ghi giữ làm báo giá lần 1; báo giá mới so với lần này. Không chuyển ngược lại.</span>
    <div className="flex gap-1.5"><button className="btn pri" id="tvsc-ok" onClick={ok}>CHUYỂN SANG SỬA CHỮA<K>Enter</K></button><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div></div>;
}
/* DV-17 W2 (Q2 a): kho vẫn ghi thiếu → chỉ cảnh báo (hàng có thể đã về mà chưa nhập phiếu) */
function ColkBox({ txt, onOk, onCancel }: { txt: string; onOk: () => void; onCancel: () => void }) {
  return <div role="alertdialog" aria-labelledby="colk-t" className="rounded-lg border border-warning/45 bg-warning/8 p-2 flex flex-col gap-1.5 text-[12.5px]" data-testid="colk-warn" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}>
    <span id="colk-t" className="[overflow-wrap:anywhere]">Kho vẫn ghi thiếu: <b>{txt}</b>. Hàng đã về nhưng chưa nhập phiếu? Nhớ nhập kho trước khi trả khách.</span>
    <div className="flex flex-wrap gap-1.5"><button className="btn" autoFocus onClick={onCancel}>Quay lại<K>Esc</K></button><button className="btn pri" id="colk-ok" onClick={onOk}>Vẫn chuyển sang Đang thay</button></div></div>;
}
const MI = 'flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 [&>svg]:size-4';
/* DV-16 D1 khối "Ở ngoài": một dòng thời gian thay 3 dòng cũ (Gửi ngoài / Bên ngoài / Gửi NCC) — đã qua · đang ở (đậm) · sắp tới (mờ). Chữ nơi món ở lấy từ C6Lb (cùng dòng bước, danh sách) */
function OutBlk({ s, it, mgr, run }: { s: Sc; it: ScItem; mgr: boolean; run: (f: () => Promise<Sc>, t: string) => Promise<boolean> }) {
  const e = it.ext!, c6 = e.c6, sh = atShop(it), xe = (x: { a: number; by: keyof typeof XE_BY } | undefined, t: string) => (x?.a ? ` · xe ${t} ${fmt(x.a)}đ ${XE_BY[x.by].toLowerCase()} chịu` : '');
  const past: string[] = [], next: string[] = [];
  if (!sh && e.d) past.push(`${ddm(e.d)} gửi đi · ${HOW[e.how ?? 'tay']}${e.xe ? ' ' + e.xe : ''}${e.mvd ? ` · ${e.nx ? e.nx + ' ' : ''}mã ${e.mvd}` : ''}${xe(e.xe1, 'đi')}${e.lo?.length ? ` · lô ${e.lo.length} món` : ''}`);
  if (c6 === 've') past.push(`Ở NCC${e.nnd ? ' từ ' + ddm(e.nnd) : ''}${e.pn ? ' · phiếu NCC ' + e.pn : ''}`);
  if (c6 === 'cg') next.push('Đóng gói');
  if (sh) next.push('Gửi đi');
  if (sh || c6 === 'di') next.push('NCC nhận');
  if (e.ph === 'gia') next.push('Bên ngoài báo giá → lập báo giá khách');
  next.push(c6 === 've' ? 'Nhận về cửa hàng (quét tem)' : 'Chuyển về cửa hàng');
  const now = c6 ? C6Lb(it) : e.ph === 'gia' ? 'Ở ngoài · chờ báo giá' : 'Ở ngoài', since = e.c6d ?? e.d;
  return <section className="border-l-4 border-fg pl-2 flex flex-col gap-1 min-w-0 text-[12.5px]" data-testid="it-out" aria-label="Ở ngoài">
    <h4 className="m-0 text-[11.5px] font-bold tracking-wide uppercase">Ở ngoài · {e.to}</h4>
    <ol className="m-0 p-0 list-none flex flex-col gap-0.5 border-l-2 border-line ml-1 pl-3 [&>li]:relative [&>li]:before:absolute [&>li]:before:-left-[17px] [&>li]:before:top-1.5 [&>li]:before:size-2 [&>li]:before:rounded-full" data-testid="it-ext">
      {past.map((t, j) => <li key={j} className="before:bg-fg break-words">{t}</li>)}
      <li className="font-bold before:bg-surface before:ring-2 before:ring-fg break-words" aria-current="step" data-testid={c6 ? 'it-c6' : undefined}>
        <span data-testid={e.ph === 'gia' ? 'it-ngoai' : undefined}>{now}{!c6 && <span className="font-normal text-muted"> · chưa ghi đang ở xe hay NCC</span>}{since && !sh ? ` · từ ${ddm(since)} (${day(since) ? day(since) + ' ngày' : 'hôm nay'})` : ''}</span>
        {e.ph === 'gia' && <span className="font-normal text-muted"> · chưa có tiền công</span>}
        {e.nhen && <span className="tag ml-1 font-normal" data-testid="it-nhen">NCC hẹn trả {ddm(e.nhen)}{askLeft(it) > 0 ? ` · còn ${askLeft(it)} ngày` : askLeft(it) === 0 ? ' · hôm nay' : ''}</span>}
        {!sh && askLeft(it) < 0 && <span className="tag bad ml-1 font-normal" data-testid="it-late">{e.nhen ? `NCC trễ hẹn ${-askLeft(it)} ngày` : `Quá ${svcp.ask} ngày`}: hỏi hãng</span>}
        {c6Late(it) > 0 && <span className="tag warn ml-1 font-normal" data-testid="it-c6late">Đang chuyển {c6Late(it)} ngày: gọi hỏi</span>}
        {mgr && !sh && <NhenEd s={s} it={it} run={run} />}</li>
      {next.map((t, j) => <li key={j} className="text-muted before:bg-line break-words">{t}</li>)}
    </ol>
    {(e.mvd2 || e.xe2?.a || e.cost != null || e.wait) && <span className="text-[12px] text-muted">{e.mvd2 && `về: mã ${e.mvd2}`}{xe(e.xe2, 'về')}{e.cost != null && ` · tiền hãng / thợ ${fmt(e.cost)}đ`}{e.wait && <span className="tag warn ml-1" data-testid="it-wait">Chưa ghi tiền hãng</span>}</span>}
  </section>;
}
/* DV-10C3 ghi kết quả báo khách: hẹn lấy ngày / chưa hẹn / không nghe máy / đã nhắn tin · nhắc lại tự điền 3 / 1 / 2 ngày, sửa được · ↑ ↓ chọn, Enter lưu, Esc đóng */
function CallBox({ it, doi, onOk, onCancel }: { it: ScItem; doi?: boolean /* DV-10C3 bổ sung Dời hẹn */; onOk: (b: Record<string, unknown>) => void; onCancel: () => void }) {
  const [kq, setKq] = useState<ScCall['kq']>('hen'), [d, setD] = useState(plusD(1)), [nh, setNh] = useState(plusD(3)), [note, setNote] = useState('');
  const pick = (k: ScCall['kq']) => { setKq(k); if (NHAC[k]) setNh(plusD(NHAC[k])); };
  const ok = () => onOk({ kq, note, ...(kq === 'hen' ? { d } : { nhac: nh }) });
  return <fieldset className="rounded-lg border-2 border-fg p-2 flex flex-col gap-1.5 text-[12.5px] min-w-0" data-testid="call-form"
    onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); ok(); } }}>
    <legend className="px-1 font-bold">{doi ? `Dời hẹn (đang hẹn ${ddm(lay(it).hen ?? '')})` : 'Báo khách'} · {itName(it)}{(it.calls?.length ?? 0) > 0 && ` · lần ${it.calls!.length + 1}`}</legend>
    {(Object.keys(CALL) as ScCall['kq'][]).map((k, j) => <label key={k} className="flex items-center gap-2 cursor-pointer"><input type="radio" name={'kq-' + it.i} value={k} autoFocus={j === 0} checked={kq === k} onChange={() => pick(k)} />{CALL[k]}</label>)}
    {kq === 'hen' ? <label className="flex flex-wrap items-center gap-2">Ngày khách hẹn lấy<input id="call-d" type="date" className="fld !h-8 !w-40" min={plusD(0)} value={d} onChange={(e) => setD(e.target.value)} /></label>
      : <label className="flex flex-wrap items-center gap-2">Nhắc lại ngày<input id="call-n" type="date" className="fld !h-8 !w-40" min={plusD(0)} value={nh} onChange={(e) => setNh(e.target.value)} /><span className="text-muted">tự điền sau {NHAC[kq]} ngày</span></label>}
    <input id="call-note" className="fld" maxLength={120} placeholder="Ghi chú (không bắt buộc)" value={note} onChange={(e) => setNote(e.target.value)} />
    <div className="flex gap-1.5"><button className="btn pri" id="call-ok" onClick={ok}>LƯU<K>Enter</K></button><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div></fieldset>;
}

/* DV-10C4 chip trạng thái (một chip, có đếm số món; ← → đổi) · "Tất cả" = món đang giữ · phiếu thuộc chip khi có món ở trạng thái đó */
const G10: [string, string][] = [['all', 'Tất cả'], ['nhan', 'Chờ kiểm tra'], ['cho', 'Chờ báo khách'], ['bg', 'Chờ khách duyệt'], ['xl', 'Đang sửa'], ['ngoai', 'Đang ở ngoài'],
  ['cg', 'Chờ gửi'], ['di', 'Đang chuyển đi'], ['ncc', 'Ở NCC'], ['ve', 'Đang chuyển về'], ['lk', 'Chờ linh kiện'], ['xong', 'Xong, chưa gọi'], ['co', 'Có hẹn'], ['ch', 'Chưa hẹn'], ['qh', 'Quá hẹn'], ['tra', 'Đã trả']]; /* DV-10C3 bổ sung: "Đã gọi, chờ lấy" chia Có hẹn / Chưa hẹn / Quá hẹn */
const g10 = (it: ScItem) => (SHUT.includes(it.st) ? 'tra' : it.st === 'bo' ? 'xong' : DONE.includes(it.st) ? (!it.goi ? 'xong' : lay(it).qh ? 'qh' : lay(it).hen ? 'co' : 'ch') : it.st === 'hang' ? (!it.ext?.c6 ? 'ngoai' : it.ext.c6 === 'dg' ? 'cg' : it.ext.c6) : it.st === 'lk' ? 'lk'
  : it.st === 'bg' ? 'bg' : it.st === 'xl' ? 'xl' : it.st === 'cho' || (it.st === 'kiem' && it.ext?.ph === 'bao') ? 'cho' : 'nhan');
/* SCX-1 C2: chip theo việc cần làm (Tất cả cuối) · trạng thái chi tiết ở "Khác ▾" (giữ khoá G10 cũ) · DV-16 D4: "Ở ngoài" lên hàng đầu, hàng con theo nơi món đang ở */
const G5: [string, string][] = [['nhan', 'Cần kiểm tra'], ['gia', 'Chờ báo / duyệt giá'], ['sua', 'Đang sửa'], ['out', 'Ở ngoài'], ['ctra', 'Xong chờ trả'], ['all', 'Tất cả']];
const OUT = ['ngoai', 'cg', 'di', 'ncc', 've'], GO: [string, string][] = [['cg', 'Chờ gửi'], ['di', 'Trên xe'], ['ncc', 'Ở NCC'], ['ve', 'Đang về'], ['tre', 'Trễ hẹn']];
const GX = G10.filter(([k]) => k !== 'all' && k !== 'nhan' && !OUT.includes(k));
const SUA = ['xl', 'lk'], CTRA = ['xong', 'co', 'ch', 'qh'];
const g5 = (it: ScItem) => { const g = g10(it); return g === 'cho' || g === 'bg' ? 'gia' : SUA.includes(g) ? 'sua' : OUT.includes(g) ? 'out' : CTRA.includes(g) ? 'ctra' : g; };
/* trễ: đang chuyển quá 3 ngày, hoặc ở ngoài quá hẹn NCC / quá số ngày Hỏi hãng */
const tre = (it: ScItem) => it.st === 'hang' && (c6Late(it) > 0 || (!atShop(it) && !!it.ext?.d && askLeft(it) < 0));
const inG = (it: ScItem, g: string) => (g === 'all' ? !SHUT.includes(it.st) : g === 'tre' ? tre(it) : G5.some(([k]) => k === g) ? g5(it) === g : g10(it) === g);
/* SCX-1 C3: việc kế tiếp của món (nhãn dòng danh sách) */
const NX: Partial<Record<ScSt, string>> = { nhan: 'Cần kiểm tra', kiem: 'Đang kiểm tra', cho: 'Chờ báo giá', bg: 'Chờ khách duyệt', xl: 'Đang sửa', lk: 'Chờ linh kiện', hang: 'Ở ngoài', bo: 'Khách bỏ' };
const nxt = (it: ScItem) => (DONE.includes(it.st) ? 'Xong chờ trả' : atShop(it) ? 'Chờ gửi' : it.st === 'hang' ? (it.ext?.c6 === 'di' ? 'Trên xe' : it.ext?.c6 === 've' ? 'Đang về' : 'Ở NCC') : it.tv && it.st === 'xl' ? 'Đang thay' : NX[it.st] ?? ST[it.st]);
/* DV-16 D3: dòng danh sách ghi từng món, gom món cùng việc ("1 cần kiểm tra · 1 ở NCC"); thẻ gấp (cảnh báo phiếu, chờ kiểm quá hạn, trễ) đứng đầu */
type Tg = { t: string; c: '' | 'warn' | 'bad'; k: number };
const tagsOf = (x: Sc): Tg[] => {
  const op = x.items.filter((i) => !SHUT.includes(i.st)), m = new Map<string, Tg & { n: number }>();
  for (const it of op) { const lv = ktLv(it), c: Tg['c'] = lv === 'r' || tre(it) ? 'bad' : lv === 'y' ? 'warn' : '', l = nxt(it), o = m.get(l);
    const age = lv && (it.st === 'nhan' || it.st === 'kiem') ? ' · ' + agoT(it) : '';
    if (!o) m.set(l, { t: l.charAt(0).toLowerCase() + l.slice(1) + age, c, k: c === 'bad' ? 0 : c === 'warn' ? 1 : 2, n: 1 });
    else { o.n++; if (c && o.k > (c === 'bad' ? 0 : 1)) { o.c = c; o.k = c === 'bad' ? 0 : 1; } } }
  const w = warn(x), ts = [...m.values()].map((o) => ({ t: `${o.n} ${o.t}`, c: o.c, k: o.k })).sort((a, b) => a.k - b.k);
  return op.length ? (w ? [{ t: w, c: 'bad' as const, k: 0 }, ...ts] : ts) : [{ t: ST[x.items[0]?.st] ?? '', c: '', k: 2 }];
};
/* "Cần làm trước": món chờ kiểm đỏ → vàng → còn cảnh báo → món mới nhận → còn lại; cùng hạng: cập nhật mới trước */
const rank = (s: Sc) => Math.min(...s.items.filter((x) => !SHUT.includes(x.st)).map((x) => (ktLv(x) === 'r' && x.st === 'nhan' ? 0 : ktLv(x) === 'y' ? 1 : warn(s) ? 2 : x.st === 'nhan' ? 3 : 4)), 9);
const SO: [string, string][] = [['can', 'Cần làm trước'], ['up', 'Mới cập nhật trước'], ['hen', 'Hẹn trả gần nhất'], ['call', 'Cần gọi hôm nay']];
const callN = (s: Sc) => (s.items.some((it) => lay(it).call) ? 1 : 0);
const lastLog = (s: Sc) => s.logs.reduce<{ at: string; by: string }>((m, l) => (l.at > m.at ? l : m), { at: s.at, by: s.by });
export function ScTab({ open, bgI }: { open?: string; bgI?: number /* DV-7 Việc "Chờ báo giá": mở sẵn khung báo giá món này */ }) {
  const pos = usePos(), qc = useQueryClient(), ppl = usePpl().data;
  const [end, setEnd] = useState(false); /* DV-16 D5 dải chip điện thoại: chưa cuộn hết → "›" */
  const [q, setQ] = useState(''), [gf, setGf] = useState('all'), [so, setSo] = useState('can'), [sel, setSel] = useState<string | null>(open ?? null);
  const [dlg, setDlg] = useState<null | { k: 'new' } | { k: 'tem'; mau: Mau } | { k: 'tra' } | { k: 'kiem' }>(null);
  const qs = q.trim().replace(/^(SC\d+)-\d+$/i, '$1').toUpperCase() === q.trim().toUpperCase() ? q.trim() : q.trim().replace(/-\d+$/, ''); /* quét tem SC…-n → mở phiếu */
  const res = useQuery({ queryKey: ['sc', qs], queryFn: () => scApi.list(qs).then((ls) => ls.map(fixSc)), placeholderData: (p) => p });
  const sub = GO.some(([k]) => k === gf); /* đang lọc hàng con Ở ngoài */
  const cnt = (g: string) => (res.data ?? []).reduce((n, s) => n + s.items.filter((it) => inG(it, g)).length, 0);
  const list = (res.data ?? []).filter((s) => s.items.some((it) => inG(it, gf)))
    .sort(so === 'can' ? (a, b) => rank(a) - rank(b) || lastLog(b).at.localeCompare(lastLog(a).at) : so === 'up' ? (a, b) => lastLog(b).at.localeCompare(lastLog(a).at) : so === 'call' ? (a, b) => callN(b) - callN(a) || lastLog(b).at.localeCompare(lastLog(a).at) : (a, b) => (a.hen || '9').localeCompare(b.hen || '9'));
  const chipKey = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault();
    const k = G5[(Math.max(0, G5.findIndex(([x]) => x === gf)) + d + G5.length) % G5.length][0]; setGf(k); document.querySelector<HTMLElement>(`[data-g="${k}"]`)?.focus(); };
  const s = list.find((x) => x.no === sel) ?? list[0];
  const set = (x0: Sc) => { const x = fixSc(x0); qc.setQueryData(['sc', qs], (o: Sc[] | undefined) => (o ?? []).map((y) => (y.no === x.no ? x : y))); void qc.invalidateQueries({ queryKey: ['sc'] }); };
  useEffect(() => { document.querySelector('[data-testid=sc-chips] [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [gf]); /* DV-16 D5: chip đang chọn không bị che */
  useEffect(() => { if (/^SC\d+-\d+$/i.test(q.trim()) && res.data?.length === 1) setSel(res.data[0].no); }, [q, res.data]);
  return (
    <div className="flex flex-col gap-2 min-h-0" data-testid="sc-tab">
      {/* DV-16 D5: điện thoại ô tìm + nút Tiếp nhận một hàng; Đang giữ · Kiểm kệ một dòng nhỏ */}
      <div className="flex flex-wrap items-center gap-1.5">
        <input id="sc-q" className="fld flex-[2_1_220px] max-sm:flex-[1_1_0%] min-w-0 !h-9 max-sm:!h-11" aria-label="Tìm phiếu sửa" placeholder="Tìm / quét: SĐT, tên khách, số SC / HĐ, tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn pri flex-none" id="sc-new" title="Tiếp nhận sửa / bảo hành / thay vật tư" onClick={() => setDlg({ k: 'new' })}><Plus /><span className="max-sm:hidden">Tiếp nhận sửa / BH</span><span className="sm:hidden max-[359px]:hidden">Tiếp nhận</span><span className="min-[360px]:hidden">Nhận</span></button>
        <span className="flex items-center gap-1.5 max-sm:w-full">
          <span className="text-[12px] text-muted whitespace-nowrap" data-testid="sc-hold">Đang giữ <b className="num">{(res.data ?? []).reduce((a, x) => a + x.items.filter((i) => !SHUT.includes(i.st)).length, 0)}</b> món của khách</span>
          <button className="btn" id="sc-kiem" onClick={() => setDlg({ k: 'kiem' })}><ClipboardCheck />Kiểm kệ</button></span>
      </div>
      <div className="relative min-w-0">
      <div className="flex flex-none items-center gap-1 overflow-x-auto pb-1 min-w-0" data-testid="sc-bar" onScroll={(e) => { const t = e.currentTarget; setEnd(t.scrollLeft + t.clientWidth >= t.scrollWidth - 4); }}>
        <div className="flex gap-1" role="tablist" aria-label="Lọc theo việc" data-testid="sc-chips" onKeyDown={chipKey}>
          {G5.map(([k, n]) => { const c = cnt(k), late = k === 'nhan' ? (res.data ?? []).reduce((m, x) => m + x.items.filter((it) => it.st === 'nhan' && (ktLv(it) === 'y' || ktLv(it) === 'r')).length, 0) : 0;
            const tr = k === 'out' ? (res.data ?? []).reduce((m, x) => m + x.items.filter(tre).length, 0) : 0;
            return <button key={k} role="tab" aria-selected={gf === k || (k === 'out' && sub)} tabIndex={gf === k || (k === 'out' && sub) || (k === 'all' && !G5.some(([x]) => x === gf) && !sub) ? 0 : -1} data-g={k} className={`btn sm flex-none ${gf === k || (k === 'out' && sub) ? 'pri' : ''} ${c ? '' : 'opacity-60'}`}
              onClick={() => setGf(k)}>{n} <span className="num">{c}</span>{late > 0 && <span className="tag warn !h-4 !px-1" data-testid="sc-late">{late} quá hạn</span>}{tr > 0 && <span className="tag bad !h-4 !px-1" data-testid="sc-tre">{tr} trễ</span>}</button>; })}
        </div>
        <Drop testid="sc-gx" title="Trạng thái chi tiết" className={`btn sm flex-none ${GX.some(([k]) => k === gf) ? 'pri' : ''}`} label={<>{GX.find(([k]) => k === gf)?.[1] ?? 'Khác'} ▾</>}>
          {GX.map(([k, n]) => <button key={k} type="button" role="menuitemradio" aria-checked={gf === k} data-g={k} data-close="" onClick={() => setGf(k)}
            className="flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2">{gf === k ? <b>{n}</b> : n}<span className="ml-auto num text-muted">{cnt(k)}</span></button>)}
        </Drop>
        <span className="flex-1" />
        <Drop right testid="sc-so" title="Sắp xếp" className="btn sm flex-none" label={<><span className="text-muted max-sm:sr-only">Sắp xếp:</span> {SO.find(([k]) => k === so)?.[1]} ▾</>}>
          {SO.map(([k, t]) => <button key={k} type="button" role="menuitemradio" aria-checked={so === k} data-so={k} data-close="" onClick={() => setSo(k)}
            className="flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2">{so === k ? <b>{t}</b> : t}</button>)}
        </Drop>
      </div>
      {!end && <span aria-hidden className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-1 w-9 grid place-items-center font-bold bg-gradient-to-r from-transparent via-bg/90 to-bg" data-testid="sc-more">›</span>}
      </div>
      {(gf === 'out' || sub) && <div className="flex flex-none flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto items-center gap-1 text-[12px] min-w-0" role="group" aria-label="Ở ngoài theo nơi món đang ở" data-testid="sc-out"><span className="text-muted flex-none">Ở ngoài:</span>
        {GO.map(([k, n]) => { const c = cnt(k); return <button key={k} data-g={k} aria-pressed={gf === k} className={`btn sm flex-none ${gf === k ? 'pri' : ''} ${c ? '' : 'opacity-60'} ${k === 'tre' && c ? 'text-danger' : ''}`} onClick={() => setGf(gf === k ? 'out' : k)}>{n} <span className="num">{c}</span></button>; })}</div>}
      {pos.role === 'nv' && <p className="text-[11.5px] text-muted m-0" data-testid="sc-nv">Nhân viên: tiếp nhận, chuyển bước, in tem, trả khách; chi phí bảo hành / vốn linh kiện chỉ Chủ / Người nhà.</p>}{/* DV-9C2: lên trên (trước ở cuối, đè lên phiếu khi khung co) */}
      {res.isError && <p className="alert bad m-0">Chưa tải được phiếu sửa: {msg(res.error)}</p>}
      <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-2 items-start shrink-0">
        <div className={`rounded-lg border border-line bg-surface ${s && sel ? 'max-lg:hidden' : ''}`} role="listbox" aria-label="Phiếu sửa">
          {!list.length && <Empty testid="sc-none" title={q ? 'Không tìm thấy phiếu' : 'Không có phiếu ở mục này'} act={q ? <button className="btn" data-testid="sc-unf" onClick={() => setQ('')}>Xoá ô tìm</button>
            : <button className="btn" onClick={() => setDlg({ k: 'new' })}><Plus />Tiếp nhận sửa / BH</button>}>{q ? 'Thử SĐT, số SC / HĐ, hoặc xem mục Tất cả.' : 'Khách mang đồ tới thì tiếp nhận để theo dõi từng bước.'}</Empty>}
          {list.map((x) => { const op = x.items.filter((i) => !SHUT.includes(i.st)), tg = tagsOf(x);
            const tho = [...new Set(op.map((i) => i.who).filter(Boolean))].map((wh) => ppl?.users.find((u) => u.id === wh)?.name).filter(Boolean);
            return <button key={x.no} role="option" aria-selected={x.no === s?.no} data-sc={x.no} onClick={() => setSel(x.no)}
              className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 w-full text-left px-2.5 py-2 border-b border-line last:border-0 cursor-pointer hover:bg-surface-2 ${x.no === s?.no ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
              <span className="truncate"><b>{x.no}</b> · {x.name}</span><span className="text-[11px] text-muted whitespace-nowrap self-center">hẹn {henT(x.hen)}</span>
              <span className="col-span-2 flex flex-wrap gap-1 min-w-0 py-0.5" data-testid="sc-tags">{tg.slice(0, 2).map((t, j) => <span key={j} className={`tag max-w-full truncate ${t.c}`} data-testid={j ? undefined : 'sc-nx'}>{t.t}</span>)}
                {tg.length > 2 && <span className="tag" title={tg.slice(2).map((t) => t.t).join(' · ')}>+{tg.length - 2}</span>}</span>
              <span className="col-span-2 truncate text-[11.5px] text-muted">{partLbl(x) && <b data-testid="sc-part">{partLbl(x)} · </b>}{x.items.length} món · {x.items.map(itName).join(', ')}{x.items.map(layTxt).filter(Boolean).slice(0, 1).map((t) => ' · ' + t)}</span>
              <span className="col-span-2 truncate text-[11px] text-muted" data-upd>{op.some((i) => i.st === 'nhan' || i.st === 'kiem') ? (tho.length ? 'thợ ' + tho.join(', ') : 'chưa giao thợ') + ' · ' : ''}cập nhật {ago(Date.parse(lastLog(x).at))} · {lastLog(x).by}</span></button>; })}
        </div>
        {s && <div className={`min-w-0 ${sel ? '' : 'max-lg:hidden'}`}><Detail key={s.no} all={res.data ?? []} s={s} bg0={s.no === open ? bgI : undefined} back={() => setSel(null)} set={set} onTem={(mau) => setDlg({ k: 'tem', mau })} onTra={() => setDlg({ k: 'tra' })} /></div>}
      </div>
      {dlg?.k === 'new' && <ScNew onClose={() => setDlg(null)} onDone={(x) => { setSel(x.no); setGf('all'); void qc.invalidateQueries({ queryKey: ['sc'] }); }} />}
      {dlg?.k === 'tem' && s && <TemBox s={s} mau0={dlg.mau} onClose={() => setDlg(null)} set={set} />}
      {dlg?.k === 'tra' && s && <TraBox s={s} onClose={() => setDlg(null)} set={set} />}
      {dlg?.k === 'kiem' && <KiemBox onClose={() => { setDlg(null); void qc.invalidateQueries({ queryKey: ['sc'] }); }} />}
    </div>
  );
}

/* DV-3 ảnh tình trạng của món: dãy ảnh (thêm ở mọi bước), Chủ / Người nhà ẩn ảnh + Giữ ảnh; ngày tự xoá / "n ảnh đã tự xoá" */
const AT: Record<string, string> = { nhan: 'lúc nhận', tra: 'lúc trả' };
const hm = (iso: string) => { const d = new Date(iso), p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };
/* DV-6C1 dòng ảnh: nhãn + số đếm, một hàng cùng cỡ, điện thoại vuốt ngang */
const PhRow = ({ t, n, children }: { t: string; n: number; children: React.ReactNode }) => <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-1.5 items-start">
  <span className="text-[11.5px] text-muted leading-tight">{t}<br /><span className="num">{n} / 6</span></span>{children}</div>;
function ItPhotos({ s, it, set }: { s: Sc; it: ScItem; set: (x: Sc) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', [busy, setBusy] = useState(false);
  /* DV-16 D6: món đang ở ngoài (đã gửi đi) → không chụp được, ảnh đã có thu gọn một dòng */
  const out = it.st === 'hang' && !atShop(it), ps = (s.photos ?? []).filter((p) => p.kind === 'tt' && p.i === it.i), now = out ? '' : it.st === 'nhan' ? 'nhan' : 'sau';
  const due = s.due?.[String(it.i)];
  const run = async (f: () => Promise<Sc>, t: string) => { if (busy) return; setBusy(true); try { set(await f()); pos.toast(t); } catch (e) { pos.toast('Chưa được: ' + msg(e)); } setBusy(false); };
  const row = (k: 'nhan' | 'sau', t: string) => {
    const rs = ps.filter((p) => (p.st === 'nhan') === (k === 'nhan')), live = rs.filter((p) => !p.gone), gone = rs.filter((p) => p.gone), on = k === now;
    if (!rs.length && !on) return null;
    const pics = live.filter((p) => mgr || !p.hid).map((p) => ({ id: p.id, hid: p.hid, sm: hm(p.at), cap: `${AT[p.st] ?? 'lúc sửa'} · ${p.by} · ${hm(p.at)}` }));
    return <PhRow t={t} n={live.length}><Strip row testid={'it-ph-' + it.i + (on ? '' : '-' + k)} title={`${code(s.no, it.i)} · ${t}`} label={`Ảnh ${t.toLowerCase()} ${code(s.no, it.i)}`} pics={pics} nHid={mgr ? 0 : live.length - pics.length}
      gone={gone.length ? `${gone.length} ảnh đã tự xoá ${ddm(gone[gone.length - 1].gone!)}` : undefined}
      onAdd={on && live.length < 6 ? (bs) => void run(async () => { const up = await scApi.photo(s.no, it.i, bs.map((b) => b.blob)); return { ...s, photos: [...(s.photos ?? []), ...up] }; }, `${code(s.no, it.i)}: đã lưu ${bs.length} ảnh`) : undefined}
      onHide={mgr ? (p) => void run(() => scApi.hide(p.id!, !p.hid), (p.hid ? 'Đã hiện lại' : 'Đã ẩn') + ' ảnh · ghi nhật ký') : undefined} /></PhRow>;
  };
  if (out) { const n = ps.filter((p) => !p.gone).length, sn = ps.filter((p) => !p.gone && p.st === 'nhan').length;
    return n ? <details className="text-[12.5px]" data-testid="it-ph"><summary className="cursor-pointer min-h-11 sm:min-h-0 flex items-center text-muted">Ảnh lúc nhận {sn}{n > sn ? ` · lúc sửa ${n - sn}` : ''} ▸</summary>
      <div className="flex flex-col gap-1 mt-1">{row('nhan', 'Lúc nhận')}{row('sau', 'Lúc sửa / trả')}</div></details> : null; }
  return <div className="flex flex-col gap-1" data-testid="it-ph">
    {row('nhan', 'Lúc nhận')}{row('sau', 'Lúc sửa / trả')}
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
      <span data-testid="it-due">{it.keep ? 'Đang giữ ảnh: không tự xoá' : due ? `Ảnh tự xoá ngày ${due.slice(8, 10)}/${due.slice(5, 7)}/${due.slice(0, 4)}` : 'Ảnh tự xoá sau khi trả khách / hết hạn giữ hàng'}</span>
      {mgr && <button className="btn sm" data-testid="it-keep" aria-pressed={!!it.keep} disabled={busy} onClick={() => void run(() => scApi.keep(s.no, it.i, !it.keep), it.keep ? 'Bỏ giữ ảnh · ghi nhật ký' : 'Đang giữ ảnh: không tự xoá · ghi nhật ký')}>{it.keep ? 'Bỏ giữ ảnh' : 'Giữ ảnh (đang khiếu nại)'}</button>}
    </div>
  </div>;
}

/* Ảnh lúc trả khách của phiếu (không gắn món): giấy xác nhận đã ký (DV-5), người nhận / giấy tờ (phiếu trước DV-5) · không có thì không hiện */
function RecvPhotos({ s, set }: { s: Sc; set: (x: Sc) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', ps = (s.photos ?? []).filter((p) => p.kind !== 'tt'), live = ps.filter((p) => !p.gone), gone = ps.filter((p) => p.gone);
  if (!ps.length) return null;
  const lots = [...new Set(ps.map((p) => p.lot ?? 0))].sort((x, y) => x - y);
  return <div className="flex flex-col gap-1 text-[12.5px]" data-testid="sc-recv"><b>Ảnh lúc trả khách</b>
    {lots.map((l) => { const ls = live.filter((p) => (p.lot ?? 0) === l), pics = ls.filter((p) => mgr || !p.hid).map((p) => ({ id: p.id, hid: p.hid, sm: hm(p.at), cap: `${p.kind === 'xn' ? 'giấy xác nhận' : 'người nhận'} · ${p.by} · ${hm(p.at)}` })), g = gone.filter((p) => (p.lot ?? 0) === l);
      return <div key={l} className="flex flex-col gap-0.5" data-lot={l}><span className="text-[11.5px] text-muted">{l ? `Lần ${l}: ${s.items.filter((x) => x.lot === l).map((x) => code(s.no, x.i)).join(', ')}` : 'Chưa gắn lần trả'}</span>
        <Strip row testid={'sc-recv-ph-' + l} title={l ? `Giấy xác nhận lần ${l}` : 'Ảnh lúc trả khách'} label="Ảnh lúc trả khách" pics={pics} nHid={mgr ? 0 : ls.length - pics.length} gone={g.length ? `${g.length} ảnh đã tự xoá ${ddm(g[g.length - 1].gone!)}` : undefined}
          onHide={mgr ? (p) => void scApi.hide(p.id!, !p.hid).then(set, (e) => pos.toast('Chưa được: ' + msg(e))) : undefined} /></div>; })}</div>;
}

function Detail({ s, all, bg0, back, set, onTem, onTra }: { s: Sc; all: Sc[]; bg0?: number; back: () => void; set: (x: Sc) => void; onTem: (m: Mau) => void; onTra: () => void }) {
  const pos = usePos(), ppl = usePpl().data, g = gOf(s), me = useSession().me;
  const [busy, setBusy] = useState(false), [bg, setBg] = useState<number | null>(bg0 != null && s.items[bg0]?.st === 'cho' && pos.can('bg_sc') ? bg0 : null), [who, setWho] = useState<{ i: number; a: 'dong' | 'sua' | 'doi' | 'bhd' | 'xong'; b?: Record<string, unknown> } | null>(null);
  const [ask, setAsk] = useState<{ i: number; k: 'ok' | 'no' | 'doi' } | null>(null), [ps, setPs] = useState<number | null>(null); /* DV-8 */
  const [lv, setLv] = useState<ScItem | null>(null), [de, setDe] = useState<number | null>(null), [bhf, setBhf] = useState<number | null>(null) /* DV-13 */, [tl, setTl] = useState<ScItem | null>(null), [why, setWhy] = useState('');
  const [sh, setSh] = useState<ScItem | null>(null), [cp, setCp] = useState<{ i: number; t: string } | null>(null); /* DV-9C6 */
  const [fm, setFm] = useState<{ i: number; k: 'gui' | 've' | 'doi' | 'xl' | 'cost' | 'cost2' | 'gk' | 'nccd' | 'ngoai' | 'ngbg' | 'goi' | 'doih' | 'tvsc' | 'colk' } | null>(null), [henE, setHenE] = useState<string | null>(null), [c6f, setC6f] = useState<{ i: number; to: Exclude<C6St, 'cg'> } | null>(() => { /* GN-1 Việc cần làm → mở sẵn bước kế: nhân viên Đã đóng gói · Chủ / Người nhà Gửi đi */
    const x = bg0 != null ? s.items[bg0] : undefined, m = pos.role !== 'nv';
    return x?.st === 'hang' && x.ext?.c6 === 'cg' ? { i: x.i, to: m ? 'di' : 'dg' } : x?.st === 'hang' && x.ext?.c6 === 'dg' && m ? { i: x.i, to: 'di' } : null;
  }), mgr = pos.role !== 'nv', bq = pos.can('bg_sc'); /* QNV: nhân viên được tick Báo giá sửa chữa */
  /* DV-C2: gọi máy chủ, cập nhật phiếu, báo lỗi (máy chủ kiểm quyền / căn cứ / PIN) */
  const [dng, setDng] = useState<ScItem | null>(null), [sdt, setSdt] = useState(false), [tx, setTx] = useState(false); /* DV-15 */
  const run = async (f: () => Promise<Sc>, t: string) => { if (busy) return false; setBusy(true);
    try { set(await f()); pos.toast(t); setBusy(false); return true; } catch (e) { pos.toast('Chưa được: ' + msg(e)); setBusy(false); return false; } };
  const bo = (it: ScItem) => pos.askPin(`Khách bỏ ${code(s.no, it.i)}: căn cứ quá hạn giữ hàng hoặc liên hệ "Khách xác nhận bỏ" · cần PIN Chủ`,
    (tok) => void run(() => scApi.bo(s.no, { i: it.i, appr: tok }), `${code(s.no, it.i)}: Khách bỏ · chờ Chủ xử lý`).then((ok) => ok && pos.role === 'chu' && setFm({ i: it.i, k: 'xl' })));
  const nm = (w: string) => (w ? [...(ppl?.users ?? []).map((u) => ({ id: u.id, n: u.name })), ...(ppl?.partners ?? []).map((p) => ({ id: p.id, n: p.name }))].find((x) => x.id === w)?.n ?? '' : '');
  const go = async (i: number, a: string, b: Record<string, unknown> = {}) => {
    if (busy) return; setBusy(true);
    try { const x = await scApi.step(s.no, { i, a, ...b }); set(x); pos.toast(`${code(s.no, i)}: ${ST[x.items[i].st]}`); } catch (e) { pos.toast('Chưa chuyển được: ' + msg(e)); }
    setBusy(false);
  };
  const done = s.items.filter((x) => DONE.includes(x.st));
  /* NV-5 Q4: nhân viên không gửi ngoài, chỉ đề nghị (vào Việc cần làm của Chủ / Người nhà) */
  const dngB = (it: ScItem) => (it.dng?.at ? null : <button className="btn" data-go="dng" onClick={() => setDng(it)}>Đề nghị gửi ngoài</button>);
  return <div className="rounded-lg border border-line bg-surface p-2.5 flex flex-col gap-2 min-w-0" data-testid="sc-det">
    {dng && <DngBox s={s} it={dng} onClose={() => setDng(null)} onOk={(why) => void run(() => scApi.step(s.no, { i: dng.i, a: 'dng', why }), 'Đã gửi đề nghị gửi ngoài cho Chủ / Người nhà').then((ok) => ok && setDng(null))} />}
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <button className="btn ghost sm lg:hidden" data-testid="sc-back" onClick={back}>‹ Danh sách</button>
      <b className="text-[18px]">{s.no}</b><span className="text-[12.5px] min-w-0 truncate">{s.name} · <span className="num whitespace-nowrap">{s.phone}</span></span>
      {/* DV-15 W4: "+n số" (bấm xem) · Sửa SĐT (mọi vai trò, nhật ký) */}
      {!!s.phones?.length && <button type="button" className="tag cursor-pointer hit" data-testid="sc-tels" aria-expanded={tx} title={s.phones.map((p) => p.n + (p.lb ? ` (${p.lb})` : '')).join(' · ')} onClick={() => setTx(!tx)}>+{s.phones.length} số</button>}
      <button className="btn ghost sm" id="sc-sdt" onClick={() => setSdt(true)}>Sửa SĐT</button>
      {sdt && <SdtBox s={s} onClose={() => setSdt(false)} onOk={(b) => void run(() => scApi.sdt(s.no, b), 'Đã sửa SĐT phiếu (ghi nhật ký)').then((ok) => ok && setSdt(false))} />}
      {henE == null ? <span className="text-[12px] text-muted whitespace-nowrap inline-flex items-center gap-1" data-testid="sc-hen">hẹn {s.hen ? henT(s.hen) : 'sau khi kiểm tra'}
        {s.items.some((x) => !SHUT.includes(x.st)) && <button className="btn ghost sm" id="sc-hen-e" onClick={() => setHenE(s.hen || plusD(3))}>Đổi hẹn</button>}</span>
        : <span className="inline-flex flex-wrap items-center gap-1"><input id="sc-hen-d" type="date" className="fld !h-8 !w-40" autoFocus min={plusD(0)} aria-label="Hẹn trả" value={henE} onChange={(e) => setHenE(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (document.getElementById('sc-hen-ok') as HTMLButtonElement)?.click(); } if (e.key === 'Escape') { e.stopPropagation(); setHenE(null); } }} />
          <button className="btn sm pri" id="sc-hen-ok" disabled={busy} onClick={() => { const it0 = s.items.find((x) => !SHUT.includes(x.st))!; const h = henE; setHenE(null); void go(it0.i, 'hen', { hen: h }); }}>Lưu hẹn</button>
          <button className="btn sm" onClick={() => { const it0 = s.items.find((x) => !SHUT.includes(x.st))!; setHenE(null); void go(it0.i, 'hen', { hen: '' }); }}>Hẹn sau kiểm tra</button></span>}<span className="flex-1" />
      <Drop right testid="sc-in" title="In phiếu tiếp nhận · tem" className="btn sm" label={<><Printer />In ▾</>}>{/* SCX-1 C5 */}
        <Item testid="sc-in-tn" onClick={() => void import('./scPrint').then((m) => sendPrint({ html: m.tnHtml(s), dev: 'k80', title: 'phiếu tiếp nhận ' + s.no, ref: s.no }, pos.toast).then(pos.toast))}><Printer />In phiếu tiếp nhận</Item>
        <Item testid="sc-tem" onClick={() => onTem('noi')}><Tag />In tem</Item>
      </Drop>
    </div>
    {tx && !!s.phones?.length && <div className="text-[12.5px] flex flex-wrap gap-x-3 gap-y-1 -mt-1" data-testid="sc-tels-l">{telsOf(s).map(([t, lb]) => <a key={t} className="num underline whitespace-nowrap" href={'tel:' + t.replace(/\s/g, '')}>{t}{lb ? ` (${lb})` : ''}</a>)}</div>}
    {s.items.map((it) => {
      /* người dùng 2026-12-07 (SC gửi NCC chưa báo giá mà các bước đánh ✓ "Báo giá sửa"): gửi ngoài để bên ngoài kiểm + báo giá (DV-10C2, ext.ph) có thứ tự riêng:
         kiểm → Ở ngoài · kiểm & báo giá → Báo giá sửa → Ở ngoài · sửa → xong; bước ở ngoài ghi rõ đang ở đâu (chờ gửi / trên xe / ở NCC / đang về) */
      const ext = !!it.ext?.to, ph = it.kind === 'sc' ? it.ext?.ph : undefined;
      const steps: string[] = it.tv ? ['nhan', ...(it.st === 'lk' || s.logs.some((l) => l.i === it.i && l.ev === 'lk') ? ['lk'] : []), 'xl', 'xong', 'tra'] /* DV-16 D7 Thay vật tư · DV-17 thiếu kho */ : ph ? ['nhan', 'kiem', 'ngk', 'bg', 'ngs', 'xong', 'tra']
        : ['nhan', 'kiem', ...(it.kind === 'sc' ? [...(it.de?.at ? ['cho'] : []), 'bg', 'xl'] : ext ? [] : [...(it.de?.at ? ['cho'] : []), ...(it.lk.some((x) => x.m === 'tinh') ? ['bg'] : []), 'xl']), ...(ext ? ['hang'] : []), 'xong', 'tra'];
      const now = DONE.includes(it.st) || it.st === 'bo' ? 'xong' : SHUT.includes(it.st) ? 'tra' : !ph ? it.st : it.st === 'hang' ? (ph === 'sua' ? 'ngs' : 'ngk') : it.st === 'kiem' && ph === 'bao' ? 'bg' : it.st === 'xl' ? 'ngs' : it.st;
      const ci = steps.indexOf(now), f = fm?.i === it.i ? fm.k : null;
      const where = it.st === 'hang' ? ' · ' + (it.ext?.c6 ? C6Lb(it) : 'chưa ghi đang ở xe hay NCC') : '';
      const stepLb = (k: string, cur: boolean) => (it.tv && k === 'xl' ? 'Đang thay' : k === 'bg' ? 'Báo giá sửa' : k === 'ngk' ? 'Ở ngoài · kiểm & báo giá' + (cur ? where : '') : k === 'ngs' ? 'Ở ngoài · sửa' + (cur ? where : '')
        : k === 'hang' ? ST.hang + (cur ? where : '') : k === 'tra' && SHUT.includes(it.st) ? ST[it.st] : ST[k as ScSt]);
      return <div key={it.i} className="rounded-lg border border-line p-2 flex flex-col gap-1.5" data-it={code(s.no, it.i)}>
        <div className="flex flex-wrap items-center gap-1.5">
          <b className="whitespace-nowrap">{code(s.no, it.i)}</b><span className="flex-[1_1_160px] min-w-0 truncate" title={itName(it)}>{itName(it)}</span>
          <span className="tag whitespace-nowrap" data-testid="it-kind">{kindTxt(it)}</span>{!!it.lan && <span className="tag whitespace-nowrap" data-testid="it-lan">BH lần {it.lan}</span>}{it.own && <span className="tag whitespace-nowrap" data-testid="it-own">HĐ của {it.own}</span>}<span className={`tag whitespace-nowrap ${it.st === 'tra' ? 'ok' : DONE.includes(it.st) ? 'warn' : ''}`} data-testid="it-st">{stTxt(it)}</span>{ktLv(it) && <span className={`tag whitespace-nowrap ${ktLv(it) === 'r' ? 'bad' : ktLv(it) === 'y' ? 'warn' : ''}`} data-testid="it-age" data-lv={ktLv(it)}>{it.st === 'nhan' ? 'chờ kiểm' : 'đang kiểm'} {agoT(it)}</span>}
        </div>
        <ol className="flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] m-0 p-0 list-none" aria-label="Các bước">{steps.map((k, j) => <li key={k} aria-current={j === ci ? 'step' : undefined}
          className={`${j === ci ? 'font-bold underline min-w-0 [overflow-wrap:anywhere]' : 'whitespace-nowrap'} ${j < ci || j === ci ? '' : 'text-muted'}`}>{j < ci ? '✓ ' : `${j + 1} `}{stepLb(k, j === ci)}</li>)}</ol>
        {it.st === 'hang' && it.ext && <OutBlk s={s} it={it} mgr={mgr} run={run} />}
        {it.tv && it.st === 'lk' && (() => { const l = tvLow(it.lk), n = day(it.stAt); /* DV-17 W2 */
          return <div className="text-[12.5px] flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0" data-testid="it-tvlk">
            {l.length ? <span className="min-w-0 [overflow-wrap:anywhere]">Thiếu: <b>{lowTxt(l)}</b></span> : <span className="text-muted">Kho đã đủ vật tư: bấm "Đã có linh kiện" để thay</span>}
            {n > 0 && <span className={`tag whitespace-nowrap ${n >= 2 ? 'bad' : ''}`}>chờ {n} ngày</span>}</div>; })()}
        {c6f?.i === it.i ? <C6Form it={it} to={c6f.to} onDone={() => setC6f(null)}
            peers={!mgr ? [] /* GN-1: nhân viên không thấy nơi gửi → không gộp lô */ : all.flatMap((x) => x.items.filter((y) => !(x.no === s.no && y.i === it.i) && y.st === 'hang' && y.ext?.to === it.ext?.to && !!y.ext?.c6 && C6_PRE[c6f.to].includes(y.ext.c6)).map((y) => ({ no: x.no, it: y })))}
            onSave={({ extra, ...b }) => run(async () => { const r = await scApi.c6({ ...b, items: [{ no: s.no, i: it.i }, ...(extra as string[]).map((k) => ({ no: k.replace(/-\d+$/, ''), i: +k.split('-').pop()! - 1 }))] });
              r.scs.filter((x) => x.no !== s.no).forEach(set); return r.scs.find((x) => x.no === s.no) ?? s; }, `${code(s.no, it.i)}: ${C6[c6Next(c6f.to, b.how as string)]}${(extra as string[]).length ? ` · cả lô ${(extra as string[]).length + 1} món` : ''}`)} />
          : f === 'gk' ? <GkForm s={s} it={it} run={run} onDone={() => setFm(null)} />
          : f === 'cost' ? <CostForm s={s} it={it} run={run} onDone={() => setFm(null)} /> : f === 'cost2' ? <CostFixForm s={s} it={it} run={run} onDone={() => setFm(null)} /> : f === 'nccd' ? <NccDoiForm s={s} it={it} run={run} onDone={() => setFm(null)} /> : f === 'gui' || f === 'ngoai' ? <GuiForm s={s} it={it} run={run} ngoai={f === 'ngoai'} onDone={() => setFm(null)} />
          : f === 'colk' ? <ColkBox txt={lowTxt(tvLow(it.lk))} onCancel={() => setFm(null)} onOk={() => { setFm(null); void go(it.i, 'colk'); }} />
          : f === 'tvsc' ? <TvscBox onCancel={() => setFm(null)} onOk={(why) => { setFm(null); void go(it.i, 'tvsc', { why }); }} />
          : f === 'ngbg' ? <NgbgBox onCancel={() => setFm(null)} onOk={(txt) => { setFm(null); void go(it.i, 'ngbg', { txt }); }} />
          : f === 'goi' || f === 'doih' ? <CallBox it={it} doi={f === 'doih'} onCancel={() => setFm(null)} onOk={(b) => { setFm(null); void run(() => scApi.step(s.no, { i: it.i, a: 'goi', ...b }), `${code(s.no, it.i)}: đã ghi báo khách`); }} /> : f === 've' ? <VeForm s={s} it={it} run={run} onDone={() => setFm(null)} />
          : f === 'doi' ? <DoiForm s={s} it={it} run={run} onDone={() => setFm(null)} /> : f === 'xl' && it.st === 'bo' ? <XlForm s={s} it={it} run={run} onDone={() => setFm(null)} /> :
          bhf === it.i ? <BhForm it={it} g={g} onCancel={() => setBhf(null)} onOk={(lk, appr) => { setBhf(null); const b = { lk, ...(appr ? { appr } : {}) }; if (lk.some((x) => x.m === 'tinh')) void go(it.i, 'bhd', b); else setWho({ i: it.i, a: 'bhd', b }); }} /> :
          de === it.i ? <DeForm it={it} onCancel={() => setDe(null)} onOk={(b) => { setDe(null); void go(it.i, 'de', b); }} /> :
          bg === it.i ? <BgForm it={it} g={g} onCancel={() => setBg(null)} onOk={(cong, lk, _w, kt) => { setBg(null); void go(it.i, 'bg', { cong, lk, kt, amts: lk.map((x) => lkAmt(x, g)) }); }} /> :
          ps === it.i ? <BgForm it={it} g={g} ps onCancel={() => setPs(null)} onOk={(cong, lk, why) => { setPs(null); void go(it.i, 'ps', { cong, lk, why, amts: lk.map((x) => lkAmt(x, g)) }); }} /> :
          ask?.i === it.i ? <AskBox it={it} hen0={s.hen} k={ask.k} mgr={mgr} bq={bq} onCancel={() => setAsk(null)} onOk={(b) => { const k = ask.k; setAsk(null);
            if (k === 'no') void go(it.i, 'tu', b); else setWho({ i: it.i, a: k === 'ok' ? 'dong' : 'doi', b }); }} /> :
          <div className="flex flex-wrap gap-1.5 [&>.pri]:order-first max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:bg-surface max-lg:py-1.5" data-testid="it-acts">{/* SCX-1 C4: nút chính ngay dưới dải bước · điện thoại dính đáy khi thẻ món đang xem */}
            {it.st === 'nhan' && <button className="btn pri" data-go="kiem" disabled={busy} onClick={() => void go(it.i, 'kiem')}>KIỂM TRA</button>}
            {it.st === 'cho' && it.kind === 'bh' && (mgr ? <><button className="btn pri" data-go="bhd" onClick={() => setBhf(it.i)}>DUYỆT LINH KIỆN BẢO HÀNH</button>
              <button className="btn" data-go="tl" onClick={() => { setWhy(''); setTl(it); }}>Trả lại đề nghị</button></>
              : <><button className="btn" data-go="de" onClick={() => setDe(it.i)}>Sửa đề nghị</button><span className="text-[11.5px] text-muted self-center">Chờ Chủ duyệt linh kiện</span></>)}
            {it.st === 'cho' && it.kind === 'sc' && (bq ? <><button className="btn pri" data-go="bg" onClick={() => setBg(it.i)}>BÁO GIÁ SỬA</button>
              <button className="btn" data-go="tl" onClick={() => { setWhy(''); setTl(it); }}>Trả lại đề nghị</button></>
              : <><button className="btn" data-go="de" onClick={() => setDe(it.i)}>Sửa đề nghị</button><span className="text-[11.5px] text-muted self-center">Chờ Chủ / Người nhà báo giá</span></>)}
            {it.st === 'kiem' && (it.kind === 'sc' ? (bq ? <button className="btn pri" data-go="bg" onClick={() => setBg(it.i)}>BÁO GIÁ SỬA</button>
              : <button className="btn pri" data-go="de" onClick={() => setDe(it.i)}>ĐỀ NGHỊ LINH KIỆN</button>)
              : <>{mgr ? <button className="btn" data-go="bhd" onClick={() => setBhf(it.i)}>Thay linh kiện (miễn / tính tiền)</button> /* DV-13 */
                  : <button className="btn" data-go="de" onClick={() => setDe(it.i)}>Đề nghị linh kiện</button>}
                <button className="btn pri" data-go="sua" onClick={() => setWho({ i: it.i, a: 'sua' })}>SỬA TẠI TIỆM (chọn người sửa)</button>
                {mgr ? <button className="btn" data-go="gui" onClick={() => setFm({ i: it.i, k: 'gui' })}>Gửi ngoài</button> : dngB(it)}
                <button className="btn" data-go="doi" onClick={() => setFm({ i: it.i, k: 'doi' })}>Đổi mới</button></>)}
            {it.st === 'bg' && <><button className="btn pri" data-go="dong" onClick={() => setAsk({ i: it.i, k: 'ok' })}>KHÁCH ĐỒNG Ý → SỬA</button>
              <button className="btn" data-go="tu" disabled={busy} onClick={() => setAsk({ i: it.i, k: 'no' })}>Khách từ chối</button>
              {(it.bgs?.length ?? 0) > 0 && <button className="btn" data-go="pbg" onClick={() => void import('./scPrint').then((m) => sendPrint({ html: m.bgHtml(s, it, lkN), dev: 'k80', title: `báo giá ${code(s.no, it.i)} lần ${it.bgs!.length}`, ref: `${code(s.no, it.i)}-bg${it.bgs!.length}` }, pos.toast).then(pos.toast))}><Printer />In phiếu báo giá</button>}
              {(it.bgs?.length ?? 0) > 0 && <><button className="btn" data-go="copy" onClick={() => { const t = bgTxt(s, it, lkN); setCp({ i: it.i, t }); /* DV-9C6 */
                (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => pos.toast('Đã chép tin gửi khách: dán vào Zalo / tin nhắn'), () => pos.toast('Máy chặn chép: bôi đen tin bên dưới rồi Ctrl+C')); }}><ClipboardCopy />Chép tin gửi khách</button>
                <button className="btn" data-go="sheet" onClick={() => setSh(it)}><Eye />Xem phiếu để chụp</button></>}</>}
            {it.st === 'xl' && (it.tv ? <><button className="btn pri" data-go="xong" disabled={busy} onClick={() => setWho({ i: it.i, a: 'xong' })}>ĐÃ THAY XONG</button>
              <button className="btn" data-go="tvsc" disabled={busy} onClick={() => setFm({ i: it.i, k: 'tvsc' })}>Chuyển sang Sửa chữa</button></>
              : <button className="btn pri" data-go="xong" disabled={busy} onClick={() => void go(it.i, 'xong')}>ĐÃ XONG</button>)}
            {it.st === 'xl' && it.kind === 'sc' && !it.tv && <button className="btn" data-go="ps" onClick={() => (bq ? setPs(it.i) : setDe(it.i))}>{bq ? 'Phát sinh · báo giá lại' : 'Đề nghị phát sinh'}</button>}
            {it.st === 'xl' && !it.tv && (mgr ? it.kind === 'sc' && <button className="btn" data-go="gui" onClick={() => setFm({ i: it.i, k: 'gui' })}>Gửi ngoài</button> : dngB(it))}
            {it.st === 'tu' && it.kind === 'sc' && (it.bgs?.length ?? 0) > 0 && <button className="btn pri" data-go="doi" onClick={() => setAsk({ i: it.i, k: 'doi' })}>Khách đổi ý → Sửa</button>}
            {it.st === 'kiem' && it.kind === 'sc' && !ext && (mgr ? <button className="btn" data-go="ngoai" onClick={() => setFm({ i: it.i, k: 'ngoai' })}>Gửi ngoài (chờ báo giá)</button> : dngB(it))}
            {/* SN-1 W0: bắt buộc Gửi đi → Nhận về; Đã đóng gói / NCC đã nhận / Đang chuyển về là ghi thêm */}
            {mgr && it.st === 'hang' && (it.ext?.c6 === 'cg' || it.ext?.c6 === 'dg') && <button className="btn pri" data-go="c6-di" onClick={() => setC6f({ i: it.i, to: 'di' })}>GỬI ĐI</button>}
            {it.st === 'hang' && it.ext?.c6 === 'cg' && <button className={`btn ${mgr ? '' : 'pri'}`} data-go="c6-dg" onClick={() => setC6f({ i: it.i, to: 'dg' })}>Đã đóng gói</button>}
            {mgr && it.st === 'hang' && it.ext?.c6 === 'di' && <button className="btn pri" data-go="c6-ncc" onClick={() => setC6f({ i: it.i, to: 'ncc' })}>NCC đã nhận</button>}
            {mgr && it.st === 'hang' && (it.ext?.c6 === 'di' || it.ext?.c6 === 'ncc') && it.ext.ph !== 'gia' && <button className="btn" data-go="c6-ve" onClick={() => setC6f({ i: it.i, to: 've' })}>Đang chuyển về</button>}
            {mgr && it.st === 'hang' && it.ext?.ph === 'gia' && <button className="btn pri" data-go="ngbg" onClick={() => setFm({ i: it.i, k: 'ngbg' })}>GHI BÁO GIÁ BÊN NGOÀI</button>}
            {it.st === 'lk' && <button className="btn pri" data-go="colk" disabled={busy} onClick={() => (it.tv && tvLow(it.lk).length ? setFm({ i: it.i, k: 'colk' }) : void go(it.i, 'colk'))}>ĐÃ CÓ LINH KIỆN → {it.tv ? 'THAY' : 'SỬA'}</button>}
            {it.st === 'lk' && it.tv && <button className="btn" data-go="tvsc" disabled={busy} onClick={() => setFm({ i: it.i, k: 'tvsc' })}>Chuyển sang Sửa chữa</button>}
            {mgr && ((it.st === 'hang' && it.ext?.c6 !== 'cg' && it.ext?.c6 !== 'dg') || (ext && !it.ext!.back && ['kiem', 'bg', 'tu'].includes(it.st))) && <button className={`btn ${it.st === 'hang' && it.ext?.ph !== 'gia' && it.ext?.c6 !== 'di' ? 'pri' : ''}`} data-go="ve" onClick={() => setFm({ i: it.i, k: 've' })}>{it.st === 'hang' ? 'NHẬN VỀ (quét tem)' : 'Nhận về (quét tem)'}</button>}
            {mgr && it.ext?.d && !SHUT.includes(it.st) && !atShop(it) && <button className={`btn ${gkMiss(it).length ? 'pri' : ''}`} data-go="gk" onClick={() => setFm({ i: it.i, k: 'gk' })}>Giá khách{gkMiss(it).length ? ` · ${gkMiss(it).length} chưa gõ` : ''}</button>}{/* DV-19 W1 */}
            {mgr && it.ext?.back && !it.ext.cost && <button className={`btn ${it.ext.wait ? 'pri' : ''}`} data-go="cost" onClick={() => setFm({ i: it.i, k: 'cost' })}>Ghi tiền hãng</button>}
            {/* DV-16 D2: việc ít dùng gom vào ⋯ (In lại phiếu gửi, Sửa tiền hãng, Đang chuyển về khi bên ngoài chưa báo giá) */}
            {mgr && ((it.st === 'hang' && (pgMay() !== '0' || ((it.ext?.c6 === 'di' || it.ext?.c6 === 'ncc') && it.ext.ph === 'gia'))) || (it.ext?.back && (it.ext.cost ?? 0) > 0 && !it.ext.ref?.startsWith('x:'))) && <Drop right testid={'it-more-' + it.i} title="Việc khác" className="btn" label={<span aria-label="Việc khác">⋯</span>}>
            {mgr && it.st === 'hang' && (it.ext?.c6 === 'di' || it.ext?.c6 === 'ncc') && it.ext.ph === 'gia' && <button className={MI} role="menuitem" data-close="" data-go="c6-ve" onClick={() => setC6f({ i: it.i, to: 've' })}>Đang chuyển về (chưa báo giá)</button>}
            {mgr && it.st === 'hang' && pgMay() !== '0' && <button className={MI} role="menuitem" data-close="" data-go="pg" onClick={() => void import('./scPrint').then((m) => sendPrint({ html: m.guiHtml(s, it, pgMay() === 'a4'), dev: pgMay() === 'a4' ? 'a4' : 'k80', title: 'phiếu gửi sửa ' + code(s.no, it.i), ref: code(s.no, it.i) + '-pg' }, pos.toast).then(pos.toast))}><Printer />In lại phiếu gửi</button>}
            {mgr && it.ext?.back && (it.ext.cost ?? 0) > 0 && !it.ext.ref?.startsWith('x:') && <button className={MI} role="menuitem" data-close="" data-go="cost2" onClick={() => setFm({ i: it.i, k: 'cost2' })}>Sửa tiền hãng</button>}{/* SN-1 W4 */}
            </Drop>}
            {mgr && DONE.includes(it.st) && <button className="btn" data-go="bo" disabled={busy} onClick={() => bo(it)}>Khách bỏ hàng</button>}
            {pos.role === 'chu' && it.st === 'bo' && <button className="btn pri" data-go="xl" onClick={() => setFm({ i: it.i, k: 'xl' })}>XỬ LÝ HÀNG KHÁCH BỎ</button>}
            {it.st === 'bo' && pos.role !== 'chu' && <span className="text-[11.5px] text-muted">Khách bỏ · chờ Chủ xử lý (nhập kho / huỷ)</span>}
            {mgr && it.doi?.old === 'ncc' && !it.doi.ncc && <button className="btn" data-go="tncc" disabled={busy} onClick={() => void run(() => scApi.step(s.no, { i: it.i, a: 'tncc' }), `${code(s.no, it.i)}: món cũ đã gửi trả NCC`)}>Món cũ đã gửi trả NCC</button>}
            {mgr && it.doi?.old === 'ncc' && it.doi.ncc && !it.doi.kq && <button className="btn pri" data-go="nccd" onClick={() => setFm({ i: it.i, k: 'nccd' })}>NCC XỬ LÝ MÓN CŨ</button>}{/* SN-1 W5 */}
            {DONE.includes(it.st) && <button className={`btn ${it.goi === null ? 'pri' : ''}`} data-go="goi" disabled={busy} onClick={() => setFm({ i: it.i, k: 'goi' })}>{it.goi === null ? 'Ghi gọi khách' : 'Ghi gọi lại'}</button>}
            {DONE.includes(it.st) && lay(it).hen && <button className="btn" data-go="doih" disabled={busy} onClick={() => setFm({ i: it.i, k: 'doih' })}>Dời hẹn</button>}
            {(it.st === 'nhan' || it.st === 'kiem') && (mgr || s.by === me?.name) && !me?.kt && <Drop testid={'giao-' + it.i} title="Giao / đổi thợ kiểm tra (ghi nhật ký)" className="btn" label={<>{it.who ? `Thợ: ${nm(it.who) || '…'}` : 'Giao thợ'} ▾</>}>
              {(ppl?.users ?? []).map((u) => <Item key={u.id} testid={'giao-u'} onClick={() => void run(() => scApi.step(s.no, { i: it.i, a: 'giao', who: u.id }), `${code(s.no, it.i)}: giao ${u.name} kiểm tra`)}>{it.who === u.id ? <b>{u.name}</b> : u.name}</Item>)}
              {it.who && <Item testid="giao-bo" onClick={() => void run(() => scApi.step(s.no, { i: it.i, a: 'giao', who: '' }), `${code(s.no, it.i)}: bỏ giao thợ`)}>Bỏ giao (thợ bấm "Tôi làm")</Item>}</Drop>}
            {(it.st === 'nhan' || it.st === 'kiem' || it.st === 'cho' || it.st === 'xl' || it.st === 'lk') && !(it.st === 'kiem' && ext && !it.ext!.back) && <button className="btn" data-go="lv" disabled={busy} onClick={() => setLv(it)}>Khách lấy về</button>}
            {(it.st === 'kiem' || it.st === 'cho' || it.st === 'xl' || it.st === 'lk') && !(ext && !it.ext!.back) && <button className="btn" data-go="kh" disabled={busy} onClick={() => void go(it.i, 'kh')}>Không sửa được</button>}
          </div>}
        {cp?.i === it.i && it.st === 'bg' && <textarea readOnly className="fld !h-auto text-[12px] leading-snug" rows={Math.min(12, cp.t.split('\n').length)} aria-label="Tin gửi khách (đã chép)" data-copy value={cp.t} onFocus={(e) => e.target.select()} />}
        {it.kind === 'sc' && <ScBlocks s={s} it={it} g={g} bq={bq} />}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px]">
          {it.kind !== 'sc' && <><span className="text-muted">Lỗi / nhận</span><span>{it.loi || '—'} · nhận: {it.tt}{it.pk && ` · kèm ${it.pk}`}</span></>}
          {it.kind === 'bh' && it.lk.length > 0 && <><span className="text-muted">Linh kiện BH</span><span data-testid="it-lkbh">{it.lk.map((x) => `${lkN(x)} × ${x.q} ${x.unit}${x.m === 'tinh' ? ` · tính tiền${x.gia != null ? ' ' + fmt(x.gia) + 'đ' : ''}` : x.m === 'mien' ? ' · miễn' : ''}`).join('; ')}</span></>}
          {it.ke && <><span className="text-muted">Vị trí kệ</span><span className="whitespace-nowrap">{it.ke}</span></>}
          {it.hd && <><span className="text-muted">Theo HĐ</span><span className="whitespace-nowrap">{it.hd}</span></>}
          {it.who && <><span className="text-muted">Người sửa</span><span data-testid="it-who">{nm(it.who) || it.who}{it.tm ? ` · ${it.tm} phút` : ''}</span></>}
          {it.de?.at && (it.st === 'cho' || it.st === 'bg' || it.st === 'kiem') && <><span className="text-muted">Đề nghị</span><span data-testid="it-de"><b>{it.de.by}</b> lúc {hm(it.de.at)}: lỗi {it.de.loi || '—'}{it.de.note && <> · ghi chú: {it.de.note}</>}
            {it.st === 'cho' && <> · {(it.de.lk ?? []).map((x) => `${lkN(x)} × ${x.q} ${x.unit}`).join('; ')}</>}</span></>}
          {it.lot ? <><span className="text-muted">Đã trả</span><span data-testid="it-tra">{ddm(it.stAt)} · lần {it.lot} · {it.rv}</span></> : null}
          {it.inv && <><span className="text-muted">HĐ trả</span><span className="whitespace-nowrap">{it.inv}</span></>}
          {ext && it.st !== 'hang' && <><span className="text-muted">Gửi ngoài</span><span data-testid="it-ext">{it.ext!.to} · {HOW[it.ext!.how ?? 'tay']}{it.ext!.xe && ' ' + it.ext!.xe} · gửi {ddm(it.ext!.d!)}
            {it.ext!.back ? ` · nhận về ${ddm(it.ext!.back)} · ${{ sua: 'đã sửa', doi: 'hãng đổi mới', kh: 'không sửa được' }[it.ext!.kq!]}` : ` · ${day(it.ext!.d!) ? day(it.ext!.d!) + ' ngày' : 'hôm nay'}`}
            {it.ext!.cost != null && <> · tiền hãng / thợ <span className="num whitespace-nowrap">{fmt(it.ext!.cost)}đ</span>{it.ext!.ref?.startsWith('x:') && ' (vào sổ công)'}</>}
            {(it.ext!.wait || (mgr && it.ext!.back && it.ext!.cost == null)) && <span className="tag warn ml-1" data-testid="it-wait">Chưa ghi tiền hãng</span>}
            </span></>}
          {it.doi?.doc && <><span className="text-muted">Đổi mới</span><span data-testid="it-doi">{nameOf({ pid: it.doi.pid!, vid: it.doi.vid ?? null })} × {it.doi.q} · phiếu {it.doi.doc}{it.doi.cost != null && <> · chi phí BH <span className="num whitespace-nowrap">{fmt(it.doi.cost)}đ</span></>}
            {it.doi.end && ` · BH tính tiếp đến ${ddm(it.doi.end)}/${it.doi.end.slice(0, 4)}`} · món cũ {it.doi.old === 'ncc' ? (it.doi.kq ? ({ moi: `NCC gửi hàng mới (${it.doi.kq.doc})`, tru: `NCC trừ ${fmt(it.doi.kq.amt ?? 0)}đ (${it.doi.kq.dc})`, khong: `NCC không nhận: ${it.doi.kq.why}` } as const)[it.doi.kq.k]
              : it.doi.ncc ? `đã gửi trả NCC ${ddm(it.doi.ncc)} · chờ NCC xử lý` : 'chờ trả NCC') : 'huỷ'}</span></>}
          {it.dng?.at && <><span className="text-muted">Đề nghị</span><span data-testid="it-dng"><b>Gửi ngoài</b> · {it.dng.by}: “{it.dng.why}”{mgr ? ' · bấm Gửi NCC / hãng để gửi' : ' · chờ Chủ / Người nhà'}
            {mgr && <button className="btn sm ml-1.5" data-go="bdng" disabled={busy} onClick={() => void go(it.i, 'bdng')}>Bỏ đề nghị</button>}</span></>}
          {DONE.includes(it.st) && it.pay && <><span className="text-muted">Trả máy</span><span><span className="tag warn" data-testid="it-pay">Chờ quầy thu tiền</span></span></>}
          {it.ext?.ngbg && <><span className="text-muted">Bên ngoài báo</span><span data-testid="it-ngbg">{it.ext.ngbg}{it.st === 'kiem' && <b> · lập báo giá rồi báo khách</b>}</span></>}
          {gkDue(it).length > 0 && !SHUT.includes(it.st) && <><span className="text-muted">Sửa ngoài</span><span data-testid="it-gk">thu khách <b className="num">{fmt(gkDue(it).reduce((t, x) => t + (x.k ?? 0), 0))}đ</b> khi trả máy
            {gkMiss(it).length > 0 && <span className="tag warn ml-1">Chưa tính giá khách: {gkMiss(it).map((x) => x.n).join(', ')}</span>}</span></>}{/* DV-19 W4 */}
          {xeDue(it) > 0 && !SHUT.includes(it.st) && <><span className="text-muted">Phải thu</span><span data-testid="it-xe"><b>tiền xe {fmt(xeDue(it))}đ</b> khi trả máy (khách đã đồng ý{it.st === 'tu' || it.st === 'lv' || it.st === 'kh' ? ', vẫn thu dù không sửa' : ''})</span></>}
          {DONE.includes(it.st) && layTxt(it) && <><span className="text-muted">Hẹn lấy</span><span data-testid="it-lay">{layTxt(it)}{lay(it).qh > 0 && <span className="tag bad ml-1" data-testid="it-qh">Quá hẹn {lay(it).qh} ngày</span>}</span></>}
          {(it.calls?.length ?? 0) > 0 && <><span className="text-muted">Báo khách</span><span data-testid="it-calls">{it.calls!.length} lần · lần cuối: {CALL[it.calls![it.calls!.length - 1].kq]}{(() => { const c = it.calls![it.calls!.length - 1]; return c.d ? ' ' + ddm(c.d) : c.nhac ? ' · nhắc ' + ddm(c.nhac) : ''; })()} · {it.calls![it.calls!.length - 1].by}</span></>}
          {it.bo?.why && <><span className="text-muted">Khách bỏ</span><span data-testid="it-bo">{it.bo.why} · {it.bo.by} duyệt{it.bo.x === 'kho' ? ` · nhập kho mã ${it.bo.code} · phiếu ${it.bo.doc}` : it.bo.x === 'huy' ? ' · đã huỷ' : ''}</span></>}
        </div>
        {lay(it).last && !SHUT.includes(it.st) && <div className="alert warn flex-col !items-stretch gap-1" data-testid="it-last"><b>Gợi ý: Nhắc lấy lần cuối</b>
          <span className="text-[12px]">{lay(it).kn >= 3 ? `Gọi ${lay(it).kn} lần không được` : `Báo xong ${lay(it).xong} ngày`}: chép tin dưới gửi Zalo / SMS (phần mềm không tự gửi).</span>
          <textarea readOnly className="fld !h-auto text-[12px]" rows={3} aria-label="Tin nhắc lấy lần cuối" data-last value={lastMsg(s, it)} onFocus={(e) => e.target.select()} />
          <button className="btn sm self-start" data-go="cplast" onClick={() => { const t = lastMsg(s, it); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => pos.toast('Đã chép tin nhắc lấy lần cuối'), () => pos.toast('Máy chặn chép: bôi đen tin rồi Ctrl+C')); }}><ClipboardCopy />Chép tin nhắn</button>
          {lay(it).bo && <span className="text-[12px]" data-testid="it-bohint">Quá {svcp.bo} ngày chưa lấy: hỏi khách có bỏ không. Khách xác nhận bỏ → ghi liên hệ "Khách xác nhận bỏ" rồi "Khách bỏ hàng" (PIN Chủ). Máy không tự chuyển.</span>}</div>}
        {it.st === 'kiem' && it.de?.ret && <div className="alert warn" data-testid="it-ret"><b>{it.de.rby ?? 'Chủ'} trả lại đề nghị:</b> {it.de.ret}</div>}
        {(it.lan ?? 0) >= 3 && !SHUT.includes(it.st) && <div className="alert warn" data-testid="it-many">BH nhiều lần: cân nhắc đổi mới / báo NCC · lần trước {it.prev?.map((x) => `${x.no} (${ddm(x.d)})`).join(', ')}</div>}
        <ItPhotos s={s} it={it} set={set} />
      </div>;
    })}
    {done.length > 0 && <div className="flex flex-wrap items-center gap-2"><button className="btn pri xl" data-testid="sc-tra" onClick={onTra}>TRẢ KHÁCH ({done.length} món)</button>
      <span className="text-[11.5px] text-muted">quét món nào trả món đó · có tiền → giỏ POS thành 1 HĐ · không tiền → phiếu trả</span></div>}
    <RecvPhotos s={s} set={set} />
    <Contacts s={s} run={run} />
    <details className="text-[12px]" data-testid="sc-log"><summary className="cursor-pointer">Nhật ký phiếu ({s.logs.length}) · chỉ ghi thêm</summary>
      {s.logs.map((l, j) => <div key={j} className="border-l-2 border-line pl-2 my-0.5"><span className="num whitespace-nowrap">{new Date(l.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span> · {l.by}{l.i != null && ' · ' + code(s.no, l.i)} · {l.txt || l.ev}</div>)}
      <p className="text-muted m-0 mt-1">Quy định khách đã ký: nhắc sau {s.rule[0]} ngày · thông báo cuối sau {s.rule[1]} ngày · xử lý sau thêm {s.rule[2]} ngày.</p></details>
    {lv && <Modal ce fit size="sm" title={`Khách lấy về · ${code(s.no, lv.i)}`} onClose={() => setLv(null)} footer={<><button className="btn" onClick={() => setLv(null)}>Huỷ</button><button className="btn pri" id="lv-ok" autoFocus onClick={() => { const i = lv.i; setLv(null); void go(i, 'lv'); }}>XÁC NHẬN</button></>}>
      <div className="flex flex-col gap-1.5 text-[12.5px]" data-testid="lv-ask"><span><b>{itName(lv)}</b> chưa sửa xong, khách lấy về. Món chuyển sang chờ trả, quét tem ở hộp Trả khách.</span>
        {lv.fee ? <span>Phí kiểm tra {fmt(lv.fee)}đ thu như khách từ chối.</span> : null}
        {(lv.cong || lv.lk.length > 0) && <div className="alert warn" data-testid="lv-lk">Báo giá công {fmt(lv.cong ?? 0)}đ · {lv.lk.length} linh kiện sẽ bỏ. Linh kiện đã thay: báo Chủ quyết định, máy không tự tính tiền.</div>}</div></Modal>}
    {tl && <Modal ce fit size="sm" title={`Trả lại đề nghị · ${code(s.no, tl.i)}`} onClose={() => setTl(null)} footer={<><button className="btn" onClick={() => setTl(null)}>Huỷ</button>
      {!why.trim() && <Need t="Ghi lý do" />}<button className="btn pri" id="tl-ok" disabled={!why.trim() || busy} onClick={() => { const i = tl.i; setTl(null); void go(i, 'tl', { why }); }}>GỬI LẠI NHÂN VIÊN</button></>}>
      <label className="text-[12.5px] flex flex-col gap-1" data-testid="tl-ask">Lý do (nhân viên đọc ở món này)
        <input id="tl-why" className="fld" autoFocus maxLength={200} placeholder="VD: kiểm lại tụ đề" value={why} onChange={(e) => setWhy(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && why.trim()) { e.preventDefault(); const i = tl.i; setTl(null); void go(i, 'tl', { why }); } }} /></label></Modal>}
    {sh && <BgSheet s={s} it={sh} onClose={() => setSh(null)} />}
    {who && <WhoModal title={`Người sửa · ${code(s.no, who.i)}`} unit="lần" pay0={0} cur={(() => { const w = s.items.find((x) => x.i === who.i)?.who; return w ? { w, n: nm(w) } : undefined; })() /* NV-5: món kỹ thuật đã nhận → chọn sẵn người đó */} tm0={s.items.find((x) => x.i === who.i)?.tm || null} onClose={() => setWho(null)}
      onPick={(w) => { const x = who; setWho(null); void go(x.i, x.a, { who: w?.w ?? '', ...(w?.tm != null ? { tm: w.tm } : {}), ...x.b }); }} />} {/* DV-12C6 phút sửa */}
  </div>;
}

/* DV-9C4 chọn linh kiện: món đã có hiện "Đã chọn · N", chọn lại = cộng 1 (cùng hàng + ĐVT) */
const hadS = (lk: ScPart[], pid: string) => { const h = lk.find((x) => x.pid === pid); return h ? `Đã chọn · ${h.q} ${h.unit} · ` : ''; };
const addLk = (lk: ScPart[], k: string, say: (t: string) => void): ScPart[] => {
  const p = byId(k.split('|')[0]); if (!p) return lk;
  const j = lk.findIndex((x) => x.pid === p.id && x.unit === p.saleUnit), n = j < 0 ? [...lk, { pid: p.id, vid: null, unit: p.saleUnit, q: 1 }] : lk.map((x, i) => (i === j ? { ...x, q: x.q + 1 } : x));
  const x = n[j < 0 ? n.length - 1 : j]; say(`${lkN(x)}: ${x.q} ${x.unit}${j < 0 ? '' : ' (cộng 1)'}`); return n;
};
/* DV-9C5 bảng linh kiện thẳng cột: Linh kiện | SL | ĐVT | Thành tiền · điện thoại: tên một dòng, SL ĐVT tiền dòng dưới */
const TR = 'border-b border-line [&>td]:px-1 [&>td]:py-0.5 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] max-sm:items-center max-sm:gap-x-1.5';
/* DV-15 W4 Sửa SĐT phiếu đã lập: số chính + tối đa 2 số phụ (mọi vai trò; máy chủ ghi nhật ký "SĐT: … → …") */
function SdtBox({ s, onClose, onOk }: { s: Sc; onClose: () => void; onOk: (b: { phone: string; phones: P[] }) => void }) {
  const [ph, setPh] = useState(s.phone), [ps, setPs] = useState<P[]>(s.phones ?? []), [e, setE] = useState('');
  const ok = () => { const k = phErr(ph, ps).findIndex(Boolean);
    if (!ph.replace(/\D/g, '')) { setE('Nhập SĐT chính'); document.getElementById('sd-ph')?.focus(); return; }
    if (k >= 0) { setE(`SĐT khác ${k + 1}: ${phErr(ph, ps)[k]}`); document.getElementById(`sn-px-sd-${k}`)?.focus(); return; }
    onOk({ phone: ph.trim(), phones: phOut(ps) }); };
  return <Modal ce fit size="sm" title={'Sửa SĐT · ' + s.no} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="sd-ok" onClick={ok}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
    <div className="flex flex-col gap-2" data-testid="sd-box" onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); ok(); } }}>
      <span className="text-[12.5px]">{s.name} · chỉ đổi trên phiếu này (hồ sơ khách giữ nguyên) · ghi nhật ký</span>
      <div className="min-w-0"><label className="lbl" htmlFor="sd-ph">SĐT chính</label><input id="sd-ph" className="fld" inputMode="tel" autoFocus value={ph} onChange={(ev) => setPh(ev.target.value)} /></div>
      <ScPhones sf="-sd" main={ph} ps={ps} onMain={setPh} onPs={setPs} />
      {e && <span className="text-[12.5px] text-danger font-semibold" role="alert">{e}</span>}
    </div>
  </Modal>;
}

function LkTbl({ lk, amt, cong, tot, edit, pre = '', tag, onTt }: { lk: ScPart[]; amt?: (x: ScPart, j: number) => number; cong?: number | null; tot?: number | null;
  edit?: (lk: ScPart[]) => void; pre?: string; tag?: (x: ScPart) => React.ReactNode; onTt?: (x: ScPart, v: number) => void /* TTN-1 đợt 2: gõ thành tiền linh kiện */ }) {
  const nc = 3 + (amt ? 1 : 0) + (edit ? 1 : 0);
  if (!lk.length && cong == null && tot == null) return null;
  return <table className="w-full max-w-[640px] text-[12.5px] border-collapse" data-tbl>
    {lk.length > 0 && <thead className="max-sm:hidden"><tr className="text-[11.5px] text-muted border-b border-line [&>th]:px-1 [&>th]:py-0.5 [&>th]:font-medium">
      <th className="text-left">Linh kiện</th><th className="text-right w-16">SL</th><th className="text-left w-12">ĐVT</th>{amt && <th className="text-right w-24">Thành tiền</th>}{edit && <th className="w-8"><span className="sr-only">Bỏ</span></th>}</tr></thead>}
    <tbody>{lk.map((x, j) => <tr key={x.pid + '|' + x.unit} data-lk={x.pid} className={TR}>
      <td className="max-sm:col-span-full min-w-0 break-words">{lkN(x)}{tag?.(x)}</td>
      <td className="text-right num">{edit ? <NumInput id={pre + j} className="fld !w-16 !h-8 text-right num" aria-label={'SL ' + lkN(x)} value={x.q} onCommit={(v) => edit(lk.map((y, k) => (k === j ? { ...y, q: v || 1 } : y)))} /> : x.q}</td>
      <td className="whitespace-nowrap">{x.unit}</td>{amt && <td className="text-right num whitespace-nowrap">{onTt ? <NumInput money id={pre + 'tt-' + j} className="fld !w-24 !h-8 max-sm:!h-11 text-right num font-semibold" aria-label={'Thành tiền ' + lkN(x)} value={amt(x, j)} disabled={!x.q}
        title="Gõ thành tiền → đơn giá tự tính" onCommit={(v) => { if (v && x.q) onTt(x, v); }} /> : fmt(amt(x, j))}</td>}
      {edit && <td><button className="btn ghost sm ib" aria-label={'Bỏ ' + lkN(x)} onClick={() => edit(lk.filter((_, k) => k !== j))}><X /></button></td>}</tr>)}
      {cong != null && <tr className={TR}><td className="max-sm:col-span-2">Tiền công</td><td className="max-sm:hidden" /><td className="max-sm:hidden" /><td className="text-right num whitespace-nowrap">{fmt(cong)}</td>{edit && <td className="max-sm:hidden" />}</tr>}</tbody>
    {tot != null && <tfoot><tr className="border-t-2 border-fg font-bold [&>td]:px-1 [&>td]:py-1 max-sm:flex max-sm:justify-between"><td>Tổng khách trả</td>{nc > 2 && <td className="max-sm:hidden" colSpan={nc - 2 - (edit ? 1 : 0)} />}
      <td className="text-right num whitespace-nowrap" data-total>{fmt(tot)}đ</td>{edit && <td className="max-sm:hidden" />}</tr></tfoot>}
  </table>;
}

/* DV-9C7 ba khối của món Sửa chữa: Tiếp nhận / Kiểm tra / Báo giá · vạch trái đậm = đã tới, nhạt = chưa */
const KV = 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px]';
/* SCX-1 C4: bước đã qua thu 1 dòng tóm tắt (Mở ▸ xem đủ) · bước đang làm mở · bước chưa tới không hiện · ô trống không in "—" */
const Blk = ({ k, t, sum, children }: { k: string; t: string; sum?: React.ReactNode; children: React.ReactNode }) => sum
  ? <details data-blk={k} className="border-l-4 border-fg pl-2 min-w-0 text-[12.5px] group"><summary className="cursor-pointer py-0.5 [&::-webkit-details-marker]:hidden list-none flex gap-2 min-w-0">
      <span className="min-w-0 flex-1 break-words"><b>{t}</b> · {sum}</span><span className="text-muted whitespace-nowrap group-open:hidden">Mở ▸</span><span className="text-muted whitespace-nowrap hidden group-open:inline">Thu ▴</span></summary>
      <div className="flex flex-col gap-1 mt-1">{children}</div></details>
  : <section data-blk={k} className="border-l-4 border-fg pl-2 flex flex-col gap-1 min-w-0"><h4 className="m-0 text-[11.5px] font-bold tracking-wide uppercase">{t}</h4>{children}</section>;
function ScBlocks({ s, it, g, bq }: { s: Sc; it: ScItem; g: string; bq: boolean }) {
  const b0 = it.bgs?.[0], who = b0?.by ? [b0.by, b0.at] : it.de?.by ? [it.de.by, it.de.at ?? ''] : null, n = it.bgs?.length ?? 0, amt = (x: ScPart) => lkAmt(x, g);
  /* testid ở chỗ đang thấy: khối thu gọn → dòng tóm tắt, khối mở → bảng */
  const c1 = it.st !== 'nhan', c2 = it.cong != null, sp = (v: string, id: string, on: boolean) => <span data-testid={on ? id : undefined}>{v}</span>;
  const loi = it.loi && sp(it.loi, 'it-loi', !c1), kt = it.kt && sp(it.kt, 'it-kt', !c2), loiS = it.loi && sp(it.loi, 'it-loi', c1), ktS = it.kt && sp(it.kt, 'it-kt', c2);
  return <>
    <Blk k="nhan" t="Tiếp nhận" sum={it.st === 'nhan' ? undefined : <>{loiS && <>Lỗi: {loiS} · </>}{it.tt} · {s.by} {hm(s.at)}</>}><div className={KV}>{loi && <><span className="text-muted">Lỗi khách báo</span>{loi}</>}
      <span className="text-muted">Tình trạng lúc nhận</span><span>{it.tt}</span>{it.pk && <><span className="text-muted">Kèm theo</span><span>{it.pk}</span></>}
      {it.ng?.sup && <><span className="text-muted">Nguồn</span><span data-testid="it-ng">{it.ng.sup}{it.ng.no && ' · ' + it.ng.no} <span className="tag">{it.ng.how === 'lot' ? 'theo tem' : it.ng.how === 'hd' ? 'máy đoán' : 'ghi tay'}</span></span></>}
      <span className="text-muted">Nhận</span><span>{s.by} · {hm(s.at)}</span></div></Blk>
    {it.st !== 'nhan' && !it.tv && (kt || who) && <Blk k="kiem" t="Kiểm tra" sum={it.cong != null ? <>{ktS}{ktS && who && ' · '}{who && who[0]}</> : undefined}>
      <div className={KV}>{kt && <><span className="text-muted">Lỗi kiểm tra được</span>{kt}</>}{who && <><span className="text-muted">Kiểm tra</span><span>{who[0]}{who[1] && ' · ' + hm(who[1])}</span></>}</div></Blk>}
    {it.cong != null && <Blk k="bg" t={it.tv ? 'Thay vật tư · khách đã đồng ý giá' : `Báo giá${n ? ' · lần ' + n : ''}`}>
      <div data-testid="it-bg" className="min-w-0"><LkTbl lk={it.lk} amt={bq ? amt : undefined} cong={bq ? it.cong : undefined} tot={it.cong + it.lk.reduce((t, x) => t + amt(x), 0)}
        tag={bq ? (x) => !!x.pid && !onSale(byId(x.pid)) && <span className="tag warn ml-1">đã ngừng bán / lưu trữ</span> : undefined} /></div>
      <BgHist it={it} bq={bq} /></Blk>}
  </>;
}

/* DV-9C6 phiếu báo giá để chụp gửi khách: nền trắng chữ to, vừa một màn hình điện thoại; Esc đóng (Modal trả focus về nút) */
function BgSheet({ s, it, onClose }: { s: Sc; it: ScItem; onClose: () => void }) {
  const bs = it.bgs ?? [], b = bs[bs.length - 1], a = bs[bs.length - 2], t = (x: ScBg) => x.cong + x.amts.reduce((u, v) => u + v, 0);
  if (!b) return null;
  const loi = b.n > 1 ? ['Lỗi phát sinh', b.why] : it.kt ? ['Lỗi kiểm tra được', it.kt] : ['Lỗi', it.loi];
  return <Modal ce fit size="sm" title="Phiếu báo giá để chụp" onClose={onClose} footer={<button className="btn" autoFocus onClick={onClose}>Đóng<K>Esc</K></button>}>
    <div className="bg-white text-black rounded p-3 flex flex-col gap-1.5 text-[16px] leading-snug" data-sheet>
      <b className="text-[18px]">BÁO GIÁ SỬA CHỮA{b.n > 1 && ' · LẦN ' + b.n}</b><span>{itName(it)} · {code(s.no, it.i)}</span>
      {loi[1] && <span><b>{loi[0]}:</b> {loi[1]}</span>}
      {b.lk.map((x, j) => <div key={j} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 border-b border-dashed border-black/30 py-0.5"><span className="break-words">{lkN(x)}</span><b className="num">{fmt(b.amts[j] ?? 0)}</b>
        <small className="col-span-2 text-[13px]">{x.q} {x.unit}{x.q > 1 && b.amts[j] ? ` × ${fmt(Math.round(b.amts[j] / x.q))}` : ''}</small></div>)}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2"><span>Tiền công</span><b className="num">{fmt(b.cong)}</b></div>
      <div className="flex justify-between border-t-2 border-black pt-1 text-[20px] font-bold"><span>TỔNG</span><span className="num">{fmt(t(b))}đ</span></div>
      {a && <span className="text-[14px]">Lần {a.n}: {fmt(t(a))}đ · {t(b) >= t(a) ? 'tăng +' : 'giảm −'}{fmt(Math.abs(t(b) - t(a)))}đ</span>}
      <span className="text-[14px]">Hẹn trả {henT(s.hen)} · trả lời "Đồng ý" hoặc "Không sửa" giúp cửa hàng</span></div></Modal>;
}

/* Báo giá sửa: công + linh kiện (chọn hàng trong kho; trừ kho khi lập HĐ trả khách) · DV-9C7 lần đầu ghi lỗi kiểm tra được */
function BgForm({ it, g, onOk, onCancel, ps }: { it: ScItem; g: string; onOk: (cong: number, lk: ScPart[], why: string, kt: string) => void; onCancel: () => void; ps?: boolean }) {
  const pos = usePos(), mgr = pos.role !== 'nv', chu = pos.role === 'chu';
  const [cong, setCong] = useState<number | null>(it.cong), [lk, setLk] = useState<ScPart[]>(it.cong == null && it.de?.lk?.length ? it.de.lk : it.lk); /* DV-7 điền sẵn đề nghị */
  const [why, setWhy] = useState(''), [err, setErr] = useState(''), prev = it.bgs?.[it.bgs.length - 1]; /* DV-8 phát sinh: lỗi phát sinh bắt buộc + xem trước so sánh */
  const first = !ps && !it.bgs?.length, kf = first && !it.kt, [kt, setKt] = useState(it.kt ?? ''), [say, setSay] = useState(''); /* kf: chưa có lỗi kiểm tra → focus ô này, có rồi (nhân viên đã ghi) → Tiền công */
  const ok = () => {
    if (ps && !why.trim()) { setErr('Ghi lỗi phát sinh để khách hiểu vì sao giá đổi'); document.getElementById('bg-why')?.focus(); return; }
    if (first && !kt.trim()) { setErr('Ghi lỗi kiểm tra được (khách đọc trên phiếu báo giá)'); document.getElementById('bg-kt')?.focus(); return; }
    const bad = lk.findIndex((x) => !x.pid && (!x.name?.trim() || !(x.gia! > 0)));
    if (bad >= 0) { const x = lk[bad]; setErr(`Linh kiện mua ngoài: cần tên và giá báo khách`); document.getElementById(`ad-${x.name?.trim() ? 'g' : 'n'}-${bad}`)?.focus(); return; }
    onOk(cong ?? 0, lk, why.trim(), kt.trim());
  };
  const items = useMemo(() => () => products.filter((p) => !p.svc && !p.variants && onSale(p)).map((p) => ({ v: pkey(p.id, null), t: p.name, s: `${hadS(lk, p.id)}${skuOf(p, null)} · ${fmt(lkAmt({ pid: p.id, vid: null, unit: p.saleUnit, q: 1 }, g))}đ/${p.saleUnit}` })), [g, lk]);
  const sum = (cong ?? 0) + lk.reduce((t, x) => t + lkAmt(x, g), 0); /* ponytail: linh kiện hàng một loại; hàng nhiều loại thêm ở giỏ POS */
  return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5" data-testid={ps ? 'ps-form' : 'bg-form'} onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); ok(); } }}>
    {ps && <><b className="text-[12.5px]">Phát sinh · báo giá lần {(it.bgs?.length ?? 0) + 1}</b>
      <label className="text-[12.5px] flex flex-col gap-0.5">Lỗi phát sinh * <span className="text-muted">(khách đọc được trên phiếu báo giá)</span>
        <input id="bg-why" className="fld !h-9" autoFocus maxLength={200} aria-invalid={!!err || undefined} placeholder="VD: mở ra thấy cháy cuộn dây" value={why} onChange={(e) => { setWhy(e.target.value); setErr(''); }} /></label>
      <span className="text-[11.5px] text-muted">Ảnh điểm hư mới: chụp ở mục ảnh của món (ảnh sau sửa).</span></>}
    {first && <label className="text-[12.5px] flex flex-col gap-0.5">Lỗi kiểm tra được * <span className="text-muted">(khách đọc được; khác lỗi khách báo)</span>
      <input id="bg-kt" className="fld !h-9" autoFocus={kf} maxLength={200} aria-invalid={!!err || undefined} placeholder="VD: phốt cơ khí mòn" value={kt} onChange={(e) => { setKt(e.target.value); setErr(''); }} /></label>}
    {err && <span className="text-[12px] text-danger" role="alert">{err}</span>}
    <div className="flex flex-wrap items-center gap-2"><label className="text-[12.5px] whitespace-nowrap" htmlFor="bg-c">Tiền công</label>
      <NumInput id="bg-c" money autoFocus={!ps && !kf} className="fld !w-32 !h-9 text-right num" value={cong} live={setCong} onCommit={setCong} /></div>
    <Combo text={() => ''} id="bg-l" label="Thêm linh kiện" type="item" ph="+ Linh kiện thay: gõ tên / mã hàng (chọn lại = cộng 1)" items={items} value="" onPick={(k) => setLk(addLk(lk, k, setSay))} />
    <span className="text-[11.5px] text-muted min-h-[1em]" aria-live="polite" data-testid="lk-msg">{say}</span>
    <LkTbl lk={lk.filter((x) => x.pid)} amt={(x) => lkAmt(x, g)} edit={(ls) => setLk([...ls, ...lk.filter((x) => !x.pid)])} pre="bg-q-" tag={(x) => <GiaTag x={x} g={g} mgr={mgr} set={(v) => setLk(setGia(lk, x, v, g))} />} onTt={(x, v) => setLk(setGia(lk, x, v / x.q, g))} />
    {/* DV-10C5 linh kiện mua ngoài (không có trong cửa hàng): không trừ tồn · vốn chỉ Chủ / Người nhà (trống = Chủ bổ sung sau) · Chủ tick lưu danh mục */}
    {lk.map((x, j) => !x.pid && <div key={j} className="grid grid-cols-[minmax(0,1fr)_64px_64px_104px_auto] max-sm:grid-cols-4 gap-1 items-end text-[12px] border-b border-line pb-1" data-ad={j}>
      <label className="flex flex-col min-w-0 max-sm:col-span-full">Tên linh kiện mua ngoài *<input id={'ad-n-' + j} className="fld !h-8" maxLength={120} value={x.name ?? ''} onChange={(e) => setLk(lk.map((y, k) => (k === j ? { ...y, name: e.target.value } : y)))} /></label>
      <label className="flex flex-col min-w-0">SL<NumInput id={'ad-q-' + j} className="fld !h-8 text-right num" value={x.q} onCommit={(v) => setLk(lk.map((y, k) => (k === j ? { ...y, q: v || 1 } : y)))} /></label>
      <label className="flex flex-col min-w-0">ĐVT<input id={'ad-u-' + j} className="fld !h-8" maxLength={20} value={x.unit} onChange={(e) => setLk(lk.map((y, k) => (k === j ? { ...y, unit: e.target.value } : y)))} /></label>
      <label className="flex flex-col min-w-0">Giá báo khách *<NumInput id={'ad-g-' + j} money className="fld !h-8 text-right num" value={x.gia ?? null} live={(v) => setLk(lk.map((y, k) => (k === j ? { ...y, gia: v ?? 0 } : y)))} onCommit={(v) => setLk(lk.map((y, k) => (k === j ? { ...y, gia: v ?? 0 } : y)))} /></label>
      <button className="btn ghost sm ib self-end" aria-label={'Bỏ ' + (x.name || 'linh kiện mua ngoài')} onClick={() => setLk(lk.filter((_, k) => k !== j))}><X /></button>
      <span className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-muted">mua ngoài · không trừ tồn</span>
        {mgr ? <label className="flex items-center gap-1">Vốn<NumInput id={'ad-v-' + j} money className="fld !h-8 !w-28 text-right num" placeholder="trống" value={x.von ?? null} onCommit={(v) => setLk(lk.map((y, k) => (k === j ? { ...y, von: v ?? undefined } : y)))} /></label>
          : <span className="text-muted" data-testid="ad-nv">Vốn: Chủ bổ sung sau</span>}
        {chu && !x.saved && <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" id={'ad-sv-' + j} checked={!!x.sv} onChange={(e) => setLk(lk.map((y, k) => (k === j ? { ...y, sv: e.target.checked } : y)))} />Lưu vào danh mục</label>}
        {x.saved && <span className="tag">đã lưu danh mục {x.saved}</span>}</span></div>)}
    <button className="btn sm self-start" id="bg-ad" onClick={() => { setLk([...lk, { pid: '', vid: null, name: '', unit: 'cái', q: 1, gia: 0 }]); setTimeout(() => document.getElementById('ad-n-' + lk.length)?.focus(), 0); }}><Plus />Linh kiện ngoài danh mục</button>
    <div className="text-[12.5px] text-right" data-testid="bg-sum">Khách trả: công {fmt(cong ?? 0)}đ{lk.length > 0 && ` + linh kiện ${fmt(sum - (cong ?? 0))}đ`} = <b className="num">{fmt(sum)}đ</b></div>
    {ps && prev && <><span className="text-[12px]">Xem trước so sánh:</span><BgCmp a={prev} b={{ cong: cong ?? 0, lk, amts: lk.map((x) => lkAmt(x, g)) }} la={'Lần ' + prev.n + (prev.est ? ' ≈' : '')} lb={'Lần ' + (prev.n + 1)} /></>}
    <div className="flex gap-1.5"><button className="btn pri" id="bg-ok" onClick={ok}>{ps ? `GỬI BÁO GIÁ LẦN ${(it.bgs?.length ?? 0) + 1}` : 'LƯU BÁO GIÁ · chờ khách duyệt'}</button><button className="btn" onClick={onCancel}>Huỷ</button></div>
  </div>;
}

/* In tem: mẫu nội bộ (đủ thông tin, Chủ bật in đủ SĐT) / gửi ngoài (tối giản; Chủ tick thêm SĐT cửa hàng, số HĐ cho lần này) · máy in tem / K80 (máy nhớ) · tem PK */
function TemBox({ s, mau0, onClose, set }: { s: Sc; mau0: Mau; onClose: () => void; set: (x: Sc) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv';
  const [mau, setMau] = useState<Mau>(mau0), [may, setMay] = useState<May>(() => { const v = temMay(); return v === '0' ? 'tem' : v; }), [pk, setPk] = useState(true), [full, setFull] = useState(false), [sdt, setSdt] = useState(false), [hd, setHd] = useState(false);
  const its = s.items.filter((x) => x.st !== 'tra'), tems = temBody(s, its.length ? its : s.items, { mau, pk, full: mgr && full, sdt: mgr && sdt, hd: mgr && hd });
  const go = async () => {
    setTemMay(may);
    pos.toast(await sendPrint({ html: temHtml(tems, may), dev: may === 'k80' ? 'k80' : 'tem', title: `${tems.length} tem ${s.no}`, ref: s.no + '-tem' }, pos.toast));
    scApi.tem(s.no, { mau, may }).then(set, () => {}); onClose();
  };
  const seg = <K extends string>(v: K, setV: (k: K) => void, os: [K, string][], label: string, at: string) => <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
    {os.map(([k, n]) => <button key={k} role="radio" aria-checked={v === k} {...{ [at]: k }} className={`btn sm ${v === k ? 'pri' : ''}`} onClick={() => setV(k)}>{n}</button>)}</div>;
  return <Modal ce size="md" title={`In tem · ${s.no}${mau === 'ngoai' ? ' · gửi thợ ngoài / hãng' : ''}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" id="tem-ok" onClick={() => void go()}>IN {tems.length} TEM <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
    <div className="flex flex-col gap-2" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void go(); } }}>
      <span className="lbl">Mẫu</span>{seg(mau, setMau, [['noi', 'Nội bộ (đủ thông tin)'], ['ngoai', 'Gửi ngoài (ẩn khách)']], 'Mẫu tem', 'data-mau')}
      <span className="lbl">Máy in <span className="text-muted font-normal">(máy này nhớ lần trước)</span></span>{seg(may, setMay, [['tem', 'Máy in tem 50×30'], ['k80', 'Máy in bill K80 (cắt rời)']], 'Máy in', 'data-may')}
      <label className="flex items-center gap-2 text-[12.5px] cursor-pointer"><input type="checkbox" checked={pk} onChange={(e) => setPk(e.target.checked)} /> Tem phụ kiện (PK) cho món có phụ kiện</label>
      {mgr && mau === 'noi' && <label className="flex items-center gap-2 text-[12.5px] cursor-pointer"><input type="checkbox" id="tm-full" checked={full} onChange={(e) => setFull(e.target.checked)} /> In đủ SĐT khách</label>}
      {mgr && mau === 'ngoai' && <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]" data-testid="tm-x"><span className="text-muted">Mặc định không có tên / SĐT cửa hàng, tên NCC, số HĐ. Thêm khi cần (lần này):</span>
        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="tm-sdt" checked={sdt} onChange={(e) => setSdt(e.target.checked)} /> SĐT cửa hàng</label>
        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="tm-hd" checked={hd} onChange={(e) => setHd(e.target.checked)} /> Số HĐ (hãng xét BH)</label></div>}
      <div className="flex flex-wrap gap-2" data-testid="tem-prev">{tems.map((t, j) => <div key={j} className="border border-line rounded bg-white text-black p-1.5 w-[210px] max-w-full overflow-hidden [&_.t1]:truncate [&_.big]:text-[14px] [&_.kd]:bg-black [&_.kd]:text-white [&_.kd]:px-1 [&_.hd]:flex [&_.hd]:gap-1 [&_.bc]:h-6 text-[11px] leading-tight"
        dangerouslySetInnerHTML={{ __html: t }} />)}</div>
    </div>
  </Modal>;
}

/* Trả khách: bắt quét đối chiếu từng món (quét nhầm món phiếu khác → chặn; mất tem → gõ tay + lý do) → có tiền: giỏ POS 1 HĐ · không: phiếu trả */
function TraBox({ s, onClose, set }: { s: Sc; onClose: () => void; set: (x: Sc) => void }) {
  const pos = usePos(), ppl = usePpl().data, its = s.items.filter((x) => DONE.includes(x.st));
  const [ok, setOk] = useState<Record<number, string>>({}), [v, setV] = useState(''), [m, setM] = useState<{ bad: boolean; t: string } | null>(null), [tay, setTay] = useState(false), [why, setWhy] = useState(''), [busy, setBusy] = useState(false);
  const hit = (raw: string, reason?: string) => {
    const c = raw.trim().toUpperCase().replace(/^PK[\s·-]*/, ''), it = its.find((x) => code(s.no, x.i) === c);
    if (it && ok[it.i]) setM({ bad: true, t: `${c} đã quét trong lần này` });
    else if (it) { setOk((o) => ({ ...o, [it.i]: reason ?? 'q' }));
      if (nn.length || xnOk) { setNn([]); setXb(null); setZl(false); setXnOk(false); setM({ bad: true, t: `✓ ${c} khớp · danh sách món đổi: in và chụp lại giấy xác nhận` }); } else setM({ bad: false, t: `✓ ${c} khớp` }); }
    else if (s.items.some((x) => code(s.no, x.i) === c && SHUT.includes(x.st))) setM({ bad: true, t: `${c}: đã trả rồi` });
    else setM({ bad: true, t: /^SC\d+-\d+$/.test(c) ? `${c} KHÔNG thuộc lần trả này (${c.startsWith(s.no + '-') ? 'món chưa xong' : 'món của phiếu khác'}) — không nhận` : `Không có mã ${c}` });
    setV(''); setTay(false); setWhy('');
  };
  const sel = its.filter((x) => ok[x.i]), n = sel.length; /* DV-6C2: quét / gõ món nào thì trả món đó, chưa quét xem như chưa trả */
  /* DV-3C3 bước Người nhận */
  const nv = pos.role === 'nv', [rk, setRk] = useState<Recv['k']>('co'), [sc, setSc] = useState(''), [rn, setRn] = useState(''), [rp, setRp] = useState(''), [call, setCall] = useState(false);
  const [nn, setNn] = useState<{ id: number; cap: string }[]>([]), [rbusy, setRbusy] = useState(false), [xb, setXb] = useState<Blob | null>(null), [zl, setZl] = useState(false), [xnOk, setXnOk] = useState(false);
  const dg = (x: string) => x.replace(/\D/g, ''), telHit = (p: string) => dg(p).length >= 9 && telsOf(s).some(([t]) => dg(t).length >= 9 && dg(t).slice(-9) === dg(p).slice(-9)); /* DV-15: bất kỳ số nào trên phiếu */
  const recv = (): Recv | string => {
    if (rk !== 'khong') {
      if (sc.trim().toUpperCase() !== s.no) return `Mã phiếu không khớp ${s.no}`;
      if (rk === 'ho' && (!rn.trim() || dg(rp).length < 9)) return 'Nhận hộ: ghi tên + SĐT người nhận hộ';
      return rk === 'co' ? { k: 'co', scan: sc.trim() } : { k: 'ho', scan: sc.trim(), name: rn.trim(), phone: rp.trim() };
    }
    if (!telHit(rp)) return 'SĐT không khớp SĐT lưu lúc nhận';
    if (!rn.trim()) return 'Ghi tên người nhận';
    if (!nn.length) return 'Chụp giấy xác nhận đã ký trước khi trả';
    return { k: 'khong', phone: rp.trim(), name: rn.trim(), photos: nn.map((p) => p.id), call, zalo: zl };
  };
  const printXn = async () => {
    if (!telHit(rp) || !rn.trim()) { const t = !rn.trim() && telHit(rp) ? 'Ghi tên người nhận' : 'SĐT không khớp SĐT lưu lúc nhận'; setM({ bad: true, t }); document.getElementById(/tên/.test(t) ? 'tr-rn' : 'tr-rp')?.focus(); return; }
    setM(null); setXnOk(true); pos.toast(await sendPrint({ html: xnHtml(s, sel, rn.trim(), store.user), dev: 'k80', title: 'giấy xác nhận ' + s.no, ref: s.no + '-xn' }, pos.toast));
  };
  const done = async (appr?: string) => {
    if (!n) { setM({ bad: true, t: 'Quét ít nhất 1 món' }); document.getElementById('tr-q')?.focus(); return; }
    const r = recv();
    if (typeof r === 'string') { setM({ bad: true, t: r }); document.getElementById(/SĐT/.test(r) ? 'tr-rp' : /tên/.test(r) ? 'tr-rn' : /Mã/.test(r) ? 'tr-sc' : /giấy/.test(r) ? 'tr-xn' : 'tr-q')?.focus(); return; }
    if (r.k === 'khong' && nv && !appr) { pos.askPin(`Trả ${s.no}: khách không mang phiếu`, (tok) => void done(tok), undefined, 'tra_ko_phieu'); return; } /* PIN trước, cả đường lập HĐ ở POS */
    if (appr) r.appr = appr;
    const scans = Object.fromEntries(sel.map((x) => [String(x.i), ok[x.i]]));
    if (sel.some(hasMoney)) {
      const names = Object.fromEntries([...(ppl?.users ?? []).map((u) => [u.id, u.name]), ...(ppl?.partners ?? []).map((p) => [p.id, p.name])]);
      if (!pos.scBill(s, sel, scans, names, r)) return; onClose(); location.hash = '#/'; pos.toast(`${s.no}: đã đưa ${n} món vào giỏ POS · thanh toán để lập HĐ (máy chủ đóng phiếu cùng HĐ)`); return;
    }
    if (busy) return; setBusy(true);
    try {
      const x = await scApi.tra(s.no, { items: sel.map((y) => y.i), scans, recv: r }); set(x);
      pos.toast(await sendPrint({ html: traHtml(s, sel, recvTxt(r)), dev: 'k80', title: 'phiếu trả ' + s.no, ref: s.no + '-tra' }, pos.toast)); onClose();
    } catch (e) { setBusy(false); setM({ bad: true, t: e instanceof ApiErr ? e.message : msg(e) }); }
  };
  return <Modal ce size="md" title={`Trả khách · ${s.no}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" id="tr-ok" disabled={busy} onClick={() => void done()}>{!n ? 'TRẢ KHÁCH · chưa quét món nào' : sel.some(hasMoney) ? `ĐƯA ${n} MÓN VÀO GIỎ POS (1 HĐ)` : `TRẢ ${n} MÓN & IN PHIẾU TRẢ`}</button></>}>
    <div className="flex flex-col gap-2" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void done(); } }}>
      <fieldset className="flex flex-col gap-1.5 border border-line rounded-lg p-2 m-0 min-w-0" data-testid="tr-recv"><legend className="text-[12.5px] font-bold px-1">1 · Người nhận</legend>
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Người nhận">{([['co', 'Có phiếu'], ['khong', 'Không mang phiếu'], ['ho', 'Nhận hộ (có phiếu)']] as const).map(([k, t]) =>
          <button key={k} role="radio" aria-checked={rk === k} data-rk={k} className={`btn sm whitespace-nowrap ${rk === k ? 'pri' : ''}`} onClick={() => { setRk(k); setM(null); setTimeout(() => document.getElementById(k === 'khong' ? 'tr-rp' : 'tr-sc')?.focus()); }}>{t}</button>)}</div>
        {rk !== 'khong' && <input id="tr-sc" className="fld" autoFocus autoComplete="off" aria-label="Mã phiếu tiếp nhận" placeholder="Quét mã vạch trên phiếu tiếp nhận" value={sc} onChange={(e) => setSc(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); document.getElementById(rk === 'ho' ? 'tr-rn' : 'tr-q')?.focus(); } }} />}
        {rk !== 'co' && <div className="grid gap-1.5 sm:grid-cols-2">
          {rk === 'khong' && <input id="tr-rp" className="fld" inputMode="tel" autoComplete="off" aria-label="SĐT chủ phiếu (gõ đủ)" placeholder="SĐT chủ phiếu (gõ đủ) *" value={rp} onChange={(e) => setRp(e.target.value)} />}
          <input id="tr-rn" className="fld" aria-label={rk === 'ho' ? 'Tên người nhận hộ' : 'Tên người nhận'} placeholder={rk === 'ho' ? 'Tên người nhận hộ *' : 'Tên người nhận *'} value={rn} onChange={(e) => setRn(e.target.value)} />
          {rk === 'ho' && <input id="tr-rp" className="fld" inputMode="tel" aria-label="SĐT người nhận hộ" placeholder="SĐT người nhận hộ *" value={rp} onChange={(e) => setRp(e.target.value)} />}
        </div>}
        {rk === 'khong' && <>
          <label className="flex items-start gap-2 text-[12.5px] cursor-pointer"><input type="checkbox" id="tr-call" className="mt-0.5" checked={call} onChange={(e) => setCall(e.target.checked)} />Người nhận không phải chủ phiếu: đã gọi xác nhận chủ phiếu</label>
          {nv && <span className="text-[11.5px] text-muted">Nhân viên ngoài: bấm trả sẽ hỏi PIN Chủ / Người nhà.</span>}
        </>}
      </fieldset>
      <p className="text-[12.5px] m-0"><b>2 · Quét tem món khách lấy</b>: quét / gõ món nào thì trả món đó, món chưa quét xem như chưa trả. Quét nhầm món của phiếu khác → không nhận.</p>
      <div className="flex flex-wrap gap-1.5">
        <input id="tr-q" className="fld flex-[2_1_200px]" autoComplete="off" aria-label="Quét tem" placeholder="Quét tem (hoặc gõ mã món) rồi Enter" value={v} onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && v.trim()) { e.preventDefault(); if (tay) { if (!why.trim()) { setM({ bad: true, t: 'Gõ lý do (tem rách / mất…)' }); document.getElementById('tr-why')?.focus(); return; } hit(v, why.trim()); } else hit(v); } }} />
        <button className="btn sm" id="tr-tay" aria-pressed={tay} onClick={() => { setTay(!tay); setTimeout(() => document.getElementById(tay ? 'tr-q' : 'tr-why')?.focus()); }}>Mất / rách tem: gõ tay</button>
      </div>
      {tay && <input id="tr-why" className="fld" aria-label="Lý do gõ tay" placeholder="Lý do (bắt buộc): tem rách, mất tem…" value={why} onChange={(e) => setWhy(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && v.trim() && why.trim()) { e.preventDefault(); hit(v, why.trim()); } }} />}
      {m && <div className={`alert ${m.bad ? 'bad' : 'ok'}`} role="alert" data-testid="tr-msg">{m.t}</div>}
      <p className="text-[12px] m-0 num" data-testid="tr-n">Lần này trả {n} / {its.length} món chờ trả</p>
      {its.map((x) => { const pics = (s.photos ?? []).filter((p) => p.kind === 'tt' && p.i === x.i && p.st === 'nhan' && !p.gone && (!nv || !p.hid)).map((p) => ({ id: p.id, sm: hm(p.at), cap: `lúc nhận · ${p.by} · ${hm(p.at)}` }));
        return <div key={x.i} className="flex flex-col gap-1 border-b border-line py-1 text-[12.5px] min-w-0" data-tr={code(s.no, x.i)}>
          <div className="flex flex-wrap items-center gap-x-2"><b className="whitespace-nowrap">{code(s.no, x.i)}</b><span className="flex-[1_1_160px] min-w-0 truncate">{itName(x)}</span>
            <span className="whitespace-nowrap">{hasMoney(x) ? 'có tiền' : ST[x.st]}</span><b className="whitespace-nowrap">{ok[x.i] ? (ok[x.i] === 'q' ? '✓ đã quét' : '✓ gõ tay') : 'chưa trả'}</b></div>
          {pics.length > 0 && <Strip row testid={'tr-ph-' + x.i} title={`${code(s.no, x.i)} · Lúc nhận`} label={`Ảnh lúc nhận ${code(s.no, x.i)} để đối chiếu`} pics={pics} back="tr-q" />}</div>; })}
      {rk === 'khong' && n > 0 && <fieldset className="flex flex-col gap-1.5 border border-line rounded-lg p-2 m-0 min-w-0" data-testid="tr-xnb"><legend className="text-[12.5px] font-bold px-1">3 · Giấy xác nhận · {n} món</legend>
          <div className="flex flex-wrap items-center gap-1.5"><button className="btn sm" id="tr-xn" onClick={() => void printXn()}><Printer />In giấy xác nhận (K80)</button><span className="text-[11.5px] text-muted">người lấy ký vào giấy, in lại được</span></div>
          <span className="text-[11.5px] text-muted">Chụp giấy đã ký * <span className="num">{nn.length} / 6</span>{rbusy && ' · đang gửi…'}</span>
          <Strip testid="tr-nn" label="Ảnh giấy xác nhận đã ký" pics={nn}
            onAdd={(bs) => { setRbusy(true); void scApi.photo(s.no, null, bs.map((b) => b.blob)).then((up) => { setM(null); setXb(bs[bs.length - 1].blob); setNn((a) => [...a, ...up.map((p) => ({ id: p.id, cap: 'giấy xác nhận · ' + p.by }))]); }, (e) => setM({ bad: true, t: 'Chưa gửi được ảnh: ' + msg(e) })).finally(() => setRbusy(false)); }} />
          {xb && <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="tr-z"><button className="btn sm" id="tr-zalo" onClick={() => void zaloSend(xb, s.phone, `xac-nhan-${s.no}.jpg`).then((t) => { if (t) pos.toast(t); })}>Gửi Zalo cho chủ phiếu</button>
            <label className="flex items-center gap-1.5 text-[12.5px] cursor-pointer whitespace-nowrap"><input type="checkbox" id="tr-zl" checked={zl} onChange={(e) => setZl(e.target.checked)} /> Đã gửi Zalo</label>
            <span className="text-[11.5px] text-muted basis-full">Gửi vào SĐT chủ phiếu {s.phone}, không phải người vừa lấy.</span></div>}
      </fieldset>}
    </div>
  </Modal>;
}

/* DV-7 nhân viên ngoài: đề nghị linh kiện (không giá, không công; hiện còn / hết) → Chờ báo giá. Máy chủ chặn nhân viên báo giá.
   DV-9C3 phát sinh: Lỗi phát sinh * trống · DV-9C7 lần đầu: Lỗi kiểm tra được * (không lấy lỗi khách báo) */
/* DV-13 (DUYỆT WIREFRAME dv-13.html, "đồng ý DV-13" 2026-11-14): Chủ quyết từng linh kiện món bảo hành Miễn (BH chịu) / Tính tiền khách, sửa đơn giá dòng tính tiền.
   Tất cả miễn → chọn người sửa → Đang sửa · có tính tiền → Chờ khách duyệt. Người nhà: PIN Chủ. Ctrl+Enter duyệt, Esc huỷ. */
function BhForm({ it, g, onOk, onCancel }: { it: ScItem; g: string; onOk: (lk: ScPart[], appr?: string) => void; onCancel: () => void }) {
  const pos = usePos(), chu = pos.role === 'chu';
  const [lk, setLk] = useState<ScPart[]>(() => (it.lk.length ? it.lk : it.de?.lk ?? []).map((x) => ({ ...x, m: x.m ?? 'mien' }))), [say, setSay] = useState(''), [pin, setPin] = useState(false), [err, setErr] = useState('');
  const items = useMemo(() => () => products.filter((p) => !p.svc && !p.variants && onSale(p)).map((p) => ({ v: pkey(p.id, null), t: p.name, s: `${hadS(lk, p.id)}${skuOf(p, null)} · ${fmt(shopP({ pid: p.id, vid: null, unit: p.saleUnit, q: 1 }, g))}đ/${p.saleUnit}` })), [g, lk]);
  const kh = lk.filter((x) => x.m === 'tinh').reduce((t, x) => t + lkAmt(x, g), 0);
  const bh = lk.filter((x) => x.m !== 'tinh').reduce((t, x) => { const p = byId(x.pid); return t + (p ? costOf(p, x.vid) * unitOf(p, x.unit, x.vid).f * x.q : 0); }, 0);
  const ok = () => { if (!lk.length) { setErr('Chọn ít nhất một linh kiện'); document.getElementById('bh-l')?.focus(); return; } if (!chu) { setPin(true); return; } onOk(lk); };
  const setM = (x: ScPart, m: 'mien' | 'tinh') => setLk(lk.map((y) => (y === x ? { ...y, m, ...(m === 'mien' ? { gia: undefined, g0: undefined } : {}) } : y)));
  return <div className="rounded-lg border-2 border-fg p-2 flex flex-col gap-1.5" data-testid="bh-form" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); ok(); } if (e.key === 'Escape' && !pin) { e.preventDefault(); e.stopPropagation(); onCancel(); } }}>
    <b className="text-[12.5px]">Duyệt linh kiện bảo hành · miễn (BH chịu) / tính tiền khách từng dòng</b>
    {it.de?.at && <span className="text-[12px] text-muted">Đề nghị của {it.de.by}: {it.de.loi || '—'}{it.de.note && ' · ' + it.de.note}</span>}
    <Combo text={() => ''} id="bh-l" label="Thêm linh kiện" type="item" ph="+ Linh kiện thay: gõ tên / mã hàng (chọn lại = cộng 1)" items={items} value="" onPick={(k) => setLk(addLk(lk, k, setSay).map((x) => ({ ...x, m: x.m ?? 'mien' })))} />
    <span className="text-[11.5px] text-muted min-h-[1em]" aria-live="polite">{say}</span>
    <LkTbl lk={lk} amt={(x) => (x.m === 'tinh' ? lkAmt(x, g) : 0)} edit={setLk} pre="bh-q-" tag={(x) => <span className="flex flex-col">
      <span className="flex flex-wrap gap-x-3 text-[12px] font-normal" role="radiogroup" aria-label={'Miễn hay tính tiền: ' + lkN(x)}>
        {(['mien', 'tinh'] as const).map((m) => <label key={m} className="flex items-center gap-1 cursor-pointer"><input type="radio" name={'bhm-' + x.pid} value={m} data-m={x.pid} checked={(x.m ?? 'mien') === m} onChange={() => setM(x, m)} />{m === 'mien' ? 'Miễn (BH chịu)' : 'Tính tiền khách'}</label>)}</span>
      {x.m === 'tinh' && <GiaTag x={x} g={g} mgr set={(v) => setLk(setGia(lk, x, v, g))} />}</span>} />
    <div className="flex flex-col items-end text-[12.5px]" data-testid="bh-sum"><span>Khách trả (linh kiện tính tiền): <b className="num" data-kh>{fmt(kh)}đ</b></span><span>Bảo hành chịu (theo vốn): <b className="num" data-bh>{fmt(Math.round(bh))}đ</b></span></div>
    {err && <span className="text-[12px] text-danger font-semibold" role="alert">{err}</span>}
    <p className="text-[11.5px] text-muted m-0">Tất cả miễn → chọn người sửa, Đang sửa. Có dòng tính tiền → Chờ khách duyệt. Linh kiện miễn trừ kho khi trả món, vào chi phí bảo hành.{!chu && ' Người nhà: cần PIN Chủ.'}</p>
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="bh-ok" onClick={ok}>DUYỆT<K>Ctrl+Enter</K></button><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div>
    {pin && <PinModal chu msg={`Duyệt linh kiện bảo hành ${itName(it)}: cần Chủ`} onClose={() => setPin(false)} onOk={(tok) => { setPin(false); onOk(lk, tok ?? 'mock'); }} />}
  </div>;
}

function DeForm({ it, onOk, onCancel }: { it: ScItem; onOk: (b: { loi: string; note: string; lk: ScPart[] }) => void; onCancel: () => void }) {
  const ps = it.st === 'xl', [loi, setLoi] = useState(ps ? '' : it.kt ?? ''), [note, setNote] = useState(it.de?.note ?? ''), [lk, setLk] = useState<ScPart[]>(it.de?.lk ?? []), [say, setSay] = useState('');
  const items = useMemo(() => () => products.filter((p) => !p.svc && !p.variants && onSale(p)).map((p) => ({ v: pkey(p.id, null), t: p.name, s: `${hadS(lk, p.id)}${skuOf(p, null)} · ${stockOf(p, null) > 0 ? 'còn' : 'hết'}` })), [lk]);
  const can = lk.length > 0 && !!loi.trim(), ok = () => { if (can) onOk({ loi: loi.trim(), note, lk }); else document.getElementById(loi.trim() ? 'de-l' : 'de-loi')?.focus(); };
  return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5" data-testid="de-form" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); ok(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } }}>
    <label className="text-[12.5px] flex flex-col gap-0.5"><span>{ps ? 'Lỗi phát sinh *' : 'Lỗi kiểm tra được *'} <span className="text-muted">({ps ? 'khách đọc được' : 'khách đọc được; khác lỗi khách báo'})</span></span>
      <input id="de-loi" className="fld !h-9" autoFocus maxLength={200} placeholder={ps ? 'VD: mở ra thấy cháy tụ' : 'VD: phốt cơ khí mòn'} value={loi} onChange={(e) => setLoi(e.target.value)} /></label>
    <Combo text={() => ''} id="de-l" label="Thêm linh kiện" type="item" ph="+ Linh kiện cần thay: gõ tên / mã hàng (chọn lại = cộng 1)" items={items} value="" onPick={(k) => setLk(addLk(lk, k, setSay))} />
    <span className="text-[11.5px] text-muted min-h-[1em]" aria-live="polite" data-testid="lk-msg">{say}</span>
    <LkTbl lk={lk} edit={setLk} pre="de-q-" />
    <label className="text-[12.5px] flex flex-col gap-0.5">Ghi chú cho người báo giá (không bắt buộc)<input id="de-note" className="fld !h-9" maxLength={200} placeholder="VD: nên thay cả bộ" value={note} onChange={(e) => setNote(e.target.value)} /></label>
    <p className="text-[11.5px] text-muted m-0">{it.kind === 'bh' ? 'Không hiện giá: Chủ quyết miễn / tính tiền từng linh kiện.' : 'Không có tiền công, không hiện giá: Chủ / Người nhà báo giá.'}</p>
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="de-ok" disabled={!can} onClick={ok}>{it.kind === 'bh' ? 'GỬI CHỦ DUYỆT' : 'GỬI BÁO GIÁ'}<K>Ctrl+Enter</K></button><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div>
  </div>;
}

/* DV-8 bảng lần trước → lần này (Mới / Đổi đậm, Bỏ gạch, tổng tăng / giảm) · DV-9C5 SL + tiền từng lần; điện thoại: SL gộp dưới tên */
function BgCmp({ a, b, la, lb }: { a: Pick<ScBg, 'cong' | 'lk' | 'amts'>; b: Pick<ScBg, 'cong' | 'lk' | 'amts'>; la: string; lb: string }) {
  const { rows, ta, tb, d } = bgDiff(a, b, nameOf), f = (v: number | null) => (v == null ? '—' : fmt(v)), q = (v?: number | null) => (v == null ? '' : v), H = 'max-sm:hidden';
  return <table className="w-full max-w-[720px] text-[12.5px] border-collapse" data-testid="bg-cmp">
    <thead><tr className="text-[11.5px] text-muted border-b border-line [&>th]:px-1 [&>th]:py-1 [&>th]:font-medium"><th className="text-left">Linh kiện</th><th className={`text-left ${H}`}>ĐVT</th>
      <th className={`text-right ${H}`}>SL</th><th className="text-right">{la}</th><th className={`text-right ${H}`}>SL</th><th className="text-right">{lb}</th><th className="text-left">Thay đổi</th></tr></thead>
    <tbody>{rows.map((r, j) => <tr key={j} data-ch={r.ch} className={`border-b border-line [&>td]:px-1 [&>td]:py-0.5 ${r.ch === 'moi' || r.ch === 'doi' ? 'font-semibold' : ''}`}>
      <td className={`break-words ${r.ch === 'bo' ? 'line-through' : ''}`}>{r.nm ?? r.n}{r.u && <span className="block sm:hidden text-[11.5px] text-muted font-normal num">SL {r.qa ?? '—'} → {r.qb ?? '—'} {r.u}</span>}</td>
      <td className={`whitespace-nowrap ${H}`}>{r.u}</td><td className={`text-right num ${H}`}>{q(r.qa)}</td><td className={`text-right num whitespace-nowrap ${r.ch === 'bo' ? 'line-through' : ''}`}>{f(r.a)}</td>
      <td className={`text-right num ${H}`}>{q(r.qb)}</td><td className="text-right num whitespace-nowrap">{f(r.b)}</td><td>{CH[r.ch]}</td></tr>)}</tbody>
    <tfoot><tr className="border-t-2 border-fg font-bold [&>td]:px-1 [&>td]:py-1"><td>Tổng</td><td className={H} /><td className={H} /><td className="text-right num whitespace-nowrap">{fmt(ta)}</td><td className={H} /><td className="text-right num whitespace-nowrap">{fmt(tb)}</td>
      <td data-testid="bg-delta" className="sm:whitespace-nowrap">{d >= 0 ? 'Tổng tăng ' : 'Tổng giảm '}<span className="whitespace-nowrap">{d >= 0 ? '+' : '−'}{fmt(Math.abs(d))}</span></td></tr></tfoot>
  </table>;
}

/* DV-8: đang chờ khách duyệt lần ≥ 2 → lỗi phát sinh + so sánh; lịch sử mọi lần báo giá (ai, lúc nào, khách báo bằng cách nào) · DV-9C7 mỗi lần một bảng, lần cuối mở, lần cũ gấp lại */
function BgHist({ it, bq }: { it: ScItem; bq: boolean }) {
  const bs = it.bgs ?? [], b = bs[bs.length - 1], a = bs[bs.length - 2];
  if (!bs.length || it.kind !== 'sc') return null;
  const hm2 = (x?: string) => (x ? new Date(x).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
  return <>
    {it.st === 'bg' && a && <div className="rounded-lg border border-line p-2 flex flex-col gap-1 min-w-0" data-testid="bg-why"><span className="text-[12.5px] border-l-4 border-fg pl-2"><b>Lỗi phát sinh lần {b.n}:</b> {b.why}</span>
      <details open><summary className="cursor-pointer text-[12px]">So sánh lần {a.n} → lần {b.n}</summary>
        <BgCmp a={a} b={b} la={'Lần ' + a.n + (a.est ? ' ≈' : '')} lb={'Lần ' + b.n + (b.est ? ' ≈' : '')} /></details>
      {(a.est || b.est) && <span className="text-[11.5px] text-muted" data-testid="bg-est">≈ lần này lưu thiếu tiền linh kiện: tính theo giá hiện tại</span>}</div>}
    <details className="text-[12px]" data-testid="bg-hist" open={bs.length > 1}><summary className="cursor-pointer">Lịch sử báo giá ({bs.length} lần)</summary>
      {bs.map((x, j) => <details key={x.n} open={j === bs.length - 1} className="border-l-2 border-line pl-2 my-0.5 min-w-0" data-bg={x.n}><summary className="cursor-pointer break-words">Lần {x.n}{x.tot != null && <> · <span className="num">{x.est ? '≈ ' : ''}{fmt(x.tot)}đ</span></>}
        {x.n > 1 ? x.why && <> · lỗi phát sinh: {x.why}</> : it.kt && <> · lỗi kiểm tra: {it.kt}</>}{x.by && <> · {x.by} {hm2(x.at)}</>}
        {x.kq && <> → <b>{KQ[x.kq]}</b>{x.how && ` (${x.how})`}{x.extra ? <> · phần đã làm <span className="num">{fmt(x.extra)}đ</span></> : null} · {x.kby} {hm2(x.kat)}</>}
        {x.doi && <> → <b>sau đó khách đổi ý → sửa</b> ({x.doi.how}){x.doi.cong2 != null && <> · công mới <span className="num">{fmt(x.doi.cong2)}đ</span></>} · {x.doi.kby} {hm2(x.doi.kat)}</>}</summary>
        <LkTbl lk={x.lk} amt={bq ? (_, k) => x.amts[k] ?? 0 : undefined} cong={bq ? x.cong : undefined} tot={x.tot} /></details>)}</details>
  </>;
}

/* DV-8: khách báo đồng ý / từ chối / đổi ý bằng cách nào; từ chối lần ≥ 2: sửa theo báo giá cũ | dừng sửa (phần đã làm: Chủ / Người nhà) */
function AskBox({ it, hen0, k, mgr, bq, onOk, onCancel }: { it: ScItem; hen0: string; k: 'ok' | 'no' | 'doi'; mgr: boolean; bq: boolean; onOk: (b: Record<string, unknown>) => void; onCancel: () => void }) {
  const [hen, setHen] = useState(hen0 || plusD(3)); /* DV-10C1 hẹn trả hỏi khi khách đồng ý */
  const bs = it.bgs ?? [], b = bs[bs.length - 1], n = bs.length, [how, setHow] = useState<string>(BAO[0]), [extra, setExtra] = useState<number | null>(0), [cong, setCong] = useState<number | null>(b?.cong ?? it.cong ?? 0);
  const tot = b?.tot ?? null;
  return <div className="rounded-lg border-2 border-fg p-2 flex flex-col gap-1.5 text-[12.5px]" data-testid="sc-ask" data-k={k} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } }}>
    <b>{k === 'ok' ? `Khách đồng ý báo giá lần ${n || 1}${tot != null ? ` (${fmt(tot)}đ)` : ''}` : k === 'no' ? `Khách từ chối báo giá lần ${n || 1}` : `Khách đổi ý → sửa theo báo giá lần ${n}`}</b>
    <span role="radiogroup" aria-label="Khách báo bằng cách nào" className="flex flex-wrap gap-x-3 gap-y-1">{BAO.map((h, j) => <label key={h} className="flex items-center gap-1.5"><input type="radio" name={'how-' + it.i} value={h} autoFocus={j === 0} checked={how === h} onChange={() => setHow(h)} />{h}</label>)}</span>
    {k === 'ok' && <label className="flex flex-wrap items-center gap-2">Hẹn trả <input id="ask-hen" type="date" className="fld !h-8 !w-40" min={plusD(0)} value={hen} onChange={(e) => setHen(e.target.value)} />{!hen0 && <span className="text-muted">phiếu đang "hẹn sau khi kiểm tra"</span>}</label>}
    {k === 'doi' && <label className="flex flex-wrap items-center gap-2">Tiền công <NumInput money className="fld !w-32 !h-8 text-right num" aria-label="Tiền công khi đổi ý" disabled={!bq} value={cong} live={setCong} onCommit={setCong} />
      <span className="text-muted">linh kiện giữ như lần {n}; phí kiểm tra tính như món đồng ý sửa</span></label>}
    {k === 'no' && n >= 2 ? <>
      <span>Còn báo giá lần {n - 1}{bs[n - 2].tot != null && ` (${fmt(bs[n - 2].tot!)}đ)`} khách đã đồng ý:</span>
      <div className="flex flex-wrap gap-1.5"><button className="btn pri" data-go="cu" onClick={() => onOk({ how, pick: 'cu' })}>SỬA THEO BÁO GIÁ CŨ (lần {n - 1})</button></div>
      <div className="flex flex-wrap items-center gap-1.5">{mgr && <label className="flex items-center gap-1.5">Phần đã làm <NumInput money className="fld !w-28 !h-8 text-right num" aria-label="Phần đã làm" value={extra} live={setExtra} onCommit={setExtra} /></label>}
        <button className="btn" data-go="dung" onClick={() => onOk({ how, pick: 'dung', extra: mgr ? extra ?? 0 : 0 })}>Dừng sửa, trả máy</button>
        <span className="text-muted">thu phí kiểm tra{mgr ? ' + phần đã làm' : ''} khi trả</span></div></>
      : <div className="flex flex-wrap gap-1.5"><button className="btn pri" data-go={k === 'no' ? 'tu2' : k === 'ok' ? 'ok2' : 'doi2'} onClick={() => onOk(k === 'doi' ? { how, ...(bq ? { cong: cong ?? 0 } : {}) } : k === 'ok' ? { how, hen } : { how })}>
        {k === 'no' ? 'XÁC NHẬN TỪ CHỐI' : 'XÁC NHẬN → chọn người sửa'}</button></div>}
    <div><button className="btn" onClick={onCancel}>Huỷ<K>Esc</K></button></div>
  </div>;
}
