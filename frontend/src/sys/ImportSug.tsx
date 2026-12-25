/* Bước 6 · Phần A (DUYỆT WIREFRAME Hệ thống · Nhập/xuất dữ liệu 2026-10-11, he-thong-nhap-xuat.html · _tests/t50.js):
   IMP-14 khung "Nhóm mới sẽ tạo" (sửa tên / bỏ) · I2 tab "Gợi ý sắp xếp": thẻ trong file → sẽ thành, Đồng ý (Enter) · Sửa (E) · Bỏ qua (Del).
   Máy chủ tính gợi ý + áp khi kiểm tra lại / ghi; ở đây chỉ giữ quyết định. Chưa quyết = giữ như file. */
import { K } from '../ui/Modal';
import { useEffect, useRef, useState } from 'react';

export interface Sug { id: number; t: number; rows: number[]; names: string[]; prices: string[]; val: string; ref?: string; note?: string; none?: boolean; grid?: { cells: Record<string, string>; day: boolean } }
export type Dec = Record<string, { st: 'ok' | 'skip'; val?: string }>;
export const ST7 = ['Gộp thành hàng nhiều loại', 'Dòng hàng (so giá nhiều hãng)', 'Thương hiệu lấy từ tên', 'Nhóm theo hàng tên giống', 'Đơn vị phụ lấy từ tên', 'Chuẩn cách viết', 'Nghi trùng trong file'];
export const UNCAT = 'Chưa phân nhóm';

/* IMP-14: cây nhóm mới; nhóm đã có (tiền tố) ghi xám.
   HH-9C5 ("đồng ý HH-9" 2026-11-14, wireframe hh-9.html): mỗi nhóm mới chọn Tạo mới (sửa tên) · Đưa vào nhóm có sẵn · Bỏ.
   Máy chọn sẵn "Đưa vào" khi trùng tên nhóm có sẵn ở chỗ khác (ImportFlow); đổi tên trùng nhóm có sẵn cùng cấp → báo ngay, không gửi (máy chủ cũng chặn). */
export type CatRef = { id: string; path: string; name: string; lv: number };
export type NcSet = { drop?: boolean; into?: string | null };
const nn = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
export function NewCats({ cats, ren, drop, into, tree, onRen, onSet }: { cats: { path: string; n: number }[]; ren: Record<string, string>; drop: string[]; into: Record<string, string>; tree: CatRef[];
  onRen: (p: string, v: string) => void; onSet: (p: string, x: NcSet) => void }) {
  const isNew = new Set(cats.map((c) => c.path)), all = new Set<string>(), [errs, setErrs] = useState<Record<string, string>>({});
  for (const p of [...cats.map((c) => c.path), ...drop, ...Object.keys(into)]) p.split(' > ').forEach((_, i, a) => all.add(a.slice(0, i + 1).join(' > ')));
  const sib = (k: string, name: string) => { const p = k.split(' > '), lv = p.length - 1, par = p.slice(0, lv).join(' > ');
    return tree.find((t) => t.lv === lv && t.path.split(' > ').slice(0, lv).join(' > ') === par && nn(t.name) === nn(name)); };
  const like = (k: string) => { const nm = k.split(' > ').pop()!; return tree.find((t) => t.path !== k && nn(t.name) === nn(nm)); };
  return (
    <details open className="border-2 border-text rounded-lg p-2" data-testid="newcat">
      <summary className="font-semibold cursor-pointer min-h-8">Nhóm mới trong file ({cats.length}) · chọn Tạo mới / Đưa vào nhóm có sẵn / Bỏ · tạo khi ghi lô, hoàn tác lô thì xoá nếu chưa có hàng khác</summary>
      {[...all].sort().map((k, idx) => {
        const p = k.split(' > '), lv = p.length - 1, dr = drop.includes(k), co = into[k], n = cats.find((c) => c.path === k)?.n, mine = isNew.has(k) || dr || !!co;
        const mode = dr ? 'bo' : co ? 'co' : 'tao', lk = like(k);
        return <div key={k} className="flex items-center gap-1.5 flex-wrap min-h-9 py-0.5 border-b border-line last:border-b-0 min-w-0" style={{ paddingLeft: Math.min(lv, 2) * 18 }} data-path={k}>
          {lv > 0 && <span aria-hidden>└</span>}
          {mine ? <>
            <b className="min-w-0 break-words">{p[lv]}</b>{!!n && <span className="text-[12px] text-muted">{n} hàng</span>}
            <span className="inline-flex flex-wrap gap-1" role="radiogroup" aria-label={'Nhóm mới ' + k}>
              {([['tao', 'Tạo mới'], ['co', 'Đưa vào nhóm có sẵn'], ['bo', 'Bỏ']] as const).map(([m, t]) =>
                <label key={m} className={`chip cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-offset-2 ${mode === m ? 'sel-on' : ''}`}><input type="radio" className="sr-only" name={'nc' + idx} value={m} checked={mode === m}
                  onChange={() => { setErrs({ ...errs, [k]: '' }); onSet(k, m === 'bo' ? { drop: true, into: null } : m === 'co' ? { drop: false, into: co || lk?.id || tree.find((x) => !tree.some((y) => y.path.startsWith(x.path + ' > ')))?.id || null } : { drop: false, into: null }); }} />{t}</label>)}</span>
            {mode === 'tao' && <><input className="fld !w-48 !h-8 max-w-full" data-nn={idx} aria-label={'Tên nhóm mới ' + k} defaultValue={ren[k] ?? p[lv]} key={ren[k] ?? p[lv]}
              onBlur={(e) => { const v = e.target.value.trim(); if (v === (ren[k] ?? p[lv])) return; const d = v !== p[lv] && sib(k, v); if (d) { setErrs({ ...errs, [k]: `"${v}" đã có ở cùng cấp (${d.path}): chọn Đưa vào nhóm có sẵn` }); setTimeout(() => e.target.focus()); return; } setErrs({ ...errs, [k]: '' }); onRen(k, v); }}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              {lk && <span className="text-[12px] text-muted">có nhóm cùng tên: {lk.path}</span>}</>}
            {mode === 'co' && <select className="fld !h-8 !w-auto max-w-full" data-to={idx} aria-label={'Đưa ' + k + ' vào nhóm'} value={co} onChange={(e) => onSet(k, { into: e.target.value })}>
              {tree.map((t) => <option key={t.id} value={t.id}>{t.path.replace(/ > /g, ' › ')}</option>)}</select>}
            {mode === 'bo' && <span className="text-[12px] text-muted">hàng của nhóm này báo lỗi dòng (sửa nhóm trong file)</span>}
            {errs[k] && <span className="basis-full text-[12px] text-danger font-semibold" role="alert" data-testid="nc-err">{errs[k]}</span>}
          </> : <span className="text-muted">{p[lv]} · đã có</span>}
        </div>;
      })}
      <p className="text-[12px] text-muted m-0 mt-1">Tối đa 3 cấp. Hàng chỉ gắn nhóm cuối; nhóm đang có hàng không thêm nhóm con được (báo lỗi dòng).</p>
    </details>
  );
}

function After({ s, val }: { s: Sug; val: string }) {
  if (s.t === 0 && s.grid) {
    const ks = Object.keys(s.grid.cells), rs = [...new Set(ks.map((k) => k.split('|')[0]))], cs = [...new Set(ks.map((k) => k.split('|')[1]))];
    return <><b>{val}</b> <span className="text-[12px] text-muted">({s.note})</span>
      <table className="text-[12px] border-collapse mt-1"><thead><tr><th className="border border-line px-1.5">Ø</th>{cs.map((c) => <th key={c} className="border border-line px-1.5">{c || 'giá'}</th>)}</tr></thead>
        <tbody>{rs.map((r) => <tr key={r}><th className="border border-line px-1.5">{r}</th>{cs.map((c) => <td key={c} className="border border-line px-1.5 text-right num">{s.grid!.cells[r + '|' + c] || <span className="text-muted">—</span>}</td>)}</tr>)}</tbody></table></>;
  }
  if (s.t === 1) return <><b>{s.ref}</b> vào dòng hàng <b>{val}</b><br /><span className="text-[12px] text-muted">{s.note} · Bảng giá Alt+B so được</span></>;
  if (s.t === 2) return <>Thương hiệu <b>{val}</b> cho {s.rows.length} hàng</>;
  if (s.t === 3) return val === UNCAT ? <><b className="underline decoration-dotted">{UNCAT}</b> · gắn cờ <b>cần kiểm</b><br /><span className="text-[12px] text-muted">không có hàng tên giống; Sửa để chọn nhóm</span></>
    : <>Nhóm <b>{val}</b><br /><span className="text-[12px] text-muted">{s.none ? 'anh/chị chọn (máy không đoán được)' : `giống "${s.ref}" đang ở nhóm này`}</span></>;
  if (s.t === 4) { const [u1, u2] = val.split(';'); return <>ĐV gốc <b>{u1?.trim()}</b> · ĐV 2 <b>{u2?.trim()}</b><br /><span className="text-[12px] text-muted">giá, tồn trong file tính theo ĐV gốc</span></>; }
  if (s.t === 5) return <>{val.split(';').map((x) => <b key={x} className="block">{x.trim()}</b>)}<span className="text-[12px] text-muted">{s.note}</span></>;
  return <><b>{val}</b><br /><span className="text-[12px] text-muted">{s.note}</span></>;
}

export function SugTab({ sug, dec, setDec, edit, setEdit, paths }: { sug: Sug[]; dec: Dec; setDec: (d: Dec) => void; edit: number | null; setEdit: (n: number | null) => void; paths: string[] }) {
  const box = useRef<HTMLDivElement>(null), ev = useRef<HTMLInputElement & HTMLSelectElement>(null);
  const left = sug.filter((s) => !dec[s.id]).length, ok = sug.filter((s) => dec[s.id]?.st === 'ok').length;
  const focus = (id: number) => setTimeout(() => (box.current?.querySelector(`#sg-${id}`) as HTMLElement | null)?.focus());
  const set = (id: number, st: 'ok' | 'skip' | null, val?: string) => {
    const n = { ...dec };
    if (st) n[id] = { st, ...(val != null && val !== sug[id].val ? { val } : {}) }; else delete n[id];
    setDec(n); setEdit(null);
    const nx = sug.find((s) => s.id > id && !n[s.id]) ?? sug.find((s) => !n[s.id]);
    focus(st && nx ? nx.id : id);
  };
  useEffect(() => { if (edit != null) setTimeout(() => ev.current?.focus()); }, [edit]);
  const key = (e: React.KeyboardEvent, id: number) => {
    if ((e.target as HTMLElement).closest('input,select,button') || edit != null) return;
    if (e.key === 'Enter') { e.preventDefault(); set(id, 'ok'); }
    else if (e.key === 'Delete') { e.preventDefault(); set(id, 'skip'); }
    else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setEdit(id); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = sug[id + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) focus(n.id); }
  };
  return (
    <div ref={box} data-testid="sug-tab">
      <p className="text-[12.5px] my-1" data-testid="sug-head">Máy gợi ý theo luật + từ điển thuộc tính / thương hiệu + so độ giống, <b>chạy trong máy, không gửi dữ liệu ra ngoài</b>. Không tự áp: gợi ý <b>chưa quyết</b> khi ghi lô = <b>giữ như file</b>.<br />
        Đã đồng ý <b>{ok}</b> · bỏ qua <b>{sug.length - ok - left}</b> · chưa quyết <b>{left}</b>{' '}
        <button className="btn sm" id="sg-all" disabled={!left} onClick={() => setDec({ ...dec, ...Object.fromEntries(sug.filter((s) => !dec[s.id]).map((s) => [s.id, { st: 'ok' as const }])) })}>Đồng ý tất cả còn lại</button>{' '}
        <span className="text-muted">Phím: Enter đồng ý · E sửa · Del bỏ qua · ↑↓ chuyển thẻ</span></p>
      {ST7.map((t, ti) => {
        const ss = sug.filter((s) => s.t === ti);
        if (!ss.length) return null;
        return <section key={ti} data-testid="sug-g">
          <div className="flex items-center gap-2 flex-wrap mt-2.5 mb-1"><h4 className="m-0 text-[13.5px]">{ti + 1}. {t} ({ss.length})</h4>
            {ss.some((s) => !dec[s.id]) && <button className="btn sm" onClick={() => setDec({ ...dec, ...Object.fromEntries(ss.filter((s) => !dec[s.id]).map((s) => [s.id, { st: 'ok' as const }])) })}>Đồng ý cả nhóm</button>}</div>
          {ss.map((s) => {
            const d = dec[s.id], val = d?.val ?? s.val, ed = edit === s.id;
            return <div key={s.id} id={'sg-' + s.id} tabIndex={0} data-testid="sug" data-st={d?.st ?? ''} onKeyDown={(e) => key(e, s.id)}
              aria-label={`Gợi ý ${s.id + 1}: ${t}, ${d?.st === 'ok' ? 'đã đồng ý' : d ? 'bỏ qua' : 'chưa quyết'}`}
              className={`rounded-lg p-2 my-1.5 bg-surface border-2 focus:outline-3 focus:outline-focus focus:outline-offset-2 ${d?.st === 'ok' ? 'border-text bg-surface-2' : d ? 'border-dashed border-line text-muted' : 'border-line'}`}>
              <div className="flex items-center gap-2 flex-wrap"><b>{t}</b><span className="text-[12px] text-muted">{s.t === 0 || s.t === 6 ? `${s.rows.length} dòng → 1 hàng` : `${s.rows.length} hàng`}</span><span className="flex-1" />
                <span className={`chip ${d?.st === 'ok' ? '' : 'border-dashed'}`}>{d?.st === 'ok' ? 'Đã đồng ý' + (d.val ? ' (đã sửa)' : '') : d ? 'Bỏ qua · giữ như file' : 'chưa quyết'}</span></div>
              <div className="grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)] gap-2 my-1.5 items-start">
                <div><span className="text-[11.5px] text-muted">Trong file</span><ul className="m-0 pl-4 text-[12.5px]">{s.rows.map((r, i) => <li key={r}>dòng {r}: {s.names[i]}{s.prices[i] && ' · ' + s.prices[i]}</li>)}</ul></div>
                <div className="text-[18px] pt-3 max-sm:rotate-90 max-sm:p-0 max-sm:justify-self-start" aria-hidden>→</div>
                <div className="text-[12.5px]"><span className="text-[11.5px] text-muted block">Sẽ thành</span><After s={s} val={val} /></div>
              </div>
              {ed ? <div className="flex items-center gap-1.5 flex-wrap"><label className="lbl" htmlFor="sge">Sửa</label>
                {s.t === 3 ? <select ref={ev} className="fld !w-auto max-w-[340px]" id="sge" defaultValue={val}>{[...new Set([...paths, UNCAT])].map((p) => <option key={p}>{p}</option>)}</select>
                  : <input ref={ev} className="fld max-w-[380px]" id="sge" defaultValue={val} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); set(s.id, 'ok', e.currentTarget.value.trim() || s.val); } if (e.key === 'Escape') { e.stopPropagation(); setEdit(null); focus(s.id); } }} />}
                <button className="btn pri sm" onClick={() => set(s.id, 'ok', ev.current?.value.trim() || s.val)}>Lưu sửa</button><button className="btn sm" onClick={() => { setEdit(null); focus(s.id); }}>Huỷ</button></div>
                : <div className="flex gap-1.5 flex-wrap">{d ? <button className="btn sm" onClick={() => set(s.id, null)}>Hoàn lại</button> : <>
                  <button className="btn pri sm" id={'sgo-' + s.id} onClick={() => set(s.id, 'ok')}>Đồng ý<K>Enter</K></button>
                  <button className="btn sm" onClick={() => setEdit(s.id)}>Sửa · E</button>
                  <button className="btn sm" onClick={() => set(s.id, 'skip')}>Bỏ qua · Del</button></>}</div>}
            </div>;
          })}
        </section>;
      })}
    </div>
  );
}
