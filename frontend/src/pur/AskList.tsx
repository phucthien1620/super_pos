/* KH-3 Mua hàng › Cần mua › Khách hỏi · chưa có (wireframe khach-hoi.html mục 2): Món · Số lần hỏi (bấm = lịch sử) · Hỏi gần nhất · Khách để lại SĐT;
   7 / 30 ngày (mặc định) / Tất cả, xếp theo số lần hỏi trong khoảng. Chủ / Người nhà: Thêm thành loại (hồ sơ hàng có sẵn loại mới, ô giá) /
   Thêm thành hàng mới (Hàng mới điền tên, lưu xong máy chủ nối) · Bỏ qua (lý do). Nhân viên ngoài: xem + ghi. */
import { askTxt } from '../ui/Sure';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { askApi, type AskRow } from '../lib/ask';
import { fmt } from '../lib/pricing';
import { sup } from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';

const RS: [number, string][] = [[7, '7 ngày'], [30, '30 ngày'], [0, 'Tất cả']];
export function AskList() {
  const pos = usePos(), mgr = pos.role !== 'nv', qc = useQueryClient(), [days, setDays] = useState(30), [his, setHis] = useState<AskRow | null>(null);
  const q = useQuery({ queryKey: ['asks', days], queryFn: () => askApi.list(days) });
  const rs = q.data ?? [], open = rs.filter((r) => r.st === 'mo' && r.n > 0), done = rs.filter((r) => r.st !== 'mo');
  const re = () => void qc.invalidateQueries({ queryKey: ['asks'] });
  const bo = async (r: AskRow) => {
    const w = await askTxt(`Bỏ qua "${r.name}": lý do`, 'Không bán loại này', { ok: 'Bỏ qua món này' }); if (w == null) return;
    try { await askApi.act(r.id, { a: 'bo', why: w }); re(); pos.toast(`Đã bỏ qua ${r.name}`); } catch (e) { pos.toast(e instanceof Error ? e.message : String(e)); }
  };
  /* HHD-1 đợt 2: hàng Chưa bán (NCC có) → Bắt đầu bán (hồ sơ, đổi Đang bán, gõ giá) · Lập đơn mua (vào Cần mua, chọn NCC ở đó) */
  const ncc = (r: AskRow) => { const qt = pos.pur.quotes.find((x) => x.pid === r.pid && !x.vid); return qt ? `${sup(pos.pur, qt.sid)?.name ?? 'NCC'} · ${fmt(qt.price)} / ${qt.unit}` : 'chưa ghi NCC'; };
  const toNeed = async (r: AskRow) => {
    try { await pos.purNeedAdd({ items: [{ pid: r.pid!, vid: null, qty: 1, why: 'hoi', note: `Chưa bán (NCC có) · hỏi ${r.all} lần` }] }); pos.toast(`${r.name}: đã vào Cần mua · chọn NCC, SL rồi lập đơn ở đó`); }
    catch (e) { pos.toast('Chưa đưa vào Cần mua được: ' + (e instanceof Error ? e.message : String(e))); }
  };
  const add = (r: AskRow) => { if (r.kind === 'n') { location.hash = `#/hang-hoa?ed=${encodeURIComponent(r.pid!)}&ban=1`; return; } location.hash = r.kind === 'v' ? `#/hang-hoa?ed=${encodeURIComponent(r.pid!)}&addv=${encodeURIComponent(r.vk!)}` : `#/hang-hoa?new=${encodeURIComponent(r.name)}&ask=${r.id}`; };
  return <section className="flex flex-col gap-2" data-testid="ak-list">
    <div className="flex flex-wrap items-center gap-2"><span className="flex gap-1" role="radiogroup" aria-label="Khoảng ngày" data-testid="ak-r">{RS.map(([d, t]) =>
      <button key={d} role="radio" aria-checked={days === d} data-r={d} className={`btn sm ${days === d ? 'pri' : ''}`} onClick={() => setDays(d)}>{t}</button>)}</span>
      <span className="text-[11.5px] text-muted">Xếp theo số lần hỏi trong khoảng: món nhiều người cần. Ghi ở POS (ô "—" chọn loại, dòng cuối danh sách loại, tìm không ra).</span></div>
    <div className="overflow-auto max-h-[60vh] border border-line rounded-lg">
      <table className="stk w-max min-w-full text-[12.5px]"><thead><tr className="text-left text-[11.5px] text-muted">{['Món khách hỏi', 'Số lần hỏi', 'Hỏi gần nhất', 'Khách để lại SĐT', ...(mgr ? ['Chủ quyết'] : [])].map((h) =>
        <th key={h} className="py-1.5 px-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{open.map((r) => <tr key={r.id} data-id={r.id} className="border-b border-line">
          <td className="py-1.5 px-2"><b>{r.name}</b><span className="block text-[11px] text-muted">{r.kind === 'v' ? 'loại chưa khai' : r.kind === 'n' ? <><span className="tag">Chưa bán</span> {mgr ? ncc(r) : 'NCC có'}</> : 'hàng chưa có'}</span></td>
          <td className="py-1.5 px-2"><button className="btn sm" data-testid="ak-n" onClick={() => setHis(r)}>{r.n}{days && r.n !== r.all ? ` / ${r.all}` : ''} lần</button></td>
          <td className="py-1.5 px-2 num">{r.last}</td><td className="py-1.5 px-2">{r.phones ? `${r.phones} khách` : <span className="text-muted">—</span>}</td>
          {mgr && <td className="py-1.5 px-2 whitespace-nowrap"><button className="btn sm pri" data-act="add" onClick={() => add(r)}>{r.kind === 'v' ? 'Thêm thành loại' : r.kind === 'n' ? 'Bắt đầu bán…' : 'Thêm thành hàng mới'}</button>{' '}
            {r.kind === 'n' && <><button className="btn sm" data-act="need" onClick={() => void toNeed(r)}>Lập đơn mua</button>{' '}</>}
            <button className="btn sm" data-act="bo" onClick={() => void bo(r)}>Bỏ qua</button></td>}</tr>)}
          {!open.length && <tr><td colSpan={5} className="text-muted py-4 px-2">{q.isLoading ? 'Đang tải…' : 'Không có món nào khách hỏi trong khoảng này'}</td></tr>}</tbody></table></div>
    {done.length > 0 && <p className="text-[11.5px] text-muted m-0" data-testid="ak-done">Đã xử lý (30 ngày): {done.map((r) => `${r.name} (${r.st === 'them' ? 'đã thêm → Cần mua' : 'bỏ qua: ' + r.why})`).join(' · ')}</p>}
    {!mgr && <p className="text-[11.5px] text-muted m-0">Thêm thành loại / hàng mới, Bỏ qua: Chủ / Người nhà.</p>}
    {his && <History r={his} onClose={() => setHis(null)} />}
  </section>;
}

function History({ r, onClose }: { r: AskRow; onClose: () => void }) {
  const q = useQuery({ queryKey: ['ask-h', r.id], queryFn: () => askApi.hist(r.id) });
  return <Modal fit size="md" title={`${r.name} · ${r.all} lần hỏi`} onClose={onClose}>
    <table className="w-full text-[12.5px]" data-testid="ak-his"><thead><tr className="text-left text-[11.5px] text-muted">{['Lúc', 'Người ghi', 'Khách', 'SL', 'Ghi chú'].map((h) => <th key={h} className="py-1 px-1.5 font-medium">{h}</th>)}</tr></thead>
      <tbody>{(q.data?.ev ?? []).map((e) => <tr key={e.id} className="border-b border-line"><td className="py-1 px-1.5">{e.at}</td><td className="py-1 px-1.5">{e.by}</td>
        <td className="py-1 px-1.5">{e.who || e.phone ? `${e.who} ${e.phone}`.trim() : <span className="text-muted">khách lẻ</span>}</td><td className="py-1 px-1.5 num">{e.qty ?? ''}</td><td className="py-1 px-1.5">{e.note}</td></tr>)}</tbody></table>
  </Modal>;
}
