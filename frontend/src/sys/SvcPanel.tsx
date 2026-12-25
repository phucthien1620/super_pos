/* DV-4 Hệ thống › Mẫu in › Dịch vụ (wireframe dich-vu-4.html mục 1): quy định BH chung (in một lần cuối phiếu tiếp nhận / phiếu trả / HĐ trả sửa / Phiếu bảo hành) ·
   phí kiểm tra món Sửa chữa (miễn khi khách đồng ý sửa / thu thêm · không sửa được vẫn thu) · phí BH món Bảo hành. Chủ / Người nhà sửa, nhân viên chỉ xem.
   Điều kiện BH riêng nằm ở Nhóm hàng / Hàng hoá. DV-C2 (sua-chua-c2.html mục 5): quy định giữ hàng (số ngày, câu chữ cố định; phiếu mới lấy số mới) + nhắc hỏi hãng. */
import { SaveBar } from './SysShell';
import { useState } from 'react';
import { svcp } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { Radios } from '../ui/Combo';
import { NumInput } from '../ui/NumInput';
import { RULE_TXT } from '../svc/scPrint';

const fee = (n: number, k: string) => (n ? `${k} ${fmt(n)}đ` : `không thu ${k.toLowerCase()}`);

/* HT-2 C6: một form, hai trang — svc Quy định BH & phí · hold Giữ hàng & hỏi hãng (lưu chung một lần) */
export function SvcPanel({ mgr, toast, part = 'svc' }: { mgr: boolean; toast: (m: string) => void; part?: 'svc' | 'hold' }) {
  const S = part === 'svc';
  const [v, setV] = useState({ ...svcp }), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async () => {
    if (!v.war.trim()) { setErr('Quy định bảo hành chung: không để trống'); document.getElementById('sp-war')?.focus(); return; }
    const bad = v.rule.findIndex((x) => !(x >= 1 && x <= 365));
    if (!(v.kt >= 1 && v.kt <= 24)) { setErr('Hạn kiểm tra 1–24 giờ'); document.getElementById('sp-kt')?.focus(); return; }
    if (bad >= 0 || !(v.ask >= 1 && v.ask <= 90)) { setErr(bad >= 0 ? 'Quy định giữ hàng: mỗi số 1–365 ngày' : 'Nhắc hỏi hãng sau 1–90 ngày'); document.getElementById(bad >= 0 ? 'sp-r' + bad : 'sp-ask')?.focus(); return; }
    setBusy(true); setErr('');
    try {
      Object.assign(svcp, MOCK ? { ...v, war: v.war.trim() } : await api.put<typeof svcp>('catalog/settings/svcPrint', v));
      setV({ ...svcp }); toast('Đã lưu Mẫu in › Dịch vụ');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  if (!mgr) return <section className="overflow-auto p-3 min-w-0" data-testid="sp-view"><h1 className="text-[16px] font-bold m-0 mb-2">Dịch vụ · quy định BH, phí</h1>
    <p className="m-0"><b>Quy định bảo hành chung:</b> {svcp.war}</p>
    <p className="m-0 mt-1" data-testid="sp-rule-v">{RULE_TXT(svcp.rule)} Nhắc hỏi hãng sau {svcp.ask} ngày gửi.</p>
    <p className="m-0 mt-1">{fee(svcp.ck, 'Phí kiểm tra')} ({svcp.how === 'mien' ? 'miễn khi khách đồng ý sửa / thay linh kiện' : 'thu thêm khi sửa'}{svcp.kh ? ' · không sửa được vẫn thu' : ''}) · {fee(svcp.bh, 'Phí BH')}</p>
    <p className="text-[11.5px] text-muted">Chủ / Người nhà sửa ở đây. Điều kiện BH riêng từng hàng: Hàng hoá / Nhóm hàng.</p></section>;
  return <section className="overflow-auto p-3 flex flex-col gap-2 min-w-0 max-w-3xl" data-testid="sp-edit">
    <h1 className="text-[16px] font-bold m-0">{S ? 'Quy định BH & phí' : 'Giữ hàng & hỏi hãng'}</h1>
    <p className="text-[12.5px] text-muted m-0" data-testid="sp-desc">{S ? 'Quy định bảo hành chung in cuối phiếu; phí kiểm tra, phí bảo hành tự điền lúc tiếp nhận.' : 'Số ngày nhắc lấy, thông báo cuối, được xử lý hàng khách bỏ; nhắc hỏi hãng; hạn kiểm tra.'}</p>
    {err && <div className="alert bad" role="alert">{err}</div>}
    {S && <>    <label className="lbl" htmlFor="sp-war">Quy định bảo hành chung <span className="font-normal text-muted">(mọi món · in một lần cuối phiếu tiếp nhận, phiếu trả, HĐ trả sửa, Phiếu bảo hành · {v.war.length}/300)</span></label>
    <textarea id="sp-war" className="fld !h-auto min-h-20 py-1.5" maxLength={300} value={v.war} onChange={(e) => setV({ ...v, war: e.target.value })} />
    <div className="grid gap-2 md:grid-cols-2">
      <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5 min-w-0"><b>Phí kiểm tra <span className="font-normal text-[12px] text-muted">· món Sửa chữa</span></b>
        <span className="flex flex-wrap items-center gap-1.5"><NumInput id="sp-ck" money className="fld !w-32 text-right num" aria-label="Phí kiểm tra" placeholder="không thu" value={v.ck || null} onCommit={(x) => setV({ ...v, ck: x ?? 0 })} /><span className="text-[12px] text-muted">đ · trống = không thu</span></span>
        <span className="flex flex-wrap items-center gap-1.5"><span className="text-[12px]">Khách đồng ý sửa / thay linh kiện:</span>
          <Radios label="Phí kiểm tra khi khách đồng ý sửa" at="data-how" value={v.how} opts={[['mien', 'Miễn phí kiểm tra'], ['them', 'Thu thêm']]} onPick={(how) => setV({ ...v, how })} /></span>
        <span className="text-[12px] text-muted">Khách từ chối sửa: thu phí kiểm tra.</span>
        <label className="flex items-center gap-1.5 text-[12.5px] cursor-pointer"><input type="checkbox" id="sp-kh" checked={v.kh} onChange={(e) => setV({ ...v, kh: e.target.checked })} /> Cửa hàng không sửa được vẫn thu (mặc định: không thu)</label></div>
      <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5 min-w-0"><b>Phí bảo hành <span className="font-normal text-[12px] text-muted">· món Bảo hành còn hạn (VD phí gửi hãng)</span></b>
        <span className="flex flex-wrap items-center gap-1.5"><NumInput id="sp-bh" money className="fld !w-32 text-right num" aria-label="Phí bảo hành" placeholder="miễn phí" value={v.bh || null} onCommit={(x) => setV({ ...v, bh: x ?? 0 })} /><span className="text-[12px] text-muted">đ · trống = miễn phí</span></span>
        <span className="text-[12px] text-muted">BH hết hạn: máy gợi ý chuyển Sửa chữa → tính phí kiểm tra.</span></div>
    </div>
    </>}
    {!S && <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5 min-w-0" data-testid="sp-rule"><b>Quy định giữ hàng · hỏi hãng</b>
      <div className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
        {([['sp-r0', 'Nhắc lấy sau (ngày, kể từ báo xong)', 0], ['sp-r1', 'Thông báo cuối sau (ngày)', 1], ['sp-r2', 'Được xử lý sau thông báo cuối (ngày)', 2], ['sp-ask', 'Nhắc hỏi hãng sau (ngày gửi)', 3],
          ['sp-last', 'Gợi ý "Nhắc lấy lần cuối" sau (ngày báo xong)', 4], ['sp-bo', 'Gợi ý hỏi khách bỏ sau (ngày báo xong)', 5], ['sp-kt', 'Hạn kiểm tra sau tiếp nhận (giờ, quá hạn tô vàng)', 6]] as const) /* SCX-1 C1 */.map(([id, t, k]) =>
          <label key={id} className="flex items-center gap-2 text-[12.5px] min-w-0" htmlFor={id}><span className="flex-1 min-w-0">{t}</span>
            <NumInput id={id} className="fld !w-20 text-right num" aria-label={t} value={k === 6 ? v.kt : k === 3 ? v.ask : k === 4 ? v.last : k === 5 ? v.bo : v.rule[k]}
              onCommit={(x) => setV(k === 6 ? { ...v, kt: x ?? 0 } : k === 3 ? { ...v, ask: x ?? 0 } : k === 4 ? { ...v, last: x ?? 0 } : k === 5 ? { ...v, bo: x ?? 0 } : { ...v, rule: v.rule.map((y, j) => (j === k ? x ?? 0 : y)) })} /></label>)}
      </div>
      <p className="text-[12px] m-0 border-l-2 border-line pl-2" data-testid="sp-rule-prev">{RULE_TXT(v.rule)}</p>
      <span className="text-[11.5px] text-muted">Đổi số chỉ áp cho phiếu mới; phiếu cũ giữ đúng số khách đã ký (in lại vẫn số cũ).</span></div>}
    {S && <p className="text-[11.5px] text-muted m-0">Phí tự điền vào từng món lúc tiếp nhận (gõ đè được). Điều kiện BH riêng của từng hàng: ô "Điều kiện BH riêng" ở Hàng hoá / Nhóm hàng, in ngay dưới tên món.</p>}
    <SaveBar dirty={JSON.stringify(v) !== JSON.stringify(svcp)}><button type="button" className="btn max-sm:min-h-11" id="sp-undo" disabled={JSON.stringify(v) === JSON.stringify(svcp)} onClick={() => { setV({ ...svcp }); setErr(''); }}>Bỏ thay đổi</button>
      <button className="btn pri max-sm:min-h-11" id="sp-save" data-save disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : 'LƯU'} <kbd className="max-sm:hidden">Ctrl+S</kbd></button></SaveBar>
  </section>;
}
