/* Hệ thống › Dữ liệu & sao lưu (#/du-lieu) — DUYỆT WIREFRAME Hệ thống · Dữ liệu & sao lưu (docs/wireframes/du-lieu.html, 2026-10-20; "đồng ý T-1…T-5").
   Thẻ trạng thái xanh / đỏ (quá 24 giờ hoặc lỗi) · Sao lưu ngay (Chủ, Alt+S) · danh sách bản sao lưu + Tải về (Chủ, nhập lại PIN; máy chủ kiểm, ghi nhật ký)
   · hướng dẫn khôi phục (không có nút) · sang Xuất Excel. Người nhà chỉ xem; nhân viên không vào. Bản dữ liệu giả: danh sách giả trong trình duyệt. */
import { keyBtn, usePageKeys } from '../ui/Keys';
import { SysShell } from './SysShell';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { usePos } from '../pos/usePos';
import { Modal, K } from '../ui/Modal';

export interface BkFile { f: string; kind: string; at: number; size: number }
/* GD-1: trạng thái đẩy Google Drive (container cloud); on=false = chưa cài, không cảnh báo */
export interface BkCloud { on: boolean; ok: boolean; last?: number | null; ageH?: number | null; file?: string; n?: number; err?: string }
export interface BkState { on: boolean; ok: boolean; last: number | null; ageH: number | null; file: string; size: number; err: string; list?: BkFile[]; made?: string; cloud?: BkCloud }
const KIND: Record<string, string> = { dem: 'Hằng đêm', tay: 'Bấm tay', nx: 'Trước nhập Excel', ra: 'Trước rã hàng', reset: 'Trước xoá sạch', khac: 'Trước thao tác lớn' };
const t0 = Math.floor(Date.now() / 1000) - 3 * 3600;
/* bản dữ liệu giả: không có máy chủ sao lưu */
const FAKE: BkState = { on: true, ok: true, last: t0, ageH: 3, file: 'dem-mau.sql.gz', size: 4_800_000, err: '', list: [
  { f: 'dem-mau-1.sql.gz', kind: 'dem', at: t0, size: 4_800_000 }, { f: 'truoc-NX-0004-mau.sql.gz', kind: 'nx', at: t0 - 5 * 3600, size: 4_700_000 },
  { f: 'dem-mau-2.sql.gz', kind: 'dem', at: t0 - 24 * 3600, size: 4_600_000 }] };
export const mb = (n: number) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',') + ' MB';
export const when = (s: number) => new Date(s * 1000).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/* B5: chữ cảnh báo (chip POS + thẻ trạng thái); null = không cảnh báo */
export const bkWarn = (s?: BkState | null) => (!s?.on ? null : !s.ok ? (s.err ? 'Sao lưu lỗi' : s.ageH == null ? 'Chưa có bản sao lưu' : `Chưa sao lưu ${Math.floor(s.ageH)} giờ`)
  : s.cloud?.on && !s.cloud.ok ? (s.cloud.ageH == null ? 'Chưa đẩy được Drive' : `Chưa đẩy Drive ${Math.floor(s.cloud.ageH / 24)} ngày`) : null);

export function DataPage() {
  usePageKeys([['Alt+S', 'Sao lưu ngay (Chủ)']]);
  const pos = usePos(), qc = useQueryClient(), chu = pos.role === 'chu', mgr = pos.role !== 'nv';
  const [busy, setBusy] = useState(false), [dl, setDl] = useState<BkFile | null>(null);
  const [dt, setDt] = useState<'bk' | 'rs'>(() => (/[?&]t=rs/.test(location.hash) ? 'rs' : 'bk')); /* MNU-1 W4 */
  const q = useQuery({ queryKey: ['backups'], enabled: mgr, queryFn: () => (MOCK ? Promise.resolve(structuredClone(FAKE)) : api.get<BkState>('system/backups')) });
  const s = q.data, w = bkWarn(s), last = s?.list?.[0];
  const now = async () => {
    if (!chu || busy) return;
    setBusy(true);
    try {
      const r = MOCK ? (() => { const f = 'tay-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '.sql.gz'; FAKE.list!.unshift({ f, kind: 'tay', at: Math.floor(Date.now() / 1000), size: 4_800_000 }); Object.assign(FAKE, { ok: true, err: '', ageH: 0, last: FAKE.list![0].at }); return { ...structuredClone(FAKE), made: f }; })()
        : await api.post<BkState>('system/backups');
      qc.setQueryData(['backups'], r); qc.invalidateQueries({ queryKey: ['backup'] });
      pos.toast('Đã sao lưu: ' + r.made);
    } catch (e) { pos.toast('Chưa sao lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); }
    setBusy(false);
  };
  useEffect(() => {
    /* nút "Sao lưu ngay · Alt+S" đang hiện thì nút nhận phím (trước đây cả nút lẫn trang cùng chạy → có thể sao lưu 2 lần) */
    const k = (e: KeyboardEvent) => { if (e.altKey && e.key.toLowerCase() === 's' && !e.defaultPrevented && !keyBtn('s') && !document.querySelector('[data-modal]')) { e.preventDefault(); void now(); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  });

  return (
    <SysShell title="Sao lưu & khôi phục">
      <div className="flex-1 min-h-0 overflow-auto">
        <div className="max-w-[1100px] mx-auto p-3 flex flex-col gap-3 text-[13px]">
          {!mgr ? <div className="border-2 border-line rounded-lg p-3" data-testid="noperm"><b>Không có quyền.</b> Màn Dữ liệu & sao lưu chỉ dành cho Chủ và Người nhà.</div>
            : !s ? <div className="text-muted">{q.isError ? 'Chưa tải được trạng thái sao lưu.' : 'Đang tải…'}</div>
            : <>
              {/* MNU-1 W4: 2 thẻ — Sao lưu (việc hằng ngày) · Khôi phục / Xoá làm lại (nguy hiểm, khung đỏ) */}
              <div role="tablist" aria-label="Dữ liệu" className="flex gap-1 border-b border-line">
                {([['bk', 'Sao lưu'], ['rs', 'Khôi phục · Xoá làm lại']] as const).map(([k, n]) => <button key={k} role="tab" id={'dt-' + k} aria-selected={dt === k} onClick={() => { setDt(k); history.replaceState(null, '', '#/du-lieu' + (k === 'rs' ? '?t=rs' : '')); }}
                  className={`px-3 h-9 pointer-coarse:h-11 border-b-[3px] -mb-px cursor-pointer whitespace-nowrap ${dt === k ? 'border-primary font-bold' : 'border-transparent text-muted hover:text-fg'}`}>{n}</button>)}
              </div>
              {dt === 'rs' ? <>
              <div className="rounded-lg border-2 border-danger bg-danger/8 p-3 text-danger" role="note" data-testid="rs-warn"><b>Thao tác nguy hiểm</b> — làm trên máy chủ cửa hàng, ghi đè / xoá dữ liệu. Đọc kỹ từng bước trước khi làm.</div>
              <section className="border-2 border-dashed border-line rounded-lg p-3" data-testid="bk-guide">
                <h2 className="text-[15px] font-semibold m-0 mb-1">Khôi phục</h2>
                <p className="m-0"><b>Không có nút khôi phục trên màn này:</b> khôi phục <b>ghi đè toàn bộ dữ liệu</b> và cần dừng phần mềm. Làm trên máy chủ cửa hàng:</p>
                <ol className="my-1 pl-5"><li>Báo mọi quầy ngừng bán (dữ liệu sau bản sao lưu sẽ mất).</li><li>Mở cửa sổ lệnh trên máy chủ, vào thư mục phần mềm.</li>
                  <li>Chạy <code className="bg-surface-2 px-1 rounded break-all">deploy/khoi-phuc.sh backups/&lt;tên file&gt;</code> rồi gõ đúng câu xác nhận máy hỏi.</li><li>Đăng nhập lại, kiểm tra vài hoá đơn / tồn gần nhất.</li></ol>
                <p className="m-0 text-[12px]">Ảnh sửa / BH sao lưu riêng ở <code className="bg-surface-2 px-1 rounded">backups/media</code> (một bản, chép thêm hằng đêm): khôi phục ảnh = chép thư mục này trở lại ổ ảnh của phần mềm.</p>
                <p className="m-0 text-[12px] text-muted">Muốn thử mà không đụng dữ liệu thật: <code className="bg-surface-2 px-1 rounded">deploy/kiem-khoi-phuc.sh</code> (diễn tập). Nên chép file đã tải về ra <b>ổ ngoài / USB</b> định kỳ.</p>
              </section>
              {chu && <RstCard toast={pos.toast} />}
              </> : <>
              <section data-testid="bk-st" role={w ? 'alert' : 'status'} className={`flex flex-wrap items-center gap-3 rounded-lg p-3 border-2 ${w ? 'border-danger bg-danger/8' : 'border-success bg-success/8'}`}>
                <div className="flex-1 min-w-[260px]">
                  {!s.on ? <><b className="text-[16px]">Chưa cấu hình sao lưu</b><div className="text-muted text-[12px]">Bản chạy thử (không có máy chủ sao lưu). Bản cài trên máy cửa hàng tự sao lưu mỗi đêm.</div></>
                    : s.err ? <><b className="text-[16px] text-danger">⚠ Lần sao lưu gần nhất bị LỖI</b><div>Lỗi: <b>{s.err}</b></div>
                      <div className="text-muted text-[12px]">{last ? `Bản tốt gần nhất: ${when(last.at)}. ` : ''}Bấm Sao lưu ngay; vẫn lỗi thì báo người cài đặt.</div></>
                    : <><b className={`text-[16px] ${w ? 'text-danger' : ''}`}>{w ? <><TriangleAlert className="inline size-4 align-[-3px]" aria-hidden /> {w}</> : <><Check className="inline size-4 align-[-3px]" aria-hidden /> Đã sao lưu</>}</b>
                      {s.last != null && <div>Lần gần nhất: <b>{when(s.last)}</b> (cách đây {Math.floor(s.ageH ?? 0)} giờ){last ? ` · ${KIND[last.kind] ?? last.kind} · ${mb(last.size)}` : ''}</div>}
                      <div className="text-muted text-[12px]">Máy tự sao lưu mỗi đêm từ 02:00 (máy tắt lúc đó thì sao lưu ngay khi bật lại). Quá 24 giờ chưa có bản mới thì báo đỏ ở đây và trên POS.</div></>}
                </div>
                {s.on && (chu ? <button className="btn pri" id="bk-now" data-k="s" title="Alt+S" disabled={busy} onClick={now}><RefreshCw className={busy ? 'animate-spin' : ''} />{busy ? 'Đang sao lưu…' : <>Sao lưu ngay<K>Alt+S</K></>}</button>
                  : <span className="text-[12px] text-muted">Chỉ Chủ bấm Sao lưu ngay</span>)}
              </section>
              {s.on && <CloudBox c={s.cloud} />}
              {s.on && <section>
                <h2 className="text-[15px] font-semibold m-0">Các bản sao lưu</h2>
                <p className="text-[12px] text-muted my-1">Bản Hằng đêm giữ <b>14 bản</b> gần nhất (cũ hơn tự xoá). Các bản khác không tự xoá.</p>
                <div className="flex flex-col border border-line rounded-lg divide-y divide-line" data-testid="bk-list">
                  <div className="grid grid-cols-[130px_150px_90px_minmax(0,1fr)_110px] gap-2 px-2 py-1.5 text-[11.5px] text-muted font-semibold max-sm:hidden"><span>Lúc</span><span>Loại</span><span className="text-right">Dung lượng</span><span>Tên file</span><span /></div>
                  {(s.list ?? []).map((x) => <div key={x.f} data-f={x.f} className="grid grid-cols-[130px_150px_90px_minmax(0,1fr)_110px] max-sm:grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 items-center px-2 py-1.5">
                    <b className="max-sm:order-1">{when(x.at)}</b><span className="max-sm:order-3">{KIND[x.kind] ?? x.kind}</span><span className="text-right num max-sm:text-left max-sm:order-4">{mb(x.size)}</span>
                    <span className="text-[11.5px] text-muted break-all max-sm:order-5 max-sm:col-span-2">{x.f}</span>
                    <span className="max-sm:order-2 max-sm:row-span-2 text-right">{chu ? <button className="btn sm" data-dl={x.f} onClick={() => setDl(x)}><Download />Tải về</button> : <span className="text-[11px] text-muted">Chỉ Chủ tải về</span>}</span>
                  </div>)}
                  {!s.list?.length && <div className="px-2 py-2 text-muted">Chưa có bản sao lưu nào.</div>}
                </div>
              </section>}
              <p className="text-[12px] text-muted m-0" data-testid="bk-moved">Ảnh sửa chữa: Hệ thống › Sửa chữa / BH › Ảnh sửa chữa · Xuất Excel: Hệ thống › Dữ liệu › Xuất Excel.</p>{/* HT-2 C6 / C8 */}
              </>}
            </>}
        </div>
      </div>
      {dl && <DlModal x={dl} onClose={() => setDl(null)} toast={pos.toast} />}
    </SysShell>
  );
}

/* GD-1 ("đồng ý GD-1"): dòng Google Drive — chưa cài (cách cài) · đã đẩy (lúc, số bản) · lỗi / quá 2 ngày (đỏ, POS cũng báo) */
function CloudBox({ c }: { c?: BkCloud }) {
  const bad = !!c?.on && !c.ok;
  return (
    <section data-testid="bk-cloud" role={bad ? 'alert' : undefined} className={`rounded-lg p-3 border-2 ${bad ? 'border-danger bg-danger/8' : 'border-line'}`}>
      <h2 className="text-[15px] font-semibold m-0">Google Drive (mã hoá)</h2>
      {!c?.on ? <p className="m-0 text-muted">Chưa cài. Bản sao lưu chỉ nằm trên máy này: hỏng ổ là mất cả. Cài một lần trên máy chủ: <code className="bg-surface-2 px-1 rounded break-all">deploy/drive.sh cai</code></p>
        : <>
          <p className="m-0">{c.last ? <>Lần đẩy gần nhất: <b>{when(c.last)}</b> (cách đây {Math.floor(c.ageH ?? 0)} giờ) · <span className="whitespace-nowrap"><span className="num">{c.n ?? 0}</span> bản trên Drive</span></> : <b className="text-danger">Chưa đẩy được lần nào</b>}</p>
          {c.err && <p className="m-0 text-danger break-words">Lỗi lần gần nhất: <b>{c.err}</b></p>}
          <p className="m-0 text-[12px] text-muted">Mỗi đêm đẩy bản mới + ảnh. Giữ 30 bản gần nhất + bản đầu mỗi tháng (12 tháng). Quá 2 ngày không đẩy được thì báo đỏ ở đây và trên POS. Tải về khi cần: <code className="bg-surface-2 px-1 rounded">deploy/drive.sh tai &lt;tên file&gt;</code></p>
        </>}
    </section>
  );
}

/* RST ("đồng ý RSTC1…C6", wireframe xoa-sach.html): thẻ chỉ xem, chỉ Chủ — số lượng hai mức + câu lệnh; không có nút xoá (xoá bằng lệnh trên máy chủ) */
type Rst = { prod: boolean; l1: [string, number][]; l2: [string, number][] };
const FAKE_RST: Rst = { prod: false, l1: [['Hoá đơn bán', 12], ['Phiếu nhập · đơn mua', 3]], l2: [['Hoá đơn bán', 12], ['Phiếu nhập · đơn mua', 3], ['Hàng hoá', 40]] };
function RstCard({ toast }: { toast: (s: string) => void }) {
  const q = useQuery({ queryKey: ['rst'], queryFn: () => (MOCK ? Promise.resolve(FAKE_RST) : api.get<Rst>('system/reset')) }), r = q.data;
  const copy = (t: string) => { navigator.clipboard?.writeText(t).catch(() => {}); toast('Đã chép lệnh: ' + t); };
  const lv = (n: 1 | 2, title: string, rows: [string, number][], keep: React.ReactNode, cmd: string) => (
    <div className="border border-line rounded-lg p-2.5 min-w-0" data-lv={n}>
      <h3 className="text-[13.5px] font-semibold m-0 mb-1">{title}</h3>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 num" data-testid={'ct' + n}>
        {rows.map(([k, v]) => <div key={k} className="contents"><span className="truncate">{k}</span><span className="text-right">{v.toLocaleString('vi-VN')}</span></div>)}</div>
      <div className="text-[12px] text-muted mt-1.5"><b className="text-fg">Giữ:</b> {keep}</div>
      <div className="flex items-center gap-1.5 mt-1.5 min-w-0"><code className="flex-1 min-w-0 truncate bg-surface-2 border border-line rounded px-1.5 py-1 text-[12px]">{cmd}</code>
        <button className="btn sm" data-copy={n} aria-label={'Chép lệnh mức ' + n} onClick={() => copy(cmd)}><Copy />Chép</button></div>
    </div>);
  return (
    <section className="border-2 border-line rounded-lg p-3" data-testid="rst-card">
      <h2 className="text-[15px] font-semibold m-0 mb-1">Xoá dữ liệu làm lại</h2>
      {!r ? <div className="text-muted">{q.isError ? 'Chưa tải được số lượng.' : 'Đang đếm…'}</div> : <>
        <div data-testid="rst-st" className={`rounded-md px-2 py-1.5 mb-1.5 ${r.prod ? 'border-2 border-fg font-semibold' : 'border border-dashed border-line'}`}>
          {r.prod ? 'Đang bán thật · xoá vẫn được nhưng bắt buộc sao lưu trước và gõ câu xác nhận dài "XOA DU LIEU BAN THAT".' : 'Đang dùng thử · xoá cần gõ "XOA TAT CA". Lệnh luôn sao lưu trước khi xoá.'}</div>
        <p className="m-0 mb-2 text-[12.5px]"><b>Không có nút xoá trên phần mềm</b> (không bấm nhầm, không xoá từ xa). Xoá bằng lệnh trên máy chủ cửa hàng — lệnh tự sao lưu trước, in số lượng, hỏi câu xác nhận rồi mới xoá.</p>
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2">
          {lv(1, 'Mức 1 · Xoá dữ liệu thử, giữ danh mục', r.l1, 'hàng, nhóm, thuộc tính, ảnh hàng, khách, NCC, nhà xe / thợ, tài khoản, máy quầy, máy in, thông tin cửa hàng.', 'bash deploy/resetdata.sh')}
          {lv(2, 'Mức 2 · Xoá sạch cả danh mục', r.l2, <>tài khoản Chủ / Người nhà (<b className="text-fg">xoá tài khoản Nhân viên</b>), máy quầy, máy in, thông tin cửa hàng, số Mã số đã cấp · <b className="text-fg">file ảnh hàng</b> (nhập lại file Excel có cột Ảnh là gắn lại; xoá luôn ảnh: thêm <code>--xoa-anh-hang</code>).</>, 'bash deploy/resetdata.sh all')}
        </div>
        <p className="m-0 mt-1.5 text-[11.5px] text-muted">Tuỳ chọn thêm: <code>--xem-truoc</code> chỉ in số lượng, không xoá · <code>--giu-so</code> đánh số bill / phiếu tiếp nối (mặc định về 1). Nhật ký xoá: <code>backups/reset.log</code>. Số lượng đếm lúc mở màn.</p>
      </>}
    </section>);
}

/* Tải về: file chứa toàn bộ dữ liệu → nhập lại PIN Chủ (máy chủ kiểm, sai PIN đếm khoá như đăng nhập, ghi nhật ký) */
/* DV-3C4 thời hạn tự xoá ảnh sửa / BH + dung lượng (máy chủ svc/photo-cfg; Chủ / Người nhà) */
interface PhSt { cfg: { tt: number; nn: number; xn: number }; n: number; bytes: number; free: number; soon: number }
const gb = (b: number) => (b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(0.1, b / 1e6).toFixed(1).replace('.', ',') + ' MB');
export function PhotoBox({ toast }: { toast: (m: string) => void }) {
  const q = useQuery({ queryKey: ['photo-cfg'], queryFn: () => api.get<PhSt>('svc/photo-cfg') }), qc = useQueryClient();
  const [tt, setTt] = useState<number | null>(null), [nn, setNn] = useState<number | null>(null), [xn, setXn] = useState<number | null>(null), [busy, setBusy] = useState(false), d = q.data;
  const save = async () => {
    setBusy(true);
    try { qc.setQueryData(['photo-cfg'], await api.put<PhSt>('svc/photo-cfg', { tt: tt ?? d!.cfg.tt, nn: nn ?? d!.cfg.nn, xn: xn ?? d!.cfg.xn })); toast('Đã lưu thời hạn giữ ảnh · ghi nhật ký'); setTt(null); setNn(null); setXn(null); }
    catch (e) { toast('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); }
    setBusy(false);
  };
  if (!d) return null;
  const sel = (id: string, v: number, set: (n: number) => void, o: number[]) => <select id={id} className="fld !w-auto" value={v} onChange={(e) => set(+e.target.value)}>{o.map((n) => <option key={n} value={n}>{n} ngày</option>)}</select>;
  return <section data-testid="ph-box"><h2 className="text-[15px] font-semibold m-0 mb-1">Ảnh sửa chữa / bảo hành</h2>
    <p className="m-0 text-[12.5px]" data-testid="ph-disk">Đang dùng <b className="num">{gb(d.bytes)}</b> ({d.n.toLocaleString('vi-VN')} ảnh) · ổ còn trống <b className="num">{gb(d.free)}</b> · sắp tự xoá trong 7 ngày: <b className="num">{d.soon}</b> ảnh</p>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-1.5 text-[12.5px]">
      <label className="inline-flex items-center gap-1.5 whitespace-nowrap" htmlFor="ph-tt">Ảnh tình trạng: xoá sau {sel('ph-tt', tt ?? d.cfg.tt, setTt, [30, 60, 90, 180, 365])}</label>
      <label className="inline-flex items-center gap-1.5 whitespace-nowrap" htmlFor="ph-nn">Ảnh người nhận / giấy tờ: xoá sau {sel('ph-nn', nn ?? d.cfg.nn, setNn, [7, 30, 60, 90])}</label>
      <label className="inline-flex items-center gap-1.5 whitespace-nowrap" htmlFor="ph-xn">Giấy xác nhận đã ký: xoá sau {sel('ph-xn', xn ?? d.cfg.xn, setXn, [30, 60, 90, 180, 365])}</label>
      <button className="btn pri sm" id="ph-save" disabled={busy || (tt == null && nn == null && xn == null)} onClick={() => void save()}>Lưu</button>
    </div>
    <ul className="m-0 mt-1 pl-5 text-[12px] text-muted">
      <li>Hạn tính từ mốc đến trước: ngày trả khách · ngày hết hạn giữ hàng theo quy định khách ký (hàng khách bỏ vẫn tự xoá). Món "Giữ ảnh" (đang khiếu nại) không xoá.</li>
      <li>Xoá mỗi ngày một lần; ảnh đã xoá còn trong bản sao lưu ảnh thêm 14 đêm rồi mất hẳn.</li>
    </ul>
  </section>;
}

function DlModal({ x, onClose, toast }: { x: BkFile; onClose: () => void; toast: (m: string) => void }) {
  const [pin, setPin] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy || !/^\d{4,6}$/.test(pin)) { setErr('Gõ PIN Chủ'); return; }
    setBusy(true);
    try {
      if (MOCK) { if (pin !== '1234') throw new ApiErr('bad_pin', 'PIN không đúng'); toast(`Bản dữ liệu giả: không có file thật (${x.f}) · đã ghi nhật ký`); }
      else toast('Đã tải ' + await api.download('system/backups/download', x.f, { f: x.f, pin }) + ' · đã ghi nhật ký');
      onClose();
    } catch (e) { setErr(e instanceof ApiErr ? e.message + (e.details.left != null ? ` (còn ${e.details.left} lần trước khi khoá 15 phút)` : '') : String(e)); setPin(''); setBusy(false); }
  };
  return <Modal ce fit sheet size="xs" title="Tải bản sao lưu" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="dl-ok" disabled={busy} onClick={go}>{busy ? 'Đang tải…' : 'TẢI VỀ'}</button></>}>
    <div data-testid="dl-pin" className="flex flex-col gap-2 text-[13px]">
      <p className="m-0">File <b className="break-all">{x.f}</b> ({mb(x.size)}) chứa <b>toàn bộ dữ liệu</b>: vốn, công nợ, khách, mã PIN đã mã hoá. Cất ở nơi an toàn.</p>
      <label className="lbl" htmlFor="dl-p">Nhập lại PIN Chủ</label>
      <input className="fld !w-44 text-center tracking-[6px] text-[18px]" id="dl-p" type="password" inputMode="numeric" maxLength={6} autoComplete="off" autoFocus value={pin}
        onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
      <div className="text-danger text-[12px] min-h-4" id="dl-e" aria-live="polite">{err}</div>
      <p className="m-0 text-[11.5px] text-muted">Mỗi lần tải được ghi vào nhật ký thao tác (ai, lúc nào, file nào).</p>
    </div>
  </Modal>;
}
