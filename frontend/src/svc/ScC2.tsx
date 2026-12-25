/* DV-C2 ("đồng ý DV-C2C1…C6", wireframe sua-chua-c2.html): gửi NCC / hãng / thợ ngoài → nhận về · đổi mới (món Bảo hành) · nhật ký liên hệ ·
   khách bỏ → Chủ xử lý (nhập kho thu hồi / huỷ) · kiểm kệ. Máy chủ kiểm quyền, căn cứ, PIN (backend/svc/services.py). */
import { useQuery } from '@tanstack/react-query';
import { Copy, Phone, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { byId, products, shop } from '../data/mock';
import { leafItems, defCat, effXe, onSale } from '../lib/items';
import { costOf, fmt, pkey, skuOf, stockOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import { sendPrint } from '../lib/printq';
import { BAO, code, ddm, HOW, itName, scApi, telsOf, XE_BY, XE_BY2, type C6St, type Ct, type Kiem, type Sc, type ScItem } from '../lib/sc';
import { ct0, ctSum, CtTable } from './GkForm';
import { usePos } from '../pos/usePos';
import { Combo, Radios } from '../ui/Combo';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { guiHtml, kiemHtml, pgMay, setPgMay, setTemMay, temBody, temHtml, temMay } from './scPrint';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const today = () => new Date().toLocaleDateString('sv');
const ctrlEnter = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); f(); } };
const Box = ({ t, children, k, testid }: { t: string; children: React.ReactNode; k?: (e: React.KeyboardEvent) => void; testid: string }) =>
  <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5 min-w-0" data-testid={testid} onKeyDown={k}><b className="text-[12.5px]">{t}</b>{children}</div>;
const Row = ({ l, children, id }: { l: string; children: React.ReactNode; id?: string }) =>
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] min-w-0"><label className="text-muted whitespace-nowrap w-32 max-sm:w-full" htmlFor={id}>{l}</label>{children}</div>;
type Run = (f: () => Promise<Sc>, t: string) => Promise<boolean>;

/* Gửi đi: nơi gửi (NCC / đối tác thợ / gõ tên mới), ngày, cách gửi, ghi chú → LƯU + in tem gửi ngoài + phiếu gửi sửa K80 */
/* DV-10C2 ngoai: kiểm tra xong cần gửi ra ngoài → thêm tiền xe dự kiến báo khách, ai chịu, khách báo bằng cách nào → "Khách đồng ý gửi" (Đang ở ngoài · chờ báo giá) */
export function GuiForm({ s, it, run, onDone, ngoai }: { s: Sc; it: ScItem; run: Run; onDone: () => void; ngoai?: boolean }) {
  const pos = usePos(), to = useQuery({ queryKey: ['sc-ext'], queryFn: () => scApi.ext() }).data;
  /* SN-1 W1: một nút "Gửi ngoài" — gửi tới NCC / hãng hoặc thợ ngoài; tên mới chỉ ở NCC (lưu tạo NCC luôn) → không còn nơi gửi không hồ sơ */
  const [kind, setKind] = useState<'ncc' | 'tho'>('ncc'), [ref, setRef] = useState(''), [nm, setNm] = useState(''), [d, setD] = useState(today()), [note, setNote] = useState(''), [err, setErr] = useState('');
  const [mt, setMt] = useState(temMay), [mp, setMp] = useState(pgMay); /* DV-6C4 In khi lưu: máy này nhớ */
  const [nhen, setNhen] = useState(''); /* GN-10 C4 NCC hẹn trả (không bắt buộc) */
  const [c6, setC6] = useState<'cg' | 'gui'>('gui'), [ke, setKe] = useState(it.ke), [kien, setKien] = useState<number | null>(1), [pk, setPk] = useState(it.pk);
  /* phí xe thu khách (một số): Gửi ra ngoài chờ báo giá → điền sẵn phí NCC sửa đặt ở hàng (BH-5) */
  const [fx, setFx] = useState<number | null>(() => (ngoai && it.pid && byId(it.pid) ? effXe(byId(it.pid)).s || null : null)), [bao, setBao] = useState<string>(BAO[0]);
  const sh = useShip(1, it, { v2: true, how: 'xe' });
  const list = kind === 'ncc' ? to?.ncc ?? [] : to?.dt ?? [];
  const save = async () => {
    if (ref === '' && !nm.trim()) { setErr(kind === 'ncc' ? 'Chọn NCC hoặc gõ tên NCC mới' : 'Chọn thợ ngoài (thêm thợ ở Giao nhận › Thợ ngoài)'); document.getElementById('g-to')?.focus(); return; }
    const m = c6 === 'gui' ? sh.check() : '';
    if (m) { setErr(m); document.getElementById('c6-mvd')?.focus(); return; }
    const ok = await run(async () => {
      let r = ref === 'new' ? '' : ref;
      if (!r && kind === 'ncc') r = (to?.ncc ?? []).find((x) => x.name.toLowerCase() === nm.trim().toLowerCase())?.id ?? 's:' + await pos.purSup(nm.trim()); /* tên mới → tạo NCC luôn (trùng tên NCC có sẵn: dùng NCC đó) */
      const x = await scApi.step(s.no, { i: it.i, a: ngoai ? 'ngoai' : 'gui', ref: r, to: nm.trim(), how: c6 === 'gui' ? sh.how : 'tay', note, d, fx: fx ?? 0, ...(nhen ? { nhen } : {}),
        ...(c6 === 'cg' ? { c6: 'cg', ke } : { ship: { ...sh.body, kien: kien ?? 1, pk } }), ...(ngoai ? { xeAmt: fx ?? 0, xeBy: (fx ?? 0) > 0 ? 'kh' : 'ch', bao } : {}) });
      const y = x.items[it.i];
      if (mt !== '0') void sendPrint({ html: temHtml(temBody(x, [y], { mau: 'ngoai', pk: true }), mt), dev: mt, title: 'tem gửi ngoài ' + code(s.no, it.i), ref: code(s.no, it.i) + '-gui' }, pos.toast);
      if (mp !== '0') void sendPrint({ html: guiHtml(x, y, mp === 'a4'), dev: mp, title: 'phiếu gửi sửa ' + code(s.no, it.i), ref: code(s.no, it.i) + '-pg' }, pos.toast);
      return x;
    }, `${ngoai ? 'Khách đồng ý gửi · chờ bên ngoài báo giá' : 'Đã gửi'} ${code(s.no, it.i)}${mt === '0' && mp === '0' ? ' · không in' : ' · đang in'}`);
    if (ok) onDone();
  };
  return <Box t={`Gửi ngoài · ${code(s.no, it.i)} · ${itName(it)}`} testid="g-form" k={ctrlEnter(() => void save())}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <Row l="Gửi tới"><Radios label="Gửi tới" at="data-gk" value={kind} opts={[['ncc', 'NCC / hãng'], ['tho', 'Thợ ngoài']]} onPick={(v) => { setKind(v); setRef(''); setErr(''); }} /></Row>
    <Row l="Nơi gửi" id="g-to"><select id="g-to" className="fld flex-[1_1_220px] min-w-0" autoFocus value={ref} onChange={(e) => { setRef(e.target.value); setErr(''); }}>
      <option value="">— chọn —</option>
      {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      {kind === 'ncc' && <option value="new">+ NCC mới (gõ tên, lưu tạo NCC)…</option>}</select></Row>
    {kind === 'ncc' && (ref === 'new' || (ref === '' && err)) && <Row l="Tên NCC mới" id="g-new"><input id="g-new" className="fld flex-[1_1_220px] min-w-0" placeholder="VD: Trung tâm BH hãng…" value={nm} onChange={(e) => { setNm(e.target.value); if (ref === '') setRef('new'); }} /></Row>}
    {ngoai && <><span className="text-[12px]" data-testid="g-ngoai">Chờ bên ngoài báo giá → báo khách duyệt rồi mới sửa (chưa có tiền công).</span>
      <Row l="Khách báo"><Radios label="Khách báo bằng cách nào" at="data-bao" value={bao} opts={BAO.map((b) => [b, b] as [string, string])} onPick={setBao} /></Row></>}
    <Row l="Phí xe thu khách" id="g-xa"><NumInput id="g-xa" money className="fld !w-36 text-right num" placeholder="0" value={fx} live={setFx} onCommit={setFx} /><span className="text-[11.5px] text-muted">đ · một số của món, sửa được tới lúc nhận về · 0 = không thu</span></Row>
    {ngoai && (fx ?? 0) > 0 && <span className="text-[11.5px]" data-testid="g-xedue">Khách đồng ý: thu {fmt(fx ?? 0)}đ tiền xe khi trả máy, kể cả khi sau đó không sửa.</span>}
    <Row l="Khi nào gửi"><Radios label="Khi nào gửi" at="data-c6" value={c6} opts={[['gui', 'Gửi ngay'], ['cg', 'Để sau · chờ đóng gói']]} onPick={setC6} /></Row>
    {c6 === 'cg' && <Row l="Kệ chờ gửi" id="g-ke"><input id="g-ke" className="fld !w-40" maxLength={20} value={ke} onChange={(e) => setKe(e.target.value)} /></Row>}
    {c6 === 'gui' && <fieldset className="border border-line rounded-lg p-1.5 flex flex-col gap-1.5 min-w-0" data-testid="g-ship"><legend className="px-1 text-[12.5px] font-semibold">Gửi đi</legend>
      <Row l="Ngày gửi" id="g-d"><input id="g-d" type="date" className="fld !w-40" max={today()} value={d} onChange={(e) => setD(e.target.value)} /></Row>
      {sh.ui}
      <Row l="Số kiện" id="c6-kien"><NumInput id="c6-kien" className="fld !w-24 text-right num" value={kien} onCommit={setKien} live={setKien} /></Row>
      <Row l="Phụ kiện gửi kèm" id="c6-pk"><input id="c6-pk" className="fld flex-[1_1_220px] min-w-0" maxLength={150} value={pk} onChange={(e) => setPk(e.target.value)} /></Row>
      <span className="text-[11.5px] text-muted">Cần ít nhất 1 ảnh tình trạng của món (mục ảnh phía trên) trước khi gửi.</span></fieldset>}
    <Row l="NCC hẹn trả" id="g-nhen"><NhenPick id="g-nhen" v={nhen} min={d} on={setNhen} /><span className="text-[11.5px] text-muted">không biết thì để trống · có ngày → Việc cần làm nhắc đúng ngày</span></Row>
    <Row l="Ghi chú" id="g-note"><input id="g-note" className="fld flex-[1_1_220px] min-w-0" maxLength={150} value={note} onChange={(e) => setNote(e.target.value)} /></Row>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]" data-testid="g-print"><b className="whitespace-nowrap">In khi lưu</b>
      <span className="inline-flex flex-wrap items-center gap-1"><span className="text-muted whitespace-nowrap">Tem</span><Radios label="In tem" at="data-gt" value={mt} opts={[['tem', 'Máy in tem 50×30'], ['k80', 'K80 (cắt rời)'], ['0', 'Không in tem']]} onPick={(v) => { setMt(v); setTemMay(v); }} /></span>
      <span className="inline-flex flex-wrap items-center gap-1"><span className="text-muted whitespace-nowrap">Phiếu gửi</span><Radios label="In phiếu gửi" at="data-gp" value={mp} opts={[['k80', 'K80'], ['a4', 'A4'], ['0', 'Không in']]} onPick={(v) => { setMp(v); setPgMay(v); }} /></span>
      <span className="text-[11.5px] text-muted whitespace-nowrap">máy này nhớ</span></div>
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="g-ok" onClick={() => void save()}>{ngoai ? 'KHÁCH ĐỒNG Ý GỬI' : mt === '0' && mp === '0' ? 'LƯU' : 'LƯU & IN'} <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* LT-1C4 tiền hãng: gửi NCC có hồ sơ → Ghi nợ NCC (mặc định) · Đã trả tiền mặt · Đã chuyển khoản; tên gõ mới → nút Tạo NCC (lần sau vào công nợ) */
type HPay = 'no' | 'tm' | 'ck';
/* SN-1 W3: tiền hãng luôn vào sổ — NCC có hồ sơ: nợ NCC / tiền mặt / CK · tên gõ mới: tiền mặt / CK (ghi tên nơi gửi) hoặc Tạo NCC để ghi nợ · thợ ngoài: sổ công */
function HangPay({ s, it, run, pay, setPay, bkd, setBkd, bkn, setBkn }: { s: Sc; it: ScItem; run: Run; pay: HPay | ''; setPay: (v: HPay) => void; bkd: string; setBkd: (v: string) => void; bkn: string; setBkn: (v: string) => void }) {
  const pos = usePos(), ref = it.ext?.ref ?? '';
  if (ref.startsWith('x:')) return <span className="text-[11.5px] text-muted">Thợ ngoài: tiền vào sổ công (trả thợ ở Sổ công).</span>;
  const ncc = ref.startsWith('s:'), mk = async () => { const sid = await pos.purSup(it.ext!.to!); await run(() => scApi.step(s.no, { i: it.i, a: 'ncc', sid }), `Đã tạo NCC ${it.ext!.to} · tiền hãng ghi nợ được`); setPay('no'); };
  const opts: [HPay, string][] = [...(ncc ? [['no', 'Ghi nợ NCC'] as [HPay, string]] : []), ['tm', 'Đã trả tiền mặt'], ['ck', 'Đã chuyển khoản']];
  return <>
    <Row l="Ghi vào"><Radios label="Ghi tiền hãng vào" at="data-hp" value={pay as HPay} opts={opts} onPick={setPay} />
      {!ncc && it.ext?.to && <button className="btn sm" id="v-mkncc" onClick={() => void mk()}>Tạo NCC "{it.ext.to}" để ghi nợ</button>}</Row>
    <span className="text-[11.5px] text-muted" data-testid="v-hpnote">{pay === 'no' ? 'vào Mua hàng › công nợ NCC (ngày bảng kê)' : pay ? 'phiếu chi Sổ quỹ' : 'chọn nơi ghi: không lưu tiền hãng ngoài sổ'}</span>
    <Row l="Ngày bảng kê · số phiếu NCC" id="v-bkd"><input id="v-bkd" type="date" className="fld !w-40" max={today()} value={bkd} onChange={(e) => setBkd(e.target.value)} />
      <input id="v-bkn" className="fld flex-[1_1_120px] min-w-0" maxLength={40} placeholder="số phiếu NCC (không bắt buộc)" aria-label="Số phiếu NCC" value={bkn} onChange={(e) => setBkn(e.target.value)} /></Row>
  </>;
}

/* Nhận về: bắt quét tem (mất tem → gõ lý do) → kết quả · tiền hãng / thợ (Chủ / Người nhà; thợ ngoài vào sổ công) */
export function VeForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', c = code(s.no, it.i), v2 = it.ext?.v === 2, thg = it.ext?.ref?.startsWith('x:');
  const [q, setQ] = useState(''), [why, setWhy] = useState(''), [hit, setHit] = useState(false), [m, setM] = useState(''), [kq, setKq] = useState<'sua' | 'doi' | 'kh'>('sua'), [ct, setCt] = useState<Ct[]>(() => ct0({ ...it, ext: { ...it.ext, ct: undefined, cost: 0 } })), cost = ctSum(ct); /* DV-19 W2 tách công + vật tư */
  const [ck, setCk] = useState<'khong' | 'co' | 'cb'>('khong'), [pay, setPay] = useState<HPay | ''>(it.ext?.ref?.startsWith('s:') ? 'no' : ''), [bkd, setBkd] = useState(today()), [bkn, setBkn] = useState('');
  const xp = it.xp, [xk, setXk] = useState<number | null | undefined>(undefined), xkv = xk === undefined ? (v2 ? (it.ext?.fx ?? 0) + ((kq === 'doi' ? xp?.d : xp?.s) ?? 0) : (kq === 'doi' ? xp?.d : xp?.s) ?? null) : xk; /* BH-5 · SN-1: phí xe thu khách một số */
  const scan = () => { const v = q.trim().toUpperCase(); setQ(''); if (v === c) { setHit(true); setM(`✓ ${c} khớp`); } else setM(`Không phải món đang gửi (${v})`); };
  const back = !!it.ext?.c6 && it.ext.c6 !== 've' && it.ext.c6 !== 'cg' && it.ext.c6 !== 'dg', sh = useShip(2, it, { how: 'tay' }); /* SN-1 W3: gộp "NCC gửi về" (mặc định tự đi lấy / NCC mang tới: không bắt mã vận đơn) */
  const ok = async () => {
    if (!hit && !why.trim()) { setM('Quét tem trên hàng nhận về (mất tem: gõ lý do)'); document.getElementById('v-q')?.focus(); return; }
    if (back && sh.check()) { setM(sh.check()); document.getElementById('c6-mvd')?.focus(); return; }
    if (mgr && ck === 'co' && !(cost > 0)) { setM('Gõ tiền hãng > 0 (NCC sửa miễn: chọn Không)'); document.getElementById('v-cost')?.focus(); return; }
    if (mgr && ck === 'co' && ct.some((x) => x.t === 'v' && !x.n.trim())) { setM('Gõ tên vật tư (hoặc xoá dòng trống)'); return; }
    if (mgr && ck === 'co' && !thg && !pay) { setM('Chọn ghi tiền hãng vào đâu'); return; }
    if (await run(() => scApi.step(s.no, { i: it.i, a: 've', kq, ...(mgr ? { ck, cost: ck === 'co' ? cost : 0, ...(ck === 'co' ? { ct } : {}), pay, bkd, bkn } : {}), scan: hit ? 'q' : why.trim(),
      ...(v2 ? { fx: xkv ?? 0 } : xp ? { xk: xkv ?? 0 } : {}), ...(back ? { ship: sh.body } : {}) }), `${c} nhận về · chờ trả khách`)) onDone();
  };
  return <Box t={`Nhận về từ ${it.ext?.to ?? ''} · quét tem trên hàng`} testid="v-form" k={ctrlEnter(() => void ok())}>
    <div className="flex flex-wrap gap-1.5"><input id="v-q" className="fld flex-[2_1_200px] min-w-0" autoFocus autoComplete="off" aria-label="Quét tem nhận về" placeholder="Quét tem (hoặc gõ mã món) rồi Enter" value={q} onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && q.trim()) { e.preventDefault(); scan(); } }} />
      <input id="v-why" className="fld flex-[1_1_180px] min-w-0" aria-label="Mất / rách tem: lý do" placeholder="Mất / rách tem: gõ lý do" value={why} onChange={(e) => setWhy(e.target.value)} /></div>
    {m && <div className={`alert ${m.startsWith('✓') ? 'ok' : 'bad'}`} role="alert" data-testid="v-msg">{m}</div>}
    {back && <fieldset className="border border-line rounded-lg p-1.5 flex flex-col gap-1.5 min-w-0" data-testid="v-ship"><legend className="px-1 text-[12.5px] font-semibold">Chiều về</legend>{sh.ui}</fieldset>}
    <Row l="Kết quả"><Radios label="Kết quả" at="data-kq" value={kq} opts={[['sua', 'Đã sửa'], ['doi', 'Hãng đổi mới'], ['kh', 'Không sửa được']]} onPick={(v) => { setKq(v); setXk(undefined); }} /></Row>
    {(xp || v2) && <Row l="Phí xe thu khách" id="v-xk"><NumInput key={kq} id="v-xk" money className="fld !w-32 text-right num" placeholder="không thu" value={xkv} live={setXk} onCommit={(v) => setXk(v ?? 0)} />
      <span className="text-[11.5px] text-muted">đ · {xk === undefined ? (v2 ? 'tiền xe khách chịu đã ghi' + (xp ? ` + phí ${kq === 'doi' ? 'NCC đổi' : 'NCC sửa'} đặt ở hàng` : '') : `theo ${kq === 'doi' ? 'NCC đổi' : 'NCC sửa'} (đặt sẵn ở hàng)`) : 'gõ tay'} · thu khi trả khách</span></Row>}
    {mgr && <fieldset className="border border-line rounded-lg p-1.5 flex flex-col gap-1.5 min-w-0" data-testid="v-hang"><legend className="px-1 text-[12.5px] font-semibold">Tiền hãng / thợ · chỉ Chủ / Người nhà</legend>
      <Row l="Có tính tiền?"><Radios label="Có tính tiền hãng" at="data-ck" value={ck} opts={[['khong', 'Không (sửa miễn)'], ['co', 'Có'], ['cb', 'Chưa biết · NCC báo sau']]} onPick={setCk} /></Row>
      {ck === 'co' && <><CtTable id="vc" v0="v-cost" vEd rows={ct} set={setCt} /><span className="text-[11.5px] text-muted">Tiền hãng = tổng cột vốn ({fmt(cost)}đ) · tính khách để trống được: gõ sau ở nút Giá khách</span>
        <HangPay s={s} it={it} run={run} pay={pay} setPay={setPay} bkd={bkd} setBkd={setBkd} bkn={bkn} setBkn={setBkn} /></>}
      {ck === 'cb' && <span className="text-[11.5px] text-muted">Món hiện nút "Ghi tiền hãng" và nằm trong nhắc tới khi ghi.</span>}</fieldset>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="v-ok" onClick={() => void ok()}>XONG · chờ trả khách <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* Đổi mới (Bảo hành): hàng thay mặc định đúng hàng + loại trên HĐ · nhân viên cần PIN · chi phí BH = vốn (Chủ / Người nhà) · món cũ: chờ trả NCC / huỷ */
export function DoiForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv';
  const [k, setK] = useState(it.pid ? pkey(it.pid, it.vid) : ''), [q, setQ] = useState<number | null>(1), [old, setOld] = useState<'ncc' | 'huy'>('ncc');
  const [pid, vid] = [k.split('|')[0], k.split('|')[1] || null], p = byId(pid);
  const items = () => [...(it.pid && it.vid ? [{ v: pkey(it.pid, it.vid), t: nameOf({ pid: it.pid, vid: it.vid }), s: 'theo HĐ ' + it.hd }] : []),
    ...products.filter((x) => !x.svc && !x.variants && onSale(x)).map((x) => ({ v: pkey(x.id, null), t: x.name, s: `${skuOf(x, null)} · tồn ${stockOf(x, null)}${x.id === it.pid ? ' · theo HĐ ' + it.hd : ''}` }))];
  const go = (tok?: string) => void run(() => scApi.doi(s.no, { i: it.i, pid, vid, q: q ?? 1, old, appr: tok }), `Đã đổi mới ${code(s.no, it.i)} · xuất kho phiếu Đổi bảo hành`).then((x) => x && onDone());
  const ok = () => { if (!p) { document.getElementById('d-p')?.focus(); return; } if (mgr) go(); else pos.askPin(`Đổi mới bảo hành ${code(s.no, it.i)}`, (tok) => go(tok), undefined, 'doi_bh'); };
  return <Box t={`Đổi mới · ${code(s.no, it.i)}`} testid="d-form" k={ctrlEnter(ok)}>
    {!mgr && <span className="text-[11.5px] text-muted">Nhân viên: bấm xuất kho sẽ hỏi PIN Chủ / Người nhà.</span>}
    <Combo id="d-p" label="Hàng thay" type="item" ph="Hàng thay: gõ tên / mã" items={items} value={k} onPick={setK} />
    {p && <span className="text-[12px] text-muted" data-testid="d-sel">{nameOf({ pid, vid })} · tồn {stockOf(p, vid)}</span>}
    <Row l="Số lượng" id="d-q"><NumInput id="d-q" className="fld !w-20 text-right num" value={q} onCommit={(v) => setQ(v || 1)} /></Row>
    {mgr && p && <span className="text-[12.5px]" data-testid="d-cost">Chi phí bảo hành (vốn món thay): <b className="num">{fmt(costOf(p, vid) * (q ?? 1))}đ</b> · chỉ Chủ / Người nhà thấy</span>}
    <Row l="Món cũ khách gửi"><Radios label="Món cũ khách gửi" at="data-old" value={old} opts={[['ncc', 'Vào Hàng chờ trả NCC'], ['huy', 'Huỷ']]} onPick={setOld} /></Row>
    <span className="text-[12px]">Bảo hành món mới: <b>tính tiếp hạn cũ</b>{it.hd ? ` (theo HĐ ${it.hd})` : ''}.</span>
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="d-ok" onClick={ok}>XUẤT KHO ĐỔI <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* Khách bỏ · chờ xử lý (Chủ): Nhập kho (mã mới, vốn 0, giá Chủ gõ; 0 = chỉ giữ làm linh kiện) / Huỷ */
export function XlForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const [x, setX] = useState<'kho' | 'huy'>('kho'), [n, setN] = useState(itName(it) + ' (thu hồi)'), [cat, setCat] = useState(defCat()), [pr, setPr] = useState<number | null>(null), [err, setErr] = useState('');
  const ok = () => {
    if (x === 'kho' && !n.trim()) { setErr('Gõ tên mã hàng mới'); document.getElementById('x-n')?.focus(); return; }
    if (x === 'kho' && !cat) { setErr('Chọn nhóm hàng'); document.getElementById('x-c')?.focus(); return; }
    void run(() => scApi.xl(s.no, { i: it.i, x, name: n.trim(), cat, price: pr ?? 0 }), x === 'kho' ? 'Đã nhập kho hàng khách bỏ · phiếu Thu hồi hàng khách bỏ' : 'Đã huỷ hàng khách bỏ · ghi nhật ký').then((y) => y && onDone());
  };
  return <Box t={`Khách bỏ · chờ xử lý (Chủ) · ${code(s.no, it.i)}`} testid="x-form" k={ctrlEnter(ok)}>
    {it.bo?.why && <span className="text-[12px]">Căn cứ: {it.bo.why} · {it.bo.by} duyệt</span>}
    {err && <div className="alert bad" role="alert">{err}</div>}
    <Radios label="Xử lý hàng khách bỏ" at="data-x" value={x} opts={[['kho', 'Nhập kho (linh kiện / thanh lý)'], ['huy', 'Huỷ']]} onPick={setX} />
    {x === 'kho' && <>
      <Row l="Tên mã hàng mới" id="x-n"><input id="x-n" className="fld flex-[1_1_220px] min-w-0" maxLength={160} value={n} onChange={(e) => setN(e.target.value)} /></Row>
      <Row l="Nhóm hàng" id="x-c"><select id="x-c" className="fld flex-[1_1_220px] min-w-0" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">— chọn nhóm —</option>
        {leafItems().map((c) => <option key={c.v} value={c.v}>{c.s ? c.s + ' › ' : ''}{c.t}</option>)}</select></Row>
      <Row l="Giá bán" id="x-p"><NumInput id="x-p" money className="fld !w-32 text-right num" placeholder="0" value={pr} live={setPr} onCommit={setPr} /><span className="text-[11.5px] text-muted">đ · 0 = chỉ giữ làm linh kiện</span></Row>
    </>}
    <span className="text-[11.5px] text-muted" data-testid="x-note">{x === 'kho' ? 'Vào kho bằng phiếu "Thu hồi hàng khách bỏ", vốn 0, đơn vị cái. Chọn được làm linh kiện khi báo giá, bán ở POS như hàng thường.' : 'Bỏ đi, không vào kho. Nhật ký ghi căn cứ + PIN.'} Ảnh tình trạng tự xoá tính từ hôm nay.</span>
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="x-ok" onClick={ok}>XÁC NHẬN <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Đóng</button></div>
  </Box>;
}

/* DV-5C5 bổ sung tiền hãng sau khi nhận về: Chủ / Người nhà, một lần (đối tác thợ: vào sổ công) */
export function CostForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const [ct, setCt] = useState<Ct[]>(() => ct0({ ...it, ext: { ...it.ext, ct: undefined, cost: 0 } })), v = ctSum(ct), [err, setErr] = useState(''), [pay, setPay] = useState<HPay | ''>(it.ext?.ref?.startsWith('s:') ? 'no' : ''), [bkd, setBkd] = useState(today()), [bkn, setBkn] = useState('');
  const thg = it.ext?.ref?.startsWith('x:');
  const ok = () => { if (!v) { setErr('Gõ số tiền > 0'); document.getElementById('c-v')?.focus(); return; } if (ct.some((x) => x.t === 'v' && !x.n.trim())) { setErr('Gõ tên vật tư (hoặc xoá dòng trống)'); return; } if (!thg && !pay) { setErr('Chọn ghi tiền hãng vào đâu'); return; }
    void run(() => scApi.step(s.no, { i: it.i, a: 'cost', cost: v, ct, pay, bkd, bkn }), `${code(s.no, it.i)}: đã ghi tiền hãng`).then((x) => x && onDone()); };
  return <Box t={`Tiền hãng / thợ · ${it.ext?.to ?? ''}`} testid="c-form" k={ctrlEnter(ok)}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <CtTable id="cc" v0="c-v" vEd focus rows={ct} set={setCt} /><span className="text-[11.5px] text-muted">Tiền hãng = tổng cột vốn ({fmt(v)}đ)</span>
    <HangPay s={s} it={it} run={run} pay={pay} setPay={setPay} bkd={bkd} setBkd={setBkd} bkn={bkn} setBkn={setBkn} />
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="c-ok" onClick={ok}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* SN-1 W4 sửa tiền hãng: phiếu chênh có lý do (không sửa phiếu cũ) · món chưa vào sổ (trước SN-1): ghi cả số mới, chọn nơi ghi */
export function CostFixForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const old = it.ext?.cost ?? 0, booked = !!it.ext?.pay;
  const [ct, setCt] = useState<Ct[]>(() => ct0(it)), v = ctSum(ct), [why, setWhy] = useState(''), [err, setErr] = useState(''), [pay, setPay] = useState<HPay | ''>(''), [bkd, setBkd] = useState(today()), [bkn, setBkn] = useState('');
  const d = v - old;
  const ok = () => {
    if (v === old) { setErr('Gõ số tiền đúng (khác số đang ghi) · chỉ tách lại công / vật tư: dùng nút Giá khách'); document.getElementById('cf-v')?.focus(); return; }
    if (ct.some((x) => x.t === 'v' && !x.n.trim())) { setErr('Gõ tên vật tư (hoặc xoá dòng trống)'); return; }
    if (!why.trim()) { setErr('Ghi lý do sửa'); document.getElementById('cf-why')?.focus(); return; }
    if (!booked && !pay) { setErr('Chọn ghi tiền hãng vào đâu'); return; }
    void run(() => scApi.step(s.no, { i: it.i, a: 'cost2', cost: v, ct, why: why.trim(), pay, bkd, bkn }), `${code(s.no, it.i)}: đã sửa tiền hãng`).then((x) => x && onDone());
  };
  return <Box t={`Sửa tiền hãng · ${code(s.no, it.i)}`} testid="cf-form" k={ctrlEnter(ok)}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <Row l="Đang ghi"><b className="num">{fmt(old)}đ</b><span className="text-[12px] text-muted">{booked ? ({ no: 'nợ NCC', tm: 'đã trả tiền mặt', ck: 'đã chuyển khoản' } as const)[it.ext!.pay!] + (it.ext?.dc ? ` (${it.ext.dc})` : '') : 'chưa vào sổ nào'}</span></Row>
    <CtTable id="cfc" v0="cf-v" vEd focus rows={ct} set={setCt} /><span className="text-[11.5px] text-muted">Đúng là: tổng cột vốn <b className="num">{fmt(v)}đ</b></span>
    <Row l="Lý do" id="cf-why"><input id="cf-why" className="fld flex-[1_1_220px] min-w-0" maxLength={150} placeholder="VD: bảng kê NCC tháng 11 ghi 220.000" value={why} onChange={(e) => setWhy(e.target.value)} /></Row>
    {!booked && <HangPay s={s} it={it} run={run} pay={pay} setPay={setPay} bkd={bkd} setBkd={setBkd} bkn={bkn} setBkn={setBkn} />}
    {v !== old && <div className="alert ok !block text-[12px]" data-testid="cf-sum">{booked
      ? `Lưu: ${it.ext!.pay === 'no' ? 'phiếu điều chỉnh nợ NCC' : d > 0 ? 'phiếu chi Sổ quỹ' : 'phiếu thu Sổ quỹ'} ${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}đ, ghi "Sửa tiền hãng ${code(s.no, it.i)}".`
      : `Lưu: ghi ${fmt(v)}đ vào ${pay === 'no' ? 'nợ NCC' : pay ? 'Sổ quỹ (phiếu chi)' : '…'}.`}</div>}
    {(it.ext?.cl?.length ?? 0) > 0 && <div className="text-[11.5px] text-muted">{it.ext!.cl!.map((x, j) => <div key={j}>{x.at.split('-').reverse().slice(0, 2).join('/')} · {fmt(x.a)} → {fmt(x.b)}đ · {x.why} · {x.by}</div>)}</div>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="cf-ok" onClick={ok}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* SN-1 W5 NCC xử lý món cũ đổi BH (đã gửi trả): gửi hàng mới → nhập kho vốn hiện tại, không nợ · trừ tiền → giảm nợ NCC · không nhận → giữ chi phí BH */
export function NccDoiForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const to = useQuery({ queryKey: ['sc-ext'], queryFn: () => scApi.ext() }).data;
  const [k, setK] = useState<'moi' | 'tru' | 'khong'>('moi'), [amt, setAmt] = useState<number | null>(null), [sid, setSid] = useState(it.ng?.sid ?? ''), [why, setWhy] = useState(''), [err, setErr] = useState('');
  const dd = it.doi!, nm = dd.pid ? nameOf({ pid: dd.pid, vid: dd.vid ?? null }) : itName(it);
  const ok = () => {
    if (k === 'tru' && !(amt && amt > 0)) { setErr('Gõ số tiền NCC trừ'); document.getElementById('nd-amt')?.focus(); return; }
    if (k === 'tru' && !sid) { setErr('Chọn NCC'); return; }
    if (k === 'khong' && !why.trim()) { setErr('Ghi lý do'); document.getElementById('nd-why')?.focus(); return; }
    void run(() => scApi.step(s.no, { i: it.i, a: 'nccd', kq: k, amt: amt ?? 0, sid, why: why.trim() }), `${code(s.no, it.i)}: đã ghi NCC xử lý món cũ`).then((x) => x && onDone());
  };
  return <Box t={`NCC xử lý món cũ · ${code(s.no, it.i)}`} testid="nd-form" k={ctrlEnter(ok)}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <span className="text-[12px]">Đã đổi khách: {dd.doc} · {nm} × {dd.q ?? 1}{dd.cost != null ? ` · vốn ${fmt(dd.cost)}đ (chi phí BH tạm)` : ''} · gửi trả NCC {dd.ncc ? ddm(dd.ncc) : ''}</span>
    <Row l="NCC xử lý"><Radios label="NCC xử lý món cũ" at="data-nd" value={k} opts={[['moi', 'Gửi hàng mới'], ['tru', 'Trừ tiền'], ['khong', 'Không nhận']]} onPick={setK} /></Row>
    {k === 'moi' && <span className="text-[12px]" data-testid="nd-note">Lưu: phiếu nhập kho "NCC gửi hàng mới" {nm} × {dd.q ?? 1}, vốn như hiện tại · <b>không tạo nợ</b> · chi phí BH của món về 0.</span>}
    {k === 'tru' && <><Row l="NCC" id="nd-sid"><select id="nd-sid" className="fld flex-[1_1_220px] min-w-0" value={sid} onChange={(e) => setSid(e.target.value)}><option value="">— chọn NCC —</option>
      {(to?.ncc ?? []).map((x) => <option key={x.id} value={x.id.slice(2)}>{x.name}</option>)}</select></Row>
      <Row l="Số tiền NCC trừ" id="nd-amt"><NumInput id="nd-amt" money className="fld !w-32 text-right num" value={amt} live={setAmt} onCommit={setAmt} /><span className="text-[11.5px] text-muted">đ · giảm nợ NCC, chi phí BH giảm tương ứng</span></Row></>}
    {k === 'khong' && <Row l="Lý do" id="nd-why"><input id="nd-why" className="fld flex-[1_1_220px] min-w-0" maxLength={150} value={why} onChange={(e) => setWhy(e.target.value)} /></Row>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="nd-ok" onClick={ok}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* Nhật ký liên hệ (chỉ ghi thêm) + chép tin Zalo nhắc lấy */
const LH = { goi: 'Gọi', zalo: 'Zalo', sms: 'SMS' } as const, LR = { kbm: 'Không bắt máy', hen: 'Hẹn lấy', bo: 'Khách xác nhận bỏ' } as const;
export function Contacts({ s, run }: { s: Sc; run: Run }) {
  const pos = usePos(), logs = s.logs.filter((l) => l.ev === 'lh' || l.ev === 'lhbo' || l.ev === 'goi'); /* người dùng 2026-11-28: lần "Báo khách" ở từng món cũng là một lần liên hệ */
  const [open, setOpen] = useState(false), [how, setHow] = useState<keyof typeof LH>('goi'), [ph, setPh] = useState(s.phone), [r, setR] = useState<keyof typeof LR>('kbm'), [n, setN] = useState('');
  const ready = s.items.filter((x) => ['xong', 'tu', 'kh'].includes(x.st));
  const zalo = () => {
    const t = `${shop.store.name ? shop.store.name + ': ' : ''}Chào ${s.name}, ${ready.length ? `${ready.map((x) => itName(x)).join(', ')} (phiếu ${s.no}) đã xong` : `phiếu ${s.no}`}, mời anh/chị ghé nhận hàng.`
      + ` Theo quy định đã ký: quá ${s.rule[1]} ngày kể từ ngày báo xong cửa hàng gửi thông báo cuối; sau đó ${s.rule[2]} ngày cửa hàng được xử lý hàng.${shop.store.phone ? ' ĐT ' + shop.store.phone : ''}`;
    navigator.clipboard?.writeText(t).then(() => pos.toast('Đã chép tin nhắc lấy · dán vào Zalo'), () => pos.toast('Máy chặn chép: ' + t));
  };
  const save = () => void run(() => scApi.lh(s.no, { how, phone: ph, r, note: n }), 'Đã ghi liên hệ (chỉ ghi thêm)').then((x) => { if (x) { setOpen(false); setN(''); } });
  return <section className="flex flex-col gap-1.5 text-[12.5px]" data-testid="lh">
    <div className="flex flex-wrap items-center gap-1.5"><b>Nhật ký liên hệ ({logs.length})</b><span className="text-[11.5px] text-muted">chỉ ghi thêm</span><span className="flex-1" />
      <button className="btn sm" id="lh-add" aria-expanded={open} onClick={() => setOpen(!open)}><Plus />Ghi liên hệ</button>
      <button className="btn sm" id="lh-zalo" onClick={zalo}><Copy />Chép tin Zalo nhắc lấy</button></div>
    {logs.map((l, j) => <div key={j} className="border-l-2 border-line pl-2" data-log={j}><span className="num whitespace-nowrap">{new Date(l.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span> · {l.by} · {l.ev === 'lhbo' ? <b>{l.txt}</b> : l.ev === 'goi' ? <>Báo khách{l.i != null && s.items.length > 1 ? ` (${itName(s.items.find((x) => x.i === l.i) ?? s.items[0])})` : ''}: {l.txt}</> : l.txt}</div>)}
    {open && <Box t="Ghi liên hệ" testid="l-form" k={ctrlEnter(save)}>
      <Row l="Cách"><Radios label="Cách liên hệ" at="data-lh" value={how} opts={Object.entries(LH) as [keyof typeof LH, string][]} onPick={setHow} /></Row>
      {/* DV-15 W4: chọn số đã gọi (mặc định số chính) · mỗi số nút Gọi · Số khác gõ tay */}
      <div role="radiogroup" aria-label="Số đã liên hệ" className="flex flex-col min-w-0" data-testid="l-tels"><span className="lbl">Số đã liên hệ</span>
        {telsOf(s).map(([t, lb]) => <div key={t} className="flex items-center gap-2 min-h-11 border-b border-line min-w-0">
          <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"><input type="radio" name="l-tel" className="size-4 flex-none" checked={ph === t} onChange={() => setPh(t)} /><span className="min-w-0 truncate"><b className="num">{t}</b>{lb ? ' · ' + lb : ''}</span></label>
          <a className="btn sm flex-none" href={'tel:' + t.replace(/\s/g, '')} aria-label={'Gọi ' + t}><Phone />Gọi</a></div>)}
        <label className="flex flex-wrap items-center gap-2 min-h-11 min-w-0"><input type="radio" name="l-tel" className="size-4 flex-none" checked={!telsOf(s).some(([t]) => t === ph)} onChange={() => setPh('')} />Số khác
          <input id="l-ph" className="fld !w-44 min-w-0" inputMode="tel" aria-label="Số khác đã liên hệ" value={telsOf(s).some(([t]) => t === ph) ? '' : ph} onChange={(e) => setPh(e.target.value)} /></label></div>
      <Row l="Kết quả"><Radios label="Kết quả liên hệ" at="data-lr" value={r} opts={Object.entries(LR) as [keyof typeof LR, string][]} onPick={setR} /></Row>
      <Row l="Ghi chú" id="l-n"><input id="l-n" className="fld flex-[1_1_220px] min-w-0" maxLength={150} placeholder="Lời khách…" value={n} onChange={(e) => setN(e.target.value)} /></Row>
      <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="l-ok" onClick={save}>LƯU (chỉ ghi thêm) <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={() => setOpen(false)}>Huỷ</button></div>
    </Box>}
  </section>;
}

/* Kiểm hàng khách gửi: món chưa trả đang ở tiệm, xếp theo kệ · quét tem (gõ mã món) · XONG ghi nhật ký, món không thấy → Việc cần làm của Chủ */
export function KiemBox({ onClose }: { onClose: () => void }) {
  const pos = usePos(), res = useQuery({ queryKey: ['sc-kiem'], queryFn: () => scApi.kiem() });
  const [ok, setOk] = useState<Record<string, boolean>>({}), [q, setQ] = useState(''), [m, setM] = useState<{ bad: boolean; t: string } | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState<Kiem | null>(null);
  const k = done ?? res.data, its = k?.items ?? [], n = its.filter((x) => ok[x.c]).length;
  const scan = () => { const c = q.trim().toUpperCase().replace(/^PK[\s·-]*/, ''); setQ(''); const x = its.find((y) => y.c === c);
    setM(x ? { bad: false, t: `✓ ${c} · ${x.name}${x.ke ? ' · kệ ' + x.ke : ''}` } : { bad: true, t: `${c}: không có trong danh sách món đang ở tiệm` }); if (x) setOk((o) => ({ ...o, [c]: true })); };
  const fin = async () => {
    if (busy || !k) return; setBusy(true);
    try { const r = await scApi.kiemSet(Object.keys(ok)); setDone(r); void res.refetch(); pos.toast(r.last!.miss.length ? `Kiểm xong: thiếu ${r.last!.miss.length} món · vào Việc cần làm của Chủ` : `Kiểm xong: đủ ${r.last!.n} món`); }
    catch (e) { setM({ bad: true, t: 'Chưa lưu được: ' + msg(e) }); }
    setBusy(false);
  };
  const prt = (a4: boolean) => k && void sendPrint({ html: kiemHtml(k, a4), dev: a4 ? 'a4' : 'k80', title: 'danh sách kiểm kệ', ref: 'kiem-ke' }, pos.toast).then(pos.toast);
  const miss = done?.last?.miss;
  return <Modal size="md" title="Kiểm hàng khách gửi" onClose={onClose}
    footer={<><button className="btn" onClick={() => prt(false)}><Printer />In K80</button><button className="btn" onClick={() => prt(true)}>In A4</button><span className="flex-1" /><button className="btn" onClick={onClose}>Đóng</button>
      {!done && <button className="btn pri xl" id="k-ok" disabled={busy || !k} onClick={() => void fin()}>XONG · {n} / {its.length} <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button>}</>}>
    <div className="flex flex-col gap-2" onKeyDown={ctrlEnter(() => { if (!done) void fin(); })}>
      {k?.last && <span className="text-[11.5px] text-muted" data-testid="k-last">Lần kiểm trước: {ddm(k.last.at)} · {k.last.by} · thấy {k.last.ok} / {k.last.n}{k.last.miss.length ? ` · thiếu ${k.last.miss.length}` : ''}</span>}
      {!done && <input id="k-q" className="fld" autoFocus autoComplete="off" aria-label="Quét tem kiểm kệ" placeholder="Quét tem trên từng món (hoặc gõ mã món) rồi Enter" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && q.trim()) { e.preventDefault(); scan(); } }} />}
      {m && !done && <div className={`alert ${m.bad ? 'bad' : 'ok'}`} role="alert" data-testid="k-msg">{m.t}</div>}
      {miss && <div className={`alert ${miss.length ? 'warn' : 'ok'}`} role="alert" data-testid="k-res">{miss.length ? <>Không thấy {miss.length} món (vào Việc cần làm của Chủ): {miss.map((x) => `${x.c} ${x.name}${x.ke ? ` (kệ ${x.ke})` : ''}`).join('; ')}</> : `Đủ ${done!.last!.n} món.`}</div>}
      {res.isError && <p className="alert bad m-0">Chưa tải được: {msg(res.error)}</p>}
      {!done && <div className="flex flex-col" data-testid="k-list">{its.map((x) => <div key={x.c} className="flex flex-wrap items-center gap-x-2 border-b border-line py-1 text-[12.5px]" data-k={x.c}>
        <span className="num whitespace-nowrap w-14">{x.ke || '—'}</span><b className="whitespace-nowrap">{x.c}</b><span className="flex-[1_1_140px] min-w-0 truncate">{x.name}</span><b className="whitespace-nowrap">{ok[x.c] ? '✓ thấy' : '☐'}</b></div>)}
        {!its.length && res.data && <p className="text-muted m-0">Không có món khách gửi đang ở tiệm.</p>}</div>}
    </div>
  </Modal>;
}

/* DV-10C6 (DUYỆT WIREFRAME dv-10.html C6; "đồng ý DV-10C6"): một bước gửi NCC / hãng / thợ cho món này + các món cùng nơi gửi đang cùng bước (gửi theo lô, chung mã vận đơn).
   dg Đã đóng gói (số kiện, phụ kiện; máy chủ bắt ≥ 1 ảnh tình trạng) · di Đã gửi đi / ve NCC gửi về (cách gửi, nhà xe, SĐT, mã vận đơn, tiền xe + ai chịu; tự mang / tự đi lấy bỏ bước chuyển)
   · ncc NCC đã nhận (ngày, số phiếu NCC). Ctrl+Enter lưu, Esc huỷ. */
/* SN-1: một chiều gửi (1 đi · 2 về) dùng chung Gửi ngay / Gửi đi / Nhận về — nhà xe chọn từ danh sách (SĐT tự điền, tên mới tích Lưu) ·
   tiền xe: cửa hàng trả trước (phiếu chi), ai chịu Cửa hàng / NCC hoàn / Khách (món gửi trước SN-1: cách cũ) */
export function useShip(k: 1 | 2, it: ScItem, opt: { v2?: boolean; n?: number; how?: keyof typeof HOW } = {}) {
  const v2 = opt.v2 ?? it.ext?.v === 2, xl = useQuery({ queryKey: ['sc-ext'], queryFn: () => scApi.ext() }).data?.xe ?? [];
  const [how, setHow] = useState<keyof typeof HOW>(opt.how ?? 'xe'), [nx, setNx] = useState(''), [nxp, setNxp] = useState(''), [mvd, setMvd] = useState(''), [xa, setXa] = useState<number | null>(null);
  const [xby, setXby] = useState<keyof typeof XE_BY>(it.xp || v2 ? 'ch' : 'kh'), [xpay, setXpay] = useState<'tm' | 'ck'>('tm'), [nxs, setNxs] = useState(true);
  const known = xl.some((x) => x.name.toLowerCase() === nx.trim().toLowerCase()), n = opt.n ?? 1;
  const body = { how, nx: nx.trim(), nxp, mvd, xa: how === 'tay' ? 0 : xa ?? 0, xby, xpay, nxs: nxs && !known ? 1 : 0 };
  const check = () => (how !== 'tay' && !mvd.trim() && !nxp.replace(/\D/g, '') ? 'Ghi mã vận đơn hoặc SĐT nhà xe' : '');
  const ui = <>
    <Row l={k === 1 ? 'Cách gửi' : 'Cách nhận về'}><Radios label={k === 1 ? 'Cách gửi' : 'Cách nhận về'} at="data-c6how" value={how} opts={[['xe', 'Nhà xe'], ['bd', 'Bưu điện'], ['tay', k === 1 ? 'Tự mang tới' : 'Tự đi lấy']]} onPick={setHow} /></Row>
    {how !== 'tay' && <><Row l="Nhà xe / bưu cục" id="c6-nx"><input id="c6-nx" list="c6-nxl" className="fld flex-[1_1_200px] min-w-0" maxLength={80} placeholder={xl.length ? 'chọn nhà xe đã lưu · gõ để lọc' : ''} value={nx}
        onChange={(e) => { setNx(e.target.value); const f = xl.find((x) => x.name === e.target.value); if (f?.phone) setNxp(f.phone); }} />
      <datalist id="c6-nxl">{xl.map((x) => <option key={x.id} value={x.name}>{x.phone}</option>)}</datalist>
      {nx.trim() && !known && <label className="inline-flex items-center gap-1 text-[12px] max-sm:min-h-11"><input type="checkbox" id="c6-nxs" checked={nxs} onChange={(e) => setNxs(e.target.checked)} />Lưu nhà xe này</label>}</Row>
      <Row l="SĐT nhà xe" id="c6-nxp"><input id="c6-nxp" className="fld flex-[1_1_160px] min-w-0" inputMode="tel" maxLength={20} value={nxp} onChange={(e) => setNxp(e.target.value)} /></Row>
      <Row l="Mã vận đơn" id="c6-mvd"><input id="c6-mvd" className="fld flex-[1_1_160px] min-w-0" maxLength={40} value={mvd} onChange={(e) => setMvd(e.target.value)} /></Row>
      <Row l={k === 1 ? 'Tiền xe đi' : 'Tiền xe về'} id="c6-xa"><NumInput id="c6-xa" money className="fld !w-32 text-right num" value={xa} onCommit={setXa} live={setXa} /><span className="text-[12px] text-muted">đ</span></Row>
      {v2 && (xa ?? 0) > 0 && <Row l="Cửa hàng trả bằng"><Radios label="Cửa hàng trả tiền xe bằng" at="data-xpay" value={xpay} opts={[['tm', 'Tiền mặt'], ['ck', 'Chuyển khoản']]} onPick={setXpay} /></Row>}
      <Row l="Ai chịu tiền xe"><Radios label="Ai chịu tiền xe" at="data-xby" value={xby} opts={(v2 ? Object.entries(XE_BY2) : Object.entries(XE_BY)) as [keyof typeof XE_BY, string][]} onPick={setXby} /></Row>
      {(xa ?? 0) > 0 && <span className="text-[11.5px]" data-testid="c6-xenote">{v2
        ? `Lưu → phiếu chi Sổ quỹ ${fmt(xa ?? 0)}đ` + (xby === 'kh' ? ` · cộng vào phí xe thu khách${n > 1 ? ` (chia ${n} món)` : ''}.` : xby === 'ncc' ? ' · trừ nợ NCC cùng số.' : '.')
        : xby === 'kh' ? `Cộng ${fmt(xa ?? 0)}đ vào số thu khi trả máy.` : xby === 'ch' ? `Lưu → phiếu chi Sổ quỹ ${fmt(xa ?? 0)}đ.` : 'NCC / hãng chịu: không thu, không chi.'}</span>}</>}
  </>;
  return { body, check, ui, how };
}

/* DV-10C6 + SN-1 W2: Gửi đi (gộp đóng gói khi đang chờ đóng gói: số kiện, phụ kiện, ảnh bắt buộc) · NCC đã nhận · Đang chuyển về (ghi thêm) · lô */
export function C6Form({ it, to, peers, onSave, onDone }: { it: ScItem; to: Exclude<C6St, 'cg'>; peers: { no: string; it: ScItem }[]; onSave: (b: Record<string, unknown>) => Promise<boolean>; onDone: () => void }) {
  const [lo, setLo] = useState<string[]>([]), [kien, setKien] = useState<number | null>(1), [pk, setPk] = useState(it.pk);
  const [nnd, setNnd] = useState(today()), [pn, setPn] = useState(''), [err, setErr] = useState('');
  const ship = to === 'di' || to === 've', pack = to === 'dg' || (to === 'di' && it.ext?.c6 === 'cg'), sh = useShip(to === 've' ? 2 : 1, it, { n: lo.length + 1 });
  const save = async () => {
    const m = ship ? sh.check() : '';
    if (m) { setErr(m); document.getElementById('c6-mvd')?.focus(); return; }
    setErr('');
    const ok = await onSave({ to, extra: lo, kien: kien ?? 1, pk, ...sh.body, nnd, pn });
    if (ok) onDone();
  };
  const t = { dg: 'Đã đóng gói', di: 'Gửi đi', ncc: 'NCC đã nhận', ve: 'Đang chuyển về' }[to];
  return <Box t={`${t} · ${itName(it)}`} testid="c6-form" k={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone(); } else ctrlEnter(() => void save())(e); }}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    {pack && <><Row l="Số kiện" id="c6-kien"><NumInput id="c6-kien" autoFocus className="fld !w-24 text-right num" value={kien} onCommit={setKien} live={setKien} /></Row>
      <Row l="Phụ kiện gửi kèm" id="c6-pk"><input id="c6-pk" className="fld flex-[1_1_220px] min-w-0" maxLength={150} value={pk} onChange={(e) => setPk(e.target.value)} /></Row>
      <span className="text-[11.5px] text-muted">Cần ít nhất 1 ảnh tình trạng của món (mục ảnh phía trên) trước khi gửi đi.</span></>}
    {ship && sh.ui}
    {to === 'ncc' && <><Row l="Ngày NCC nhận" id="c6-nnd"><input id="c6-nnd" type="date" autoFocus className="fld !w-40" max={today()} value={nnd} onChange={(e) => setNnd(e.target.value)} /></Row>
      <Row l="Số phiếu bên NCC" id="c6-pn"><input id="c6-pn" className="fld flex-[1_1_160px] min-w-0" maxLength={40} placeholder="không bắt buộc" value={pn} onChange={(e) => setPn(e.target.value)} /></Row></>}
    {peers.length > 0 && to !== 'ncc' && <fieldset className="border border-line rounded-lg p-1.5 flex flex-col gap-0.5 text-[12.5px] min-w-0" data-testid="c6-lo"><legend className="px-1">Gửi theo lô (cùng nơi gửi, cùng bước) · không bắt buộc</legend>
      {peers.map((p) => { const k = code(p.no, p.it.i); return <label key={k} className="flex items-start gap-1.5 cursor-pointer"><input type="checkbox" data-lo={k} className="mt-0.5" checked={lo.includes(k)} onChange={(e) => setLo(e.target.checked ? [...lo, k] : lo.filter((x) => x !== k))} /><span className="[overflow-wrap:anywhere]">{k} · {itName(p.it)}</span></label>; })}
      {lo.length > 0 && <span className="text-[11.5px] text-muted">Lô {lo.length + 1} món · cập nhật một lần cho cả lô{ship ? ', tiền xe ghi ở món này' : ''}.</span>}</fieldset>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="c6-ok" onClick={() => void save()}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ<K>Esc</K></button></div>
  </Box>;
}

/* GN-10 C4: ô ngày NCC hẹn trả + nút nhanh +3 / +7 / +14 ngày (từ ngày gửi) */
const plusD = (iso: string, n: number) => { const x = new Date(iso + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv'); };
function NhenPick({ id, v, min, on }: { id: string; v: string; min: string; on: (v: string) => void }) {
  return <span className="inline-flex flex-wrap items-center gap-1 min-w-0"><input id={id} type="date" className="fld !w-40" min={min} value={v} onChange={(e) => on(e.target.value)} />
    {[3, 7, 14].map((n) => <button key={n} type="button" className="btn sm max-sm:min-h-11" aria-label={`NCC hẹn trả sau ${n} ngày`} onClick={() => on(plusD(min, n))}>+{n}</button>)}</span>;
}
/* GN-10 C4: món đang ở ngoài — Chủ / Người nhà ghi / dời / bỏ ngày NCC hẹn trả (ghi lịch sử) */
export function NhenEd({ s, it, run }: { s: Sc; it: ScItem; run: Run }) {
  const [v, setV] = useState<string | null>(null), e = it.ext!;
  if (v == null) return <button type="button" className="btn sm ml-1 max-sm:min-h-11" data-testid="it-nhen-ed" onClick={() => setV(e.nhen ?? '')}>{e.nhen ? 'Dời hẹn' : 'Ghi NCC hẹn trả'}</button>;
  return <span className="inline-flex flex-wrap items-center gap-1 ml-1" data-testid="it-nhen-box"><NhenPick id={'nh-' + it.i} v={v} min={e.d!} on={setV} />
    <button type="button" className="btn sm pri max-sm:min-h-11" data-testid="it-nhen-ok" onClick={() => void run(() => scApi.step(s.no, { i: it.i, a: 'nhen', nhen: v }), v ? `${code(s.no, it.i)}: NCC hẹn trả ${ddm(v)}` : `${code(s.no, it.i)}: bỏ ngày hẹn`).then((ok) => ok && setV(null))}>Lưu</button>
    <button type="button" className="btn sm ghost max-sm:min-h-11" onClick={() => setV(null)}>Thôi</button></span>;
}
