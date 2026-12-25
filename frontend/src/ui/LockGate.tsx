/* Lát E · E-4: hộp hỏi khi máy chủ báo chứng từ thuộc kỳ đã chốt đối chiếu (lib/api whenLocked).
   Chủ: xác nhận (Enter = Vẫn ghi) → gửi lại kèm X-Rcn-Ok · Người nhà / nhân viên: PIN Chủ → mã duyệt X-Rcn-Appr (máy chủ kiểm, dùng một lần). */
import { useEffect, useState } from 'react';
import { whenLocked, type ApiErr } from '../lib/api';
import { PinModal } from '../pos/Modals';
import { Modal } from './Modal';

type Ask = { e: ApiErr; done: (h: Record<string, string> | null) => void };
export function LockGate() {
  const [a, setA] = useState<Ask | null>(null);
  useEffect(() => { whenLocked((e) => new Promise((done) => setA({ e, done }))); return () => whenLocked(null); }, []);
  if (!a) return null;
  const end = (h: Record<string, string> | null) => { a.done(h); setA(null); };
  if (!a.e.details.chu) return <PinModal msg={a.e.message} onOk={(tok) => end(tok ? { 'X-Rcn-Appr': tok } : null)} onClose={() => end(null)} />;
  return (
    <Modal size="xs" ovl title="Kỳ đã chốt đối chiếu" onClose={() => end(null)}
      footer={<><button className="btn" onClick={() => end(null)}>Huỷ</button><button className="btn pri" data-testid="lock-ok" autoFocus onClick={() => end({ 'X-Rcn-Ok': '1' })}>VẪN GHI</button></>}>
      <p className="mt-0" data-testid="lock-msg">{a.e.message}.</p>
      <p className="text-[12px] text-muted">Biên bản đã chốt giữ nguyên; chứng từ này sẽ hiện ở lần đối chiếu sau với nhãn "ghi sau chốt".</p>
    </Modal>
  );
}
