import { useState } from 'react';
import { shop } from '../data/mock';
import { ccCode, ccErr, ccView } from '../lib/cc';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';

/* P23 + P22 (DUYỆT WIREFRAME POS bán hàng): bảng mã chữ giá vốn (2 bảng 10 chữ ứng 1…0, chọn 1, làm tròn, cho nhân viên ngoài xem dạng chữ) và hạn đổi / trả.
   Chỉ Chủ sửa (máy chủ chặn Người nhà); lưu qua cấu hình cửa hàng (lib/sync · catalog/settings/shop) */
export function CostCodeModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), chu = pos.role === 'chu', cc = shop.cc;
  const [txt, setTxt] = useState<string[]>([...cc.codes]);
  const [, re] = useState(0);
  const up = (f: () => void) => { f(); re((x) => x + 1); };
  const setCode = (i: number, v: string) => {
    const t = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10), n = [...txt]; n[i] = t; setTxt(n);
    if (!ccErr(t)) up(() => { cc.codes[i] = t; });
  };
  return (
    <Modal size="sm" title="Mã chữ giá vốn · hạn đổi / trả" onClose={onClose} footer={<button className="btn pri xl" onClick={onClose}>XONG</button>}>
      <p className="text-[11.5px] text-muted mt-0">Vốn, giá nhập, giá NCC báo hiện bằng chữ để khách đứng cạnh không đọc được. <b>Alt+V</b> đổi chữ ↔ số tạm 30 giây. {!chu && <b>Chỉ Chủ sửa.</b>}</p>
      <div className="flex flex-wrap items-center gap-2 mb-2 text-[12.5px]" role="radiogroup" aria-label="Vốn / giá nhập hiển thị mặc định">{/* VON-1 */}
        <b>Mặc định hiện</b>
        {([[undefined, 'Mã chữ'], ['so', 'Số']] as const).map(([v, t]) => <button key={t} type="button" role="radio" aria-checked={cc.show === v} id={'cc-show-' + (v ?? 'chu')} disabled={!chu}
          className={`btn sm max-sm:min-h-11 ${cc.show === v ? 'pri' : ''}`} onClick={() => up(() => { if (v) cc.show = v; else delete cc.show; ccView.flip = false; })}>{t}</button>)}
        <span className="text-[11.5px] text-muted basis-full">{cc.show === 'so' ? 'Vốn hiện số mọi nơi · Alt+V che bằng mã chữ 30 giây (khách đứng cạnh).' : 'Vốn hiện mã chữ · Alt+V xem số 30 giây.'} Nhân viên không có quyền xem vốn: không đổi.</span></div>
      <div className="grid grid-cols-[86px_236px] items-center gap-y-1.5" data-testid="cc-set">
        <span /><span className="font-mono text-[16px] tracking-[12px] pl-[7px] text-muted" aria-hidden>1234567890</span>
        {[0, 1].map((i) => (
          <div key={i} className="contents">
            <label className="flex items-center gap-1.5 text-[12.5px]"><input type="radio" name="cc-use" checked={cc.use === i} disabled={!chu} onChange={() => up(() => { cc.use = i; })} />Bảng {i + 1}</label>
            <input id={'cc-' + i} className={`fld font-mono !text-[16px] tracking-[12px] uppercase ${ccErr(txt[i]) ? '!border-danger !border-dashed' : ''}`} maxLength={10} spellCheck={false} autoComplete="off"
              aria-label={`Bảng mã ${i + 1}: 10 chữ ứng 1 2 3 4 5 6 7 8 9 0`} value={txt[i]} disabled={!chu} onChange={(e) => setCode(i, e.target.value)} />
            <span />{ccErr(txt[i]) ? <span className="text-[11.5px] text-danger" data-testid={'cc-err-' + i}>{ccErr(txt[i])}</span>
              : /[GLM]/.test(txt[i]) ? <span className="text-[11.5px] text-muted">Lưu ý: G / L / M dễ nhầm đơn vị đo (g, lít, m)</span> : <span />}
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 mt-2 text-[12.5px]">Làm tròn
        <select className="fld !w-auto" value={cc.round} disabled={!chu} onChange={(e) => up(() => { cc.round = e.target.value as typeof cc.round; })}>
          <option value="k1">theo nghìn, 1 số lẻ</option><option value="k0">theo nghìn</option><option value="full">đủ số</option></select></label>
      <div className="text-[12px] mt-1.5 num" data-testid="cc-demo">Thử (bảng {cc.use + 1}): 315.567 → <b>{ccCode(315567)}</b> · 1.234.567 → <b>{ccCode(1234567)}</b> · 20.000 → <b>{ccCode(20000)}</b></div>
      <label className="flex items-center gap-2 mt-2 text-[12.5px]"><input type="checkbox" checked={cc.nv} disabled={!chu} onChange={(e) => up(() => { cc.nv = e.target.checked; })} />Nhân viên ngoài được xem vốn dạng mã chữ (giữ F3, không đổi sang số)</label>
      <hr className="border-line my-3" />
      <label className="flex items-center gap-2 text-[12.5px]"><b>Hạn đổi / trả</b>
        <input className="fld !w-20 text-right" type="number" min={0} value={shop.retDays} disabled={!chu} onChange={(e) => up(() => { shop.retDays = Math.max(0, +e.target.value || 0); })} /> ngày
        <span className="text-[11.5px] text-muted">· quá hạn cần PIN Người nhà / Chủ</span></label>
    </Modal>
  );
}
