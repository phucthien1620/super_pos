/* Hồ sơ v4 · T-3 Khung & giá theo dải (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v4, hang-hoa-ho-so-v4.html rKhung): chỉ hiện với hàng có thuộc tính kiểu Số.
   Mỗi dòng một dải của một nhánh · Chia mỗi 10 · Chép sang bản khác ±% · Dán bảng giá NCC (Alt+P) · Chép khung từ hàng khác ±% · Xem trước & áp (Alt+G).
   Dải chồng / bỏ trống: báo đỏ, khoá nút áp. Giá ● riêng không bị đè trừ khi tick. Máy chủ tính lại khi lưu (backend/catalog/khung.py).
   Xếp nhánh (DUYỆT WIREFRAME Hàng hoá · Khung xếp nhánh, "đồng ý KX-1…KX-4"): xếp khi rời dòng / thêm / dán / chép, không xếp lúc đang gõ · vạch đầu nhánh · + dải cuối nhánh. */
import { useRef, useState } from 'react';
import { products } from '../data/mock';
import { cmOf, defOf, money, nat, uniq, vkeys } from '../lib/items';
import { bLab, kApply, kErr, khOf, kOffAll, kParse, kPct, kPlan, kRowOff, kSort, kSplit, soIdx } from '../lib/khung';
import { usePos } from '../pos/usePos';
import { fmt } from '../lib/pricing';
import type { KRow, Product } from '../lib/types';
import { vparts } from '../lib/variant';
import { HelpBtn } from '../ui/Help';
import { Modal, K } from '../ui/Modal';

/* nhánh khai được dải: không thuộc tính trước = ''; một thuộc tính trước = mọi giá trị của nó; nhiều hơn = nhánh đã có loại / dòng dải (khai ở Khai loại) */
export function kBranches(E: Product) {
  const i = soIdx(E), A = E.variants!.attrs;
  if (i <= 0) return [''];
  if (i === 1) return [...A[0].values];
  return uniq([...vkeys(E).map((k) => vparts(k).slice(0, i).join('|')), ...(A[i].kh?.rows ?? []).map((r) => r.b)]);
}

export function Khung({ E, up, toast }: { E: Product; up: () => void; toast: (t: string) => void }) {
  const i = soIdx(E), [dlg, setDlg] = useState<'cp' | 'paste' | 'from' | 'apply' | null>(null), mgr = usePos().canCost, cur = useRef(-1);
  if (i < 0) return null;
  const so = E.variants!.attrs[i], kh = so.kh ?? { rnd: 500, rows: [] }, rows = kh.rows, er = kErr(rows), brs = kBranches(E);
  const sv = () => { so.kh = kh; up(); }; /* chỉ ghi khung vào hồ sơ khi sửa (mở xem không tính là thay đổi) */
  const set = (n: number, f: Partial<KRow>) => { Object.assign(rows[n], f); sv(); };
  const nIn = (n: number, f: 'f' | 't', lb: string) => <input className="fld !h-7 !w-16 text-right" id={`kh-${f}-${n}`} inputMode="numeric" aria-label={`${lb} dòng ${n + 1}`}
    value={rows[n][f] || ''} onChange={(e) => set(n, { [f]: +e.target.value.replace(/\D/g, '') || 0 })} />;
  const rowOf = (id = '') => { const m = /^kh-[a-z]+-(\d+)$/.exec(id); return m ? +m[1] : -1; };
  const focus = (id: string) => setTimeout(() => (document.getElementById(id) as HTMLInputElement | null)?.focus());
  /* rời dòng: xếp lại; con trỏ theo ô vừa sang (ô cùng loại ở vị trí mới của dòng đó) */
  const reorder = (id?: string) => {
    const mp = kSort(E); if (!mp) return; sv(); toast('↕ Đã xếp lại dải theo nhánh');
    const n = rowOf(id); if (id && n >= 0) { cur.current = mp[n]; focus(id.replace(/\d+$/, String(mp[n]))); }
  };
  const addAt = (r: KRow, f: 'f' | 't') => { kSort(E); sv(); cur.current = rows.indexOf(r); focus(`kh-${f}-${rows.indexOf(r)}`); };
  const off = rows.length && !er.length ? kOffAll(E) : 0; /* O-2: loại khác giá / vốn theo khung, chưa áp */
  return <section className="border border-line rounded-lg p-2 mb-2" data-help="khung" data-testid="khung">
    {off > 0 && <div className="alert warn !flex flex-wrap items-center gap-1.5 mb-1.5 text-[12.5px]" data-testid="kh-off">● Khung đã sửa · <b>{off} loại</b> khác giá / vốn theo khung, chưa áp{kh.pend ? ' (đã lưu khung, chưa áp)' : ''}.
      <button className="btn pri sm" onClick={() => setDlg('apply')}>Xem trước &amp; áp<K>Alt+G</K></button></div>}
    <h3 className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-bold mb-1">Khung &amp; giá theo dải <HelpBtn id="khung" /><span className="flex-1" />
      <label className="text-[12px] font-normal inline-flex items-center gap-1">làm tròn lên <select className="fld !h-7 !w-auto" id="kh-rnd" value={kh.rnd} onChange={(e) => { kh.rnd = +e.target.value; sv(); }}>
        {[500, 1000].map((r) => <option key={r} value={r}>{fmt(r)}đ</option>)}</select></label></h3>
    <p className="text-[11.5px] text-muted my-0.5">Giá sợi = cả dải một giá · Theo số = số {so.label.toLowerCase()} × đơn giá rồi làm tròn · mỗi số là một loại{mgr ? ` · Vốn tính cùng cách (trống = không đổi vốn; ${cmOf(E) === 'cd' ? 'vốn cố định: áp vào từng loại' : 'vốn bình quân: chỉ điền loại chưa có vốn'})` : ''}</p>
    {rows.length > 0 && <div className="w-0 min-w-full overflow-auto max-h-[60vh]"><table className="stk w-full text-[12.5px] [&_td]:px-1 [&_th]:px-1 [&_td]:py-0.5" data-testid="kh-t"><thead><tr className="text-left text-[11.5px] text-muted">
      {i > 0 && <th className="font-medium pr-1">Nhánh</th>}<th className="font-medium text-right">Từ số</th><th className="font-medium text-right">Đến số</th><th className="font-medium">Cách tính</th><th className="font-medium text-right">Số tiền</th>{mgr && <th className="font-medium text-right" title="Chỉ Chủ / Người nhà thấy">Vốn</th>}<th className="font-medium min-w-[104px]">Đã áp?</th><th /></tr></thead>
      <tbody onFocus={(e) => { const n = rowOf((e.target as HTMLElement).id), was = cur.current; cur.current = n; if (was >= 0 && n !== was) reorder((e.target as HTMLElement).id); }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { cur.current = -1; reorder(); } }}>{rows.map((r, n) => { const g = !n || rows[n - 1].b !== r.b, end = n === rows.length - 1 || rows[n + 1].b !== r.b;
        return <tr key={n} data-testid="kh-row" data-kg={i > 0 && g ? r.b : undefined} className={i > 0 && g && n ? 'border-t-[3px] border-fg' : 'border-t border-line'}>
        {i > 0 && <td className="py-0.5 pr-1"><select className={'fld !h-7 !w-auto ' + (g ? 'font-bold' : 'opacity-50')} id={'kh-b-' + n} aria-label={`Nhánh dòng ${n + 1}`} value={r.b} onChange={(e) => set(n, { b: e.target.value })}>
          {uniq([r.b, ...brs]).map((b) => <option key={b} value={b}>{bLab(b)}</option>)}</select></td>}
        <td className="text-right">{nIn(n, 'f', 'Từ số')}</td><td className="text-right">{nIn(n, 't', 'Đến số')}</td>
        <td><select className="fld !h-7 !w-auto" id={'kh-h-' + n} aria-label={`Cách tính dòng ${n + 1}`} value={r.how} onChange={(e) => set(n, { how: e.target.value as KRow['how'] })}>
          <option value="soi">Giá sợi</option><option value="so">Theo số × đơn giá</option></select></td>
        <td className="text-right whitespace-nowrap"><input className="fld !h-7 !w-24 text-right" id={'kh-a-' + n} inputMode="numeric" aria-label={`Số tiền dòng ${n + 1}`} value={r.amt ? fmt(r.amt) : ''}
          onChange={(e) => set(n, { amt: money(e.target.value) })} /><span className="text-[11px] text-muted inline-block w-6 text-left pl-0.5">{r.how === 'so' ? '/số' : ''}</span></td>
        {mgr && <td className="text-right whitespace-nowrap"><input className="fld !h-7 !w-24 text-right" id={'kh-c-' + n} inputMode="numeric" aria-label={`Vốn dòng ${n + 1}`} placeholder="—" value={r.cv ? fmt(r.cv) : ''}
          onChange={(e) => set(n, { cv: money(e.target.value) || undefined })} /><span className="text-[11px] text-muted inline-block w-6 text-left pl-0.5">{r.how === 'so' ? '/số' : ''}</span></td>}
        <td className="whitespace-nowrap text-[11.5px] min-w-[104px]" data-testid="kh-st">{(() => { const m = !er.length && r.f > 0 && r.t >= r.f ? kRowOff(E, r) : 0; return m ? <b className="tag warn" title={`${m} loại trong dải này khác giá / vốn theo khung, chưa áp`}>● {m} chưa áp</b> : <span>✔ đã áp</span>; })()}</td>
        <td className="whitespace-nowrap"><button className="btn sm" id={'kh-split-' + n} title="Chia dải mỗi 10 số" onClick={() => { if (r.t - r.f < 10) { toast('Dải ngắn hơn 10 số'); return; } const o = kSplit(r); rows.splice(n, 1, ...o); sv(); toast(`Đã tách ${o.length} dòng ${r.f}–${r.t} · gõ giá từng dòng`); }}>Chia mỗi 10</button>
          <button className="btn sm ghost" id={'kh-x-' + n} aria-label={`Xoá dòng ${n + 1}`} onClick={() => { rows.splice(n, 1); sv(); }}>✕</button>
          {i > 0 && end && <button className="btn add sm" id={'kh-ad-' + n} data-testid="kh-ad" title={`Thêm dải ngay dưới nhánh ${bLab(r.b)}, từ số ${r.t + 1}`} onClick={() => { const x: KRow = { b: r.b, f: r.t + 1, t: r.t + 10, how: r.how, amt: 0 }; rows.splice(n + 1, 0, x); addAt(x, 't'); toast(`Thêm dải ${bLab(r.b)} từ số ${x.f} · sửa Đến số, gõ giá`); }}>+ dải</button>}</td></tr>; })}</tbody></table></div>}
    {rows.length > 0 && (er.length ? <div className="alert warn my-1 text-[12px]" data-testid="kh-err">⚠ {er.join(' · ')}</div> : <div className="text-[11.5px] text-muted my-1" data-testid="kh-ok">✓ Các dải không chồng, không bỏ trống.</div>)}
    <div className="flex flex-wrap items-center gap-1 mt-1">
      <button className="btn add sm" id="kh-add" onClick={() => { const b = brs[0] ?? '', l = rows.filter((x) => x.b === b).sort((x, y) => y.t - x.t)[0]; const x: KRow = { b, f: l ? l.t + 1 : 0, t: 0, how: 'soi', amt: 0 }; rows.push(x); addAt(x, l ? 't' : 'f'); }}>+ Dòng dải</button>
      {i > 0 && rows.length > 0 && <button className="btn sm" id="kh-cp" onClick={() => setDlg('cp')}>Chép sang bản khác</button>}
      <button className="btn sm" id="kh-paste" data-k="p" onClick={() => setDlg('paste')}>Dán bảng giá NCC</button>
      <button className="btn sm" id="kh-from" onClick={() => setDlg('from')}>Chép khung từ hàng khác ±%</button>
      <span className="flex-1" />
      <button className="btn pri sm" id="kh-pv" data-k="g" disabled={!rows.length || er.length > 0} title={er.length ? 'Sửa dải lỗi trước' : undefined} onClick={() => setDlg('apply')}>Xem trước &amp; áp giá</button></div>
    {dlg === 'cp' && <CopyB E={E} brs={brs} onClose={() => setDlg(null)} done={(m) => { setDlg(null); kSort(E); up(); toast(m); }} />}
    {dlg === 'paste' && <PasteB E={E} brs={brs} onClose={() => setDlg(null)} done={(m) => { setDlg(null); kSort(E); up(); toast(m); }} />}
    {dlg === 'from' && <FromP E={E} onClose={() => setDlg(null)} done={(m) => { setDlg(null); kSort(E); up(); toast(m); }} />}
    {dlg === 'apply' && <ApplyB E={E} onClose={() => setDlg(null)} done={(m) => { setDlg(null); up(); toast(m); }} />}
  </section>;
}

type DP = { E: Product; onClose: () => void; done: (m: string) => void };
const foot = (id: string, t: string, go: () => void, off = false) => <><span className="flex-1" /><button className="btn pri" id={id} disabled={off} onClick={go}>{t}<K>Ctrl+Enter</K></button></>;
const pctIn = (v: string, set: (s: string) => void, id: string) => <label className="lbl">Số tiền ±% <input className="fld" id={id} inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} /></label>;

function CopyB({ E, brs, onClose, done }: DP & { brs: string[] }) {
  const rows = khOf(E)!.rows, src = uniq(rows.map((r) => r.b)), [f, setF] = useState(src[0]), [t, setT] = useState(brs.find((b) => b !== src[0]) ?? ''), [p, setP] = useState('0');
  const go = () => {
    if (f === t) { done('Chọn nhánh khác'); return; }
    const add = rows.filter((r) => r.b === f).map((r) => ({ ...r, b: t, amt: kPct(r.amt, +p.replace(',', '.') || 0) }));
    const keep = rows.filter((r) => r.b !== t); rows.splice(0, rows.length, ...keep, ...add);
    done(`Đã chép ${add.length} dải ${bLab(f)} → ${bLab(t)}${+p ? ` (${+p > 0 ? '+' : ''}${p}%)` : ''} · sửa số tiền từng dòng nếu cần`);
  };
  return <Modal ce fit size="sm" title="Chép dải sang bản khác" onClose={onClose} footer={foot('cb-ok', 'CHÉP', go)}>
    <label className="lbl">Từ nhánh <select className="fld" id="cb-f" value={f} onChange={(e) => setF(e.target.value)}>{src.map((b) => <option key={b} value={b}>{bLab(b)}</option>)}</select></label>
    <label className="lbl">Sang nhánh <select className="fld" id="cb-t" value={t} onChange={(e) => setT(e.target.value)}>{brs.map((b) => <option key={b} value={b}>{bLab(b)}</option>)}</select></label>
    {pctIn(p, setP, 'cb-p')}<p className="text-[11.5px] text-muted">Dải của nhánh đích bị thay bằng dải chép sang.</p>
  </Modal>;
}

function PasteB({ E, brs, onClose, done }: DP & { brs: string[] }) {
  const [t, setT] = useState(''), r = kParse(E, t, brs), i = soIdx(E), A = E.variants!.attrs;
  const go = () => {
    if (!r.ok.length) return; const rows = khOf(E)!.rows, bs = new Set(r.ok.map((x) => x.b));
    rows.splice(0, rows.length, ...rows.filter((x) => !bs.has(x.b)), ...r.ok);
    done(`Đã thay dải ${[...bs].map(bLab).join(', ') || 'của hàng'}${r.bad.length ? ` · bỏ ${r.bad.length} dòng lỗi` : ''} · bấm Xem trước & áp giá`);
  };
  const ex = i ? `${A.slice(0, i).map((a) => a.values[0] ?? a.label).join(' ')} 20-29 40000` : '20-29 40000';
  return <Modal ce fit size="md" title="Dán bảng giá NCC" onClose={onClose} footer={foot('ps-ok', 'THAY DẢI CÁC NHÁNH ĐÃ DÁN', go, !r.ok.length)}>
    <p className="text-[12px] text-muted mt-0">Mỗi dòng một dải: <code>{ex}</code> = giá sợi · thêm <code>/số</code> sau số tiền = theo số. Dán từ Zalo / email / Excel.</p>
    <textarea className="fld" id="ps-t" rows={6} autoFocus value={t} onChange={(e) => setT(e.target.value)} />
    <div className="text-[12px] border border-line rounded p-1.5 mt-1" data-testid="ps-pv"><b>{r.ok.length} dòng hiểu được</b>{r.ok.length > 0 && ': ' + r.ok.map((x) => `${bLab(x.b)} ${x.f}–${x.t} ${fmt(x.amt)}${x.how === 'so' ? '/số' : ''}`).join(' · ')}
      {r.bad.map((b) => <div key={b} className="text-danger">⚠ {b}</div>)}</div>
  </Modal>;
}

function FromP({ E, onClose, done }: DP) {
  const n = E.variants!.attrs.length, src = products.filter((p) => p.id !== E.id && soIdx(p) === n - 1 && p.variants!.attrs.length === n && khOf(p)!.rows.length);
  const [id, setId] = useState(src[0]?.id ?? ''), [p, setP] = useState('10');
  const go = () => {
    const s = src.find((x) => x.id === id); if (!s) return; const pc = +p.replace(',', '.') || 0, kh = khOf(E)!, A = E.variants!.attrs, i = soIdx(E);
    kh.rows.splice(0, kh.rows.length, ...khOf(s)!.rows.map((r) => ({ ...r, amt: kPct(r.amt, pc) }))); kh.rnd = khOf(s)!.rnd;
    for (const r of kh.rows) r.b.split('|').slice(0, i).forEach((v, j) => { if (!v) return; const d = defOf(A[j]); if (!d.values.includes(v)) d.values = nat([...d.values, v]); if (!A[j].values.includes(v)) A[j].values = nat([...A[j].values, v]); });
    done(`Đã chép khung ${s.name} (${pc >= 0 ? '+' : ''}${pc}%) · bấm Xem trước & áp giá`);
  };
  return <Modal ce fit size="sm" title="Chép khung từ hàng khác" onClose={onClose} footer={foot('fr-ok', 'CHÉP KHUNG', go, !src.length)}>
    {src.length ? <><label className="lbl">Hàng nguồn <select className="fld" id="fr-p" value={id} onChange={(e) => setId(e.target.value)}>{src.map((x) => <option key={x.id} value={x.id}>{x.name} ({khOf(x)!.rows.length} dải)</option>)}</select></label>
      {pctIn(p, setP, 'fr-pc')}<p className="text-[11.5px] text-muted">Chép cả nhánh, dải, cách tính; số tiền × (1 ± %) rồi làm tròn 100đ. Khung đang có bị thay.</p></>
      : <p className="text-[12.5px]" data-testid="fr-none">Chưa có hàng nào cùng số thuộc tính có Khung &amp; giá.</p>}
  </Modal>;
}

function ApplyB({ E, onClose, done }: DP) {
  const P = kPlan(E), [own, setOwn] = useState(false);
  const go = () => { const r = kApply(E, own); done(`Đã áp: ${r.nw.length} loại mới · ${r.ch.length} đổi giá${r.cv.length ? ` · ${r.cv.length} loại vốn` : ''}${own && r.own.length ? ` · đè ${r.own.length} giá riêng` : ''}`); };
  return <Modal ce fit size="sm" title="Xem trước áp Khung & giá" onClose={onClose} footer={foot('ap-ok', 'ĐỒNG Ý ÁP', go)}>
    <p data-testid="kh-sum" className="mt-0">Sẽ tạo <b>{P.nw.length} loại mới</b> · đổi giá <b>{P.ch.length} loại</b> · giữ nguyên {P.same} loại · <b>{P.own.length}</b> loại có giá ● riêng (sửa tay ở bảng loại) không bị đè.{P.cv.length > 0 && <> · vốn: <b>{P.cv.length} loại</b> {cmOf(E) === 'cd' ? 'đổi vốn cố định' : 'chưa có vốn được điền'}</>}</p>
    {P.own.length > 0 && <label className="flex items-center gap-1.5"><input type="checkbox" id="ap-own" checked={own} onChange={(e) => setOwn(e.target.checked)} /> Áp cả giá riêng ({P.own.length} loại)</label>}
    <p className="text-[11.5px] text-muted">Bỏ một số khỏi khung thì loại đó không bị xoá. Lưu hồ sơ để ghi; máy chủ tính lại đúng như trên.</p>
  </Modal>;
}
