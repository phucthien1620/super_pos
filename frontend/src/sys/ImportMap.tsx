/* NX-2 · bước Ghép cột (DUYỆT WIREFRAME NX-2 · docs/wireframes/nhap-xuat-2.html, "đồng ý NX-2C1…C5"): file khác mẫu → chọn trang tính, dòng tiêu đề,
   ghép từng cột của file vào cột của phần mềm. Máy chủ đoán sẵn (bảng từ đồng nghĩa) cho từng dòng tiêu đề + nhớ theo bộ tiêu đề; máy chủ kiểm lại khi Tiếp.
   ↑↓ chuyển cột · gõ chữ để chọn · Ctrl+Enter Tiếp. Điện thoại: mỗi cột một thẻ. */
import { useEffect, useRef } from 'react';

export interface MField { k: string; h: string; g: string; req: boolean }
export interface MSheet { name: string; rows: string[][]; n: number; hr: number; g: { cols: string[]; how: ('auto' | 'mem' | 'none')[]; at: string }[] }
export interface Need { sheets: MSheet[]; fields: MField[]; sheet: string }
export interface MapV { sheet: string; hr: number; cols: string[]; how: string[]; mem: boolean; at: string }

export const mapInit = (n: Need, sheet = n.sheet, hr?: number): MapV => {
  const s = n.sheets.find((x) => x.name === sheet) ?? n.sheets[0], h = hr ?? s.hr, g = s.g[h] ?? { cols: s.rows[h]?.map(() => '') ?? [], how: [], at: '' };
  return { sheet: s.name, hr: h, cols: [...g.cols], how: g.how.map((x) => x), mem: true, at: g.at };
};
/* vấn đề: [chữ, chỉ số cột cần sửa (-1 = cột đầu)] */
export function mapProblems(n: Need, v: MapV): [string, number][] {
  const out: [string, number][] = [], used: Record<string, number[]> = {};
  v.cols.forEach((k, i) => { if (k) (used[k] ||= []).push(i); });
  const heads = n.sheets.find((x) => x.name === v.sheet)?.rows[v.hr] ?? [];
  for (const [k, is] of Object.entries(used)) if (is.length > 1) out.push([`${n.fields.find((f) => f.k === k)?.h} đang ghép từ ${is.length} cột: ${is.map((i) => heads[i] || 'cột ' + (i + 1)).join(', ')}. Giữ một, cột kia chọn Bỏ qua`, is[1]]);
  for (const f of n.fields) if (f.req && !used[f.k]) out.push(['Chưa ghép cột bắt buộc: ' + f.h, -1]);
  return out;
}

const HOW: Record<string, string> = { auto: 'Máy đoán', user: 'Bạn chọn', none: 'Không dùng' };

export function ImportMap({ need, v, setV, fname, kind, busy, onBack, onNext }: {
  need: Need; v: MapV; setV: (v: MapV) => void; fname: string; kind: string; busy: string; onBack: () => void; onNext: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const s = need.sheets.find((x) => x.name === v.sheet) ?? need.sheets[0];
  const heads = s.rows[v.hr] ?? [], ps = mapProblems(need, v), dup = (i: number) => !!v.cols[i] && v.cols.filter((c) => c === v.cols[i]).length > 1;
  const groups = [...new Set(need.fields.map((f) => f.g))];
  const sel = (i: number) => box.current?.querySelector<HTMLSelectElement>(`select[data-mi="${i}"]`);
  const next = () => { if (busy) return; if (ps.length) { (sel(ps[0][1] < 0 ? 0 : ps[0][1]))?.focus(); return; } onNext(); };
  useEffect(() => { sel(0)?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !document.querySelector('[data-modal] [data-modal]')) { e.preventDefault(); next(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });
  const miss = kind === 'dm' ? need.fields.filter((f) => f.g === 'Cơ bản' && !v.cols.includes(f.k)).map((f) => f.h) : [];
  const memAt = v.how.includes('mem') ? v.at : '';
  return <div className="flex flex-col gap-2" data-testid="map">
    <p className="m-0 text-[12.5px]" id="mp-info"><b>{fname}</b>: không theo mẫu SPOS. {memAt ? <>Cùng tiêu đề với file đã ghép ngày <b>{memAt}</b>: máy ghép theo lần trước.</> : 'Máy tìm dòng tiêu đề và đoán cột; kiểm lại rồi bấm Tiếp.'}</p>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2 items-end">
      <label className="grid gap-0.5 text-[12.5px] font-semibold">Trang tính
        <select className="fld" id="mp-sh" value={v.sheet} onChange={(e) => setV(mapInit(need, e.target.value))}>{need.sheets.map((x) => <option key={x.name} value={x.name}>{x.name} ({x.n} dòng)</option>)}</select></label>
      <label className="grid gap-0.5 text-[12.5px] font-semibold">Dòng tiêu đề
        <select className="fld" id="mp-hr" value={v.hr} onChange={(e) => setV({ ...mapInit(need, v.sheet, +e.target.value), mem: v.mem })}>
          {s.rows.slice(0, 6).map((r, i) => <option key={i} value={i}>Dòng {i + 1}: {r.filter(Boolean).slice(0, 3).join(' · ').slice(0, 40) || '(trống)'}</option>)}</select></label>
      <label className="flex items-center gap-2 min-h-10 text-[12.5px] cursor-pointer"><input type="checkbox" id="mp-mem" checked={v.mem} onChange={(e) => setV({ ...v, mem: e.target.checked })} />Nhớ cách ghép cho file cùng tiêu đề</label>
    </div>
    <details className="text-[12px]"><summary className="cursor-pointer min-h-8">Xem đầu file ({Math.min(8, s.rows.length)} dòng)</summary>
      <div className="overflow-x-auto"><table className="text-[11.5px] border-collapse font-mono" id="mp-raw"><tbody>{s.rows.map((r, i) => (
        <tr key={i} className={i === v.hr ? 'font-bold border-y-2 border-text' : ''}><th className="border border-line px-1.5 text-muted">{i + 1}</th>{r.map((c, j) => <td key={j} className="border border-line px-1.5 whitespace-nowrap">{c}</td>)}</tr>))}</tbody></table></div></details>
    <div ref={box} role="table" aria-label="Ghép cột" className="border border-line rounded-lg" id="mp">
      <div role="row" className="max-md:hidden grid grid-cols-[minmax(120px,1.1fr)_minmax(0,1.6fr)_minmax(180px,1.3fr)_minmax(100px,.8fr)] gap-2 px-2 py-1 bg-surface-2 text-[12px] font-semibold border-b border-line">
        <span role="columnheader">Cột trong file</span><span role="columnheader">Giá trị mẫu</span><span role="columnheader">Cột của phần mềm</span><span role="columnheader">Ghép</span></div>
      {heads.map((h, i) => {
        const sv = s.rows.slice(v.hr + 1, v.hr + 4).map((r) => r[i]).filter(Boolean).join(' · ') || '(trống)', bad = dup(i);
        return <div key={i} role="row" data-i={i} className={`grid grid-cols-[minmax(120px,1.1fr)_minmax(0,1.6fr)_minmax(180px,1.3fr)_minmax(100px,.8fr)] max-md:grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 items-center px-2 py-1 max-md:py-2 border-b border-line last:border-b-0 focus-within:outline-2 focus-within:outline-primary focus-within:-outline-offset-2 ${bad ? 'shadow-[inset_4px_0_0_var(--color-danger)]' : ''}`}>
          <span role="cell" className="font-semibold break-words min-w-0">{h || `(cột ${i + 1} không tên)`}</span>
          <span role="cell" className="text-[12px] text-muted truncate min-w-0 max-md:col-span-2 max-md:row-start-2 max-md:whitespace-normal" title={sv}><span className="md:hidden">VD: </span>{sv}</span>
          <span role="cell" className="max-md:col-span-2 max-md:row-start-3 min-w-0">
            <select className="fld w-full" data-mi={i} aria-label={'Cột của phần mềm cho cột ' + (h || i + 1)} value={v.cols[i] ?? ''}
              onChange={(e) => { const cols = [...v.cols], how = [...v.how]; cols[i] = e.target.value; how[i] = e.target.value ? 'user' : 'none'; setV({ ...v, cols, how }); }}
              onKeyDown={(e) => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey) { e.preventDefault(); sel(i + (e.key === 'ArrowDown' ? 1 : -1))?.focus(); } }}>
              <option value="">— Bỏ qua —</option>
              {groups.map((g) => { const os = need.fields.filter((f) => f.g === g).map((f) => <option key={f.k} value={f.k}>{f.h}{f.req ? ' *' : ''}</option>); return g ? <optgroup key={g} label={'Trang ' + g}>{os}</optgroup> : os; })}
            </select></span>
          <span role="cell" data-testid="mp-how" className={`text-[12px] whitespace-nowrap max-md:row-start-1 max-md:col-start-2 justify-self-end md:justify-self-start ${bad ? 'font-bold text-danger' : 'text-muted'}`}>
            {bad ? 'Trùng' : v.how[i] === 'mem' ? 'Đã nhớ ' + v.at : HOW[v.how[i]] ?? 'Không dùng'}</span>
        </div>;
      })}
    </div>
    <div className="text-[12.5px] flex flex-col gap-0.5" id="mp-msg" role="status">
      {ps.map(([t]) => <b key={t} className="text-danger">{t}</b>)}
      <span>{v.cols.filter(Boolean).length} / {heads.length} cột được ghép{miss.length > 0 && <> · Trang Cơ bản chưa có trong file (để trống khi nhập): {miss.join(', ')}</>}</span>
    </div>
    <div className="sticky bottom-0 bg-surface border-t border-line py-2 flex gap-2 items-center flex-wrap">
      <button className="btn" id="mp-back" onClick={onBack}>← Tải file khác</button><span className="flex-1" />
      <span className="text-[12px] text-muted max-sm:hidden">↑↓ chuyển cột · gõ chữ để chọn · Ctrl+Enter Tiếp</span>
      <button className="btn pri" id="mp-go" disabled={!!busy} onClick={next}>{busy || 'Tiếp: Kiểm tra →'}</button>
    </div>
  </div>;
}
