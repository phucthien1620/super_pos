/* CN-1 W4: Cài đặt › Hiển thị cân nặng (Chủ / Người nhà, chung mọi máy). Mặc định TẮT tới khi dữ liệu đủ; ô gõ cân nặng ở hồ sơ / bảng luôn có. */
import { useState } from 'react';
import { shop } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { kgCover, type KgPlace, type KgShow } from '../lib/kg';
import { usePos } from '../pos/usePos';

const PL: [KgPlace, string][] = [['pos', 'Giỏ POS'], ['pg', 'Phiếu giao'], ['ps', 'Phiếu soạn'], ['pn', 'Phiếu nhập / Đơn NCC']];
export function KgShowBox() {
  const pos = usePos(), can = pos.role === 'chu' || pos.role === 'nha';
  const [ks, setKs] = useState<KgShow>(() => shop.kgShow ?? {}), [busy, setBusy] = useState(false), cv = kgCover();
  const put = async (x: KgShow) => {
    if (!can || busy) return;
    const old = ks; setKs(x); setBusy(true); /* đổi ngay, lưu lỗi thì trả lại */
    try { if (!MOCK) await api.put('catalog/settings/shop', { ...shop, kgShow: x }); shop.kgShow = x; pos.toast(x.on ? 'Đã bật hiện cân nặng (mọi máy)' : 'Đã tắt hiện cân nặng (mọi máy)'); }
    catch (e) { setKs(old); pos.toast('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); } finally { setBusy(false); }
  };
  return <section className="border border-line rounded-lg p-3 flex flex-col gap-1.5 text-[12.5px] min-w-0" data-testid="kg-show">
    <h2 className="text-[14px] font-bold m-0">Hiển thị cân nặng <span className="font-normal text-[11.5px] text-muted">(Chủ / Người nhà · mọi máy · chỉ để chở, không tính tiền)</span></h2>
    <p className="m-0" data-testid="kg-cover">Hàng cần gõ đã có cân nặng: <b className="num">{cv.have} / {cv.need} ({cv.pct}%)</b>
      <span className="text-muted"> — không đếm hàng tự có: dịch vụ, combo, cỡ ra lẻ, hàng kg, hàng có đơn vị Cân</span>
      {cv.have < cv.need && <> · <a className="underline" href="#/hang-hoa?st=nokg" id="kg-see">xem hàng chưa có</a></>}</p>
    <label className="flex items-center gap-2 min-h-11 cursor-pointer"><input type="checkbox" id="kg-on" disabled={!can || busy} checked={!!ks.on} onChange={(e) => void put({ ...ks, on: e.target.checked })} />
      <span><b>Hiện tổng cân nặng</b> <span className="text-muted">(tắt: không hiện / in ở đâu cả)</span></span></label>
    <div className="flex flex-wrap gap-x-4 pl-6" role="group" aria-label="Nơi hiện tổng cân nặng">{PL.map(([k, t]) =>
      <label key={k} className={`flex items-center gap-1.5 min-h-11 cursor-pointer ${ks.on ? '' : 'opacity-60'}`}><input type="checkbox" id={'kg-' + k} disabled={!can || busy || !ks.on} checked={ks[k] !== false} onChange={(e) => void put({ ...ks, [k]: e.target.checked })} />{t}</label>)}</div>
    <p className="m-0 text-[11.5px] text-muted">Tắt mặc định tới khi thấy đủ (VD trên 80% hàng hay giao có cân nặng). Phiếu chỉ in một dòng "Tổng chở ~ … kg", bill khách không in.</p>
  </section>;
}

/* UT-1 C3: Cài đặt › tìm ở POS: hàng có cờ ưu tiên bán lên trước khi khớp ngang nhau (Chủ / Người nhà, chung mọi máy; thiếu = bật) */
export function PrioUpBox() {
  const pos = usePos(), can = pos.role === 'chu' || pos.role === 'nha';
  const [on, setOn] = useState(shop.prioUp !== false), [busy, setBusy] = useState(false);
  const put = async (x: boolean) => {
    if (!can || busy) return;
    setOn(x); setBusy(true);
    try { if (!MOCK) await api.put('catalog/settings/shop', { ...shop, prioUp: x }); shop.prioUp = x; pos.toast(x ? 'Tìm ở POS: hàng có cờ lên trước (mọi máy)' : 'Tìm ở POS: không đẩy hàng có cờ (mọi máy)'); }
    catch (e) { setOn(!x); pos.toast('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); } finally { setBusy(false); }
  };
  return <section className="border border-line rounded-lg p-3 flex flex-col gap-1 text-[12.5px] min-w-0" data-testid="ut-set">
    <h2 className="text-[14px] font-bold m-0">Cờ ưu tiên bán <span className="font-normal text-[11.5px] text-muted">(Chủ / Người nhà · mọi máy)</span></h2>
    <label className="flex items-center gap-2 min-h-11 cursor-pointer"><input type="checkbox" id="ut-up" disabled={!can || busy} checked={on} onChange={(e) => void put(e.target.checked)} />
      <span><b>Gõ tìm ở POS: hàng có cờ lên trước</b> <span className="text-muted">(chỉ giữa các hàng khớp ngang nhau; khớp tốt hơn vẫn đứng đầu)</span></span></label>
    <p className="m-0 text-[11.5px] text-muted">Cắm cờ ở hồ sơ hàng, bảng Sản phẩm (chọn nhiều) hoặc hộp thông tin hàng ở POS (Alt+I). Dấu ◥ nhỏ ở góc ô, không in ra bill / báo giá / tem.</p>
  </section>;
}
