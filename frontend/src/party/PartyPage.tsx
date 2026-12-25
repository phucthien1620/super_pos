/* DT-1 ☰ › Đối tác #/doi-tac (DUYỆT WIREFRAME DT-1 doi-tac.html, "đồng ý DT-C1"): 3 tab Khách hàng · Nhà cung cấp (dùng lại màn Mua hàng › NCC) ·
   Xe · nhà xe · thợ ngoài. Khách: tìm tên / mọi SĐT / tên người giữ số, chip lọc bật-tắt + Bỏ lọc, xếp nợ giảm dần; điện thoại: danh sách ↔ hồ sơ toàn màn (Esc).
   Hash: ?kh=<khách> mở hồ sơ · ?ncc=<NCC> tab NCC · ?xe tab xe · ?tao=<HĐ> tạo hồ sơ từ SĐT khách lẻ của HĐ (hộp Khách mới điền sẵn). */
import { Empty } from '../ui/Empty';
import { CName } from '../ui/CName';
import { tbC } from '../ui/tab';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Menu, Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { customers } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { GRA } from '../lib/items';
import { custHit, phonesOf, type Drv } from '../lib/party';
import { fmt } from '../lib/pricing';
import { dmy } from '../lib/pur';
import type { Customer } from '../lib/types';
import { CustNewModal } from '../pos/CustNew';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { SupTab } from '../pur/SupTab';
import { KeysBtn, usePageKeys } from '../ui/Keys';
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { CustDetail, type Sub } from './CustDetail';

type Tab = 'kh' | 'ncc' | 'xe';
const TABS: [Tab, string, string][] = [['kh', 'Khách hàng', 'Khách'], ['ncc', 'Nhà cung cấp', 'NCC'], ['xe', 'Xe · nhà xe · thợ ngoài', 'Xe · thợ']]; /* nhãn ngắn trên điện thoại: không cắt chữ */
const XK: Record<Drv['kind'], string> = { xe: 'Xe ngoài', nx: 'Nhà xe', th: 'Thợ ngoài' };
const hp = (k: string) => new RegExp(`[?&]${k}=([^&]+)`).exec(location.hash)?.[1];
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));

export function PartyPage() {
  const pos = usePos();
  const [tab, setTab] = useState<Tab>(() => (hp('ncc') ? 'ncc' : /[?&]xe/.test(location.hash) ? 'xe' : 'kh'));
  const [sel, setSel] = useState<string | null>(null), [sub0, setSub0] = useState<Sub | undefined>(), [g0, setG0] = useState<string>();
  const [q, setQ] = useState(''), [f, setF] = useState<Record<string, boolean>>({}), [, setV] = useState(0);
  const [drawer, setDrawer] = useState(false), [nw, setNw] = useState<{ name: string; phone: string } | null>(null), [prt, setPrt] = useState<PrintDoc | null>(null);
  const qc = useQueryClient(), refresh = () => setV((v) => v + 1);
  const arch = useQuery({ queryKey: ['cust-arch'], queryFn: () => api.get<Customer[]>('sales/customers?arch=1'), enabled: !MOCK && !!f.arch });
  /* hash (cả khi đang ở trang): ?kh= mở hồ sơ · ?ncc= tab NCC · ?tao=HĐ hộp Khách mới điền sẵn tên + SĐT khách lẻ của HĐ */
  useEffect(() => {
    const f = () => {
      if (!location.hash.startsWith('#/doi-tac?')) return;
      const kh = hp('kh'), no = hp('tao'), h = no && pos.hist.find((x) => x.no === no);
      if (kh) { setTab('kh'); setF({}); setQ(''); const sb = hp('sub'), g = hp('g'); setSub0(sb === 'role' || sb === 'no' ? sb : undefined); setG0(g ? decodeURIComponent(g) : undefined); setSel(decodeURIComponent(kh)); } /* KH-1C6: &sub=role mở tab Mua hộ / Giới thiệu · MHH-2: &sub=no&g= tab Công nợ lọc nhóm */
      if (hp('ncc')) { setSel(null); setTab('ncc'); return; } /* SupTab đọc ?ncc= khi mở, hash giữ tới lúc đó */
      if (h && h.wph) setNw({ name: h.wnm ?? '', phone: h.wph });
      history.replaceState(null, '', '#/doi-tac');
    };
    f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  usePageKeys([['Ctrl+Enter', 'Lưu hồ sơ / Cấn trừ'], ['Esc', 'Điện thoại: hồ sơ → danh sách']]);

  const gs = GRA(), base = f.arch ? arch.data ?? [] : customers.filter((c) => c.id !== 'walk' && c.type !== 'nv');
  const list = base.filter((c) => (!q.trim() || custHit(q.trim(), c)) && (!f.no || c.debt > 0) && (!f.vuot || (c.limit > 0 && c.debt > c.limit)) && (!f.tv || c.member)
    && (!gs.some((g) => f['g:' + g]) || f['g:' + c.group]) && (!f.cn && !f.tc || (c.kind === 'tc' ? f.tc : f.cn)) /* KHG-1 */).sort((a, b) => b.debt - a.debt || a.name.localeCompare(b.name, 'vi'));
  const owe = customers.filter((c) => c.id !== 'walk' && c.type !== 'nv' && c.debt > 0);
  const cur = sel ? base.find((c) => c.id === sel) ?? customers.find((c) => c.id === sel) ?? arch.data?.find((c) => c.id === sel) : undefined;
  const chips: [string, string][] = [['cn', 'Cá nhân'], ['tc', 'Tổ chức'], ['no', 'Đang nợ'], ['vuot', 'Vượt hạn mức'], ['tv', 'Thành viên'], ...gs.map((g): [string, string] => ['g:' + g, g]), ['arch', 'Lưu trữ']];
  const go = (t: Tab) => { setTab(t); if (t !== 'kh') setSel(null); };
  const openCust = (cid: string, sub?: 'hd') => { setTab('kh'); setF({}); setQ(''); setSub0(sub); setG0(undefined); setSel(cid); };

  return (
    <div className="flex flex-col h-dvh" onKeyDown={(e) => { if (e.key === 'Escape' && sel && innerWidth < 1024 && !document.querySelector('[data-modal]')) { e.preventDefault(); setSel(null); } }}>
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px] whitespace-nowrap max-sm:hidden">Đối tác</b>
        <div className="flex gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Đối tác">{TABS.map(([k, n, sh]) =>
          <button key={k} role="tab" data-tab={k} aria-selected={tab === k} aria-label={n} className={tbC(tab === k)} onClick={() => go(k)}><span className="max-sm:hidden">{n}</span><span className="sm:hidden">{sh}</span></button>)}</div>
        <span className="flex-1" />
        <a className="btn flex-none" href="#/" aria-label="Bán hàng"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className={`flex-1 min-h-0 p-2.5 ${tab === 'xe' || MOCK ? 'overflow-auto' : 'flex flex-col'}`} data-testid="dt"> {/* GY-C1: Khách / NCC cuộn trong cột, tổng nợ đứng yên ở chân */}
        {MOCK ? <p className="text-muted">Đối tác cần máy chủ (bản thật).</p>
          : tab === 'ncc' ? <SupTab onPay={(sid, nos) => { location.hash = `#/mua-hang?ncc=${sid}&do=pay${nos?.length ? '&nos=' + nos.join(',') : ''}`; }}
            onPn={(sid, late) => { location.hash = `#/mua-hang?ncc=${sid}&do=${late ? 'lt' : 'pn'}`; }} onPrint={setPrt} onCust={(cid) => openCust(cid)} />
          : tab === 'xe' ? <XeTab mgr={pos.can('xe_tho')} onCust={openCust} /> /* QNV: sửa / xoá xe, thợ */
          : <div className="flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] gap-3">
            <div className={`flex flex-col gap-1.5 min-w-0 min-h-0 ${cur ? 'max-lg:hidden' : ''}`}>
              <div className="flex gap-1.5">
                <input id="dt-q" className="fld flex-1 min-w-0" aria-label="Tìm khách" placeholder="Tìm tên · tên gợi nhớ · SĐT · MST" value={q} onChange={(e) => setQ(e.target.value)} />
                <button className="btn pri flex-none" data-testid="dt-new" onClick={() => setNw({ name: '', phone: '' })}><Plus />Khách mới</button>
              </div>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Lọc khách">
                {chips.map(([k, n]) => <button key={k} className={`btn sm whitespace-nowrap ${f[k] ? 'pri' : ''}`} aria-pressed={!!f[k]} data-f={k} onClick={() => setF({ ...f, [k]: !f[k] })}>{n}</button>)}
                {Object.values(f).some(Boolean) && <button className="btn ghost sm" data-f="clr" onClick={() => setF({})}>Bỏ lọc</button>}
              </div>
              <span className="text-[11.5px] text-muted" aria-live="polite" data-testid="dt-cnt">{list.length} khách · xếp nợ giảm dần</span>
              {arch.isError && <p className="alert bad m-0">{msg(arch.error)}</p>}
              <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-line bg-surface">
              <div className="flex-1 min-h-0 overflow-auto" role="listbox" aria-label="Khách hàng" data-testid="dt-list">
                {list.map((c) => { const over = c.limit > 0 && c.debt > c.limit;
                  return <button key={c.id} role="option" aria-selected={c.id === cur?.id} data-cid={c.id} title={c.name} onClick={() => { setSub0(undefined); setG0(undefined); setSel(c.id); }}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 w-full text-left px-2.5 py-2 border-b border-line last:border-0 cursor-pointer hover:bg-surface-2 ${c.id === cur?.id ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
                    <b className="min-w-0 [overflow-wrap:anywhere] line-clamp-2"><CName name={c.name} nick={c.nick} org={c.kind === 'tc'} /></b>
                    <span className={`num whitespace-nowrap justify-self-end ${over ? 'tag bad' : ''}`} data-debt>{c.debt ? fmt(c.debt) : '—'}</span>
                    <span className="truncate text-[11.5px] text-muted"><span className="whitespace-nowrap">{phonesOf(c)[0]?.n ?? 'chưa có SĐT'}</span> · {c.group}{c.member ? ' · thành viên' : ''}</span>
                    <span className="text-[11.5px] text-muted whitespace-nowrap justify-self-end">{c.limit > 0 ? `hạn mức ${fmt(c.limit)}` : ''}{c.limit > 0 && c.last ? ' · ' : ''}{c.last ? 'mua ' + dmy(c.last) : ''}</span>
                  </button>; })}
                {!list.length && <Empty testid="kh-none" title={q.trim() ? `Không có khách khớp "${q.trim()}"` : 'Không có khách trong phạm vi đang lọc'} act={<button className="btn" data-testid="kh-unf" onClick={() => { setQ(''); setF({}); }}>Bỏ lọc, xem tất cả khách</button>} />}
              </div>
              <div className="px-2.5 py-2 border-t-2 border-fg text-[12.5px] flex flex-wrap gap-x-2" data-testid="kh-tot">
                <span className="whitespace-nowrap">Tổng khách nợ: <b className="num text-[16px]">{fmt(owe.reduce((a, c) => a + c.debt, 0))}đ</b> · {owe.length} khách</span>
                {(q.trim() || Object.values(f).some(Boolean)) && <span className="whitespace-nowrap text-muted" data-testid="kh-ft">· theo bộ lọc: <b className="num text-fg">{fmt(list.reduce((a, c) => a + Math.max(0, c.debt), 0))}đ</b></span>}
              </div>
              </div>
            </div>
            <div className={`min-w-0 min-h-0 overflow-auto ${cur ? '' : 'max-lg:hidden'}`}>
              {cur ? <CustDetail key={cur.id + (g0 ?? '')} c={cur} sub0={sub0} g0={g0} onBack={() => setSel(null)} onSup={(sid) => { location.hash = '#/doi-tac?ncc=' + sid; }}
                onSaved={() => { refresh(); void qc.invalidateQueries({ queryKey: ['cust-arch'] }); }} />
                : <p className="text-muted">Chọn khách bên trái.</p>}
            </div>
          </div>}
      </div>
      {nw && <CustNewModal pre={nw} onClose={() => setNw(null)} onMade={(c) => { setNw(null); openCust(c.id, nw.phone ? 'hd' : undefined); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
    </div>
  );
}

/* Xe · nhà xe · thợ ngoài (DT-1) · DT-3 C4: + Thêm (mọi vai trò) · Sửa / Lưu trữ / Xoá (Chủ / Người nhà; Xoá chỉ khi chưa có việc) · ghi chú · cũng là khách (cả 3 loại).
   Hộp Giao hàng / Mua hàng › Nhà xe / Người làm vẫn thêm được như cũ. */
function XeTab({ mgr, onCust }: { mgr: boolean; onCust: (cid: string) => void }) {
  const qc = useQueryClient(), pos = usePos();
  const r = useQuery({ queryKey: ['drivers'], queryFn: () => api.get<Drv[]>('sales/drivers') });
  const [k, setK] = useState<Drv['kind'] | '' | 'arch'>(''), [ed, setEd] = useState<Drv | 'new' | null>(null), [del, setDel] = useState<Drv | null>(null);
  const set = (d: Drv[]) => { qc.setQueryData(['drivers'], d); void qc.invalidateQueries({ queryKey: ['xes'] }); void qc.invalidateQueries({ queryKey: ['ship-drv'] }); };
  const put = async (x: Drv, d: Partial<Drv>) => set(await api.put<Drv[]>('sales/drivers/' + x.id, d));
  const list = (r.data ?? []).filter((x) => (k === 'arch' ? x.arch : !x.arch && (!k || x.kind === k)));
  return (
    <div className="flex flex-col gap-2 max-w-[900px]" data-testid="dt-xe">
      <div className="flex flex-wrap gap-1 items-center">
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Lọc loại">
          {([['', 'Tất cả'], ['xe', 'Xe ngoài'], ['nx', 'Nhà xe'], ['th', 'Thợ ngoài'], ['arch', 'Lưu trữ']] as const).map(([x, n]) =>
            <button key={x} className={`btn sm flex-none whitespace-nowrap ${k === x ? 'pri' : ''}`} aria-pressed={k === x} data-xk={x} onClick={() => setK(x)}>{n}</button>)}</div>
        <button className="btn sm pri ml-auto flex-none" data-testid="xe-add" onClick={() => setEd('new')}><Plus />Thêm</button>
      </div>
      {r.isError && <p className="alert bad m-0">{msg(r.error)}</p>}
      <div className="rounded-lg border border-line bg-surface">
        {list.map((x) => <div key={x.id} data-x={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 px-2.5 py-2 border-b border-line last:border-0 text-[12.5px]">
          <b className="truncate" title={x.name}>{x.name}</b><span className="tag whitespace-nowrap">{XK[x.kind]}</span>
          <span className="col-span-2 text-[11.5px] text-muted"><span className="whitespace-nowrap">{x.phone || 'chưa có SĐT'}</span>{[x.plate, x.ben, x.tuyen].filter(Boolean).map((t) => ' · ' + t)}
            {' · '}<span className="whitespace-nowrap" data-viec>{x.mo ? x.mo + ' việc chưa xong' : x.viec ? 'không có việc dở' : 'chưa có việc'}</span>{x.last ? ` · gần nhất ${dmy(x.last)}` : ''}{x.note ? ' · ' + x.note : ''}</span>
          <span className="col-span-2 flex flex-wrap gap-1.5 items-center">
            {x.cid && <button className="btn sm max-w-full" data-tho-c onClick={() => onCust(x.cid)}><span className="truncate">là khách: {x.cname}{x.cdebt ? ` · khách nợ ${fmt(x.cdebt)}` : ''}{x.cong ? ` · công chưa trả ${fmt(x.cong)}` : ''}</span></button>}
            {mgr && <><button className="btn sm" data-ed={x.id} onClick={() => setEd(x)}>Sửa</button>
              <button className="btn sm" data-ar={x.id} onClick={() => void put(x, { arch: !x.arch }).then(() => pos.toast(x.arch ? 'Đã bỏ lưu trữ ' + x.name : 'Đã lưu trữ ' + x.name), (e) => pos.toast(msg(e)))}>{x.arch ? 'Bỏ lưu trữ' : 'Lưu trữ'}</button>
              <button className={`btn sm ${x.viec ? 'opacity-50 cursor-not-allowed' : ''}`} data-del={x.id} aria-disabled={!!x.viec} title={x.viec ? `Đã có ${x.viec} việc · dùng Lưu trữ` : 'Xoá hẳn (chưa có việc nào)'}
                onClick={() => (x.viec ? pos.toast(`Không xoá được ${x.name}: đã có ${x.viec} việc · dùng Lưu trữ (lịch sử còn nguyên)`) : setDel(x))}>Xoá</button></>}
          </span></div>)}
        {r.data && !list.length && <Empty title="Chưa có ai trong mục này">Thêm xe ngoài, nhà xe, thợ ngoài bằng nút thêm ở trên.</Empty>}
      </div>
      {ed && <XeEdit x={ed === 'new' ? null : ed} all={r.data ?? []} kind0={k && k !== 'arch' ? k : 'xe'} onClose={() => setEd(null)}
        onSave={async (d) => {
          if (ed === 'new') { const o = await api.post<{ id: string; drivers: Drv[] }>('sales/drivers?dt=1', d); set(o.drivers); pos.toast(`Đã thêm ${XK[d.kind!].toLowerCase()} ${d.name}`); }
          else { await put(ed, d); pos.toast(d.kind !== ed.kind ? `Đã đổi ${d.name} sang ${XK[d.kind!]}` : 'Đã lưu ' + d.name); }
          setEd(null);
        }} />}
      {del && <Modal fit sheet size="xs" title={'Xoá ' + XK[del.kind].toLowerCase() + ' · ' + del.name} onClose={() => setDel(null)}
        footer={<><button className="btn" onClick={() => setDel(null)}>Huỷ <kbd>Esc</kbd></button><button className="btn pri flex-1" autoFocus data-testid="xd-ok"
          onClick={() => void api.del<Drv[]>('sales/drivers/' + del.id).then((d) => { set(d); pos.toast('Đã xoá ' + del.name); setDel(null); }, (e) => { pos.toast(msg(e)); setDel(null); })}>Xoá hẳn</button></>}>
        <p className="text-[12.5px] m-0">Chưa có việc nào → xoá hẳn. Máy chủ ghi nhật ký (ai, lúc nào, thông tin cũ).</p>
      </Modal>}
    </div>
  );
}

/* thêm / sửa: ô theo loại · báo trùng SĐT cùng loại · SĐT trùng khách → gợi ý Liên kết (không tự gắn) · Cũng là khách: tìm tên / SĐT (↓ Enter) */
function XeEdit({ x, all, kind0, onClose, onSave }: { x: Drv | null; all: Drv[]; kind0: Drv['kind']; onClose: () => void; onSave: (d: Partial<Drv>) => Promise<void> }) {
  const [d, setD] = useState({ kind: x?.kind ?? kind0, name: x?.name ?? '', phone: x?.phone ?? '', plate: x?.plate ?? '', ben: x?.ben ?? '', tuyen: x?.tuyen ?? '', note: x?.note ?? '', cid: x?.cid ?? '' });
  const [err, setErr] = useState(''), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
  const p9 = d.phone.replace(/\D/g, '').slice(-9), cur = customers.find((c) => c.id === d.cid);
  const dup = p9.length === 9 ? all.find((y) => y.id !== x?.id && y.kind === d.kind && y.phone.replace(/\D/g, '').slice(-9) === p9) : undefined;
  const sug = !d.cid && p9.length === 9 ? customers.find((c) => phonesOf(c).some((p) => p.n.replace(/\D/g, '').slice(-9) === p9)) : undefined;
  const hits = q.trim() ? customers.filter((c) => !c.arch && custHit(q, c)).slice(0, 8) : [];
  const up = (v: Partial<typeof d>) => { setD({ ...d, ...v }); setErr(''); };
  /* DT-4: thêm mới chọn 3 loại; sửa chỉ xe ngoài ⇄ nhà xe (thợ ngoài có sổ công riêng: không đổi) */
  const ks: Drv['kind'][] | null = !x ? ['xe', 'nx', 'th'] : x.kind === 'th' ? null : ['xe', 'nx'], chg = !!x && d.kind !== x.kind;
  const go = async () => {
    if (busy) return;
    if (!d.name.trim()) { setErr('Gõ tên'); document.getElementById('xe-name')?.focus(); return; }
    if (dup) { setErr(`SĐT trùng ${XK[d.kind].toLowerCase()} "${dup.name}": mở dòng đó để sửa`); return; }
    setBusy(true);
    try { await onSave(d); } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  const lbl = 'text-[12px] text-muted block mb-0.5';
  const f = (k: 'name' | 'phone' | 'plate' | 'ben' | 'tuyen' | 'note', n: string, wide?: boolean) => <div className={wide ? 'col-span-2' : 'max-sm:col-span-2'}><label className={lbl} htmlFor={'xe-' + k}>{n}</label>
    <input id={'xe-' + k} className="fld" value={d[k]} autoFocus={k === 'name'} maxLength={k === 'note' ? 200 : undefined} onChange={(e) => up({ [k]: e.target.value })} /></div>;
  const pick = (cid: string) => { up({ cid }); setQ(''); setTimeout(() => document.getElementById('xe-unl')?.focus()); };
  return (
    <Modal ce fit size="sm" title={x ? 'Sửa · ' + XK[x.kind] : 'Thêm xe ngoài / nhà xe / thợ ngoài'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ <kbd>Esc</kbd></button><button className="btn pri flex-1" data-testid="xe-ok" disabled={busy} aria-busy={busy} onClick={() => void go()}>LƯU <kbd>Ctrl+Enter</kbd></button></>}>
      <div className="grid grid-cols-2 gap-2 text-[12.5px]" data-testid="xe-ed" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } }}>
        {ks ? <div className="col-span-2"><div className="flex gap-1" role="radiogroup" aria-label="Loại" data-testid="xe-kind" onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const v = ks[(ks.indexOf(d.kind) + (e.key === 'ArrowRight' ? 1 : ks.length - 1)) % ks.length];
          up({ kind: v }); (e.currentTarget.querySelector(`[data-xkind="${v}"]`) as HTMLElement | null)?.focus(); }}>{ks.map((v) =>
          <button key={v} role="radio" aria-checked={d.kind === v} tabIndex={d.kind === v ? 0 : -1} data-xkind={v} className={`btn sm flex-1 whitespace-nowrap max-sm:min-h-11 ${d.kind === v ? 'pri' : ''}`} onClick={() => up({ kind: v })}>{XK[v]}</button>)}</div>
          {x && <span className="block text-[11.5px] text-muted mt-0.5" data-testid="xe-kh">Đổi loại không đổi phiếu cũ<span className="max-sm:hidden"> · ←/→ đổi lựa chọn</span></span>}</div>
          : <div className="col-span-2"><span className={lbl}>Loại</span><span className="tag" data-testid="xe-th">Thợ ngoài · không đổi loại</span></div>}
        {chg && (x.mo ?? 0) > 0 && <p className="col-span-2 alert warn m-0" role="status" data-testid="xe-warn"><b>Đổi {XK[x.kind]} → {XK[d.kind]}.</b> Đang có {x.mo} việc chưa xong (phiếu giao / đơn mua / trả NCC): vẫn giữ đối tác này, hiện theo loại mới.</p>}
        {f('name', 'Tên', true)}{f('phone', 'SĐT')}
        {d.kind === 'xe' && f('plate', 'Biển số')}{d.kind === 'nx' && <>{f('ben', 'Bến')}{f('tuyen', 'Tuyến', true)}</>}
        {x && (d.kind === 'nx' ? d.plate : d.kind === 'xe' ? d.ben || d.tuyen : '') && <p className="col-span-2 text-[11.5px] text-muted m-0" data-testid="xe-keep">{d.kind === 'nx' ? `Biển số ${d.plate} vẫn lưu (ẩn), đổi lại Xe ngoài thì hiện lại.` : 'Bến, tuyến cũ vẫn lưu (ẩn), đổi lại Nhà xe thì hiện lại.'}</p>}
        {f('note', 'Ghi chú (không in cho khách)', true)}
        {dup && <p className="col-span-2 text-danger font-bold m-0" role="alert" data-testid="xe-dup">SĐT trùng {XK[d.kind].toLowerCase()} "{dup.name}"</p>}
        {sug && <div className="col-span-2 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-fg p-2" data-testid="xe-sug">
          <span className="min-w-0">SĐT trùng khách "{sug.name}": cùng một người?</span><button className="btn sm" data-testid="xe-lk" onClick={() => pick(sug.id)}>Liên kết</button></div>}
        <div className="col-span-2"><span className={lbl}>Cũng là khách <span className="text-[11px]">(liên kết, không gộp · trừ nợ chỉ cho công thợ)</span></span>
          {d.cid ? <div className="flex flex-wrap items-center gap-2"><span className="tag max-w-full truncate" data-testid="xe-cur">{cur?.name ?? d.cid}{cur ? ' · ' + (phonesOf(cur)[0]?.n ?? '') : ''}</span>
            <button className="btn sm" id="xe-unl" onClick={() => { up({ cid: '' }); setTimeout(() => document.getElementById('xe-q')?.focus()); }}>Bỏ liên kết</button></div>
            : <div className="relative"><input id="xe-q" className="fld" placeholder="Tìm tên / SĐT khách…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm khách để liên kết"
              onKeyDown={(e) => { if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); (document.querySelector('#xe-cl button') as HTMLElement | null)?.focus(); } }} />
              {hits.length > 0 && <div id="xe-cl" className="mt-1 flex flex-col rounded-lg border border-line max-h-40 overflow-auto" role="listbox" aria-label="Khách"
                onKeyDown={(e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const bs = [...e.currentTarget.querySelectorAll<HTMLElement>('button')], i = bs.indexOf(document.activeElement as HTMLElement), j = i + (e.key === 'ArrowDown' ? 1 : -1);
                  (j < 0 ? document.getElementById('xe-q') : bs[Math.min(j, bs.length - 1)])?.focus(); }}>
                {hits.map((c) => <button key={c.id} role="option" aria-selected={false} data-c={c.id} className="text-left px-2 min-h-9 border-b border-line last:border-0 hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 truncate"
                  onClick={() => pick(c.id)}>{c.name} · <span className="num">{phonesOf(c)[0]?.n ?? ''}</span></button>)}</div>}</div>}</div>
        {err && <p className="col-span-2 text-danger text-[12.5px] m-0" role="alert" data-testid="xe-err">{err}</p>}
      </div>
    </Modal>
  );
}
