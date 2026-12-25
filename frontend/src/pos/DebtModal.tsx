/* Thu nợ khách (Alt+D) — DUYỆT WIREFRAME POS bán hàng (pos.html openDebt / renderDebt / debtOk) · bước 7a lưu máy chủ.
   Chọn khách còn nợ → HĐ còn nợ cũ trước (gạch tự động hoặc gõ tay từng HĐ) → khách trả nhiều hình thức + giảm / xoá nợ (cần duyệt)
   → tiền thừa: ghi trả trước (nợ âm, trừ lần mua sau) hoặc trả lại → phiếu thu K80. Máy chủ kiểm lại toàn bộ (sales.services.collect).
   POS-2 C3 (DUYỆT WIREFRAME POS-2): tick từng HĐ → thu đủ số còn nợ (gõ số nhỏ hơn vẫn giữ tick); Tiền mặt tự điền = tổng đã tick khi chưa gõ tay;
   bỏ hết tick → tiền tự điền về trống (không đổ sang HĐ cũ nhất); ↑↓ chuyển HĐ · Space tick · Enter thu & in · Ctrl+Enter lưu không in. */
import { Check } from 'lucide-react';
import { CName } from '../ui/CName';
import { debtDoc, printDoc } from './prdocs';
import { useEffect, useState } from 'react';
import { customers, shopName, store } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { isOff } from '../lib/off';
import { offJob } from '../lib/offq';
import { useSession } from '../auth/Auth';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { phoneHit, phoneText, who, custKey } from '../lib/party';
import { post } from '../lib/sync';
import type { Customer } from '../lib/types';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

const TERM = 30; /* ngày: HĐ nợ quá hạn (= máy chủ DEBT_TERM) */
const TYPE = { than: 'Thân thiết', nv: 'Nhân viên', walk: 'Khách mua nhanh' };
export type Owed = { no: string; at: string; age: number; total: number; debt: number; left: number; g?: string; gn?: string /* MHH-2 nhóm nợ của người mua hộ */ };
type Pay = { cash: number; ck: number; card: number; salary: number };
type Done = { no: string; at: string; how: string; alloc: { no: string; amt: number; left: number }[]; disc: number; rest: number; over: string; pts: number; before: number; cust: Customer; cho?: string[]; gl?: number /* DC-1 còn nợ phần nhóm vừa thu */ };
let seq = 0;

export function DebtModal({ cid, g0, n0, onClose }: { cid?: string; g0?: string[] /* MHH-2: tick sẵn HĐ của các nhóm này */; n0?: string[] /* DC-1: tick sẵn các HĐ này */; onClose: () => void }) {
  const pos = usePos(), me = useSession().me, off = isOff(); /* OFF-1 Đợt 4: mất kết nối → thu theo tổng nợ, lưu trên máy, gửi khi có máy chủ */
  const [c, setC] = useState<Customer | undefined>(() => customers.find((x) => x.id === cid && x.debt > 0));
  const [q, setQ] = useState('');
  const [owed, setOwed] = useState<Owed[] | null>(null);
  const [pay, setPay] = useState<Pay>({ cash: 0, ck: 0, card: 0, salary: 0 });
  const [disc, setDisc] = useState(0), [discTok, setDiscTok] = useState<string>(), [discOk, setDiscOk] = useState(false);
  const [manual, setManual0] = useState<Record<string, number> | null>(null); /* null = phân bổ tự động (cũ trước) · có = các HĐ đã tick và số thu */
  const setManual = (m: Record<string, number> | null) => setManual0(m && Object.keys(m).length ? m : null);
  const [cashMan, setCashMan] = useState(false); /* Tiền mặt gõ tay (không tự điền theo HĐ đã tick) */
  const [over, setOver] = useState<'credit' | 'refund'>('credit'), [note, setNote] = useState(''), [print, setPrint] = useState(true);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    if (!c) return;
    setOwed(null);
    if (MOCK || off) { setOwed([{ no: '', at: '', age: 0, total: c.debt, debt: c.debt, left: c.debt }]); return; }
    api.get<Owed[]>(`sales/customers/${encodeURIComponent(c.id)}/owed`).then((r) => {
      setOwed(r);
      if (g0?.length) setManual(Object.fromEntries(r.filter((o) => o.g && g0.includes(o.g)).map((o) => [o.no, o.left])));
      else if (n0?.length) setManual(Object.fromEntries(r.filter((o) => n0.includes(o.no)).map((o) => [o.no, o.left])));
    }, (e) => setErr(String(e?.message ?? e)));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) return <DebtDone d={done} print={print} onClose={onClose} />;

  if (!c) {
    const list = customers.filter((x) => x.debt > 0 && match(q, `${custKey(x)} ${phoneText(x)}`)).sort((a, b) => b.debt - a.debt);
    return (
      <Modal size="md" title="Thu nợ khách" onClose={onClose}>
        <input className="fld" autoFocus aria-label="Tìm khách còn nợ" placeholder="Tìm khách còn nợ (tên / SĐT, đảo từ cũng được)" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) setC(list[0]); }} />
        <div className="flex flex-col gap-1 mt-1.5" data-testid="debt-list">
          {list.map((x) => (
            <button key={x.id} className="flex items-center gap-2 text-left p-2 rounded-lg border border-line hover:bg-surface-2 cursor-pointer" onClick={() => setC(x)}>
              <div className="flex-1 min-w-0"><b className="[overflow-wrap:anywhere]"><CName name={x.name} nick={x.nick} org={x.kind === 'tc'} /></b> <span className="tag">{TYPE[x.type]}</span>{(() => { const h = phoneHit(q, x); return h && <> <span className="tag">khớp: {who(h)} {h.n}</span></>; })()}
                <div className="text-[11.5px] text-muted">{x.phone || '—'}{x.debtInv != null && ` · ${x.debtInv} HĐ còn nợ · cũ nhất ${x.debtAge} ngày`}</div></div>
              <div className="text-right"><b className="num">{fmt(x.debt)}đ</b>{(x.debtAge ?? 0) > TERM && <div><span className="tag bad">quá hạn {(x.debtAge ?? 0) - TERM} ngày</span></div>}</div>
            </button>
          ))}
          {!list.length && <p className="text-muted">Không có khách còn nợ{q && ' khớp'}.</p>}
        </div>
      </Modal>
    );
  }

  /* gạch nợ: tự động trừ HĐ cũ trước theo tổng khách trả + giảm; gõ tay thì theo ô từng HĐ */
  const rows = owed ?? [], sel = manual ? rows.reduce((s, o) => s + Math.min(o.left, manual[o.no] ?? 0), 0) : 0, others = pay.ck + pay.card + pay.salary;
  const payE: Pay = { ...pay, cash: cashMan ? pay.cash : manual ? Math.max(0, sel - others - disc) : 0 };
  const got = payE.cash + others, credit = got + disc;
  let left = credit;
  const alloc = rows.map((o) => { const a = manual ? Math.min(o.left, manual[o.no] ?? 0) : Math.min(o.left, left); if (!manual) left -= a; return a; });
  const sum = alloc.reduce((s, a) => s + a, 0), rest = credit - sum, after = c.debt - sum - (rest > 0 && over === 'credit' ? rest : 0);
  const bad = credit <= 0 || sum <= 0 || (!!manual && sum > credit) || busy || !owed;
  const setP = (k: keyof Pay, v: number | null) => { setPay({ ...pay, [k]: v ?? 0 }); if (k === 'cash') setCashMan(!!v); setErr(''); };
  const tick = (o: Owed, on: boolean) => { const m = { ...(manual ?? {}) }; if (on) m[o.no] = o.left; else delete m[o.no]; setManual(m); setErr(''); };
  const short = !!manual && sum > credit;
  /* MHH-2 C2: nút nhóm = tick / bỏ tick mọi HĐ của nhóm (chọn được nhiều nhóm); tick từng HĐ vẫn được */
  const gs = [...new Map(rows.filter((o) => o.g).map((o) => [o.g!, o.gn!])).entries()], gOn = (g: string) => rows.some((o) => o.g === g) && rows.filter((o) => o.g === g).every((o) => (manual?.[o.no] ?? 0) > 0);
  const tickG = (g: string) => { const m = { ...(manual ?? {}) }, on = !gOn(g); for (const o of rows) if (o.g === g) { if (on) m[o.no] = o.left; else delete m[o.no]; } setManual(m); setErr(''); };
  /* GN2-6: hai nút THU NỢ & IN (Enter) · LƯU · không in (Ctrl+Enter) thay ô tick In phiếu thu */
  const ok = (np = false) => {
    if (bad) return;
    if (off && (disc > 0 || payE.card || payE.salary)) { setErr('Đang mất kết nối: chỉ thu tiền mặt / chuyển khoản, không giảm nợ'); return; }
    setPrint(!np);
    if (disc > 0 && !discOk) pos.guard(`Giảm / xoá nợ ${fmt(disc)}đ cho ${c.name}. Cần Người nhà / Chủ duyệt.`, (tok) => { setDiscTok(tok); setDiscOk(true); void submit(tok, !np); }, undefined, 'giam_no');
    else void submit(discTok, !np);
  };
  const submit = async (tok?: string, print = true) => {
    const body = { cid: c.id, pay: payE, disc, discAppr: tok, over, note, alloc: manual ? rows.map((o, i) => ({ no: o.no, amt: alloc[i] })).filter((x) => x.amt > 0) : undefined };
    if (off && me) { /* trả lại tiền thừa = khách chỉ đưa phần gạch nợ */
      const back = rest > 0 && over === 'refund' ? rest : 0, pc = { cash: Math.max(0, payE.cash - back), ck: payE.ck }, amt = pc.cash + pc.ck;
      setBusy(true); setErr('');
      try {
        const q = await offJob('thu', me, () => ({ body: { cid: c.id, pay: pc, note }, need: amt, pay: pc, cust: c.name, cid: c.id, debt: -amt }));
        const how = [pc.cash && 'Tiền mặt ' + fmt(pc.cash), pc.ck && 'CK ' + fmt(pc.ck)].filter(Boolean).join(' · ');
        const d: Done = { no: q.tam, at: new Date().toLocaleString('vi-VN'), how, alloc: [{ no: '', amt: Math.min(amt, Math.max(0, c.debt + amt)), left: Math.max(0, c.debt) }], disc: 0, rest, over, pts: 0, before: c.debt + amt, cust: c };
        setDone(d);
        if (print) void printDoc(debtDoc(d, c), pos.toast);
      } catch (e) { setBusy(false); setErr('Chưa lưu được trên máy: ' + (e instanceof Error ? e.message : String(e))); }
      return;
    }
    if (MOCK) {
      const pts = c.member ? Math.floor((payE.cash + payE.ck + payE.card) / 10000) : 0, before = c.debt;
      c.debt = after; c.points += pts;
      setDone({ no: 'PT-' + String(++seq).padStart(4, '0'), at: new Date().toLocaleString('vi-VN'), how: '', alloc: rows.map((o, i) => ({ no: o.no, amt: alloc[i], left: o.left - alloc[i] })).filter((x) => x.amt > 0), disc, rest, over, pts, before, cust: c });
    } else {
      setBusy(true); setErr('');
      let d: Done;
      try {
        d = await post<Done>('sales/receipts', body);
        if (d.cho?.length && owed) { /* DC-1: còn nợ phần các nhóm vừa thu (vd "Mua hộ cho anh X") */
          const gs = new Set(d.alloc.map((a) => owed.find((o) => o.no === a.no)?.g).filter(Boolean));
          d = { ...d, gl: owed.filter((o) => o.g && gs.has(o.g)).reduce((x, o) => x + o.left, 0) - d.alloc.filter((a) => gs.has(owed.find((o) => o.no === a.no)?.g)).reduce((x, a) => x + a.amt, 0) };
        }
        setDone(d);
      }
      catch (e) { setBusy(false); setErr(e instanceof Error ? e.message : String(e)); return; }
      if (print) void printDoc(debtDoc(d, d.cust), pos.toast); /* bước 8: phiếu thu nợ (lỗi in không ảnh hưởng sổ nợ đã ghi) */
    }
    pos.custRefresh();
  };
  const field = (k: keyof Pay, label: string) => (
    <div><label className="text-[12px] text-muted block" htmlFor={'dp-' + k}>{label}</label>
      <NumInput id={'dp-' + k} money className="fld text-right num" value={payE[k] || null} live={(v) => setP(k, v)} onCommit={(v) => setP(k, v)} />
      {k === 'cash' && manual && !cashMan && <span className="text-[11.5px] text-muted" data-testid="dp-auto">Tự điền theo HĐ đã tick (gõ để đổi)</span>}</div>
  );
  return (
    <Modal size="lg" title={'Thu nợ · ' + c.name} onClose={onClose}
      footer={<div className="w-full flex flex-col gap-2">
        {err && <div className="alert bad !block" role="alert" data-testid="debt-err">{err}</div>}
        <div className="flex flex-wrap gap-2 items-center justify-end"><button className="btn mr-auto" onClick={() => { setC(undefined); setManual(null); setCashMan(false); }}>‹ Đổi khách</button>
          <button className="btn" onClick={onClose}>Huỷ</button>
          <button className="btn" id="dt-save" disabled={bad} title="Lưu phiếu thu, không in" onClick={() => ok(true)}>LƯU · không in<span className="max-sm:hidden"> · Ctrl+Enter</span></button>
          <button className="btn pri xl" id="dt-ok" disabled={bad} aria-busy={busy} onClick={() => ok()}>{busy ? 'ĐANG LƯU…' : 'THU NỢ & IN · Enter'}</button></div></div>}>
      <div className="grid gap-3 md:grid-cols-[1.1fr_1fr]" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); (e.target as HTMLInputElement).blur(); const np = e.ctrlKey; setTimeout(() => ok(np)); } }}>
        <div>
          <div className="rounded-lg border border-line p-2.5 flex items-center gap-2 flex-wrap">
            <div className="flex-1"><span className="text-[11px] text-muted">NỢ HIỆN TẠI</span><br /><b className="num text-[24px]" data-testid="debt-cur">{fmt(c.debt)}đ</b></div>
            <div className="text-right text-[11.5px] text-muted num">Hạn mức {fmt(c.limit)}đ<br />còn <b className="text-fg">{fmt(Math.max(0, c.limit - c.debt))}đ</b></div>
          </div>
          <div className="flex gap-1.5 flex-wrap my-2">
            <button className="btn sm" aria-pressed={!manual} onClick={() => setManual(null)}>Phân bổ tự động (nợ cũ trước)</button>
            <button className="btn sm" onClick={() => { setManual(null); setPay({ cash: Math.max(0, c.debt - disc), ck: 0, card: 0, salary: 0 }); setCashMan(true); }}>Thu đủ toàn bộ nợ</button>
          </div>
          {gs.length > 1 && <div className="flex flex-wrap items-center gap-1.5 mb-2" data-testid="debt-grp" role="group" aria-label="Thu theo nhóm"><span className="text-[12px] text-muted">Thu theo nhóm:</span>
            {gs.map(([g, n]) => <button key={g} data-dg={g} className="btn sm max-w-full [overflow-wrap:anywhere] text-left" aria-pressed={gOn(g)} onClick={() => tickG(g)}>{n}</button>)}</div>}
          <div className="flex items-center gap-2 flex-wrap"><span className="text-[12px] text-muted flex-1" data-testid="debt-mode">Hoá đơn còn nợ (cũ trước) · {manual ? `đang chọn theo HĐ (${Object.keys(manual).length} HĐ)` : 'chưa tick: tự trừ nợ cũ trước'}</span>
            {rows.length > 1 && <label className="flex items-center gap-1.5 min-h-9 text-[12.5px] cursor-pointer"><input type="checkbox" className="size-[18px]" id="da-all" checked={!!manual && rows.every((o) => (manual[o.no] ?? 0) > 0)}
              ref={(el) => { if (el) el.indeterminate = !!manual && !rows.every((o) => (manual[o.no] ?? 0) > 0); }}
              onChange={(e) => setManual(e.target.checked ? Object.fromEntries(rows.map((o) => [o.no, o.left])) : null)} />Chọn tất cả</label>}</div>
          {!owed && !err && <p className="text-muted">Đang tải…</p>}
          <div className="flex flex-col gap-1 mt-1" data-testid="debt-inv">
            {rows.map((o, i) => (
              <div key={o.no || 'other'} className={`flex items-center gap-2 p-2 rounded-lg border focus-within:outline-2 focus-within:outline-primary ${manual?.[o.no] ? 'border-primary border-2 !p-[7px]' : 'border-line'}`}>
                <input type="checkbox" className="size-[18px] flex-none cursor-pointer" id={'dk-' + i} checked={(manual?.[o.no] ?? 0) > 0} aria-label={'Chọn ' + (o.no ? 'HĐ ' + o.no : 'Nợ khác')}
                  onChange={(e) => tick(o, e.target.checked)}
                  onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); document.getElementById('dk-' + (i + (e.key === 'ArrowDown' ? 1 : -1)))?.focus(); } }} />
                <label htmlFor={'dk-' + i} className="flex-1 min-w-0 text-[12.5px] cursor-pointer">{o.no ? <><b>HĐ {o.no}</b> · {o.at} · {o.age} ngày{o.age > TERM && <> <span className="tag bad">quá hạn</span></>}</> : <b>Nợ khác (đầu kỳ / điều chỉnh / chưa gắn HĐ)</b>}
                  <div className="text-[11.5px] text-muted num">còn nợ <b className="text-fg">{fmt(o.left)}đ</b>{gs.length > 1 && o.no && <> · <span className="[overflow-wrap:anywhere]">{o.gn}</span></>}</div></label>
                <label className="text-[11.5px] text-muted" htmlFor={'da-' + i}>thu</label>
                <NumInput id={'da-' + i} money className="fld !w-[110px] text-right num" value={alloc[i] || null}
                  onCommit={(v) => { const m = { ...(manual ?? {}) }; if (v && v > 0) m[o.no] = Math.min(o.left, v); else delete m[o.no]; setManual(m); }} />
              </div>
            ))}
          </div>
          {short && <p className="text-danger font-bold text-[12.5px] mt-1" role="alert" data-testid="debt-short">Khách trả {fmt(credit)}đ ít hơn tổng HĐ đã chọn {fmt(sum)}đ: sửa số thu từng HĐ hoặc số khách trả</p>}
        </div>
        <div className="flex flex-col gap-2">
          <div className="rounded-lg border border-line p-2.5 grid gap-1.5"><b>Khách trả</b>
            {field('cash', 'Tiền mặt')}{field('ck', 'Chuyển khoản / QR')}{!off && field('card', 'Thẻ')}{!off && c.type === 'nv' && field('salary', 'Cấn trừ vào lương (nhân viên)')}
            {off ? <p className="m-0 text-[12px] text-muted" data-testid="debt-off">Đang mất kết nối: nợ lúc chép về máy cộng phần máy này vừa bán / thu. Thu trừ nợ cũ trước khi gửi lên máy chủ. Chuyển khoản: xem điện thoại nhận tiền trước.</p>
              : <div><label className="text-[12px] text-muted block" htmlFor="dp-disc">Giảm / xoá nợ (cần Người nhà / Chủ duyệt)</label>
              <NumInput id="dp-disc" money className="fld text-right num" value={disc || null} onCommit={(v) => { setDisc(v ?? 0); setDiscOk(false); setDiscTok(undefined); }} /></div>}
            <div><label className="text-[12px] text-muted block" htmlFor="dp-note">Ghi chú</label><input id="dp-note" className="fld" placeholder="VD: khách hẹn trả thêm tuần sau" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <div className="rounded-lg border border-line p-2.5 text-[12.5px] num" data-testid="debt-sum">
            Tiền khách đưa: <b>{fmt(got)}đ</b>{disc > 0 && <> + giảm nợ <b>{fmt(disc)}đ</b></>}<br />Gạch nợ: <b>{fmt(sum)}đ</b><br />
            Nợ sau khi thu: <b className="text-[20px]">{fmt(after)}đ</b><br /><span className="text-[11.5px] text-muted">Hạn mức còn lại: {fmt(Math.max(0, c.limit - after))}đ</span>
          </div>
          {rest > 0 && sum > 0 && <div className="rounded-lg border border-line bg-surface-2 p-2.5 text-[12.5px]" role="radiogroup" aria-label="Tiền thừa">
            <b>Tiền thừa {fmt(rest)}đ</b> (khách đưa nhiều hơn nợ đã chọn):
            <label className="flex gap-2 mt-1"><input type="radio" name="dov" checked={over === 'credit'} onChange={() => setOver('credit')} /> Ghi trả trước cho khách (trừ vào lần mua sau)</label>
            <label className="flex gap-2"><input type="radio" name="dov" checked={over === 'refund'} onChange={() => setOver('refund')} /> Trả lại tiền mặt cho khách</label></div>}
        </div>
      </div>
    </Modal>
  );
}

function DebtDone({ d, print, onClose }: { d: Done; print: boolean; onClose: () => void }) {
  const c = d.cust, sum = d.alloc.reduce((s, a) => s + a.amt, 0);
  const Row = ({ k, v, b }: { k: string; v: string; b?: boolean }) => <div className={`flex justify-between gap-2 ${b ? 'font-bold' : ''}`}><span>{k}</span><span className="num">{v}</span></div>;
  return (
    <Modal size="lg" title="Đã thu nợ" onClose={onClose} footer={<button className="btn pri xl" autoFocus onClick={onClose}>XONG</button>}>
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="bg-white text-black p-3 text-[11.5px] leading-snug font-mono border border-line" style={{ width: 302 }} data-testid="debt-rcp">
          <div className="text-center"><b>{shopName().toUpperCase()}</b><br /><b>PHIẾU THU NỢ</b></div>
          <hr className="my-1.5 border-dashed border-black/40" />
          <Row k={'Số: ' + d.no} v={d.at} /><div>Khách: {c.name}</div>{!!d.cho?.length && <div data-testid="debt-cho">Thu cho: {d.cho.join(' · ')}</div>}<div>Thu ngân: {store.user}</div>
          <hr className="my-1.5 border-dashed border-black/40" />
          {d.alloc.map((a) => <div key={a.no || 'k'}><Row k={a.no ? 'HĐ ' + a.no : 'Nợ khác'} v={fmt(a.amt)} />{a.left > 0 && <Row k="  còn nợ" v={fmt(a.left)} />}</div>)}
          <hr className="my-1.5 border-dashed border-black/40" />
          {d.how && <Row k="Khách trả" v={d.how} />}{d.disc > 0 && <Row k="Giảm nợ" v={fmt(d.disc)} />}
          {d.rest > 0 && <Row k={d.over === 'refund' ? 'Trả lại khách' : 'Ghi trả trước'} v={fmt(d.rest)} />}
          <Row k="Nợ trước" v={fmt(d.before)} />{d.gl != null && <div data-testid="debt-gl"><Row k={'Còn nợ phần ' + d.cho!.join(' · ')} v={fmt(d.gl)} b /></div>}<Row k={d.gl != null ? 'Còn nợ tổng ' + c.name : 'NỢ CÒN LẠI'} v={fmt(c.debt)} b />
          {d.pts > 0 && <Row k="Điểm tích" v={'+' + d.pts} />}
        </div>
        <div className="flex flex-col gap-2 text-[12.5px]">
          <div className="rounded-lg border border-line p-2.5">{/^T\d+-\d+$/.test(d.no) ? <span className="tag warn" data-testid="debt-tam">Lưu trên máy · có máy chủ tự gửi</span> : <b className="text-success"><Check className="inline size-3.5 align-[-2px]" aria-hidden /> Đã ghi sổ</b>} · gạch nợ {fmt(sum)}đ<br />Nợ {fmt(d.before)} → <b>{fmt(c.debt)}đ</b> · hạn mức còn {fmt(Math.max(0, c.limit - c.debt))}đ</div>
          {d.disc > 0 && <div className="rounded-lg border border-line bg-surface-2 p-2.5">Giảm / xoá nợ {fmt(d.disc)}đ đã được Người nhà / Chủ duyệt, có ghi nhật ký.</div>}
          <div className="text-[11.5px] text-muted">{print ? 'Đã gửi lệnh in phiếu thu.' : 'Không in.'}</div>
        </div>
      </div>
    </Modal>
  );
}
