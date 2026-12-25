/* Đăng nhập (brd.md 4.31 AUTH-01..07, wireframe dang-nhap.html đã duyệt 2026-10-08).
   Màn đăng nhập phủ lên ứng dụng (không tháo App): khoá máy / đổi người / hết phiên đều giữ nguyên bill đang mở (AUTH-05). */
import { sure } from '../ui/Sure';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Delete, KeyRound, Lock, UserRoundCog, Users } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { shopName, store } from '../data/mock';
import { api, ApiErr, MOCK, setAccess, whenExpired, type Me } from '../lib/api';
import { LockGate } from '../ui/LockGate';
import type { Doc } from '../lib/docs';
import * as Drafts from '../lib/drafts';
import { flushed, hydrate, hydrateSales, prodApply, push, type CashSrv, type Catalog, type PurSrv, type Sales } from '../lib/sync';
import type { Customer } from '../lib/types';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { fmt as fmtN } from '../lib/pricing';
import { SoanPage } from '../sd/SoanPage';
import { KtPage } from '../svc/KtPage';
import { PermModal } from './PermModal';
import { get as offGet } from '../lib/offdb';
import { effApply, qLoad, qSend } from '../lib/offq';
import type { OffBills } from '../pos/usePos';
import { offEnter, offLeave, offNow, offReady, offStart, outSet, resume, useOff, vonClose } from '../lib/off';
import { OffLogin, reLogin } from '../pos/Off';
import { permSum } from '../lib/perms';

export interface UserRow extends Me { lock?: 'hard' | 'until'; until?: string; active?: boolean; phone?: string; wage?: number | null }
const ROLE = { chu: 'Chủ', nha: 'Người nhà', nv: 'Nhân viên' } as const;
const LAST = 'spos.last'; /* người dùng gần nhất của máy này (chỉ mã người, không phải bí mật) */
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');
const locked = (u?: UserRow) => !!u && (u.lock === 'hard' || (u.lock === 'until' && !!u.until && new Date(u.until) > new Date()));
/* giống backend core/pin.py: báo sớm, máy chủ vẫn kiểm lại */
export function weak(p: string) {
  if (!/^\d{6}$/.test(p)) return 'PIN phải đủ 6 số';
  if (new Set(p).size <= 2) return 'PIN yếu: lặp lại (111111, 121212…)';
  if ('0123456789012345'.includes(p) || '9876543210987654'.includes(p)) return 'PIN yếu: dãy liên tiếp';
  return '';
}
const errText = (e: unknown) => {
  if (!(e instanceof ApiErr)) return String(e);
  if (e.code === 'bad_pin') return `PIN không đúng · còn ${e.details.left} lần trước khi tạm khoá`;
  if (e.code === 'locked') return 'Tạm khoá đến ' + hm(e.details.until as string);
  return e.message;
};

interface Session { me: Me | null; lock: () => void; switchUser: () => void; changePin: () => void; users: () => void }
const Ctx = createContext<Session>({ me: null, lock() {}, switchUser() {}, changePin() {}, users() {} });
export const useSession = () => useContext(Ctx);

/* ---------- bàn phím PIN dùng chung: 6 chấm + bàn phím số trên màn; gõ số trên bàn phím thật ---------- */
function Dots({ n }: { n: number }) {
  return (
    <div className="flex gap-2.5" role="img" aria-label={`Đã gõ ${n}/6 số`} data-testid="dots">
      {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`size-5 rounded-full border-2 border-text ${i < n ? 'bg-text' : ''}`} />)}
    </div>
  );
}
function Pad({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 w-[228px] max-sm:w-full" data-testid="kp">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" className="btn h-14 text-xl font-bold" onClick={() => onKey(d)}>{d}</button>)}
      <button type="button" className="btn h-14 text-lg" aria-label="Xoá hết" onClick={() => onKey('C')}>C</button>
      <button type="button" className="btn h-14 text-xl font-bold" onClick={() => onKey('0')}>0</button>
      <button type="button" className="btn h-14" aria-label="Xoá một số" onClick={() => onKey('B')}><Delete /></button>
    </div>
  );
}
/* gõ PIN: trả hàm nhận phím; đủ 6 số gọi done */
function usePin(done: (pin: string) => void) {
  const [v, setV] = useState('');
  const key = (k: string) => setV((x) => {
    const n = k === 'C' ? '' : k === 'B' ? x.slice(0, -1) : x.length < 6 ? x + k : x;
    if (n.length === 6 && x.length < 6) setTimeout(() => done(n));
    return n;
  });
  return { v, setV, key };
}
const pinKeys = (key: (k: string) => void) => (e: KeyboardEvent) => {
  if (/^[0-9]$/.test(e.key)) { e.preventDefault(); key(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); key('B'); }
};

/* ---------- màn đăng nhập ---------- */
function Login({ lockMe, onIn, onOff, onUp }: { lockMe: Me | null; onIn: (u: Me, pin: string) => void; onOff: (p: { id: number; name: string }) => Promise<void>; onUp: () => void }) {
  /* OFF-1: không tới được máy chủ → chờ tối đa 8 giây rồi hiện màn mã mất kết nối; tự hỏi lại mỗi 5 giây */
  const q = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('auth/users', 8000), retry: false, networkMode: 'always', refetchInterval: (x) => (x.state.status === 'error' ? 5000 : false) });
  const wasDown = useRef(false), up = useRef(onUp); up.current = onUp;
  useEffect(() => { if (q.isError) wasDown.current = true; else if (q.isSuccess && wasDown.current) { wasDown.current = false; up.current(); } }, [q.isError, q.isSuccess]);
  const last = Number(localStorage.getItem(LAST) || 0);
  const list = (q.data ?? []).filter((u) => !u.nl).sort((a, b) => +(b.id === last) - +(a.id === last));
  const [sel, setSel] = useState<number>(lockMe?.id ?? last);
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [unl, setUnl] = useState<UserRow | null>(null);
  const cur = list.find((u) => u.id === sel) ?? list[0];
  const box = useRef<HTMLDivElement>(null);
  const pin = usePin(async (p) => {
    if (!cur) return;
    setBusy(true);
    try {
      const r = await api.post<{ access: string; user: Me }>('auth/pin', { user: cur.id, pin: p });
      setAccess(r.access); outSet(false);
      localStorage.setItem(LAST, String(r.user.id));
      onIn(r.user, p);
    } catch (e) {
      setMsg(errText(e));
      if (e instanceof ApiErr && /locked/.test(e.code)) q.refetch();
    } finally { setBusy(false); pin.setV(''); }
  });
  const pick = (id: number) => { setSel(id); pin.setV(''); setMsg(''); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (document.querySelector('[data-modal]') || busy || q.isError) return; /* OFF-1: đang gõ mã mất kết nối */
      if (/^Arrow/.test(e.key) && list.length) {
        e.preventDefault();
        const g = document.getElementById('ucards'), c = g?.firstElementChild as HTMLElement | null;
        const cols = g && c ? Math.max(1, Math.round(g.offsetWidth / c.offsetWidth)) : 1;
        const i = list.findIndex((u) => u.id === cur?.id) + ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>)[e.key];
        pick(list[(i + list.length) % list.length].id);
        return;
      }
      if (e.key === 'Escape') { pin.key('C'); return; }
      if (!locked(cur)) pinKeys(pin.key)(e);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus(); }, []);
  const down = q.error instanceof ApiErr && q.error.code === 'offline';
  return (
    <div className="fixed inset-0 z-[60] overflow-auto bg-bg" role="dialog" aria-label="Đăng nhập" ref={box} tabIndex={-1} data-testid="login">
      <div className="mx-auto max-w-[760px] px-4 py-6">
        <h1 className="text-center text-[22px] font-bold m-0">{shopName() || 'Đăng nhập'}</h1>
        <p className="text-center text-muted mt-1 mb-4">{down ? 'Đang mất kết nối máy chủ' : `${store.quay} · chọn tên rồi gõ PIN 6 số`}</p>
        {lockMe && <div className="border-2 border-dashed border-line rounded-lg px-3 py-2 mb-3 text-center" data-testid="lockban">
          <Lock className="inline size-4 mr-1" /><b>Máy đã khoá</b> · bill đang mở giữ nguyên. {down ? 'Có máy chủ lại thì mở bằng PIN.' : `${lockMe.name} gõ PIN để mở lại, hoặc người khác đăng nhập.`}</div>}
        {q.isPending ? <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="skel">{[1, 2, 3, 4].map((i) => <div key={i} className="h-16 rounded-lg bg-surface-2 animate-pulse" />)}</div>
          : down ? <OffLogin shop={shopName()} onTry={() => void q.refetch()} onIn={onOff} />
          : q.isError ? <div className="border-2 border-line rounded-lg p-4 text-center" data-testid="down"><b>Không tải được danh sách người dùng.</b><br />{(q.error as Error).message}<br />
            <button className="btn mt-2" onClick={() => q.refetch()}>Thử lại</button></div>
          : !list.length ? <div className="border-2 border-line rounded-lg p-4 text-center" data-testid="empty"><b>Chưa có người dùng.</b><br />
            Người cài máy tạo tài khoản Chủ bằng lệnh <code>python manage.py adduser "Tên thật của chủ" --role chu</code> (gõ tên người, VD "Chú Tư", không gõ "Chủ") (xem hướng dẫn cài), sau đó Chủ thêm người khác ở ☰ › Người dùng.</div>
          : <>
            <div id="ucards" className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2" role="listbox" aria-label="Chọn người dùng">
              {list.map((u) => (
                <button key={u.id} role="option" aria-selected={u.id === cur?.id} data-u={u.id} onClick={() => pick(u.id)}
                  className={`text-left rounded-lg p-3 min-h-16 flex flex-col gap-1 cursor-pointer border-2 transition-colors ${u.id === cur?.id ? 'border-primary bg-surface-2' : 'border-line bg-surface hover:border-muted'}`}>
                  <b className="text-[16px]">{u.name}</b>
                  <span className="flex flex-wrap gap-1 text-[11.5px] text-muted items-center">{ROLE[u.role]}
                    {u.id === last && <span className="chip">gần nhất</span>}
                    {u.must_change && <span className="chip border-dashed">PIN tạm</span>}
                    {locked(u) && <span className="chip !bg-primary !text-primary-fg">{u.lock === 'hard' ? 'chờ Chủ mở khoá' : 'tạm khoá'}</span>}</span>
                </button>
              ))}
            </div>
            {cur && <div className="border-2 border-line rounded-xl mt-3 p-4 flex flex-col items-center gap-3 bg-surface" data-testid="pinbox">
              <div><b>{cur.name}</b> · {ROLE[cur.role]}</div>
              {locked(cur) ? <>
                <div className="border-2 border-text rounded px-3 py-1 font-semibold" role="alert" id="msg">{cur.lock === 'hard' ? 'Đã sai 10 lần · nhờ Chủ mở khoá' : 'Tạm khoá đến ' + hm(cur.until)}</div>
                <button className="btn" id="b-unlock" onClick={() => setUnl(cur)}><KeyRound />Chủ mở khoá cho {cur.name}…</button>
              </> : <>
                <Dots n={pin.v.length} />
                <div className={`min-h-[22px] text-center font-semibold ${msg ? 'border-2 border-text rounded px-3 py-0.5' : ''}`} role="alert" id="msg">{busy ? 'Đang kiểm tra…' : msg}</div>
                <Pad onKey={pin.key} />
                <p className="text-[11.5px] text-muted text-center m-0">Gõ số trên bàn phím hoặc bấm. Đủ 6 số tự đăng nhập. <kbd>←</kbd><kbd>→</kbd> đổi người · <kbd>⌫</kbd> xoá · <kbd>Esc</kbd> xoá hết</p>
              </>}
            </div>}
          </>}
      </div>
      {unl && <UnlockModal user={unl} owners={(q.data ?? []).filter((u) => u.role === 'chu')} onClose={() => { setUnl(null); q.refetch(); }} />}
    </div>
  );
}

/* AUTH-03: Chủ gõ PIN của mình → PIN tạm hiện một lần */
function UnlockModal({ user, owners, onClose }: { user: UserRow; owners: UserRow[]; onClose: () => void }) {
  const [owner, setOwner] = useState(owners[0]?.id), [tmp, setTmp] = useState(''), [msg, setMsg] = useState('');
  const pin = usePin(async (p) => {
    try { setTmp((await api.post<{ pin: string }>('auth/unlock', { owner, pin: p, user: user.id })).pin); } catch (e) { setMsg(errText(e).replace('PIN không đúng', 'PIN Chủ không đúng')); pin.setV(''); }
  });
  useEffect(() => {
    if (tmp) return;
    const k = pinKeys(pin.key);
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });
  return (
    <Modal size="sm" title={(user.lock ? 'Chủ mở khoá cho ' : 'Đặt lại PIN cho ') + user.name} onClose={onClose}
      footer={<button className="btn pri" onClick={onClose}>{tmp ? 'Xong' : 'Huỷ'}</button>}>
      <div className="flex flex-col items-center gap-3 text-center" data-testid="unlock">
        {tmp ? <>
          <p className="m-0">PIN tạm của <b>{user.name}</b>:</p>
          <p className="text-[32px] font-extrabold tracking-[8px] num m-0" id="tmp-pin">{tmp}</p>
          <p className="text-[12px] text-muted m-0">Đọc cho {user.name}. Chỉ hiện một lần. Đăng nhập bằng PIN này xong bắt buộc đặt PIN mới. Đã ghi nhật ký.</p>
        </> : <>
          {owners.length > 1 && <div className="flex gap-1 flex-wrap justify-center">{owners.map((o) => <button key={o.id} className={`btn sm ${o.id === owner ? 'pri' : ''}`} aria-pressed={o.id === owner} onClick={() => setOwner(o.id)}>{o.name}</button>)}</div>}
          <p className="m-0">{owners.length ? 'Chủ gõ PIN của mình để xác nhận' : 'Chưa có tài khoản Chủ'}</p>
          <Dots n={pin.v.length} />
          <div className="min-h-[20px] font-semibold" id="u-msg" role="alert">{msg}</div>
          <Pad onKey={pin.key} />
        </>}
      </div>
    </Modal>
  );
}

/* AUTH-04: đặt PIN mới (gõ 2 lần). force = đang dùng PIN tạm: không đóng được, chỉ Đăng xuất */
function ChangePin({ me, old, force, onDone, onOut }: { me: Me; old: string; force: boolean; onDone: () => void; onOut: () => void }) {
  const [step, setStep] = useState(old ? 1 : 0), [a, setA] = useState(''), [msg, setMsg] = useState(''), [cur, setCur] = useState(old);
  const pin = usePin(async (p) => {
    pin.setV('');
    setMsg('');
    if (step === 0) { setCur(p); setStep(1); return; }
    if (step === 1) { const w = weak(p) || (p === cur ? 'Trùng PIN cũ' : ''); if (w) setMsg(w); else { setA(p); setStep(2); } return; }
    if (p !== a) { setMsg('Hai lần gõ không khớp, gõ lại từ đầu'); setStep(1); return; }
    try { await api.post('auth/pin/change', { old: cur, new: p }); onDone(); } catch (e) { setMsg(errText(e)); setStep(old ? 1 : 0); }
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (force && e.key === 'Escape') e.stopImmediatePropagation(); pinKeys(pin.key)(e); };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  });
  return (
    <Modal size="sm" title={force ? `Đặt PIN mới cho ${me.name} (đang dùng PIN tạm)` : 'Đổi PIN của tôi'} onClose={force ? () => {} : onDone}
      footer={<button className="btn" onClick={force ? onOut : onDone}>{force ? 'Đăng xuất' : 'Huỷ'}</button>}>
      <div className="flex flex-col items-center gap-3 text-center" data-testid="chg">
        <p className="m-0 font-semibold">{['Gõ PIN hiện tại', 'Gõ PIN mới 6 số', 'Gõ lại PIN mới'][step]}</p>
        <Dots n={pin.v.length} />
        <div className="min-h-[20px] font-semibold" id="c-msg" role="alert">{msg}</div>
        <Pad onKey={pin.key} />
        <p className="text-[11.5px] text-muted m-0">Không dùng dãy liên tiếp (123456), lặp lại (111111), ngày sinh dễ đoán.</p>
      </div>
    </Modal>
  );
}

/* ND-1C2 (DUYỆT WIREFRAME ND-1 · kn-1.html): Chủ sửa tên tại chỗ — Enter / rời ô lưu, Esc trả tên cũ; trống / trùng → lỗi dưới ô, không lưu (máy chủ kiểm lại + ghi nhật ký) */
function NameCell({ u, me, onSaved }: { u: UserRow; me: Me; onSaved: () => void }) {
  const [v, setV] = useState(u.name), [err, setErr] = useState('');
  useEffect(() => setV(u.name), [u.name]);
  const save = async () => {
    const n = v.trim().replace(/\s+/g, ' ');
    if (n === u.name) { setV(n); setErr(''); return; }
    if (!n) { setErr('Cần tên'); return; }
    try { await api.patch('auth/staff/' + u.id, { name: n }); setErr(''); if (u.id === me.id) { me.name = n; store.user = n; } onSaved(); } catch (e) { setErr(errText(e)); }
  };
  return (
    <td className="py-1.5 pr-1 align-top w-[150px]">
      <input className="fld !h-8 font-semibold" data-un={u.id} aria-label={'Tên ' + u.name} maxLength={60} value={v} aria-invalid={!!err} aria-describedby={err ? 'ue' + u.id : undefined}
        onChange={(e) => setV(e.target.value)} onBlur={() => void save()}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } if (e.key === 'Escape' && (v !== u.name || err)) { e.stopPropagation(); setV(u.name); setErr(''); } }} />
      {err && <div id={'ue' + u.id} role="alert" className="text-danger text-[11.5px] font-semibold mt-0.5" data-ue={u.id}>{err}</div>}
    </td>
  );
}
/* AUTH-06 ☰ › Người dùng (chỉ Chủ) */
function UsersModal({ me, onClose }: { me: Me; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['staff'], queryFn: () => api.get<UserRow[]>('auth/staff') });
  const wq = useQuery({ queryKey: ['wage'], queryFn: () => api.get<{ all: number }>('auth/wage') }), wAll = wq.data?.all ?? 0; /* DV-12C2 */
  const [qu, setQu] = useState<UserRow | null>(null); /* QNV: hộp Quyền… */
  const [name, setName] = useState(''), [role, setRole] = useState<Me['role']>('nv'), [msg, setMsg] = useState(''), [tmp, setTmp] = useState<{ n: string; p: string } | null>(null), [unl, setUnl] = useState<UserRow | null>(null);
  const re = () => { q.refetch(); qc.invalidateQueries({ queryKey: ['users'] }); };
  const add = async (nl = false) => {
    try {
      const r = await api.post<{ user: Me; pin: string | null }>('auth/staff', nl ? { name, role: 'nv', nl: true } : { name, role });
      if (r.pin) setTmp({ n: r.user.name, p: r.pin }); else { setTmp(null); setMsg(`Đã lưu người làm ${r.user.name}: chọn được ở người giao / soạn / sửa / công, không đăng nhập`); }
      setName(''); re();
    } catch (e) { setMsg(errText(e)); }
  };
  const patch = async (u: UserRow, d: Record<string, unknown>) => { try { await api.patch('auth/staff/' + u.id, d); re(); if ('wage' in d) qc.invalidateQueries({ queryKey: ['partners'] }); return true; } catch (e) { setMsg(errText(e)); return false; } };
  return (
    <Modal size="xl" title="Người dùng" onClose={onClose} footer={<button className="btn pri" onClick={onClose}>Xong</button>}>
      <div data-testid="users">
        {tmp && <div className="border-2 border-text rounded-lg p-3 mb-3 text-center" role="status">PIN tạm của <b>{tmp.n}</b>: <b className="num text-[22px] tracking-[6px]" id="new-pin">{tmp.p}</b><br /><span className="text-[12px] text-muted">Chỉ hiện một lần. Đăng nhập xong bắt buộc đặt PIN mới.</span></div>}
        <div className="overflow-x-auto"><table className="w-full text-[13px] border-collapse min-w-[880px]">
          <thead><tr className="border-b border-line text-left"><th className="py-1.5">Tên (sửa được)</th><th>SĐT</th><th>Lương / giờ</th><th>Vai trò</th><th>Quyền</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{(q.data ?? []).map((u) => (
            <tr key={u.id} className={`border-b border-line ${u.active === false ? 'text-muted' : ''}`}>
              <NameCell u={u} me={me} onSaved={re} />
              {/* GN2-3: SĐT hiện trên phiếu giao khi người này đi giao (sửa tại chỗ, rời ô là lưu) */}
              <td><input className="fld !h-8 !w-[124px]" data-ph={u.id} inputMode="tel" aria-label={'SĐT ' + u.name} placeholder="09…" defaultValue={u.phone ?? ''}
                onBlur={(e) => { const v = e.target.value.trim(); if (v !== (u.phone ?? '')) void patch(u, { phone: v }); }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} /></td>
              {/* DV-12C2: chỉ để tính vốn công theo thời gian (không phải bảng lương); trống = mức chung; đổi chỉ áp HĐ sau */}
              <td><NumInput money className="fld !h-8 !w-[110px] text-right num" data-wg={u.id} aria-label={'Lương / giờ ' + u.name} placeholder={'chung ' + fmtN(wAll)} value={u.wage ?? null}
                onCommit={(v) => { if (v !== (u.wage ?? null)) void patch(u, { wage: v }).then((ok) => ok && setMsg(`Đã lưu lương / giờ ${u.name}: ${v ? fmtN(v) + 'đ' : 'theo mức chung'}`)); }} /></td>
              <td>{u.nl ? <span className="tag" data-nl={u.id}>không đăng nhập</span> : u.id === me.id ? ROLE[u.role] : <select className="fld !w-auto !h-8" aria-label={'Vai trò ' + u.name} value={u.role} onChange={(e) => patch(u, { role: e.target.value })}>
                {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</td>
              {/* P20: chỉ nhân viên; người soạn đăng nhập là vào thẳng màn Soạn đơn, không thấy giá / tổng / nợ, không thu tiền */}
              <td className="text-[12px]">{u.nl ? <span className="text-muted">chỉ để chọn: giao, soạn, sửa / BH, công</span> : u.role === 'nv' && <div className="flex flex-col">
                {/* NV-5: Kiểu nhân viên: Thường · Chỉ soạn đơn · Kỹ thuật (soạn hàng + sửa chữa / BH, không báo giá, không thu tiền) */}
                <span className="inline-flex flex-wrap gap-1" role="radiogroup" aria-label={'Kiểu nhân viên ' + u.name}>
                  {([['tg', 'Thường', !u.soan && !u.kt, { soan: false, kt: false }], ['soan', 'Chỉ soạn đơn', !!u.soan, { soan: true }], ['kt', 'Kỹ thuật', !!u.kt, { kt: true }]] as const).map(([k, t, on, b]) => (
                    <button key={k} type="button" role="radio" aria-checked={on} data-testid={'u-' + k} className={`btn sm !h-7 ${on ? 'pri' : ''}`} title={k === 'kt' ? 'Soạn hàng + tiếp nhận, đề nghị linh kiện, sửa chữa / BH · không báo giá, không thu tiền' : k === 'soan' ? 'Chỉ soạn đơn, không thu tiền' : undefined}
                      onClick={() => !on && patch(u, b)}>{t}</button>))}</span>
                {(u.soan || u.kt) && <label className="inline-flex gap-1 items-center"><input type="checkbox" data-testid="u-pv" checked={!!u.pv} onChange={(e) => patch(u, { pv: e.target.checked })} />Được xem giá bán</label>}
                {!u.soan && !u.kt && <span className="flex items-center gap-1.5 min-w-0 mt-0.5"><button className="btn sm" data-q={u.id} onClick={() => setQu(u)}>Quyền…</button>
                  <span className="truncate text-muted max-w-[180px]" data-sum={u.id} title={permSum(u.perms ?? [])}>{permSum(u.perms ?? [])}</span></span>}</div>}</td>
              <td className="whitespace-nowrap">{u.active === false ? 'Ngừng dùng' : u.nl ? 'Người làm' : u.lock === 'hard' ? 'Chờ mở khoá' : locked(u) ? 'Tạm khoá đến ' + hm(u.until) : u.must_change ? 'PIN tạm' : 'Đang dùng'}</td>
              <td className="text-right whitespace-nowrap">{u.id !== me.id && <>
                {u.active !== false && <button className="btn sm" onClick={() => setUnl(u)} title={u.nl ? 'Tạo PIN tạm: người này đăng nhập được từ nay' : undefined}>{u.nl ? 'Cho đăng nhập' : locked(u) ? 'Mở khoá' : 'Đặt lại PIN'}</button>}
                {u.active !== false && !u.nl && <button className="btn sm ghost ml-1" data-tonl={u.id} title="Bỏ PIN: người này không đăng nhập máy nữa, vẫn chọn được làm người giao / soạn / thợ / công"
                  onClick={() => void sure(`${u.name} thôi đăng nhập máy?`, { d: 'Bỏ PIN, vai trò thành Nhân viên; vẫn chọn được làm người giao, soạn, sửa, công.\nMuốn dùng lại: bấm "Cho đăng nhập".', ok: 'Thôi đăng nhập', bad: true }).then((y) => { if (y) void patch(u, { nl: true }).then((ok) => ok && setMsg(`Đã lưu: ${u.name} thành người làm không đăng nhập`)); })}>Thôi đăng nhập</button>}
                <button className="btn sm ghost ml-1" onClick={() => patch(u, { active: u.active === false })}>{u.active === false ? 'Dùng lại' : 'Ngừng dùng'}</button></>}</td>
            </tr>))}</tbody>
        </table></div>
        <div className="flex gap-2 items-end flex-wrap mt-3">
          <div className="min-w-0"><label className="lbl" htmlFor="w-all">Lương / giờ mức chung (tính vốn công)</label>
            <NumInput id="w-all" money className="fld !w-[150px] text-right num" value={wq.data?.all ?? null}
              onCommit={async (v) => { if (!v || v === wAll) return; try { await api.put('auth/wage', { all: v }); void wq.refetch(); qc.invalidateQueries({ queryKey: ['partners'] }); setMsg('Đã lưu lương / giờ mức chung: ' + fmtN(v) + 'đ'); } catch (e) { setMsg(errText(e)); } }} /></div>
          <div className="flex-1 min-w-[160px]"><label className="lbl" htmlFor="u-name">Thêm người: tên</label><input id="u-name" className="fld" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && void add()} /></div>
          <div><label className="lbl" htmlFor="u-role">Vai trò</label><select id="u-role" className="fld" value={role} onChange={(e) => setRole(e.target.value as Me['role'])}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <button className="btn pri" id="u-add" disabled={!name.trim()} onClick={() => void add()}>+ Thêm (máy tạo PIN tạm)</button>
          <button className="btn" id="u-add-nl" disabled={!name.trim()} title="Người trong tiệm không dùng máy (giao hàng, soạn hàng, thợ): không PIN, không hiện ở màn đăng nhập, không xem được vốn / giá nhập" onClick={() => void add(true)}>+ Người làm (không đăng nhập)</button>
        </div>
        {msg && <p className={`${msg.startsWith("Đã lưu") ? "text-success" : "text-danger"} text-[12px] mt-1`} role="alert" data-testid="u-msg">{msg}</p>}
        <p className="text-[11.5px] text-muted">Lương / giờ: chỉ Chủ thấy, chỉ để tính vốn công theo thời gian (POS Thêm công, Sửa chữa); không phải bảng lương, đổi chỉ áp cho HĐ sau. SĐT: hiện trên phiếu giao khi người đó đi giao. Ngừng dùng thay vì xoá (giữ nhật ký). Đặt lại PIN / mở khoá cần PIN của Chủ. Mọi thao tác ghi nhật ký.</p>
      </div>
      {unl && <UnlockModal user={unl} owners={[{ ...me }]} onClose={() => { setUnl(null); re(); }} />}
      {qu && <PermModal name={qu.name} perms={qu.perms ?? []} onClose={() => { setQu(null); setTimeout(() => document.querySelector<HTMLElement>(`[data-q="${qu.id}"]`)?.focus()); }}
        onSave={(p) => { const u = qu; setQu(null); void patch(u, { perms: p }).then((ok) => { if (ok) setMsg(`Đã lưu quyền ${u.name} · ${permSum(p)}`); setTimeout(() => document.querySelector<HTMLElement>(`[data-q="${u.id}"]`)?.focus()); }); }} />}
    </Modal>
  );
}

/* ---------- lớp phiên: đăng nhập → tải danh mục → ứng dụng; khoá / đổi người / hết phiên = phủ màn đăng nhập ---------- */
export function AuthGate({ children }: { children: ReactNode }) {
  const pos = usePos(), qc = useQueryClient();
  const [me, setMe] = useState<Me | null | undefined>(MOCK ? null : undefined);
  const [gate, setGate] = useState<'' | 'lock' | 'login'>(''), [dlg, setDlg] = useState<'' | 'pin' | 'users'>(''), [old, setOld] = useState('');
  const [ready, setReady] = useState(MOCK), off = useOff().mode;
  useEffect(() => {
    if (MOCK) return;
    void offReady().then(resume).then((u) => { setMe(u); if (!u) setGate('login'); }); /* OFF-1: đọc kho trên máy trước (có bản phần mềm mới đang chờ thì đổi luôn) */
    whenExpired(() => setGate('lock'));
  }, []);
  /* QNV: Chủ đổi quyền → máy nhân viên nhận trong ~1 phút, không cần đăng nhập lại (máy chủ đã kiểm ngay ở lệnh kế) */
  const mp = useQuery({ queryKey: ['me-perms', me?.id], queryFn: () => api.get<Me>('auth/me'), enabled: !MOCK && me?.role === 'nv' && !gate && !off, refetchInterval: 300_000 /* RT-1: quyền đổi → mảng nv (~3 giây); đây chỉ là lưới an toàn */ });
  useEffect(() => { if (mp.data) pos.setPerms(mp.data.perms ?? []); }, [mp.data]); // eslint-disable-line react-hooks/exhaustive-deps
  /* danh mục + (bước 7a) khách, sổ hoá đơn 90 ngày + (bước 7b) mua hàng + (bước 7c) báo giá / đơn đặt + (bước 7d) sổ quỹ hôm nay, kho nháp */
  const cat = useQuery({
    queryKey: ['catalog', me?.id, me?.role], enabled: !MOCK && !!me && !me.must_change && !me.soan && !me.kt && !gate && !off, staleTime: Infinity, retry: 1,
    queryFn: async () => {
      const [c, cs, s, pu, ds, ca, dr] = await Promise.all([api.get<Catalog>('catalog'), api.get<Customer[]>('sales/customers'), api.get<Sales>('sales/invoices?days=90'), api.get<PurSrv>('purchase'),
        api.get<Doc[]>('docs'), api.get<CashSrv>('cash'), api.get<Drafts.Drf[]>('drafts')]);
      const ob = offNow().dev ? await offGet<OffBills>('bills').catch(() => undefined) : undefined; /* OFF-1 Đợt 2 giỏ lúc mất kết nối */
      return { c, cs, s, pu, ds, ca, dr, ob };
    },
  });
  useEffect(() => {
    if (!cat.data || !me || off) return;
    hydrate(cat.data.c, me.name, pos.toast);
    pos.loadSales(cat.data.s.invoices, cat.data.s.rets, hydrateSales(cat.data.cs));
    prodApply([], cat.data.pu.lastBuy);
    pos.purLoad(cat.data.pu);
    pos.loadDocs(cat.data.ds);
    pos.loadCash(cat.data.ca);
    pos.cutLoad();
    Drafts.hydrate(cat.data.dr, pos.toast);
    pos.restoreBills(merge.current, cat.data.ob); merge.current = false;
    pos.setRole(me.role); pos.setPerms(me.perms ?? []);
    setReady(true); offStart(); void qSend(true);
  }, [cat.data]); // eslint-disable-line react-hooks/exhaustive-deps
  /* ghi danh mục sau mỗi thao tác (gõ / bấm / đổi ô), gom 400ms */
  useEffect(() => {
    if (MOCK || !ready) return;
    let t = 0;
    /* người dùng 2026-11-21 "ra / vào nhóm hàng chậm": bấm điều hướng (tab, menu, cột nhóm POS) không sửa gì → không dò 20.000 mã */
    const nav = (e: Event) => e.type === 'click' && !!(e.target as Element | null)?.closest?.('[role=tab], [role=tablist], nav, aside[aria-label="Nhóm hàng"], [data-nopush]');
    const f = (e: Event) => { if (nav(e)) return; clearTimeout(t); t = window.setTimeout(push, 400); };
    const ev = ['change', 'keyup', 'click'] as const;
    ev.forEach((x) => document.addEventListener(x, f, true));
    return () => ev.forEach((x) => document.removeEventListener(x, f, true));
  }, [ready]);
  const leave = useCallback(async (lock: boolean) => {
    const s = offNow();
    vonClose(); /* OFF-2: khoá máy / đổi người → ẩn giá vốn */
    if (!s.lost && !s.mode) { await push(); await flushed(); }
    await api.post('auth/logout', undefined, 8000).then(() => outSet(false), () => outSet(true)); /* OFF-1: chưa báo được máy chủ → có lại thì đăng xuất trước khi tự vào */
    setAccess('');
    qc.invalidateQueries({ queryKey: ['users'] });
    setGate(lock ? 'lock' : 'login');
  }, [qc]);
  /* Alt+U đổi người · Alt+L khoá máy (nút có phím trùng trên màn đang mở được ưu tiên) */
  useEffect(() => {
    if (MOCK || !me || gate) return;
    const k = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || !/^[ul]$/i.test(e.key)) return;
      setTimeout(() => { if (!e.defaultPrevented && !document.querySelector('[data-modal]')) leave(e.key.toLowerCase() === 'l'); });
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [me, gate, leave]);
  /* OFF-1 1E: vào bằng mã mất kết nối — nạp bản sao (không vốn) thay MỌI dữ liệu đang có trong trang, quyền nhân viên, không phiên */
  const merge = useRef(false);
  const offIn = async (p: { id: number; name: string }) => {
    merge.current = !Drafts.ready(); /* trang vừa mở lại: nháp giỏ ở máy chủ chưa đọc → vào lại bằng PIN thì gộp hai giỏ */
    const d = await offEnter(), ob = await offGet<OffBills>('bills').catch(() => undefined); await qLoad();
    setAccess(''); qc.clear();
    hydrate({ ...(d.base as Catalog), products: d.ps }, p.name, pos.toast);
    pos.loadSales([], [], hydrateSales(d.cs));
    pos.purLoad({ sup: [], rc: [], po: [], need: [], pc: [], tn: [], quotes: [], sug: [], open: {}, credit: {}, counts: [], lastBuy: {} } as unknown as PurSrv);
    pos.loadDocs([]); pos.loadCash({ docs: [], ck: [] });
    for (const b of offNow().q) effApply(b.eff); /* Đợt 2: tồn, nợ trừ lại các bill máy này bán mà chưa gửi */
    pos.cutLoad();
    pos.setRole('nv'); pos.setPerms([]); pos.offRestore(ob);
    setMe({ id: p.id, name: p.name, role: 'nv', must_change: false, perms: [] });
    setReady(true); setGate('');
  };
  useEffect(() => { reLogin.f = () => setGate('login'); }, []);
  const inn = (u: Me, pin: string) => {
    if (offNow().mode) { offLeave(); qc.removeQueries({ predicate: (x) => x.queryKey[0] !== 'users' }); setReady(false); } /* bỏ bản sao, tải đủ danh mục theo quyền thật */
    if (u.must_change) setOld(pin);
    if (me && u.id !== me.id) setReady(false);
    setMe(u);
    setGate('');
  };
  const s: Session = { me: me ?? null, lock: () => leave(true), switchUser: () => leave(false), changePin: () => setDlg('pin'), users: () => setDlg('users') };
  if (MOCK) return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
  const out = () => { setOld(''); leave(false); };
  const own = !!(me?.soan || me?.kt), sd = own && !me!.must_change && !gate; /* P20: người chỉ soạn đơn vào thẳng màn Soạn đơn · NV-5 kỹ thuật vào màn kỹ thuật (không tải danh mục có giá) */
  return (
    <Ctx.Provider value={s}>
      {sd && (me!.kt ? <KtPage key={me!.id} /> : <SoanPage key={me!.id} />)}
      {ready && !own && children}
      {ready && !own && <LockGate />}
      {me === undefined && <div className="fixed inset-0 grid place-items-center text-muted">Đang mở…</div>}
      {gate && me !== undefined && <Login lockMe={gate === 'lock' ? me ?? null : null} onIn={inn} onOff={offIn} onUp={() => { if (!me) void resume().then((u) => { if (u) inn(u, ''); }); }} />}
      {!gate && me && !me.must_change && !own && !ready && <div className="fixed inset-0 grid place-items-center text-muted" data-testid="loading">
        {cat.isError ? <div className="text-center">Không tải được danh mục: {(cat.error as Error).message}<br /><button className="btn mt-2" onClick={() => cat.refetch()}>Thử lại</button></div> : 'Đang tải danh mục…'}</div>}
      {!gate && me?.must_change && <ChangePin me={me} old={old} force onOut={out} onDone={() => { setOld(''); setMe({ ...me, must_change: false }); pos.toast('Đã đặt PIN mới'); }} />}
      {dlg === 'pin' && me && <ChangePin me={me} old="" force={false} onOut={() => setDlg('')} onDone={() => { setDlg(''); }} />}
      {dlg === 'users' && me && <UsersModal me={me} onClose={() => setDlg('')} />}
    </Ctx.Provider>
  );
}

/* ☰: phần người dùng của menu (bản thật) */
export function DrawerUser({ onClose }: { onClose: () => void }) {
  const s = useSession();
  if (!s.me) return null;
  const b = (id: string, Icon: typeof Lock, t: string, f: () => void, k?: string) => (
    <button id={id} className="flex w-full items-center gap-3 h-[38px] touch-44 px-3 rounded-lg font-medium text-[13px] cursor-pointer hover:bg-surface-2" onClick={() => { onClose(); f(); }}>
      <Icon className="size-4" strokeWidth={1.75} />{t}{k && <kbd className="ml-auto text-[11px] text-muted">{k}</kbd>}
    </button>
  );
  return (
    <div data-testid="drawer-user">
      {b('d-switch', UserRoundCog, 'Đổi người dùng', s.switchUser, 'Alt+U')}
      {b('d-lock', Lock, 'Khoá máy', s.lock, 'Alt+L')}
      {b('d-pin', KeyRound, 'Đổi PIN của tôi', s.changePin)}
      {s.me.role === 'chu' && b('d-users', Users, 'Người dùng…', s.users)}
    </div>
  );
}
