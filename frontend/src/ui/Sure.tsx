/* HHO-2 B ("duyệt và code thẳng" 2026-12-18): hộp hỏi lại của app thay confirm() của trình duyệt.
   if (!await sure('Huỷ RL-01?', { d: 'Nguồn đang giữ được nhả.', ok: 'Huỷ việc', bad: true })) return;
   true = nút chính · false = nút phụ · null = Esc / ✕ / bấm ra ngoài / Back. bad = việc khó lấy lại: con trỏ đứng ở nút phụ */
import { useEffect, useState } from 'react';
import { Modal } from './Modal';

type Opt = { d?: string; ok?: string; no?: string; bad?: boolean };
type Q = Opt & { t: string; r: (v: boolean | null) => void; txt?: { v: string } /* askTxt: ô gõ */ };
let show: ((q: Q) => void) | null = null;
export const sure = (t: string, o: Opt = {}) => new Promise<boolean | null>((r) => { if (show) show({ t, ...o, r }); else r(confirm(o.d ? t + '\n' + o.d : t)); });

/* TOIUU-1: hỏi một dòng chữ, thay prompt() — null = thôi */
export const askTxt = (t: string, v = '', o: Opt = {}) => new Promise<string | null>((r) => { const txt = { v }; if (show) show({ t, ...o, txt, r: (y) => r(y ? txt.v.trim() : null) }); else r(prompt(t, v)); });

export function SureHost() {
  const [q, setQ] = useState<Q | null>(null);
  useEffect(() => { show = (x) => setQ((old) => { old?.r(null); return x; }); return () => { show = null; }; }, []);
  if (!q) return null;
  const end = (v: boolean | null) => { setQ(null); q.r(v); };
  return <Modal ovl fit sheet size="sm" title="Hỏi lại" onClose={() => end(null)} footer={<>
    <button className="btn" data-testid="sure-n" autoFocus={q.bad} onClick={() => end(false)}>{q.no ?? 'Huỷ'}</button>
    <button className={`btn pri ${q.bad ? '!bg-danger !border-danger' : ''}`} data-testid="sure-y" autoFocus={!q.bad && !q.txt} onClick={() => end(true)}>{q.ok ?? 'Đồng ý'}</button></>}>
    <p className="m-0 text-[13px] whitespace-pre-line [overflow-wrap:anywhere]" data-testid="sure-d"><b>{q.t}</b>{q.d && <span className="block mt-1">{q.d}</span>}</p>
    {q.txt && <input key={q.t} className="fld mt-2" data-testid="sure-i" autoFocus aria-label={q.t} defaultValue={q.txt.v} maxLength={200} onFocus={(e) => e.target.select()} onChange={(e) => { q.txt!.v = e.target.value; }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); end(true); } }} />}
  </Modal>;
}
