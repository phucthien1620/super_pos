/* DV-C2 ("đồng ý DV-C2C1…C6", wireframe sua-chua-c2.html): gửi NCC / hãng / thợ ngoài → nhận về · đổi mới (món Bảo hành) · nhật ký liên hệ ·
   khách bỏ → Chủ xử lý (nhập kho thu hồi / huỷ) · kiểm kệ. Máy chủ kiểm quyền, căn cứ, PIN (backend/svc/services.py). */
import { useQuery } from '@tanstack/react-query';
import { Copy, Phone, Plus, Printer } from 'lucide-react';
import { useState } from 'react';
import { byId, products, shop } from '../data/mock';
import { leafItems, defCat, onSale } from '../lib/items';
import { costOf, fmt, pkey, skuOf, stockOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import { sendPrint } from '../lib/printq';
import { BAO, code, ddm, HOW, itName, scApi, XE_BY, type C6St, type Kiem, type Sc, type ScItem } from '../lib/sc';
import { usePos } from '../pos/usePos';
import { Combo, Radios } from '../ui/Combo';
import { Modal } from '../ui/Modal';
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
  const [ref, setRef] = useState(''), [nm, setNm] = useState(''), [d, setD] = useState(today()), [how, setHow] = useState<keyof typeof HOW>('tay'), [xe, setXe] = useState(''), [note, setNote] = useState(''), [err, setErr] = useState('');
  const [mt, setMt] = useState(temMay), [mp, setMp] = useState(pgMay); /* DV-6C4 In khi lưu: máy này nhớ */
  const [c6, setC6] = useState<'cg' | 'gui'>('cg'), [ke, setKe] = useState(it.ke); /* DV-10C6 mặc định Chờ đóng gói */
  const [xa, setXa] = useState<number | null>(null), [xb, setXb] = useState<'kh' | 'ch'>('kh'), [bao, setBao] = useState<string>(BAO[0]);
  const save = async () => {
    if (ref === '' && !nm.trim()) { setErr('Chọn hoặc gõ tên nơi gửi'); document.getElementById(ref === '' && to ? 'g-new' : 'g-to')?.focus(); return; }
    const ok = await run(async () => {
      const x = await scApi.step(s.no, { i: it.i, a: ngoai ? 'ngoai' : 'gui', ref: ref === 'new' ? '' : ref, to: nm.trim(), how, xe, note, d, ...(c6 === 'cg' ? { c6: 'cg', ke } : {}), ...(ngoai ? { xeAmt: xa ?? 0, xeBy: xb, bao } : {}) });
      const y = x.items[it.i];
      if (mt !== '0') void sendPrint({ html: temHtml(temBody(x, [y], { mau: 'ngoai', pk: true }), mt), dev: mt, title: 'tem gửi ngoài ' + code(s.no, it.i), ref: code(s.no, it.i) + '-gui' }, pos.toast);
      if (mp !== '0') void sendPrint({ html: guiHtml(x, y, mp === 'a4'), dev: mp, title: 'phiếu gửi sửa ' + code(s.no, it.i), ref: code(s.no, it.i) + '-pg' }, pos.toast);
      return x;
    }, `${ngoai ? 'Khách đồng ý gửi · chờ bên ngoài báo giá' : 'Đã gửi'} ${code(s.no, it.i)}${mt === '0' && mp === '0' ? ' · không in' : ' · đang in'}`);
    if (ok) onDone();
  };
  return <Box t={`${ngoai ? 'Gửi ra ngoài (báo khách tiền xe)' : 'Gửi đi'} · ${code(s.no, it.i)}`} testid="g-form" k={ctrlEnter(() => void save())}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <Row l="Nơi gửi" id="g-to"><select id="g-to" className="fld flex-[1_1_220px] min-w-0" autoFocus value={ref} onChange={(e) => { setRef(e.target.value); setErr(''); }}>
      <option value="">— chọn —</option>
      {to && to.ncc.length > 0 && <optgroup label="NCC">{to.ncc.map((x) => <option key={x.id} value={x.id}>NCC · {x.name}</option>)}</optgroup>}
      {to && to.dt.length > 0 && <optgroup label="Đối tác ngoài (thợ)">{to.dt.map((x) => <option key={x.id} value={x.id}>Đối tác ngoài · {x.name}</option>)}</optgroup>}
      <option value="new">+ Gõ tên mới…</option></select></Row>
    {(ref === 'new' || (ref === '' && err)) && <Row l="Tên nơi gửi" id="g-new"><input id="g-new" className="fld flex-[1_1_220px] min-w-0" placeholder="VD: Trung tâm BH hãng…" value={nm} onChange={(e) => { setNm(e.target.value); if (ref === '') setRef('new'); }} /></Row>}
    <Row l="Bước"><Radios label="Bước gửi" at="data-c6" value={c6} opts={[['cg', 'Chờ đóng gói (hàng còn ở tiệm)'], ['gui', 'Đã gửi đi ngay']]} onPick={setC6} /></Row>
    {c6 === 'cg' && <Row l="Kệ chờ gửi" id="g-ke"><input id="g-ke" className="fld !w-40" maxLength={20} value={ke} onChange={(e) => setKe(e.target.value)} /></Row>}
    {c6 === 'gui' && <><Row l="Ngày gửi" id="g-d"><input id="g-d" type="date" className="fld !w-40" max={today()} value={d} onChange={(e) => setD(e.target.value)} /></Row>
    <Row l="Cách gửi"><Radios label="Cách gửi" at="data-how" value={how} opts={Object.entries(HOW) as [keyof typeof HOW, string][]} onPick={setHow} /></Row>
    {how === 'xe' && <Row l="Nhà xe" id="g-xe"><input id="g-xe" className="fld flex-[1_1_220px] min-w-0" list="g-xes" placeholder="Tên nhà xe · SĐT" value={xe} onChange={(e) => setXe(e.target.value)} />
      <datalist id="g-xes">{to?.xe.map((x) => <option key={x.id} value={[x.name, x.phone].filter(Boolean).join(' · ')} />)}</datalist></Row>}</>}
    {ngoai && <>
      <Row l="Tiền xe dự kiến" id="g-xa"><NumInput id="g-xa" money className="fld !w-36 text-right num" value={xa} live={setXa} onCommit={setXa} /><span className="text-[11.5px] text-muted">đ · chưa có tiền công (bên ngoài chưa báo giá)</span></Row>
      <Row l="Ai chịu tiền xe"><Radios label="Ai chịu tiền xe" at="data-xb" value={xb} opts={[['kh', 'Khách chịu'], ['ch', 'Cửa hàng chịu']]} onPick={setXb} /></Row>
      <Row l="Khách báo"><Radios label="Khách báo bằng cách nào" at="data-bao" value={bao} opts={BAO.map((b) => [b, b] as [string, string])} onPick={setBao} /></Row>
      {xb === 'kh' && (xa ?? 0) > 0 && <span className="text-[11.5px]" data-testid="g-xedue">Khách đồng ý: thu {fmt(xa ?? 0)}đ tiền xe khi trả máy, kể cả khi sau đó không sửa.</span>}</>}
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
function HangPay({ s, it, run, pay, setPay }: { s: Sc; it: ScItem; run: Run; pay: HPay; setPay: (v: HPay) => void }) {
  const pos = usePos(), ref = it.ext?.ref ?? '';
  if (ref.startsWith('s:')) return <Row l="Tiền hãng"><Radios label="Tiền hãng" at="data-hp" value={pay} opts={[['no', 'Ghi nợ NCC'], ['tm', 'Đã trả tiền mặt'], ['ck', 'Đã chuyển khoản']]} onPick={setPay} />
    <span className="text-[11.5px] text-muted">{pay === 'no' ? 'vào Mua hàng › công nợ NCC' : 'phiếu chi Sổ quỹ'}</span></Row>;
  if (ref || !it.ext?.to) return null;
  const mk = async () => { const sid = await pos.purSup(it.ext!.to!); await run(() => scApi.step(s.no, { i: it.i, a: 'ncc', sid }), `Đã tạo NCC ${it.ext!.to} · tiền hãng vào công nợ NCC`); };
  return <Row l="Nơi gửi"><span className="text-[12px]">"{it.ext.to}" chưa là NCC</span><button className="btn sm" id="v-mkncc" onClick={() => void mk()}>Tạo NCC</button></Row>;
}

/* Nhận về: bắt quét tem (mất tem → gõ lý do) → kết quả · tiền hãng / thợ (Chủ / Người nhà; thợ ngoài vào sổ công) */
export function VeForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', c = code(s.no, it.i);
  const [q, setQ] = useState(''), [why, setWhy] = useState(''), [hit, setHit] = useState(false), [m, setM] = useState(''), [kq, setKq] = useState<'sua' | 'doi' | 'kh'>('sua'), [cost, setCost] = useState<number | null>(null), [pay, setPay] = useState<HPay>('no');
  const scan = () => { const v = q.trim().toUpperCase(); setQ(''); if (v === c) { setHit(true); setM(`✓ ${c} khớp`); } else setM(`Không phải món đang gửi (${v})`); };
  const ok = async () => {
    if (!hit && !why.trim()) { setM('Quét tem trên hàng nhận về (mất tem: gõ lý do)'); document.getElementById('v-q')?.focus(); return; }
    if (await run(() => scApi.step(s.no, { i: it.i, a: 've', kq, cost: mgr ? cost ?? 0 : 0, pay, scan: hit ? 'q' : why.trim() }), `${c} nhận về · chờ trả khách`)) onDone();
  };
  return <Box t={`Nhận về từ ${it.ext?.to ?? ''} · quét tem trên hàng`} testid="v-form" k={ctrlEnter(() => void ok())}>
    <div className="flex flex-wrap gap-1.5"><input id="v-q" className="fld flex-[2_1_200px] min-w-0" autoFocus autoComplete="off" aria-label="Quét tem nhận về" placeholder="Quét tem (hoặc gõ mã món) rồi Enter" value={q} onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && q.trim()) { e.preventDefault(); scan(); } }} />
      <input id="v-why" className="fld flex-[1_1_180px] min-w-0" aria-label="Mất / rách tem: lý do" placeholder="Mất / rách tem: gõ lý do" value={why} onChange={(e) => setWhy(e.target.value)} /></div>
    {m && <div className={`alert ${m.startsWith('✓') ? 'ok' : 'bad'}`} role="alert" data-testid="v-msg">{m}</div>}
    <Row l="Kết quả"><Radios label="Kết quả" at="data-kq" value={kq} opts={[['sua', 'Đã sửa'], ['doi', 'Hãng đổi mới'], ['kh', 'Không sửa được']]} onPick={setKq} /></Row>
    {mgr && <Row l="Tiền hãng / thợ" id="v-cost"><NumInput id="v-cost" money className="fld !w-32 text-right num" placeholder="0" value={cost} live={setCost} onCommit={setCost} />
      <span className="text-[11.5px] text-muted">đ · chỉ Chủ / Người nhà thấy{it.ext?.ref?.startsWith('x:') ? ' · thợ ngoài: vào sổ công' : ''}</span></Row>}
    {mgr && <HangPay s={s} it={it} run={run} pay={pay} setPay={setPay} />}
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
  const [v, setV] = useState<number | null>(null), [err, setErr] = useState(''), [pay, setPay] = useState<HPay>('no');
  const ok = () => { if (!v) { setErr('Gõ số tiền > 0'); document.getElementById('c-v')?.focus(); return; } void run(() => scApi.step(s.no, { i: it.i, a: 'cost', cost: v, pay }), `${code(s.no, it.i)}: đã ghi tiền hãng`).then((x) => x && onDone()); };
  return <Box t={`Tiền hãng / thợ · ${it.ext?.to ?? ''}`} testid="c-form" k={ctrlEnter(ok)}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    <Row l="Số tiền" id="c-v"><NumInput id="c-v" money autoFocus className="fld !w-32 text-right num" value={v} live={setV} onCommit={setV} /><span className="text-[11.5px] text-muted">đ{it.ext?.ref?.startsWith('x:') ? ' · thợ ngoài: vào sổ công' : ''} · ghi một lần</span></Row>
    <HangPay s={s} it={it} run={run} pay={pay} setPay={setPay} />
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="c-ok" onClick={ok}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </Box>;
}

/* Nhật ký liên hệ (chỉ ghi thêm) + chép tin Zalo nhắc lấy */
const LH = { goi: 'Gọi', zalo: 'Zalo', sms: 'SMS' } as const, LR = { kbm: 'Không bắt máy', hen: 'Hẹn lấy', bo: 'Khách xác nhận bỏ' } as const;
export function Contacts({ s, run }: { s: Sc; run: Run }) {
  const pos = usePos(), logs = s.logs.filter((l) => l.ev === 'lh' || l.ev === 'lhbo');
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
    {logs.map((l, j) => <div key={j} className="border-l-2 border-line pl-2" data-log={j}><span className="num whitespace-nowrap">{new Date(l.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span> · {l.by} · {l.ev === 'lhbo' ? <b>{l.txt}</b> : l.txt}</div>)}
    {open && <Box t="Ghi liên hệ" testid="l-form" k={ctrlEnter(save)}>
      <Row l="Cách"><Radios label="Cách liên hệ" at="data-lh" value={how} opts={Object.entries(LH) as [keyof typeof LH, string][]} onPick={setHow} /></Row>
      <Row l="Số đã liên hệ" id="l-ph"><input id="l-ph" className="fld !w-44" inputMode="tel" value={ph} onChange={(e) => setPh(e.target.value)} />{s.phone && <a className="btn sm" href={'tel:' + s.phone.replace(/\s/g, '')}><Phone />Gọi</a>}</Row>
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
export function C6Form({ it, to, peers, onSave, onDone }: { it: ScItem; to: Exclude<C6St, 'cg'>; peers: { no: string; it: ScItem }[]; onSave: (b: Record<string, unknown>) => Promise<boolean>; onDone: () => void }) {
  const [lo, setLo] = useState<string[]>([]), [kien, setKien] = useState<number | null>(1), [pk, setPk] = useState(it.pk), [how, setHow] = useState<keyof typeof HOW>('xe');
  const [nx, setNx] = useState(''), [nxp, setNxp] = useState(''), [mvd, setMvd] = useState(''), [xa, setXa] = useState<number | null>(null), [xby, setXby] = useState<keyof typeof XE_BY>('kh');
  const [nnd, setNnd] = useState(today()), [pn, setPn] = useState(''), [err, setErr] = useState('');
  const ship = to === 'di' || to === 've';
  const save = async () => {
    if (ship && how !== 'tay' && !mvd.trim() && !nxp.replace(/\D/g, '')) { setErr('Ghi mã vận đơn hoặc SĐT nhà xe'); document.getElementById('c6-mvd')?.focus(); return; }
    setErr('');
    const ok = await onSave({ to, extra: lo, kien: kien ?? 1, pk, how, nx, nxp, mvd, xa: xa ?? 0, xby, nnd, pn });
    if (ok) onDone();
  };
  const t = { dg: 'Đã đóng gói', di: 'Gửi đi', ncc: 'NCC đã nhận', ve: 'NCC gửi về' }[to];
  return <Box t={`${t} · ${itName(it)}`} testid="c6-form" k={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone(); } else ctrlEnter(() => void save())(e); }}>
    {err && <div className="alert bad" role="alert">{err}</div>}
    {to === 'dg' && <><Row l="Số kiện" id="c6-kien"><NumInput id="c6-kien" autoFocus className="fld !w-24 text-right num" value={kien} onCommit={setKien} live={setKien} /></Row>
      <Row l="Phụ kiện gửi kèm" id="c6-pk"><input id="c6-pk" className="fld flex-[1_1_220px] min-w-0" maxLength={150} value={pk} onChange={(e) => setPk(e.target.value)} /></Row>
      <span className="text-[11.5px] text-muted">Cần ít nhất 1 ảnh tình trạng của món (mục ảnh phía trên) trước khi đóng gói gửi đi.</span></>}
    {ship && <><Row l={to === 'di' ? 'Cách gửi' : 'Cách nhận về'}><Radios label="Cách gửi" at="data-c6how" value={how} opts={[['xe', 'Nhà xe'], ['bd', 'Bưu điện'], ['tay', to === 'di' ? 'Tự mang tới' : 'Tự đi lấy']]} onPick={setHow} /></Row>
      {how !== 'tay' && <><Row l="Nhà xe / bưu cục" id="c6-nx"><input id="c6-nx" autoFocus className="fld flex-[1_1_200px] min-w-0" maxLength={80} value={nx} onChange={(e) => setNx(e.target.value)} /></Row>
        <Row l="SĐT nhà xe" id="c6-nxp"><input id="c6-nxp" className="fld flex-[1_1_160px] min-w-0" inputMode="tel" maxLength={20} value={nxp} onChange={(e) => setNxp(e.target.value)} /></Row>
        <Row l="Mã vận đơn" id="c6-mvd"><input id="c6-mvd" className="fld flex-[1_1_160px] min-w-0" maxLength={40} value={mvd} onChange={(e) => setMvd(e.target.value)} /></Row>
        <Row l={to === 'di' ? 'Tiền xe đi' : 'Tiền xe về'} id="c6-xa"><NumInput id="c6-xa" money className="fld !w-32 text-right num" value={xa} onCommit={setXa} live={setXa} /><span className="text-[12px] text-muted">đ</span></Row>
        <Row l="Ai chịu tiền xe"><Radios label="Ai chịu tiền xe" at="data-xby" value={xby} opts={Object.entries(XE_BY) as [keyof typeof XE_BY, string][]} onPick={setXby} /></Row>
        {(xa ?? 0) > 0 && <span className="text-[11.5px]" data-testid="c6-xenote">{xby === 'kh' ? `Cộng ${fmt(xa ?? 0)}đ vào số thu khi trả máy.` : xby === 'ch' ? `Lưu → phiếu chi Sổ quỹ ${fmt(xa ?? 0)}đ.` : 'NCC / hãng chịu: không thu, không chi.'}</span>}</>}</>}
    {to === 'ncc' && <><Row l="Ngày NCC nhận" id="c6-nnd"><input id="c6-nnd" type="date" autoFocus className="fld !w-40" max={today()} value={nnd} onChange={(e) => setNnd(e.target.value)} /></Row>
      <Row l="Số phiếu bên NCC" id="c6-pn"><input id="c6-pn" className="fld flex-[1_1_160px] min-w-0" maxLength={40} placeholder="không bắt buộc" value={pn} onChange={(e) => setPn(e.target.value)} /></Row></>}
    {peers.length > 0 && to !== 'ncc' && <fieldset className="border border-line rounded-lg p-1.5 flex flex-col gap-0.5 text-[12.5px] min-w-0" data-testid="c6-lo"><legend className="px-1">Gửi theo lô (cùng nơi gửi, cùng bước) · không bắt buộc</legend>
      {peers.map((p) => { const k = code(p.no, p.it.i); return <label key={k} className="flex items-start gap-1.5 cursor-pointer"><input type="checkbox" data-lo={k} className="mt-0.5" checked={lo.includes(k)} onChange={(e) => setLo(e.target.checked ? [...lo, k] : lo.filter((x) => x !== k))} /><span className="[overflow-wrap:anywhere]">{k} · {itName(p.it)}</span></label>; })}
      {lo.length > 0 && <span className="text-[11.5px] text-muted">Lô {lo.length + 1} món · cập nhật một lần cho cả lô{ship ? ', tiền xe ghi ở món này' : ''}.</span>}</fieldset>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="c6-ok" onClick={() => void save()}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ · Esc</button></div>
  </Box>;
}
