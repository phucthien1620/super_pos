/* nút ? của một khối (?-1): khối bọc ngoài có data-help để F1 tìm đúng nút (ui/Keys.tsx) */
import { useState } from 'react';
import { HELP, type HelpId } from '../lib/help';
import { Modal } from './Modal';

export function HelpBtn({ id }: { id: HelpId }) {
  const [on, setOn] = useState(false), x = HELP[id];
  return <>
    <button type="button" className="btn sm !h-6 !px-1.5 font-bold" data-help-btn data-testid={'help-' + id} aria-label={`Trợ giúp: ${x.t} (F1)`} title="Trợ giúp (F1)" onClick={() => setOn(true)}>?</button>
    {on && <Modal size="sm" title={'? ' + x.t} onClose={() => setOn(false)}>
      <div className="text-[13px] font-normal flex flex-col gap-2" data-testid="help-box">
        <p><b>Làm gì:</b> {x.lam}</p><p><b>Ví dụ:</b> {x.vd}</p><p><b>Phím:</b> {x.phim}</p><p><b>Hay gặp:</b> {x.loi}</p></div>
    </Modal>}</>;
}
