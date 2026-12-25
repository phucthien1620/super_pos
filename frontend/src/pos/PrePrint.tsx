/* DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn: in TRƯỚC khi chốt giá / thu tiền, từ cuối giỏ.
   In soạn (Alt+Shift+P): phiếu không giá, SL + quy đổi; giỏ đổi sau lần in → mặc định phiếu BỔ SUNG chỉ phần đổi (chọn được in lại cả phiếu).
   In tạm (Alt+P): bill có giá "TẠM TÍNH – CHƯA THANH TOÁN" cho khách xem; không số HĐ, không trừ kho; đếm số lần in. Xem trước rồi IN (Ctrl+Enter). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { UserRow } from '../auth/Auth';
import { byId } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { byShelf, changes, hints, remember } from '../lib/soan';
import type { Bill, Line } from '../lib/types';
import { K, Modal } from '../ui/Modal';
import { loadCfg, Sheet } from '../ui/Print';
import { docOpt, prePickDoc, printDoc, tmpDoc } from './prdocs';
import { newPsn } from '../lib/chk';
import { lineName, pickCuts, pickDiff, pickKey, pickSnap, usePos } from './usePos';

const hm = () => new Date().toTimeString().slice(0, 5);

/* PS-1: người soạn (nội bộ) — một ô chung, hoặc "Chia nhiều người" mỗi dòng một người (Chia theo kệ); in mỗi người một phiếu chỉ dòng của họ.
   bill: soạn từ trang đơn đặt (giỏ dựng tạm, không vào POS) → onDone trả người soạn theo dòng để nhớ theo số đơn. */
export function PickModal({ onClose, bill, onDone }: { onClose: () => void; bill?: Bill; onDone?: (m: Record<number, string>, hist: string[]) => void }) {
  const pos = usePos(), b0 = bill ?? pos.bill, inPos = !bill, [psn] = useState(() => b0.psn ?? (inPos ? newPsn() : undefined)) /* PSD-1 W3: mã phiếu soạn của bill */, b = psn ? { ...b0, psn } : b0, dl = inPos ? pickDiff(b) : [], [full, setFull] = useState(!dl.length), add = dl.length > 0 && !full, cuts = pos.cutsOf(b.lines);
  const uq = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('auth/users'), enabled: !MOCK });
  const hs = hints((uq.data ?? []).filter((u) => u.active !== false).map((u) => u.name));
  const first = b.lines.find((l) => l.soan)?.soan ?? '';
  const [who0, setWho0] = useState(first), [multi, setMulti] = useState(() => new Set(b.lines.map((l) => l.soan || first)).size > 1);
  const [pk, setPk] = useState<Record<number, string>>(() => Object.fromEntries(b.lines.map((l) => [l.key, l.soan ?? ''])));
  const [shN, setShN] = useState('');
  const whoOf = (l: Line) => ((multi ? pk[l.key] : '') || who0).trim();
  const byK = (k: string) => { const l = b.lines.find((x) => pickKey(x) === k); return l ? whoOf(l) : who0.trim(); };
  const used = add ? dl.map((d) => byK(d.k)) : b.lines.map(whoOf), names = [...new Set(used)];
  const docs = names.map((n, i) => prePickDoc(b, add, cuts, { who: n || undefined, part: names.length > 1 ? `phần ${i + 1}/${names.length}` : undefined,
    inc: (k, key) => (key != null ? whoOf(b.lines.find((l) => l.key === key)!) : byK(k)) === n }));
  const go = async () => {
    for (const d of docs) if (!(await printDoc(d, pos.toast, { ref: d.no }))) return; /* lệnh in lỗi (đã báo): không đánh dấu đã in soạn */
    const after = Object.fromEntries(b.lines.map((l) => [l.key, whoOf(l)])), before = Object.fromEntries(b.lines.map((l) => [l.key, l.soan ?? ''])), hi = changes(before, after, hm());
    remember(names);
    if (inPos) pos.edit((x) => { x.lines.forEach((l) => { l.soan = after[l.key] || undefined; }); if (hi.length) x.pkH = [...(x.pkH ?? []), ...hi]; x.pick = { snap: pickSnap(x), at: hm(), n: (x.pick?.n ?? 0) + 1, cuts: pickCuts(x, cuts) }; x.psn = psn; if (x.chk) x.chk = { ...x.chk, ok: false }; /* in soạn (bổ sung) → đối chiếu lại */ });
    else onDone?.(Object.fromEntries(b.lines.map((l) => [l.di ?? l.key, after[l.key]])), hi);
    pos.toast(`Đã gửi in ${docs.length > 1 ? docs.length + ' phiếu soạn (' + names.filter(Boolean).join(', ') + ')' : 'phiếu soạn'}${add ? ` bổ sung (${dl.length} dòng)` : ''}${inPos ? ' · lần ' + ((b.pick?.n ?? 0) + 1) : ''}`); onClose();
  };
  const dlid = 'ps-names';
  return (
    <Modal ce size="lg" title={'In phiếu soạn hàng' + (add ? ' · BỔ SUNG' : '')} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" id="pk-ok" autoFocus onClick={() => void go()}>IN{add ? ' BỔ SUNG' : ''}{docs.length > 1 ? ` ${docs.length} PHIẾU` : ''}<K>Ctrl+Enter</K></button></>}>
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] items-start">
        <div className="flex flex-col gap-2 overflow-auto max-h-[70vh]" data-testid="pick-slip">{docs.map((d, i) => <Sheet key={i} d={d} size={loadCfg()[d.type]?.def ?? d.def} opt={docOpt(d)} />)}</div>
        <div className="flex flex-col gap-2 text-[12.5px] min-w-0">
          <datalist id={dlid}>{[...hs.staff, ...hs.typed].map((n) => <option key={n} value={n} />)}</datalist>
          <div><label className="lbl" htmlFor="ps-who">Người soạn (chọn hoặc gõ tên · để trống = ký tay)</label>
            <input id="ps-who" className="fld" list={dlid} autoComplete="off" value={who0} onChange={(e) => setWho0(e.target.value)} placeholder={hs.staff[0] ? 'VD ' + hs.staff[0] : 'Tên người soạn'} /></div>
          <label className="flex items-center gap-2 min-h-8"><input type="checkbox" id="ps-multi" checked={multi} onChange={(e) => setMulti(e.target.checked)} />Chia cho nhiều người (mỗi người một phiếu)</label>
          {multi && <div className="flex flex-col gap-1.5 rounded-lg border border-line p-2" data-testid="ps-lines">
            <div className="flex flex-wrap items-end gap-1.5"><div className="flex-1 min-w-[140px]"><label className="lbl" htmlFor="ps-sh">Chia theo kệ cho (cách nhau dấu phẩy)</label>
              <input id="ps-sh" className="fld" value={shN} onChange={(e) => setShN(e.target.value)} placeholder="Tuấn, Tú" /></div>
              <button type="button" className="btn sm" id="ps-shelf" disabled={!shN.trim()} onClick={() => setPk({ ...pk, ...byShelf(b.lines.map((l) => ({ key: l.key, shelf: byId(l.pid).shelf || '' })), shN.split(',')) })}>Chia theo kệ</button></div>
            {b.lines.map((l) => <div key={l.key} className="grid grid-cols-[minmax(0,1fr)_minmax(90px,140px)] gap-1.5 items-center" data-pkl={l.key}>
              <span className="min-w-0 [overflow-wrap:anywhere]">{lineName(l)}<span className="text-muted">{byId(l.pid).shelf ? ' · @' + byId(l.pid).shelf : ''}</span></span>
              <input className="fld !h-8" list={dlid} autoComplete="off" aria-label={'Người soạn ' + lineName(l)} placeholder={who0 || 'người soạn'} value={pk[l.key] ?? ''} onChange={(e) => setPk({ ...pk, [l.key]: e.target.value })} /></div>)}
          </div>}
          {b.pkH?.length ? <p className="m-0 text-[11.5px] text-muted" data-testid="ps-hist">Đã đổi người: {b.pkH.join(' · ')}</p> : null}
          {dl.length > 0 ? <div className="rounded-lg border-2 border-fg p-2" data-testid="pick-chg"><b>Giỏ đã đổi sau lần in soạn {b.pick!.at}</b>: {dl.length} dòng.
            <label className="flex gap-2 mt-1"><input type="radio" name="pk-m" checked={!full} onChange={() => setFull(false)} />Chỉ in phần thay đổi (bổ sung)</label>
            <label className="flex gap-2"><input type="radio" name="pk-m" checked={full} onChange={() => setFull(true)} />In lại cả phiếu</label></div>
            : inPos && b.pick && <p className="m-0 text-muted">Đã in soạn lúc {b.pick.at}, giỏ chưa đổi. In lại cả phiếu?</p>}
          <p className="m-0 text-[11.5px] text-muted">Phiếu soạn không có giá, không trừ kho, không cấp số hoá đơn. Người soạn chỉ dùng nội bộ (không in lên bill / phiếu giao).</p>
        </div>
      </div>
    </Modal>
  );
}

export function TmpModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, d = tmpDoc(b);
  const go = async () => {
    if (!(await printDoc(d, pos.toast, { ref: 'B' + b.no + ' · ' + new Date().toTimeString().slice(0, 5) /* MHG-1 B1: số bill dùng lại trong ngày → in kèm giờ */ }))) return;
    pos.edit((x) => { x.tmpN = (x.tmpN ?? 0) + 1; });
    pos.toast(`Đã gửi in bill tạm (lần ${(b.tmpN ?? 0) + 1})`); onClose();
  };
  return (
    <Modal ce size="lg" title="In bill tạm (tạm tính)" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" id="tmp-ok" autoFocus onClick={() => void go()}>IN BILL TẠM<K>Ctrl+Enter</K></button></>}>
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] items-start">
        <div className="overflow-auto" data-testid="tmp-slip"><Sheet d={d} size={loadCfg()[d.type]?.def ?? d.def} opt={docOpt(d)} /></div>{/* xem trước = đúng bản in (khổ + ô Mẫu phiếu của máy này) — người dùng 2026-11-30 */}
        <p className="m-0 text-[11.5px] text-muted">Bill tạm: không cấp số hoá đơn, không trừ kho, không ghi doanh thu, không ghi nợ. Giỏ vẫn sửa được sau khi in; in lại sẽ ghi lần mới.</p>
      </div>
    </Modal>
  );
}
