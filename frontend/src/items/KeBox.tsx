/* HH-6 (hang-hoa-6.html): Chuyển kệ (nhiều hàng) · Quản lý kệ (đổi tên, trùng kệ có sẵn = gộp; kệ hết hàng tự mất — không có nút Xoá) · Hàng tạm thành hàng bán.
   Ô kệ dùng danh sách kệ đã có (<datalist id="ke-list"> ở ItemsPage): chọn hoặc gõ kệ mới. */
import { useEffect, useState } from 'react';
import { products } from '../data/mock';
import { codeSugs } from '../lib/codes';
import { priceOk, prices, promote, shelfMove, shelfRename, shelves, type PLog } from '../lib/hh6';
import { agoTxt, daysAgo, dmyOf, leafItems, vnE } from '../lib/items';
import { fmt } from '../lib/pricing';
import type { Product } from '../lib/types';
import { groupAt, okAt } from '../lib/tgc';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { Modal, K } from '../ui/Modal';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function KeMove({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: (t: string) => void }) {
  const [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    const k = v.trim();
    if (!k) { setErr('Chọn hoặc gõ kệ đích'); return; }
    setBusy(true);
    try { await shelfMove(ids, k); onDone(`Chuyển ${ids.length} hàng sang ${k} · vào Cần in lại tem kệ`); } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  return <Modal ce fit sheet size="sm" title={`Chuyển kệ · ${ids.length} hàng`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="ke-go" disabled={busy} onClick={() => void go()}>CHUYỂN {ids.length} HÀNG<K>Enter</K></button></>}>
    <label className="lbl" htmlFor="ke-v">Kệ đích</label>
    <input className="fld" id="ke-v" list="ke-list" autoFocus autoComplete="off" maxLength={40} value={v} onChange={(e) => { setV(e.target.value); setErr(''); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); void go(); } }} />
    <p className="text-[11.5px] text-muted mt-1">Chọn kệ đã có hoặc gõ kệ mới. Kệ riêng của từng loại bỏ đi, cả hàng về một kệ. Tem kệ in tên kệ nên hàng vào Cần in lại tem.</p>
    <div className="text-[12.5px] font-bold text-danger min-h-5" role="alert" id="ke-err">{err}</div>
  </Modal>;
}

export function KeBox({ onClose, toast, onPick }: { onClose: () => void; toast: (t: string) => void; onPick: (k: string) => void }) {
  const [, tick] = useState(0), [cf, setCf] = useState<{ o: string; n: string; c: number } | null>(null), [err, setErr] = useState('');
  const ks = shelves(), has = new Map(ks);
  const doRen = async (o: string, n: string) => {
    try {
      const c = await shelfRename(o, n); setCf(null); setErr(''); tick((x) => x + 1);
      toast(`${has.has(n) ? `Gộp ${c} hàng của ${o} vào ${n}` : `Đổi tên ${o} → ${n} (${c} hàng)`} · vào Cần in lại tem kệ · ghi nhật ký`);
      setTimeout(() => (document.querySelector(`[data-qk="${CSS.escape(n)}"]`) as HTMLInputElement | null)?.focus(), 30);
    } catch (e) { setErr(msg(e)); }
  };
  const ask = (o: string, raw: string) => {
    const n = raw.trim();
    if (!n || n === o) return;
    if (n.length > 40) { setErr('Tên kệ tối đa 40 ký tự'); return; }
    if (has.has(n)) { setCf({ o, n, c: has.get(o) ?? 0 }); setTimeout(() => document.getElementById('qk-yes')?.focus(), 30); return; }
    void doRen(o, n);
  };
  return <Modal fit size="sm" title="Quản lý kệ" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
    <p className="text-[11.5px] text-muted mt-0">Sửa tên tại dòng, <kbd>Enter</kbd> lưu. Trùng tên kệ có sẵn thì gộp. Kệ hết hàng tự mất khỏi danh sách.</p>
    {!ks.length && <div className="py-6 text-center text-muted">Chưa có hàng nào ghi kệ</div>}
    <div data-testid="qk-l">{ks.map(([k, n], i) => <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center py-1 border-b border-line">
      <input className="fld" data-qk={k} defaultValue={k} autoFocus={!i} maxLength={40} aria-label={'Tên kệ ' + k}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ask(k, e.currentTarget.value); } }} />
      <button className="btn sm whitespace-nowrap" data-qn={k} title="Xem các hàng ở kệ này" onClick={() => onPick(k)}>{n} hàng</button></div>)}</div>
    {cf && <div className="mt-2 rounded-lg border-2 border-fg p-2" role="alertdialog" aria-labelledby="qk-q" data-testid="qk-cf">
      <b id="qk-q">Gộp {cf.c} hàng của {cf.o} vào {cf.n}?</b> <span className="text-[12.5px]">Hai kệ thành một.</span>
      <div className="flex gap-1.5 mt-1.5"><button className="btn sm" onClick={() => { setCf(null); (document.querySelector(`[data-qk="${CSS.escape(cf.o)}"]`) as HTMLInputElement | null)?.focus(); }}>Thôi</button>
        <button className="btn sm pri" id="qk-yes" onClick={() => void doRen(cf.o, cf.n)}>GỘP</button></div></div>}
    <div className="text-[12.5px] font-bold text-danger min-h-5" role="alert">{err}</div>
  </Modal>;
}

export function PromoteBox({ p, onClose, onDone }: { p: Product; onClose: () => void; onDone: (id: string, t: string) => void }) {
  const used = products.map((x) => x.code);
  const [name, setName] = useState(p.name), [code, setCode] = useState(() => codeSugs(p.name, p.brand, used)[0] ?? ''), [cat, setCat] = useState(p.cat === 'khac' ? '' : p.cat);
  const [price, setPrice] = useState(String(p.base || '')), [err, setErr] = useState<[string, string] | null>(null), [busy, setBusy] = useState(false);
  const go = async () => {
    const base = +price.replace(/\D/g, '') || 0, c = code.trim().toUpperCase();
    if (!name.trim()) { setErr(['tp-n', 'Nhập tên hàng']); return; }
    if (!c) { setErr(['tp-c', 'Nhập mã SP']); return; }
    if (used.includes(c) && c !== p.code) { setErr(['tp-c', `Mã SP ${c} đã có`]); return; }
    if (!cat) { setErr(['tp-cat', 'Chọn nhóm hàng']); return; }
    if (!base) { setErr(['tp-p', 'Nhập giá lẻ']); return; }
    setBusy(true);
    try {
      const old = p.code, s = await promote(p, { name: name.trim(), code: c, cat, base });
      onDone(p.id, `${old} → ${s.code}${s.no ? ' · mã số ' + s.no : ''}${s.barcode ? ' · mã vạch ' + s.barcode : ''} · lịch sử ${old} giữ nguyên, về hàng này`);
    } catch (e) { setErr(['', msg(e)]); setBusy(false); }
  };
  const ek = (k: string) => (err?.[0] === k ? err[1] : '');
  return <Modal ce fit size="sm" title={'Thành hàng bán · ' + p.code} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="tp-go" disabled={busy} onClick={() => void go()}>THÀNH HÀNG BÁN<K>Ctrl+Enter</K></button></>}>
    <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-x-3 gap-y-1 items-start">
      <label className="grid gap-0.5 col-span-2 max-sm:col-span-1"><b className="text-[12.5px]">Tên hàng</b><input className="fld" id="tp-n" value={name} onChange={(e) => setName(e.target.value)} /><span className="text-[12px] font-bold text-danger min-h-4">{ek('tp-n')}</span></label>
      <label className="grid gap-0.5"><b className="text-[12.5px]">Mã SP mới</b><input className="fld" id="tp-c" value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} /><span className="text-[12px] font-bold text-danger min-h-4">{ek('tp-c')}</span></label>
      <div className="grid gap-0.5"><b className="text-[12.5px]">Nhóm</b><Combo id="tp-cat" label="Nhóm hàng" type="cat" ph="chọn nhóm" items={leafItems} value={cat} onPick={setCat} /><span className="text-[12px] font-bold text-danger min-h-4">{ek('tp-cat')}</span></div>
      <label className="grid gap-0.5"><b className="text-[12.5px]">Giá lẻ (đ / {p.units[0].n})</b><input className="fld" id="tp-p" inputMode="numeric" autoFocus value={price ? fmt(+price.replace(/\D/g, '') || 0) : ''} onChange={(e) => setPrice(e.target.value)} /><span className="text-[12px] font-bold text-danger min-h-4">{ek('tp-p')}</span></label>
      <div className="grid gap-0.5"><b className="text-[12.5px]">Đơn vị</b><span className="h-9 flex items-center">{p.units[0].n}</span></div>
    </div>
    <p className="text-[11.5px] text-muted mt-1 mb-0" data-testid="tp-i">Máy cấp mã số, mã vạch chuẩn mới. {p.sold ? `${p.sold} hoá đơn cũ` : 'Hoá đơn / báo giá cũ'} giữ nguyên, tra cứu về hàng này.</p>
    {err?.[0] === '' && <div className="text-[12.5px] font-bold text-danger" role="alert">{err[1]}</div>}
  </Modal>;
}

/* danh sách kệ đã có cho ô Kệ (bảng, hồ sơ, Chuyển kệ) */
export const KeList = () => <datalist id="ke-list">{shelves().map(([k]) => <option key={k} value={k} />)}</datalist>;

/* hồ sơ hàng: mốc đổi giá bán + Lịch sử giá (Chủ / Người nhà) · POS-2 C6: hộp thông tin hàng ở POS dùng lại (pos: chữ gọn; vid: mốc của đúng loại;
   giá chưa đổi quá 6 tháng = nhãn "giá cũ", như lọc Giá lâu chưa đổi mặc định ở Hàng hoá) */
const DGW = 'Đã duyệt giá';
export function GdLine({ p, vid, pos, onOk }: { p: Product; vid?: string | null; pos?: boolean; onOk?: () => void }) {
  const [open, setOpen] = useState(false), [rows, setRows] = useState<PLog[] | null>(null), [err, setErr] = useState('');
  const [vAt, setVAt] = useState<string | undefined>(), [busy, setBusy] = useState(false), [vl, setVl] = useState(false);
  useEffect(() => { setVAt(undefined); if (vid) prices(p).then((ls) => setVAt(ls.find((r) => r.key === vid && !r.what?.startsWith('báo giá NCC') && r.what !== DGW)?.at), () => {}); }, [p, vid]);
  /* HHG-1 W1: ngày đổi giá (không tính Đã duyệt giá) + ngày duyệt riêng; "giá cũ" theo ngày mới hơn trong hai ngày */
  const multi = !!p.variants && !vid, at = vid ? vAt : multi ? p.pAt : groupAt(p, null) || p.pAt, ok = multi ? '' : okAt(p, vid ?? null);
  const eff = ok && (!at || ok > at) ? ok : at, old = (daysAgo(eff) ?? 0) > 6 * 30.4, mgr = usePos().role !== 'nv';
  const show = async () => { setOpen(true); setRows(null); setErr(''); try { setRows(await prices(p)); } catch (e) { setErr(msg(e)); } };
  const approve = async (key?: string) => { setBusy(true); setErr(''); try { await priceOk([{ pid: p.id, ...(key ? { key } : {}) }]); onOk?.(); } catch (e) { setErr(msg(e)); } setBusy(false); };
  const vn = (k: string) => (k && p.variants ? ' · ' + vnE(p, k) : '');
  const bid = pos ? 'if-gd-ls' : 'e-gd-ls';
  return <div className={`flex flex-wrap items-center gap-1.5 ${pos ? 'text-[11.5px] text-muted' : 'text-[12.5px] mb-1.5'}`} data-testid={pos ? 'if-gd' : 'e-gd'}>
    <span>{pos ? 'Giá đổi ' : multi ? 'Giá bán đổi / duyệt (loại cũ nhất): ' : 'Giá bán đổi lần cuối: '}<b className={pos ? 'text-fg' : ''}>{at ? dmyOf(at) : '—'}</b>{at && <span className="text-muted"> · {agoTxt(at)} trước</span>}
      {ok && <span data-testid="gd-ok"> · duyệt <b className={pos ? 'text-fg' : ''}>{dmyOf(ok)}</b></span>}</span>
    {old && <span className="tag warn" data-testid="gd-old" title="Giá bán chưa đổi / chưa duyệt quá 6 tháng: kiểm lại khi giá nhập đã tăng">giá cũ</span>}
    {!pos && mgr && onOk && <button className="btn sm max-md:min-h-11" id="e-gd-ok" disabled={busy} title="Giá vẫn đúng: ghi ngày duyệt, không đổi giá" onClick={() => void approve()}>{multi ? 'Duyệt cả hàng' : 'Đã duyệt giá'}</button>}
    {!pos && mgr && onOk && multi && <button className="btn sm ghost max-md:min-h-11" id="e-gd-vl" aria-expanded={vl} onClick={() => setVl(!vl)}>Từng loại {vl ? '▴' : '▾'}</button>}
    {err && !open && <span className="text-danger text-[12px]" role="alert">{err}</span>}
    {vl && multi && <div className="basis-full overflow-x-auto" data-testid="gd-vl"><table className="w-full text-[12px] border-collapse min-w-[300px]"><tbody>
      {Object.keys(p.variants!.price).map((k, i) => { const a = groupAt(p, k), o = okAt(p, k), e = o && (!a || o > a) ? o : a, ol = (daysAgo(e) ?? 1e9) > 6 * 30.4;
        return <tr key={k} className={`border-b border-line ${ol ? 'bg-warning/15' : ''}`} data-gdv={k}><td className="py-1 pr-2">{vnE(p, k)}</td><td className="num whitespace-nowrap">Giá {a ? dmyOf(a) : '—'}{o ? <> · duyệt <b>{dmyOf(o)}</b></> : ol ? <b> · chưa duyệt</b> : ''}</td>
          <td className="text-right">{o && o.slice(0, 10) === new Date().toISOString().slice(0, 10) ? <span className="tag">đã duyệt</span> : <button className="btn sm max-md:min-h-11" id={'e-gd-ok-' + i} disabled={busy} onClick={() => void approve(k)}>Đã duyệt giá</button>}</td></tr>; })}
    </tbody></table></div>}
    <button className={`btn sm ${pos ? '!h-7' : ''}`} id={bid} onClick={() => void show()}>Lịch sử giá</button>
    {open && <Modal fit size="md" title={'Lịch sử giá · ' + p.name} onClose={() => { setOpen(false); setTimeout(() => document.getElementById(bid)?.focus(), 30); }} footer={<button className="btn" onClick={() => setOpen(false)}>Đóng</button>}>
      {err ? <div className="text-danger font-bold" role="alert">{err}</div> : !rows ? <div className="text-muted">Đang tải…</div> : !rows.length ? <div className="text-muted py-4 text-center">Chưa ghi lần đổi giá nào (mốc chỉ ghi từ bản HH-6)</div>
        : <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="ls-t"><thead><tr className="text-left text-[11.5px] text-muted border-b border-line"><th className="py-1 font-medium">Ngày</th><th className="font-medium">Loại</th><th className="font-medium text-right">Giá lẻ cũ → mới</th><th className="font-medium pl-2">Ai</th><th className="font-medium">Nguồn</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line"><td className="py-1 whitespace-nowrap">{dmyOf(r.at)}</td><td className="text-muted">{vn(r.key).slice(3) || '—'}</td>
            <td className="text-right num whitespace-nowrap">{r.o == null ? 'mới' : fmt(r.o)} → {fmt(r.v)}{r.what && <span className="block text-[11px] text-muted">{r.what}</span>}</td><td className="pl-2">{r.by}</td><td>{r.src}</td></tr>)}</tbody></table></div>}
    </Modal>}
  </div>;
}
