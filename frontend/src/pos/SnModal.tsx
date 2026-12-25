/* BH-5 ("đồng ý" 2026-11-29, wireframe bh-5.html W3 / W5): model / serial của dòng bán — không bắt buộc. Dùng ở giỏ POS và chi tiết HĐ (ghi sau bán).
   Model tự điền model ghi lần trước của hàng (máy nhớ) · mỗi đơn vị một ô serial, Enter / máy quét sang ô kế · trùng trong bill / đã bán ở HĐ khác: cảnh báo, không chặn. */
import { useState } from 'react';
import { MOCK } from '../lib/api';
import { scApi } from '../lib/sc';
import { K, Modal } from '../ui/Modal';

export type Sn = { m?: string; sn?: string[] };
const KM = 'spos.snm.v1';
const mGet = (pid: string) => { try { return (JSON.parse(localStorage.getItem(KM) || '{}') as Record<string, string>)[pid] ?? ''; } catch { return ''; } };
const mPut = (pid: string, m: string) => { try { const o = JSON.parse(localStorage.getItem(KM) || '{}'); o[pid] = m; localStorage.setItem(KM, JSON.stringify(o)); } catch { /* riêng tư */ } };
export const snTxt = (b?: Sn | null) => [b?.m && 'Model ' + b.m, b?.sn?.length && 'SN ' + b.sn.join(', ')].filter(Boolean).join(' · ');

export function SnModal({ pid, name, qty, init, others = [], hd, onSave, onClose }: {
  pid: string; name: string; qty: number; init?: Sn | null; others?: string[] /* serial các dòng khác của bill */; hd?: string /* HĐ đang sửa (bỏ qua khi kiểm trùng) */;
  onSave: (v: Sn) => void | Promise<void>; onClose: () => void;
}) {
  const n = Math.max(1, Math.min(50, Math.ceil(qty)));
  const [m, setM] = useState(init?.m ?? mGet(pid)), [sn, setSn] = useState<string[]>(() => Array.from({ length: n }, (_, i) => init?.sn?.[i] ?? ''));
  const [warn, setWarn] = useState<Record<number, string>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const check = async (i: number, v: string) => {
    const s = v.trim(), w = { ...warn }; delete w[i];
    if (s && (others.includes(s) || sn.some((x, j) => j !== i && x.trim() === s))) w[i] = `${s} trùng trong bill`;
    else if (s.length >= 4 && !MOCK) {
      try { const f = (await scApi.look(s)).filter((x) => x.snHit && x.hd !== hd); if (f.length) w[i] = `${s} đã bán ở ${f[0].hd} (${f[0].d.slice(8, 10)}/${f[0].d.slice(5, 7)})`; } catch { /* tra lỗi: bỏ qua cảnh báo */ }
    }
    setWarn(w);
  };
  const save = async () => {
    if (busy) return;
    const v: Sn = { ...(m.trim() ? { m: m.trim() } : {}), ...(sn.some((x) => x.trim()) ? { sn: sn.map((x) => x.trim()).filter(Boolean) } : {}) };
    setBusy(true); setErr('');
    try { await onSave(v); if (v.m) mPut(pid, v.m); onClose(); } catch (e) { setErr(String(e instanceof Error ? e.message : e)); setBusy(false); }
  };
  const next = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const el = document.getElementById('sn-' + (i + 1)); if (el) el.focus(); else void save();
  };
  return (
    <Modal ce size="sm" title={'Model / serial · ' + name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" data-testid="sn-ok" disabled={busy} onClick={() => void save()}>Xong<K>Ctrl+Enter</K></button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="sn-box" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
        <label className="flex flex-col gap-1">Model<input id="sn-m" autoFocus className="fld" maxLength={40} value={m} placeholder="VD PX-750 · trống được" onChange={(e) => setM(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('sn-0')?.focus(); } }} /></label>
        {sn.map((x, i) => <label key={i} className="flex flex-col gap-1">Serial {n > 1 ? i + 1 : ''}
          <input id={'sn-' + i} className="fld num" maxLength={40} value={x} placeholder="quét / gõ · trống được" onChange={(e) => setSn(sn.map((y, j) => (j === i ? e.target.value : y)))}
            onBlur={(e) => void check(i, e.target.value)} onKeyDown={(e) => next(e, i)} aria-describedby={warn[i] ? 'snw-' + i : undefined} />
          {warn[i] && <span id={'snw-' + i} className="text-warning font-semibold" data-testid="sn-warn">{warn[i]} · vẫn lưu được</span>}</label>)}
        <span className="text-[11.5px] text-muted">Không bắt buộc · in lên bill và phiếu bảo hành · tra bảo hành bằng serial / model</span>
        {err && <div className="alert bad" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}
