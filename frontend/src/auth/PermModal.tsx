/* QNV ("đồng ý QNV-C1…C5", wireframe quyen-nv.html · t131): hộp tick quyền một nhân viên — nhóm · mẫu nhanh Mới vào / Tin cậy / Tuỳ chỉnh ·
   khoá cứng (không tick được) · dòng "Sẽ đổi" · Space tick, ↑↓ chuyển ô, Ctrl+Enter lưu, Esc huỷ. Chỉ Chủ mở; máy chủ kiểm mã + ghi nhật ký. */
import { useEffect, useRef, useState } from 'react';
import { Modal, K } from '../ui/Modal';
import { LOCK, PERMS, PG, PNAME, TIN, type Perm } from '../lib/perms';

const eq = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
export function PermModal({ name, perms, onSave, onClose }: { name: string; perms: string[]; onSave: (p: Perm[]) => void; onClose: () => void }) {
  const [w, setW] = useState<Perm[]>(PERMS.filter((k) => perms.includes(k))), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLInputElement>('input[data-p]')?.focus(); }, []);
  const tpl = !w.length ? 'moi' : eq(w, TIN) ? 'tin' : 'tuy';
  const add = w.filter((k) => !perms.includes(k)), rm = PERMS.filter((k) => perms.includes(k) && !w.includes(k));
  const diff = add.length || rm.length ? 'Sẽ đổi: ' + [...add.map((k) => '+ ' + PNAME[k]), ...rm.map((k) => '− ' + PNAME[k])].join(' · ') : 'Chưa đổi gì';
  const save = () => onSave(PERMS.filter((k) => w.includes(k)));
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); save(); return; }
    const t = e.target as HTMLElement;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && t.matches('input[data-p]')) {
      e.preventDefault(); const xs = [...box.current!.querySelectorAll<HTMLInputElement>('input[data-p]')], i = xs.indexOf(t as HTMLInputElement);
      xs[Math.max(0, Math.min(xs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
    }
  };
  const seg = (v: 'moi' | 'tin' | 'tuy', t: string) => (
    <button key={v} role="radio" aria-checked={tpl === v} tabIndex={tpl === v ? 0 : -1} data-tpl={v} className={`px-2.5 py-1 text-[12.5px] whitespace-nowrap ${tpl === v ? 'bg-primary text-primary-fg' : 'hover:bg-surface-2'}`}
      onClick={() => { if (v === 'moi') setW([]); else if (v === 'tin') setW(TIN); }}>{t}</button>);
  return (
    <Modal size="md" title={`Quyền của ${name} · Nhân viên`} onClose={onClose}
      footer={<><span className="text-[11.5px] text-muted mr-auto max-sm:hidden">Space tick · ↑↓ chuyển ô · Ctrl+Enter lưu</span><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button>
        <button className="btn pri" data-testid="q-ok" onClick={save}>LƯU QUYỀN (Ctrl+Enter)</button></>}>
      <div ref={box} onKeyDown={keys} data-testid="q-dlg" className="text-[13px]">
        <div className="flex items-center gap-2 flex-wrap mb-2">Mẫu nhanh:
          <span role="radiogroup" aria-label="Mẫu quyền" className="inline-flex border border-line rounded-md overflow-hidden"
            onKeyDown={(e) => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); setW(tpl === 'tin' ? [] : TIN); }}>
            {seg('moi', 'Mới vào')}{seg('tin', 'Tin cậy')}{seg('tuy', 'Tuỳ chỉnh')}</span></div>
        {PG.map(([g, gt, xs]) => (
          <fieldset key={g} data-g={g} className="border border-line rounded-lg px-2.5 py-1.5 mb-2 min-w-0">
            <legend className="font-semibold px-1">{gt} <span className="text-muted font-normal text-[12px]" data-cnt>{xs.filter((x) => w.includes(x[0])).length}/{xs.length}</span></legend>
            <div className="grid sm:grid-cols-2 gap-x-3">
              {xs.map(([k, t, h]) => (
                <label key={k} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 items-start py-1 cursor-pointer">
                  <input type="checkbox" data-p={k} className="mt-0.5" checked={w.includes(k)} onChange={(e) => setW(e.target.checked ? [...w, k] : w.filter((x) => x !== k))} />
                  <span>{t}{h && <small className="block text-muted text-[11.5px]">{h}</small>}</span></label>))}
            </div>
          </fieldset>))}
        <fieldset data-testid="locked" className="border border-line rounded-lg px-2.5 py-1.5 mb-2 min-w-0 text-muted">
          <legend className="font-semibold px-1">Khoá cứng · không tick được</legend>
          <div className="grid sm:grid-cols-2 gap-x-3">
            {LOCK.map(([t, h]) => <label key={t} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 items-start py-1"><input type="checkbox" disabled className="mt-0.5" /><span>{t}<small className="block text-[11.5px]">{h}</small></span></label>)}
          </div>
        </fieldset>
        <div className="border border-dashed border-line rounded-md px-2 py-1 text-[12px]" data-testid="q-diff" aria-live="polite">{diff}</div>
      </div>
    </Modal>
  );
}
