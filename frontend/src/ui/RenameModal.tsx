/* BDH-1 C4 (wireframe bdh-1.html W5): Sửa tên khách / NCC — tên mới · báo tên gần giống (cùng một người? mở hồ sơ đó) · giữ tên cũ để tìm
   (khách: "tên gọi khác", NCC: "Tên gợi nhớ") · lịch sử đổi tên (máy chủ, từ nhật ký sửa). Ctrl+Enter lưu · Esc huỷ. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, MOCK } from '../lib/api';
import { norm } from '../lib/search';
import { Modal } from './Modal';

/* gộp tên cũ vào ô tên gọi khác (không trùng, giới hạn độ dài máy chủ) */
export const keepAlias = (alias: string | undefined, old: string, max: number) => {
  const xs = (alias ?? '').split(/\s*;\s*/).filter(Boolean);
  return (xs.some((x) => norm(x) === norm(old)) ? xs : [...xs, old]).join('; ').slice(0, max);
};
/* tên gần giống: trùng sau bỏ dấu, hoặc một tên chứa tên kia (≥ 4 ký tự) */
export const nearName = (a: string, b: string) => { const x = norm(a).replace(/\s+/g, ' ').trim(), y = norm(b).replace(/\s+/g, ' ').trim(); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))); };

export function RenameModal({ kind, id, name, alias, others, onOpen, onSave, onClose }: {
  kind: 'kh' | 'ncc'; id: string; name: string; alias?: string; others: { id: string; name: string; sub?: string }[];
  onOpen?: (id: string) => void; onSave: (name: string, alias: string | undefined) => Promise<void>; onClose: () => void;
}) {
  const [n, setN] = useState(name), [keep, setKeep] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const hist = useQuery({ queryKey: ['names', kind, id], queryFn: () => api.get<{ at: string; by: string; o: string; n: string }[]>(`sales/names?k=${kind}&id=${encodeURIComponent(id)}`), enabled: !MOCK });
  const t = n.trim(), same = t === name.trim(), dup = t && !same ? others.filter((x) => x.id !== id && nearName(t, x.name)).slice(0, 3) : [];
  const save = async () => {
    if (!t) { setErr('Nhập tên mới'); document.getElementById('nm-new')?.focus(); return; }
    if (t.length > 120) { setErr('Tên tối đa 120 ký tự'); return; }
    if (same) { onClose(); return; }
    setBusy(true); setErr('');
    try { await onSave(t, keep ? keepAlias(alias, name, kind === 'kh' ? 200 : 120) : alias); onClose(); }
    catch (e) { setErr('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); setBusy(false); }
  };
  const lb = kind === 'kh' ? 'khách' : 'NCC';
  return (
    <Modal size="sm" title={'Sửa tên ' + lb} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ <kbd>Esc</kbd></button><button className="btn pri flex-1" data-testid="nm-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>LƯU TÊN <kbd>Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="nm-box" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (e.target as HTMLElement).id === 'nm-new')) { e.preventDefault(); void save(); } }}>
        <div><label className="lbl" htmlFor="nm-old">Tên đang dùng</label><input id="nm-old" className="fld" value={name} disabled /></div>
        <div><label className="lbl" htmlFor="nm-new">Tên mới *</label><input id="nm-new" className="fld" autoFocus maxLength={120} value={n} onChange={(e) => { setN(e.target.value); setErr(''); }} /></div>
        {dup.length > 0 && <div className="alert warn !block" data-testid="nm-dup">Đã có {lb} tên gần giống:{dup.map((x) => <div key={x.id} className="flex flex-wrap items-center gap-1.5 mt-1 min-w-0">
          <b className="break-words min-w-0">{x.name}</b>{x.sub && <span className="text-muted">{x.sub}</span>}{onOpen && <button className="btn sm" onClick={() => { onClose(); onOpen(x.id); }}>Mở hồ sơ đó</button>}</div>)}
          <span className="text-[11.5px] text-muted">Cùng một người thì gộp hồ sơ{kind === 'kh' ? ' ở Đối tác › Gộp' : ''}; khác người vẫn lưu được.</span></div>}
        <label className="flex items-start gap-2 min-h-8 cursor-pointer"><input type="checkbox" id="nm-keep" className="size-4 mt-0.5" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span>Giữ tên cũ để tìm <span className="text-muted">(gõ "{name}" vẫn ra · lưu vào {kind === 'kh' ? 'tên gọi khác' : 'Tên gợi nhớ'})</span></span></label>
        {alias && <div className="text-[11.5px] text-muted break-words">{kind === 'kh' ? 'Tên gọi khác' : 'Tên gợi nhớ'} đang có: {alias}</div>}
        {(hist.data?.length ?? 0) > 0 && <div className="border-l-[3px] border-fg pl-2 text-[12px]" data-testid="nm-hist"><b>Lịch sử đổi tên</b>
          {hist.data!.map((h, i) => <div key={i} className="break-words">{h.at} · {h.by}: "{h.o}" → "{h.n}"</div>)}</div>}
        {err && <div className="alert bad" role="alert" data-testid="nm-err">{err}</div>}
      </div>
    </Modal>
  );
}
