import { askTxt } from '../ui/Sure';
import {
  ArrowLeftRight, ChartColumn, ChevronDown, Eye, FileSpreadsheet, FileText, HandCoins, ChevronRight, KeyRound, Landmark, ListChecks, Menu, Moon, Package, PackagePlus, Pause, Plus, Receipt,
  MonitorSmartphone, Search, Settings, ShieldCheck, ShoppingCart, Sun, Truck, Users, Warehouse, X, BookOpen, Database, Printer, TriangleAlert,
  Keyboard, AlarmClock, Wrench, FlaskConical } from 'lucide-react';
import { DUE, dueMin } from '../lib/when';
import { keysHelp, K } from '../ui/Modal';
import { KeysBtn } from '../ui/Keys';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { fmt } from '../lib/pricing';
import { store } from '../data/mock';
import { isOpen } from '../lib/docs';
import { cmdk } from '../ui/CmdK';
import { Drop, Item } from '../ui/Drop';
import type { Role } from '../lib/types';
import { usePos } from './usePos';
import { DrawerUser } from '../auth/Auth';
import { api, MOCK } from '../lib/api';
import { bkWarn, type BkState } from '../sys/DataPage';
import { CostCodeModal } from './CostCodeModal';
import { useMm } from '../lib/mm';
import { isOff, useOff } from '../lib/off';
import { chipOf, NEED, OffChip } from './Off';
import { nLate } from '../lib/due';
import { grpRem, shipTasks, useAskRem, useMoreTasks, useScRem, useShipRem } from './RemModal';
import { holdN } from '../lib/sc';
import { mixList } from '../lib/combo';
import { MixList } from '../items/MixList';
import { PackBox } from '../items/ComboBox';
import { Modal } from '../ui/Modal';

const ROLE: Record<Role, string> = { nv: 'Nhân viên', nha: 'Người nhà', chu: 'Chủ' };

function useTheme() {
  const sys = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const [dark, setDark] = useState(() => {
    try { const t = localStorage.getItem('spos.theme'); if (t) return t === 'dark'; } catch { /* không có localStorage */ }
    return sys();
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('spos.theme', dark ? 'dark' : 'light'); } catch { /* bỏ qua */ }
  }, [dark]);
  return [dark, () => setDark((d) => !d)] as const;
}

/* U6 (DUYỆT WIREFRAME POS · gọn giao diện): biểu tượng có chữ ngắn dưới; Bảng giá + Giỏ mẫu xuống cạnh ô tìm (P1); sáng / tối, mã chữ giá vốn vào menu người dùng.
   < 640px: chỉ còn ⌕ + Việc + menu người dùng (các nút khác nằm trong menu, phím Alt vẫn chạy) */
const PIN_K = 'spos.tb.pin.v1', PIN_MAX = 4;
const TB = 'relative flex flex-col items-center justify-center min-w-[50px] max-xl:min-w-11 max-xl:[&>span:not(.badge-dot):not(.due-dot)]:hidden h-11 px-1 rounded-lg text-[10.5px] font-medium leading-tight text-muted hover:bg-surface-2 hover:text-fg cursor-pointer transition-colors [&>svg]:size-[18px] [&>svg]:mb-0.5';
export function TopBar({ onMenu, onDelBill, onPur, onHist, onCash, onRem, onMm, onCopy, onDebt, onDocs }: { onMenu: () => void; onDelBill: (i: number) => void; onPur: () => void; onHist: () => void; onCash: () => void; onRem: () => void; onMm: () => void; onCopy: (i: number) => void; onDebt: () => void; onDocs: () => void }) {
  const pos = usePos();
  const [dark, toggleTheme] = useTheme();
  const [cc, setCc] = useState(false);
  /* SX-2 W4: nhãn "Cần trộn (n)" — Chủ / Người nhà / nhân viên có quyền Trộn (Q2); bấm → danh sách gọn, Trộn… ngay tại POS */
  const [mixO, setMixO] = useState(false), [mpk, setMpk] = useState<{ id: string; n: number } | null>(null), mixOk = pos.role !== 'nv' || pos.can('sx'), nMix = mixOk ? mixList().length : 0;
  const ships = useShipRem().data?.ships, ckSeen = useRef(new Set<string>());
  /* GN2-1: người giao bấm "Khách chuyển khoản" → báo ngay ở POS (Chủ / Người nhà), nút Xem mở Việc cần làm */
  useEffect(() => {
    if (!pos.can('ck_ok')) return;
    for (const x of ships ?? []) if (x.st === 'dang' && x.ckw && !ckSeen.current.has(x.no + ':' + x.ckw)) {
      ckSeen.current.add(x.no + ':' + x.ckw);
      pos.toast(`${x.no} · ${x.name} chuyển ${fmt(x.ckw)}đ · chờ xác nhận`, { label: 'Xem', ms: 15000, fn: onRem });
    }
  }, [ships]); // eslint-disable-line react-hooks/exhaustive-deps
  /* GH-2: phiếu chưa giao còn ≤ DUE phút tới giờ hẹn / đã trễ → chấm cạnh nút Việc; đếm lại mỗi 30 giây */
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  const due = (ships ?? []).filter((x) => x.st === 'cho' || x.st === 'dang').map((x) => ({ x, m: dueMin(x.when) })).filter((d): d is { x: typeof d.x; m: number } => d.m != null && d.m <= DUE).sort((a, b) => a.m - b.m);
  const dueT = due.map(({ x, m }) => `${x.no} ${x.name}: ${m < 0 ? 'trễ ' + -m + ' phút' : 'còn ' + m + ' phút tới giờ hẹn'}`).join(' · ');
  const offS = useOff(), chip = chipOf(offS), nSrv = isOff(offS); /* OFF-1 */
  const mmSt = useMm(), remT = grpRem([...pos.remList(), ...shipTasks(ships ?? [], pos.role !== 'nv', pos.can('ck_ok')), ...useMoreTasks()], pos.snz) /* DV-18: đếm theo dòng (phiếu SC gộp) */, nRem = remT.length + (useAskRem().data?.length ?? 0), nTre = nLate(remT) /* TRE: chấm đỏ có viền khi có việc đã trễ */, /* BH-1 · MH-2 */ /* GP-1: + phiếu giao */ nDocs = pos.docs.filter(isOpen).length; /* KH-4: + báo khách có hàng */
  const nHold = holdN(useScRem().data ?? [], pos.can('bg_sc')); /* DV-7B món cần người làm */
  /* B5 (DUYỆT WIREFRAME Hệ thống · Dữ liệu & sao lưu): quá 24 giờ chưa sao lưu / lỗi → chip đỏ, chỉ Chủ / Người nhà; bấm mở Dữ liệu & sao lưu */
  const bk = useQuery({ queryKey: ['backup'], enabled: !MOCK && pos.role !== 'nv', refetchInterval: 600_000, queryFn: () => api.get<BkState>('system/backup') }), bw = pos.role !== 'nv' ? bkWarn(bk.data) : null;
  const btns: [typeof Menu, string, string, string, () => void, number?][] = [
    /* P18 (bố cục 3c): Các quầy = bill đang mở ở máy khác + đơn chờ tính tiền; số = đơn chờ tính tiền */
    [MonitorSmartphone, 'Các quầy', 'w', 'Các quầy: đơn chờ tính tiền · bill đang mở ở máy khác (Alt+W)', onMm, mmSt.orders.length],
    [Receipt, 'Hoá đơn', 'o', 'Hoá đơn hôm nay · 7 · 30 ngày, đổi / trả (Alt+O)', onHist], [BookOpen, 'Sổ CT', 'y', 'Sổ chứng từ: hoá đơn, phiếu nhập, báo giá, thu/chi… mọi ngày (Alt+Y)', () => { location.hash = '#/so-chung-tu'; }],
    [Wrench, 'Sửa / BH', 'z', 'Món sửa / BH đang giữ · tiếp nhận mới (Alt+Z)', () => { location.hash = '#/?sc=hold'; }, nHold] /* GY-C1 · DV-7B: hộp Món đang giữ (Alt+Z lần nữa = tiếp nhận) */,
    [ArrowLeftRight, 'Thu/Chi', 't', 'Phiếu thu / chi ngoài bill (Alt+T)', onCash],
    [HandCoins, 'Thu nợ', 'd', 'Thu nợ (Alt+D)', onDebt], [FileText, 'Báo giá', 'q', 'Báo giá · Đơn đặt (Alt+Q)', onDocs, nDocs],
    [PackagePlus, 'Nhập hàng', 'n', 'Nhập hàng từ NCC ngay trên POS (Alt+N)', onPur],
  ];

  /* PSX-1: nút ghim (máy này) + nhóm gộp */
  const [pins, setPins] = useState<string[]>(() => { try { const v = JSON.parse(localStorage.getItem(PIN_K) || '[]'); return Array.isArray(v) ? v.slice(0, PIN_MAX) : []; } catch { return []; } });
  const pinTg = (k: string) => {
    const n = pins.includes(k) ? pins.filter((x) => x !== k) : pins.length >= PIN_MAX ? null : [...pins, k];
    if (!n) { pos.toast(`Ghim tối đa ${PIN_MAX} nút: bỏ ghim một nút trước`); return; }
    setPins(n); try { localStorage.setItem(PIN_K, JSON.stringify(n)); } catch { /* riêng tư */ }
  };
  const shown = btns.filter((b) => pins.includes(b[2]) || (b[2] === 'w' && (b[5] ?? 0) > 0));
  const G: [string, string, typeof Menu, string[]][] = [['thu', 'Thu tiền', HandCoins, ['d', 't']], ['tra', 'Tra cứu', Search, ['o', 'y', 'q', 'z', 'w']]];
  return (
    <header className="flex items-center gap-2 max-sm:gap-1 h-12 px-2.5 max-sm:px-1.5 bg-surface border-b border-line flex-none min-w-0">
      <button className="btn ghost ib" onClick={onMenu} aria-label="Mở menu chức năng" title="Menu"><Menu /></button><KeysBtn short />
      <div className="flex items-center gap-2 font-bold mr-1.5 flex-none max-sm:hidden">
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="hidden lg:inline text-[13px]">Bán hàng</b>
      </div>

      <div className="flex items-center gap-1.5 min-w-[96px] overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Các bill đang mở">{/* người dùng 2026-11-20: điện thoại / máy tính bảng dải bill bị bóp → viên bill giữ cỡ, dải cuộn ngang, luôn thấy ít nhất một bill */}
        {pos.bills.map((b, i) => {
          const on = b.id === pos.bill.id;
          return (
            /* P17: số cố định B3 · nhãn gợi nhớ (nhấp đúp) hoặc tên khách · số dòng · POS-12: chuột phải = sao chép giỏ */
            <div key={b.id} role="tab" aria-selected={on} tabIndex={0} data-testid="btab" title={`B${b.no}${b.held ? ` (đang giữ${b.heldAt ? ' từ ' + b.heldAt : ''})` : ''} · Alt+${i + 1} · nhấp đúp: đặt nhãn gợi nhớ · chuột phải: sao chép giỏ`}
              onClick={() => pos.goBill(i)} onKeyDown={(e) => e.key === 'Enter' && pos.goBill(i)} onContextMenu={(e) => { e.preventDefault(); onCopy(i); }}
              onDoubleClick={() => void askTxt(`Nhãn gợi nhớ cho B${b.no}`, b.label ?? '', { d: 'VD: áo xanh, xe tải. Để trống = tên khách.', ok: 'Lưu nhãn' }).then((v) => { if (v != null) pos.setLabel(i, v); })}
              className={`flex flex-none items-center gap-1.5 h-[30px] touch-44 pl-3 pr-1 rounded-full border text-xs whitespace-nowrap cursor-pointer transition-colors ${
                on ? 'bg-primary border-primary text-primary-fg font-semibold'
                  : `bg-surface-2 text-muted hover:border-muted ${b.held ? 'border-dashed border-muted' : 'border-line'}`}`}>
              <b>B{b.no}</b>{(b.label || b.cust.type !== 'walk') && <span className="max-w-[110px] truncate">· {b.label || b.cust.name.split(' – ')[0]}</span>}
              <em className="not-italic num grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] bg-current/15">{b.lines.length}</em>
              {b.held && !on && <Pause className="size-3.5" aria-label="đang giữ" />}
              {b.given0 && <span className="font-bold" data-testid="btab-cash" title={`Khách đã đưa ${b.given0.cash.toLocaleString('vi-VN')}đ, chưa thối`} aria-label="đang giữ tiền khách đã đưa">₫</span>}{/* PKH-1 */}
              <button className="hit grid place-items-center size-[22px] rounded-full hover:bg-current/20 cursor-pointer" aria-label={`Xoá bill B${b.no}`}
                title="Xoá bill này" onClick={(e) => { e.stopPropagation(); onDelBill(i); }}><X className="size-3.5" /></button>
            </div>
          );
        })}
      </div>
      <button className="btn ghost ib sm flex-none" onClick={pos.newBill} aria-label="Bill mới" title="Bill mới (F7 để giữ bill hiện tại)"><Plus /></button>

      <span className="flex-1" />
      <div className="flex items-center gap-0.5 flex-none" data-testid="topbar">
        {chip ? <span className="max-lg:hidden mr-1"><OffChip /></span> : <span className="inline-flex items-center gap-1.5 h-[26px] px-2.5 mr-1 rounded-full text-[11.5px] font-semibold text-success bg-success/10 max-lg:hidden"
          title="Đã kết nối máy chủ">
          <span className="size-2 rounded-full bg-success" /><span className="hidden 2xl:inline">Online</span>
        </span>}
        {bw && <a className={TB + ' !text-danger border-2 border-danger'} href="#/du-lieu" data-testid="bk-chip" title="Mở Hệ thống › Dữ liệu & sao lưu"><TriangleAlert /><span className="!inline">{bw}</span></a>}
        {nMix > 0 && <button className={TB + ' !text-fg'} data-testid="b-tron" aria-haspopup="dialog" aria-expanded={mixO} title="Hàng trộn sẵn / cỡ ra lẻ dưới tối thiểu: bấm để trộn / ra lẻ" aria-label={`Cần trộn / ra lẻ (${nMix})`} onClick={() => setMixO(true)}><FlaskConical /><span>Cần trộn</span><span className="badge-dot pri">{nMix}</span></button>}
        {mixO && <Modal size="sm" title="Cần trộn / ra lẻ" onClose={() => setMixO(false)}><MixList compact onMix={(id, n) => { setMixO(false); setMpk({ id, n }); }} /></Modal>}
        {mpk && <PackBox id={mpk.id} mode="d" n0={mpk.n} mgr={pos.role !== 'nv'} onClose={() => setMpk(null)} onDone={(no) => { setMpk(null); pos.toast(no + ' · đã trộn'); }} />}
        <button className={TB + ' max-lg:[&>span]:hidden max-sm:hidden'} onClick={() => cmdk.open()} title="Ô lệnh: gõ tên việc là mở (Ctrl+K)" aria-label="Ô lệnh Ctrl+K"><Search /><span>Ctrl+K</span></button>
        <button className={TB} data-k="j" onClick={onRem} title="Việc cần làm · duyệt (Alt+J)" aria-label={`Việc cần làm, ${nRem} việc${nTre ? `, ${nTre} đã trễ` : ''}${due.length ? `, ${due.length} phiếu giao gần hoặc trễ giờ hẹn` : ''}`}><ListChecks /><span>Việc</span>{nRem > 0 && <span className={`badge-dot ${nTre ? 'late' : 'pri'}`} data-testid="viec-n" data-late={nTre || undefined}>{nRem}</span>}{due.length > 0 && <span id="st-due" className={`due-dot ${due[0].m < 0 ? 'late' : 'soon'}`} title={dueT} aria-hidden>{/* ponytail: tooltip cho chuột; đọc màn hình đọc qua nhãn nút */}<AlarmClock className="!size-2.5" />{due.length}</span>}</button>
        {/* PSX-1 ("đồng ý" 2026-11-24, wireframe psx-1.html): gộp "Thu tiền ▾" + "Tra cứu ▾"; mỗi máy ghim tối đa 4 nút; Các quầy tự hiện khi có đơn chờ tính tiền.
            Phím Alt cũ giữ nguyên (nút ẩn → PosPage chạy thẳng). Nút Vốn chuyển xuống thanh công cụ lưới hàng */}
        {G.map(([gk, gl, GI, ks]) => { const it = btns.filter((b) => ks.includes(b[2])), n = it.filter((b) => !shown.includes(b)).reduce((x, b) => x + (b[5] ?? 0), 0);
          return <Drop key={gk} right testid={'tb-' + gk} title={(nSrv && gk !== 'thu' && offS.mode ? NEED + ' · ' : '') + it.map((b) => `${b[1]} (Alt+${b[2].toUpperCase()})`).join(' · ')} className={TB + ' max-sm:hidden' + (nSrv && gk !== 'thu' && offS.mode ? ' opacity-50' : '') /* OFF-1 Đợt 4: Thu nợ làm được khi mất kết nối; Sổ quỹ báo cần máy chủ khi bấm */}
            label={<><GI /><span>{gl} ▾</span>{n > 0 && <span className="badge-dot pri">{n}</span>}</>}>
            {it.map(([I, l, k, , f, c]) => <Item key={k} k={'Alt+' + k.toUpperCase()} testid={'tm-' + k} onClick={f}><I />{l}{!!c && <b className="num"> ({c})</b>}</Item>)}
            {gk === 'tra' && <div className="border-t border-line mt-1 pt-1.5 px-2.5 pb-1 text-[12px]" data-testid="tb-pins"><div className="text-[11px] text-muted mb-1">Ghim lên thanh trên (máy này, tối đa {PIN_MAX})</div>
              {btns.map(([I, l, k]) => <label key={k} className="flex items-center gap-2 min-h-8 cursor-pointer"><input type="checkbox" id={'pin-' + k} checked={pins.includes(k)} onChange={() => pinTg(k)} /><I className="size-3.5" />{l}</label>)}</div>}
          </Drop>; })}
        {shown.map(([I, l, k, t, f, n]) => (
          <button key={k} className={TB + ' max-sm:hidden'} data-k={k} data-testid={k === 'w' ? 'b-mm' : undefined} title={t} aria-label={l} onClick={f}><I /><span>{l}</span>{!!n && <span className="badge-dot pri">{n}</span>}</button>
        ))}
        <Drop right testid="umenu" title={`${store.quay} · ${store.ca} · menu người dùng`} className="flex items-center justify-center gap-2 h-9 min-w-11 touch-44 pl-1 pr-2 ml-1 rounded-full border border-line bg-surface text-left cursor-pointer hover:bg-surface-2"
          label={<>
            <span className="grid place-items-center size-7 rounded-full bg-surface-2 font-bold text-[11px]">{store.user[0]}</span>
            <span className="hidden xl:block leading-tight"><b className="block text-[12.5px]">{store.user}</b><small className="block text-[10.5px] text-muted">{store.quay} · {ROLE[pos.role]}</small></span>
            <ChevronDown className="size-3.5 text-muted max-sm:hidden" />
          </>}>
          <div className="sm:hidden flex flex-col border-b border-line pb-1 mb-1">
            {btns.map(([I, l, k, , f, n]) => <Item key={k} k={'Alt+' + k.toUpperCase()} onClick={f}><I />{l}{!!n && ` (${n})`}</Item>)}
            {pos.canEye && <Item onClick={pos.toggleCost}><Eye />Xem vốn / lãi</Item>}
          </div>
          <div className="hidden sm:block lg:hidden border-b border-line pb-1 mb-1"><Item k="Alt+W" onClick={onMm}><MonitorSmartphone />Các quầy{mmSt.orders.length > 0 && ` (${mmSt.orders.length})`}</Item><Item k="Alt+Z" onClick={() => { location.hash = '#/?sc=hold'; }}><Wrench />Sửa / BH đang giữ{nHold > 0 && ` (${nHold})`}</Item></div> {/* màn 640–1023: thanh trên không đủ chỗ */}
          <Item onClick={toggleTheme} testid="theme">{dark ? <Sun /> : <Moon />}{dark ? 'Giao diện sáng' : 'Giao diện tối'}</Item>
          {pos.canCost && <Item onClick={() => setCc(true)}><KeyRound />Mã chữ giá vốn · hạn đổi / trả</Item>}
          <Item onClick={onMenu}><Menu />Menu chức năng · đổi người</Item>
        </Drop>
      </div>
      {cc && <CostCodeModal onClose={() => setCc(false)} />}
    </header>
  );
}

/* MOD-01: 11 module; nhân viên ngoài chỉ thấy mục có nv */
/* MNU-1 (DUYỆT WIREFRAME mnu-1.html, "đồng ý" 2026-11-24): menu chia nhóm · [biểu tượng, tên, đường dẫn, 1 = nhân viên ngoài cũng thấy] ·
   "Nhập hàng trên POS" thành nút "+ Nhập" trên dòng Mua hàng · Nhân sự ẩn tới khi có màn · Hệ thống thu gọn (máy nhớ), nhân viên không thấy */
const NAVG = [
  ['Bán hàng', [[ShoppingCart, 'Bán hàng', '#/', 1], [FileText, 'Báo giá · Đặt hàng', '#/bao-gia', 1], [Truck, 'Giao nhận', '#/giao-nhan', 1], [ShieldCheck, 'Dịch vụ (sửa / BH)', '#/dich-vu', 1] /* DV-C1 */]],
  ['Hàng & kho', [[Package, 'Hàng hoá', '#/hang-hoa', 0], [Warehouse, 'Kho', '#/kho', 1] /* K1 */, [PackagePlus, 'Mua hàng', '#/mua-hang', 1]]],
  ['Tiền & sổ sách', [[Landmark, 'Sổ quỹ', '#/so-quy', 0] /* F1 */, [BookOpen, 'Sổ chứng từ · Alt+Y', '#/so-chung-tu', 1] /* Lát C · B8 */, [ChartColumn, 'Báo cáo', '#/bao-cao', 0] /* R1 */]],
  ['Đối tác', [[Users, 'Đối tác', '#/doi-tac', 1] /* DT-1 */]],
] as const;
const SYS = [[Settings, 'Cài đặt cửa hàng', '#/cai-dat'], [Printer, 'Mẫu in', '#/mau-in'], [FileSpreadsheet, 'Nhập / xuất Excel', '#/nhap-xuat'], [Database, 'Dữ liệu & sao lưu', '#/du-lieu']] as const;
const SYSK = 'spos.nav.sys';

export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pos = usePos();
  const [cc, setCc] = useState(false);
  const inSys = SYS.some((x) => (location.hash || '#/').startsWith(x[2]));
  const [sys0, setSys0] = useState(() => { try { return localStorage.getItem(SYSK) === '1'; } catch { return false; } }), sysOn = sys0 || inSys;
  const setSys = (v: boolean) => { setSys0(v); try { localStorage.setItem(SYSK, v ? '1' : '0'); } catch { /* riêng tư */ } };
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open, onClose]);
  const here = location.hash || '#/';
  const item = (Icon: typeof Menu, label: string, to: string, on = !!to && (to === '#/' ? here === '#/' : here.startsWith(to))) => (
    <button key={label} data-nav aria-current={on || undefined} onClick={() => { if (to) location.hash = to; else pos.toast(label + ': chưa có wireframe duyệt'); onClose(); }}
      className={`flex flex-1 min-w-0 w-full items-center gap-3 h-[38px] touch-44 px-3 rounded-lg font-medium text-[13px] text-left cursor-pointer ${on ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
      <Icon className="size-4" strokeWidth={1.75} /><span>{label.split(' · Alt')[0]}{label.includes(' · Alt') && <K>{'Alt' + label.split(' · Alt')[1]}</K>}</span>
    </button>
  );
  return (
    <>
      <div className={`fixed inset-0 z-40 bg-black/35 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} onClick={onClose} />
      <aside aria-label="Menu chức năng" aria-hidden={!open} inert={!open}
        className={`fixed inset-y-0 left-0 z-[41] w-[300px] max-w-[86vw] flex flex-col bg-surface border-r border-line shadow-[var(--sh-lg)] transition-transform duration-200 ease-out ${open ? '' : '-translate-x-[102%]'}`}>
        <div className="flex items-center justify-between h-12 px-2.5 border-b border-line">
          <div className="flex items-center gap-2 font-bold"><span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>Super POS</div>
          <button className="btn ghost ib" onClick={onClose} aria-label="Đóng menu"><X /></button>
        </div>
        <nav className="flex-1 overflow-auto p-2" onKeyDown={(e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const xs = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-nav]')], i = xs.indexOf(document.activeElement as HTMLElement); e.preventDefault(); xs[(i + (e.key === 'ArrowDown' ? 1 : xs.length - 1)) % xs.length]?.focus(); }}>
          {NAVG.map(([g, xs]) => { const v = xs.filter((x) => x[3] || pos.role !== 'nv'); if (!v.length) return null;
            return <div key={g} role="group" aria-label={g}><div className="px-3 pt-2.5 pb-0.5 text-[11px] font-semibold text-muted uppercase tracking-wide">{g}</div>
              {v.map(([I, l, to]) => to === '#/mua-hang' ? <div key={l} className="flex items-center gap-1">{item(I, l, to)}
                <button data-nav data-testid="dr-pur" title="Nhập hàng ngay trên màn đang đứng (Alt+N)" className="btn sm flex-none mr-1 whitespace-nowrap" onClick={() => { location.hash = '#/?pur=1'; onClose(); }}><Plus />Nhập<span className="max-sm:hidden"> · Alt+N</span></button></div> : item(I, l, to))}</div>; })}
          {pos.role !== 'nv' && <><hr className="border-line my-2 mx-1" />
            <button data-nav data-testid="dr-sys" aria-expanded={sysOn} onClick={() => setSys(!sysOn)} className="flex w-full items-center gap-3 h-[38px] touch-44 px-3 rounded-lg font-medium text-[13px] cursor-pointer hover:bg-surface-2">
              <Settings className="size-4" strokeWidth={1.75} /><span className="flex-1 text-left">Hệ thống</span>{sysOn ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</button>
            {sysOn && <div className="pl-4" role="group" aria-label="Hệ thống">{SYS.map(([I, l, to]) => item(I, l, to))}</div>}</>}
          <hr className="border-line my-2 mx-1" />
          <button id="dr-keys" onClick={() => { onClose(); setTimeout(() => keysHelp.open(), 250); }} className="flex w-full items-center gap-3 h-[38px] touch-44 px-3 rounded-lg font-medium text-[13px] cursor-pointer hover:bg-surface-2">
            <Keyboard className="size-4" strokeWidth={1.75} />Phím tắt của màn này <kbd className="ml-auto text-[11px] text-muted">F1</kbd></button>
          {!MOCK && <><hr className="border-line my-2 mx-1" /><DrawerUser onClose={onClose} /></>}
        </nav>
        <div className="p-3 text-xs text-muted border-t border-line space-y-2">
          <div>{store.quay} · {store.ca} · {store.user} ({ROLE[pos.role]})<br />Đồng bộ: 0 chờ · máy in K80 sẵn sàng</div>
          {MOCK && <label className="flex items-center gap-2">Vai trò (dữ liệu giả)
            <select className="fld !w-auto !h-7" value={pos.role} onChange={(e) => pos.setRole(e.target.value as Role)}>
              {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>}
        </div>
      </aside>
      {cc && <CostCodeModal onClose={() => setCc(false)} />}
    </>
  );
}
