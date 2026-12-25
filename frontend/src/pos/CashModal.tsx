import { sure } from '../ui/Sure';
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

/* P11 (CSH-02, DUYỆT WIREFRAME POS bán hàng): phiếu thu / chi ngoài bill. Khoản một chạm (danh mục Chủ đặt; ponytail: danh mục cố định ở đây,
   đưa vào Thiết lập khi có màn Tài chính), tiền mặt trừ / cộng két (kết ca CSH-01), nhân viên ngoài lập phiếu chi cần PIN (máy chủ kiểm).
   Bước 7d: lưu sổ quỹ máy chủ, số PT / PC dùng chung dãy với thu nợ / trả NCC (G1); "Hôm nay" mọi máy thấy */
const CAT = { chi: ['Tiền xe / bốc vác', 'Ăn uống', 'Điện nước', 'Mua đồ dùng', 'Trả NCC lặt vặt', 'Khác'], thu: ['Bán phế liệu', 'Nộp thêm tiền lẻ vào két', 'Thu khác'] };
const OPEN = 'Số dư đầu kỳ'; /* F1 Sổ quỹ (SQ-1): khai tiền đang có lúc bắt đầu dùng, chỉ Chủ (máy chủ kiểm) */

/* F1 Sổ quỹ: mở từ màn Sổ quỹ (kind0 = loại phiếu, tm = tiền mặt trong két: chi quá thì hỏi lại, onSaved = tải lại sổ) */
export function CashModal({ onClose, kind0, tm, onSaved }: { onClose: () => void; kind0?: 'thu' | 'chi'; tm?: number; onSaved?: () => void }) {
  const pos = usePos();
  const [kind, setKind] = useState<'thu' | 'chi'>(kind0 ?? 'chi'), [who, setWho] = useState(''), [cat, setCat] = useState(''), [amt, setAmt] = useState<number | null>(null);
  const [how, setHow] = useState('Tiền mặt'), [note, setNote] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async () => {
    if (!cat) { setErr('Chọn khoản ' + kind); return; }
    if (!(amt! > 0)) { setErr('Gõ số tiền'); document.getElementById('cs-amt')?.focus(); return; }
    if (kind === 'chi' && how === 'Tiền mặt' && tm != null && amt! > tm && !await sure(`Chi ${fmt(amt!)}đ nhiều hơn tiền trong két`, { d: `Theo sổ, két chỉ còn ${fmt(tm)}đ (có thể chưa khai Số dư đầu kỳ).`, ok: 'Vẫn lưu phiếu chi', no: 'Sửa lại', bad: true })) return;
    const go = async (appr?: string) => {
      setBusy(true); setErr('');
      try {
        const no = await pos.addCash({ kind, cat, amt: amt!, how, note: note.trim(), who: who.trim() }, appr);
        pos.toast(`Đã lưu ${no} · ${cat} ${kind === 'chi' ? '−' : '+'}${fmt(amt!)}đ (${how.toLowerCase()})`);
        setCat(''); setAmt(null); setNote(''); setWho(''); onSaved?.();
      } catch (e) { setErr('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); }
      setBusy(false);
    };
    if (kind === 'chi') pos.guard(`Phiếu chi ${fmt(amt!)}đ · ${cat}.`, (t) => void go(t), undefined, 'chi'); else void go();
  };
  return (
    <Modal ce fit size="md" title="Thu / Chi ngoài bill" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" data-testid="cs-ok" disabled={busy} onClick={save}>LƯU PHIẾU {kind === 'chi' ? 'CHI' : 'THU'}</button></>}>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Loại phiếu">
        {(['chi', 'thu'] as const).map((k) => <button key={k} role="radio" aria-checked={kind === k} className={`btn !h-11 ${kind === k ? 'pri' : ''}`} onClick={() => { setKind(k); setCat(''); }}>Phiếu {k.toUpperCase()}</button>)}
      </div>
      <span className="lbl mt-3">Khoản (danh mục do Chủ đặt)</span>
      <div className="flex flex-wrap gap-1" data-testid="cs-cat">{[...CAT[kind], ...(kind === 'thu' && pos.role === 'chu' ? [OPEN] : [])].map((c) => <button key={c} className={`btn sm ${cat === c ? 'pri' : ''}`} aria-pressed={cat === c} onClick={() => { setCat(c); document.getElementById('cs-amt')?.focus(); }}>{c}</button>)}</div>
      <div className="grid gap-2 sm:grid-cols-2 mt-3">
        <div><label className="lbl" htmlFor="cs-amt">Số tiền (đ)</label>
          <NumInput id="cs-amt" money autoFocus className="fld !h-11 !text-[18px] font-bold text-right num" value={amt} live={setAmt} onCommit={setAmt} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></div>
        <div><span className="lbl">Hình thức</span><div className="grid grid-cols-2 gap-1">{['Tiền mặt', 'Chuyển khoản'].map((h) => <button key={h} className={`btn !h-11 ${how === h ? 'pri' : ''}`} aria-pressed={how === h} onClick={() => setHow(h)}>{h}</button>)}</div></div>
      </div>
      <label className="lbl mt-2" htmlFor="cs-who">{kind === 'thu' ? 'Người nộp' : 'Người nhận'}</label>
      <input id="cs-who" className="fld" maxLength={120} value={who} onChange={(e) => setWho(e.target.value)} placeholder={kind === 'thu' ? 'VD: Chú Ba' : 'VD: Xe ba gác anh Sáu'} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
      <label className="lbl mt-2" htmlFor="cs-note">Ghi chú</label>
      <input id="cs-note" className="fld" value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: trả xe ba gác chở ống cho anh Tùng" onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
      {kind === 'chi' && !pos.canCost && <div className="alert warn mt-2"><span>Nhân viên ngoài lập phiếu chi: cần PIN Người nhà / Chủ.</span></div>}
      {err && <div className="alert bad mt-2" role="alert"><span>{err}</span></div>}
      <b className="block text-[12.5px] mt-3">Hôm nay ({pos.cash.length} phiếu)</b>
      {pos.cash.length ? (
        <table className="w-full text-[12.5px] num" data-testid="cs-list"><tbody>{[...pos.cash].reverse().map((x) => (
          <tr key={x.no} className="border-t border-line"><td>{x.no}</td><td>{x.at}</td><td>{x.cat}{x.note && <div className="text-[11px] text-muted">{x.note}</div>}</td><td>{x.how}</td>
            <td className="text-right"><b>{x.kind === 'chi' ? '−' : '+'}{fmt(x.amt)}</b></td><td className="text-[11px] text-muted">{x.by}</td></tr>
        ))}</tbody></table>
      ) : <p className="text-[12px] text-muted">Chưa có phiếu.</p>}
    </Modal>
  );
}
