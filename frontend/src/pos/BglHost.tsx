/* BGL-1 ("đồng ý" 2026-11-23, wireframe gmh-1.html W5 · W6, R1 R2 R4 R7 R11 R17): theo dõi giỏ đang mở — mọi đường thêm hàng (ô lưới, tìm, quét mã, gõ nhanh…)
   đều qua đây nên chỉ kiểm một chỗ. Món mới (mỗi món hỏi một lần / giỏ): BG có tên còn hạn đúng ĐVT + loại → tự lấy giá báo; nhiều giá / BG ĐT → hộp hỏi;
   hết hạn / khác ĐVT → ghi chú. Dòng đã gắn giá báo: giá giỏ tính thật thấp hơn → lấy giá nay; sửa tay giá khác → bỏ giá báo.
   Esc ở hộp hỏi = thêm giá thường, dòng mang nhãn "chưa xác nhận" (bấm mở lại). */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isOff, useOff } from '../lib/off';
import { api, MOCK } from '../lib/api';
import { byId, store } from '../data/mock';
import { bgDays, daysFor, decide, hitsOf, mkBq, ownIds, want, type Hit } from '../lib/bgl';
import { dm, type Doc } from '../lib/docs';
import { calc, floorOf, fmt, groupOf, lvKey, unitOf } from '../lib/pricing';
import { fullName } from '../lib/variant';
import { customers } from '../data/mock';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

const kOf = (l: { pid: string; vid: string | null; unit: string }) => `${l.pid}|${l.vid ?? ''}|${l.unit}`;
const okOf = (docs: Doc[], no: string, i: number) => !!docs.find((d) => d.no === no)?.lines[i]?.ok;
const exp = (d: Doc) => (d.expOff ?? 0) < 0 ? `hết hạn ${dm(d.expOff)}` : d.expOff === 0 ? 'còn đến hết hôm nay' : d.expOff === 1 ? 'còn đến hết ngày mai' : `còn ${d.expOff} ngày`;

export function BglHost() {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [ask, setAsk] = useState<{ bid: number; key: number; hs: Hit[] } | null>(null), [tel, setTel] = useState(false);
  useEffect(() => { const on = () => setTel(true); window.addEventListener('bq-tel', on); return () => window.removeEventListener('bq-tel', on); }, []);
  useEffect(() => {
    if (ask || b.src || b.lines.some((l) => l.oi != null)) return; /* giỏ nạp / sửa báo giá, đơn đặt: giá theo phiếu */
    const ids = ownIds(b), seen = new Set(b.bqS ?? []);
    for (const l of b.lines) {
      if (l.bq) {
        const now = calc({ ...l, override: null }, g).unitPrice, w = want(l, now);
        if (w === undefined || l.override === w) continue;
        if (l.override != null && l.override !== l.bq.p) { /* sửa tay giá khác → dòng thôi theo báo giá */
          const no = l.bq.no; pos.lineAny(l.key, (y) => { y.bq = undefined; }); pos.toast(`${fullName(l)}: đã sửa giá, bỏ giá theo ${no}`); return;
        }
        pos.lineAny(l.key, (y) => { y.override = w; y.approved = w != null && okOf(pos.docs, y.bq!.no, y.bq!.i); });
        return;
      }
      if (l.di != null || l.bqx || seen.has(kOf(l)) || byId(l.pid).svc) continue;
      const dc = decide(hitsOf(pos.docs, ids, l));
      if (dc.t === 'none') continue;
      pos.billAny(b.id, (y) => { y.bqS = [...(y.bqS ?? []), kOf(l)]; });
      if (dc.t === 'ask') { setAsk({ bid: b.id, key: l.key, hs: dc.hs }); return; }
      pos.lineAny(l.key, (y) => { y.bq = mkBq(dc.h); });
      return;
    }
  }, [b, pos.docs, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Cart: bấm nhãn "chưa xác nhận" → hỏi lại */
  useEffect(() => {
    const on = (e: Event) => {
      const l = b.lines.find((x) => x.key === (e as CustomEvent<number>).detail); if (!l) return;
      const hs = hitsOf(pos.docs, ownIds(b), l).filter((h) => h.tel || ownIds(b).includes(h.d.cid));
      if (hs.length) setAsk({ bid: b.id, key: l.key, hs }); else { pos.lineAny(l.key, (y) => { y.bqx = undefined; }); pos.toast('Báo giá đó đã đóng / hết hạn'); }
    };
    window.addEventListener('bq-ask', on); return () => window.removeEventListener('bq-ask', on);
  }, [b, pos.docs]); // eslint-disable-line react-hooks/exhaustive-deps
  if (tel) return <TelModal onClose={() => setTel(false)} />;
  if (!ask) return null;
  const l = pos.bills.find((x) => x.id === ask.bid)?.lines.find((x) => x.key === ask.key);
  if (!l) { setTimeout(() => setAsk(null)); return null; }
  return <AskModal l={l} hs={ask.hs} onDone={(h, n) => {
    const bid = ask.bid; setAsk(null);
    if (h === 'esc') { pos.lineAny(l.key, (y) => { y.bqx = true; }); return; }
    if (!h) { pos.lineAny(l.key, (y) => { y.bqx = 'no'; }); return; } /* giữ nhãn để mở lại (không chỉ bấm được một lần) */
    pos.lineAny(l.key, (y) => { y.bq = mkBq(h, n); y.bqx = undefined; });
    /* R17: các món khác của cùng BG chưa có trong giỏ → một nút nhỏ, không bắt buộc */
    const bl = pos.bills.find((x) => x.id === bid), more = h.d.lines.map((x, i) => ({ x, i })).filter(({ x, i }) => i !== h.i && !bl?.lines.some((y) => y.pid === x.pid));
    if (more.length) pos.setToastMsg({ t: `${h.w} còn ${more.map(({ x }) => `${fullName(x)} ×${x.qty}`).join(', ')}`, k: Date.now(),
      act: { label: 'Thêm luôn', ms: 8000, fn: () => pos.bqAdd(bid, more.map(({ x, i }) => ({ pid: x.pid, vid: x.vid, unit: x.unit, qty: x.qty, bq: mkBq({ ...h, i, p: x.price, q: x.qty, same: true }) }))) } });
  }} />;
}

/* W5: hỏi khách trước — để khách tự nói giá; Đúng khách này · Không phải · Khách nói giá khác */
function AskModal({ l, hs, onDone }: { l: { pid: string; vid: string | null; unit: string }; hs: Hit[]; onDone: (h: Hit | null | 'esc', n?: string) => void }) {
  const ok = hs.filter((h) => h.same), [cur, setCur] = useState(0), [say, setSay] = useState<number | null | undefined>(undefined);
  const tel = hs.some((h) => h.tel), h = ok[cur];
  const own = (x: Hit) => customers.find((c) => c.id === x.d.cid)?.name.split(' – ')[0];
  return (
    <Modal size="sm" onClose={() => onDone('esc')} title={`${fullName(l)} có ${hs.length} báo giá${tel ? ' qua điện thoại' : ' khác giá'}`}
      footer={<>
        <button className="btn" data-testid="bq-no" onClick={() => onDone(null)}>Không phải · giá thường</button>
        {say === undefined
          ? <button className="btn" data-testid="bq-say" disabled={!h} onClick={() => { setSay(null); setTimeout(() => document.getElementById('bq-sv')?.focus()); }}>Khách nói giá khác…</button>
          : <button className="btn" data-testid="bq-say-ok" disabled={!say || !h} onClick={() => onDone(h, `khách nói ${fmt(say!)}`)}>Ghi lại · lấy giá báo</button>}
        <button className="btn pri" data-testid="bq-ok" disabled={!h} onClick={() => onDone(h)}>ĐÚNG KHÁCH NÀY · LẤY GIÁ BÁO</button>
      </>}>
      {tel && <div className="alert warn mb-2" data-testid="bq-hint"><div><b>Hỏi khách trước:</b> "Anh/chị gọi lúc nào, ai nghe máy, được báo bao nhiêu?" — để khách tự nói giá, đừng đọc giá trước.</div></div>}
      {!tel && <p className="text-[12px] text-muted mt-0">Khách và người mua hộ có báo giá khác giá cho món này: chọn báo giá đúng.</p>}
      <div role="radiogroup" aria-label="Báo giá" className="flex flex-col gap-1.5" onKeyDown={(e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
        const n = (cur + (e.key === 'ArrowDown' ? 1 : ok.length - 1)) % Math.max(1, ok.length); setCur(n); document.getElementById('bq-o' + n)?.focus();
      }}>
        {hs.map((x) => { const j = ok.indexOf(x); return (
          <label key={x.d.no + x.i} className={`flex gap-2 items-start border rounded-lg px-2 py-1.5 text-[12.5px] min-w-0 ${j < 0 ? 'opacity-60 border-dashed border-line' : j === cur ? 'border-fg border-2' : 'border-line'}`} data-testid="bq-opt">
            <input type="radio" id={'bq-o' + j} name="bq" disabled={j < 0} checked={j === cur} onChange={() => setCur(j)} className="mt-0.5" />
            <span className="min-w-0 [overflow-wrap:anywhere]"><b className="num">{fmt(x.p)}/{x.unit}</b> · {x.tel ? `${x.d.staff} báo ${x.d.tel?.at ?? ''} ${x.d.madeOff === 0 ? 'hôm nay' : dm(x.d.madeOff)}` : `${x.d.no} · ${x.d.staff} · BG của ${own(x) ?? 'khách'}`}
              {x.d.tel && <> · {x.d.tel.name && <b>{x.d.tel.name} · </b>}{x.d.tel.p3 ? `số …${x.d.tel.p3}` : 'không số'}{x.d.tel.note && <> · "{x.d.tel.note}"</>}</>} · SL {String(x.q).replace('.', ',')} · {exp(x.d)}
              {(x.d.tel?.n ?? 0) > 1 && <span className="block text-[11.5px] text-muted" data-testid="bq-tn">Số …{x.d.tel!.p3} đã xin báo giá {x.d.tel!.n} lần · mua {x.d.tel!.nb ?? 0}</span>}
              {j < 0 && <b className="block text-[11.5px]">khác ĐVT / loại: chỉ tham khảo</b>}
              {x.exp && j >= 0 && <b className="block text-[11.5px]">hết hạn: giữ giá báo cần Chủ / Người nhà duyệt</b>}</span>
          </label>); })}
      </div>
      {say !== undefined && <label className="flex items-center gap-2 mt-2 text-[12.5px]">Khách nói
        <NumInput money id="bq-sv" className="fld !w-28 text-right num" aria-label="Giá khách nói" value={say} live={(v) => setSay(v)} onCommit={(v) => setSay(v)} />
        <span className="text-[11.5px] text-muted">vẫn lấy giá đã báo; ghi vào báo giá + HĐ để Chủ xem</span></label>}
    </Modal>
  );
}

/* W2 (R5 R6 R13): báo giá qua điện thoại — món + giá lấy từ giỏ đang soạn (sửa được), số gọi đến / ghi chú không bắt buộc, hạn chọn nhanh.
   Không gắn khách = không tạo khách. Số trùng khách đã có → gợi ý gắn báo giá cho khách đó (hạn theo loại khách). Dưới giá sàn: duyệt như POS. */
function TelModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [rows, setRows] = useState(() => b.lines.filter((l) => !byId(l.pid).svc).map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, price: calc(l, g).unitPrice, ...(l.as ? { as: l.as } : {}) })));
  /* BGL-2: số lấy sẵn từ giỏ — khách có tên: SĐT chính + gắn sẵn; khách mua nhanh: SĐT đã gõ */
  const [pre] = useState(() => (b.cust.type !== 'walk' && b.cust.phone ? { ph: b.cust.phone, cid: b.cust.id, src: 'khách' } : b.walkPhone.trim() ? { ph: b.walkPhone.trim(), cid: '', src: 'SĐT' } : null));
  const [nm, setNm] = useState(b.cust.type === 'walk' ? b.walkName.trim() : ''); /* BGL-3: tên đã gõ ở giỏ */
  const [ph, setPh] = useState(pre?.ph ?? ''), [note, setNote] = useState(''), [days, setDays] = useState(bgDays().tel), [cid, setCid] = useState(pre?.cid ?? ''), [busy, setBusy] = useState(false);
  const dg = ph.replace(/\D/g, ''), hit = dg.length >= 8 ? customers.find((c) => c.type !== 'walk' && [c.phone, ...(c.phones ?? []).map((x) => x.n)].some((x) => x && x.replace(/\D/g, '') === dg)) : undefined;
  const c = cid ? customers.find((x) => x.id === cid) : undefined;
  const [hist, setHist] = useState<TelHist | 'ld' | null>(null);
  useEffect(() => { /* BGL-2: lịch sử số gọi đến (máy chủ đếm; chờ 0,3 giây sau phím cuối) */
    setHist(null);
    if (dg.length < 8 || MOCK) return;
    let on = true;
    const t = setTimeout(() => { setHist('ld'); api.get<TelHist>('docs/tel?ph=' + dg).then((h) => { if (on) setHist(h); }, () => { if (on) setHist(null); }); }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [dg]);
  const low = rows.filter((r) => r.price < floorOf(byId(r.pid), r.vid) * unitOf(byId(r.pid), r.unit, r.vid).f);
  const save = () => {
    if (!rows.length || busy) return;
    const go = async (appr?: string) => {
      setBusy(true);
      try {
        const r = await pos.docCreate({ uid: 'tel-' + Date.now().toString(36), kind: 'quote', cid: c?.id ?? '', lines: rows, tel: { ph: dg, name: nm.trim(), note: note.trim() }, days: c ? daysFor(c) : days, appr });
        pos.billAny(b.id, (y) => { y.lines = []; y.bqS = []; });
        pos.toast(`Đã lưu ${r.doc.no}${c ? ' cho ' + c.name : ' (báo giá ĐT)'} · ${(r.doc.expOff ?? 0) === 0 ? 'hết hạn cuối hôm nay' : 'hết hạn ' + dm(r.doc.expOff)} · giỏ đã làm trống`);
        onClose();
      } catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); setBusy(false); }
    };
    if (low.length) pos.guard(`${low.length} dòng dưới giá sàn trong báo giá ĐT`, (tok) => void go(tok), { lv: Object.fromEntries(low.map((r) => [lvKey(r), r.price])) }, 'gia_san'); else void go();
  };
  const seg = [[0, 'Hôm nay'], [1, 'Hết ngày mai'], [3, '3 ngày']] as const;
  return (
    <Modal size="md" title="Báo giá qua điện thoại" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" data-testid="tel-ok" disabled={!rows.length || busy} onClick={save}>LƯU BÁO GIÁ ĐT</button></>}>
      <div className="overflow-x-auto border border-line rounded-lg">
        <table className="w-full text-[12.5px] border-collapse" data-testid="tel-rows"><thead className="bg-surface-2"><tr className="text-left text-muted text-[11.5px]"><th className="p-1.5">Món</th><th className="p-1.5">ĐVT</th><th className="p-1.5 text-right">SL</th><th className="p-1.5 text-right">Giá báo</th><th /></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i} className="border-t border-line"><td className="p-1.5 min-w-0 [overflow-wrap:anywhere]">{fullName(r)}</td><td className="p-1.5">{r.unit}</td><td className="p-1.5 text-right num">{String(r.qty).replace('.', ',')}</td>
              <td className="p-1.5 text-right"><NumInput money className={`fld !h-8 !w-24 text-right num ${low.includes(r) ? '!border-danger' : ''}`} aria-label={'Giá báo ' + fullName(r)} value={r.price}
                live={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, price: v ?? 0 } : x)))} onCommit={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, price: v ?? 0 } : x)))} /></td>
              <td className="p-1.5"><button className="btn sm" aria-label={'Bỏ dòng ' + fullName(r)} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Bỏ</button></td></tr>))}</tbody></table>
      </div>
      <p className="text-[11.5px] text-muted mt-1 mb-2">Món lấy từ giỏ đang soạn; thêm món: đóng hộp, chọn thêm vào giỏ rồi mở lại.{low.length > 0 && <b className="text-danger"> {low.length} dòng dưới giá sàn: cần duyệt.</b>}</p>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2">
        <label className="flex flex-col gap-0.5 text-[12.5px]">Số gọi đến (không bắt buộc)<input id="tel-ph" className="fld" inputMode="tel" autoComplete="off" value={ph} onChange={(e) => { setPh(e.target.value); setCid(''); }} placeholder="0909…" />
          {pre && ph === pre.ph && <span className="text-[11px] text-muted" data-testid="tel-src">Lấy từ {pre.src} ở giỏ · sửa / xoá được</span>}</label>
        {!c && <label className="flex flex-col gap-0.5 text-[12.5px]">Tên khách (không bắt buộc)<input id="tel-nm" className="fld" autoComplete="off" maxLength={80} value={nm} onChange={(e) => setNm(e.target.value)} placeholder="vd: Anh Sáu" /></label>}
        <label className={`flex flex-col gap-0.5 text-[12.5px] ${c ? '' : 'sm:col-span-2'}`}>Ghi chú nhận ra khách (không bắt buộc)<input id="tel-nt" className="fld" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd: anh sửa nhà hẻm 5" /></label>
      </div>
      {hit && <div className="alert inf mt-2 !flex flex-wrap items-center gap-2" data-testid="tel-hit"><span className="min-w-0 [overflow-wrap:anywhere]">Số này là <b>{hit.name}</b>{c ? ` · báo giá gắn cho khách này, hạn ${daysFor(hit)} ngày` : ' · gắn báo giá cho khách này?'}</span>
        <button className={`btn sm ${c ? '' : 'pri'}`} data-testid="tel-link" aria-pressed={!!c} onClick={() => setCid(c ? '' : hit.id)}>{c ? 'Bỏ gắn' : 'Gắn cho ' + hit.name.split(' – ')[0]}</button></div>}
      {hist && <TelHistRow h={hist} />}
      {!c && <div className="flex flex-wrap items-center gap-2 mt-2 text-[12.5px]"><span>Hạn</span>
        <span role="radiogroup" aria-label="Hạn báo giá" className="inline-flex flex-wrap gap-1">{seg.map(([v, t]) => <button key={v} role="radio" aria-checked={days === v} data-days={v} className={`btn sm ${days === v ? 'pri' : ''}`} onClick={() => setDays(v)}>{t}</button>)}</span></div>}
      <p className="text-[11.5px] text-muted mb-0 mt-2">Người báo: {store.user} · máy tự ghi giờ. Không tạo hồ sơ khách. Tên, SĐT hiện trên phiếu báo giá, tờ in và tin Zalo.</p>
    </Modal>
  );
}


/* BGL-2: lịch sử báo giá ĐT của số đang gõ — một dòng đếm, bấm xem từng lần (20 lần gần nhất, cuộn trong khung) */
type TelHist = { name: string; hd: { n: number; rows: { no: string; off: number; items: string; total: number; staff: string; ret: boolean }[] }; n: number; b: number; x: number; w: number; rows: { no: string; off: number; items: string; total: number; staff: string; st: string; bill: string }[] };
const BOUGHT = ['Chốt toàn phần', 'Chốt một phần'], OPEN = ['Nháp', 'Chưa gửi', 'Đã gửi', 'Đang giữ', 'Giao một phần'];
const res = (r: TelHist['rows'][number]) => (BOUGHT.includes(r.st) ? 'mua' + (r.bill ? ' · ' + r.bill : '') : OPEN.includes(r.st) ? 'đang chờ' : 'không mua · ' + (r.st === 'Đã huỷ' ? 'huỷ' : 'hết hạn'));
const day = (off: number) => (off === 0 ? 'hôm nay' : dm(off));
/* BGL-4 ("duyệt BGL-4 code thẳng" 2026-12-20): khách mua nhanh gõ đủ SĐT ở giỏ → dòng lịch sử ngay dưới (cả khi điện thoại gập khung khách); số mới thì không hiện gì.
   Ô tên trống → điền tên ghi lần gần nhất, một lần cho mỗi giỏ + số (xoá đi thì không điền lại) */
const named = new Set<string>();
export function WalkHist() {
  const pos = usePos(), b = pos.bill, off = isOff(useOff()), dg = b.walkPhone.replace(/\D/g, ''), on = !MOCK && !off && b.cust.type === 'walk' && dg.length >= 10 && dg.length <= 12;
  const h = useQuery({ queryKey: ['tel-hist', dg.slice(-9)], enabled: on, staleTime: 15_000, retry: false, queryFn: () => api.get<TelHist>('docs/tel?ph=' + dg, 8000) }).data;
  useEffect(() => {
    const k = b.id + ':' + dg.slice(-9);
    if (!on || !h?.name || named.has(k)) return;
    named.add(k);
    if (!b.walkName.trim()) pos.billAny(b.id, (y) => { if (!y.walkName.trim()) y.walkName = h.name; });
  }, [on, h, b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || !h || !(h.n || h.hd.n)) return null;
  return <TelHistRow h={h} cart />;
}
function TelHistRow({ h, cart }: { h: TelHist | 'ld'; cart?: boolean }) {
  const pos = usePos();
  const box = 'mt-2 border border-dashed border-line rounded-lg text-[12.5px]';
  if (h === 'ld') return <div className={box + ' px-2 py-1.5 text-muted'} data-testid="tel-hist" aria-live="polite">Đang xem lịch sử số…</div>;
  if (!h.n && !h.hd.n) return <div className={box + ' px-2 py-1.5'} data-testid="tel-hist" aria-live="polite">Số mới · chưa xin báo giá, chưa mua lần nào</div>;
  const tag = 'border border-line rounded-full px-1.5 text-[11px] whitespace-nowrap';
  const load = (no: string) => { const d = pos.docs.find((x) => x.no === no); return cart && d && !d.cid && (d.expOff ?? 0) >= 0 && OPEN.includes(d.status) && pos.bill.src?.no !== no ? d : null; };
  const go = 'btn sm max-sm:min-h-11';
  return (
    <details className={box + ' group' + (cart ? ' bg-surface-2' : '')} data-testid={cart ? 'w-hist' : 'tel-hist'}>
      <summary className="cursor-pointer px-2 py-1.5 min-h-8 max-sm:min-h-11 flex flex-wrap items-center gap-x-2.5 gap-y-1 list-none [&::-webkit-details-marker]:hidden" aria-live="polite">
        {h.n > 0 && <><span>{cart ? <>{h.name && <b className="[overflow-wrap:anywhere]">{h.name} · </b>}báo giá</> : 'Số này đã xin báo giá'} <b className="num">{h.n}</b> lần</span>
        <span className={tag + ' !bg-fg !text-surface !border-fg'}>mua {h.b}</span></>}
        {h.x > 0 && <span className={tag}>không mua {h.x}</span>}
        {h.w > 0 && <span className={tag}>đang chờ {h.w}</span>}
        {h.n > 0 && <span className="text-muted text-[11.5px]">gần nhất {day(h.rows[0].off)}</span>}
        {h.hd.n > 0 && <span data-testid="th-hd">{!h.n && h.name && <b className="[overflow-wrap:anywhere]">{h.name} · </b>}đã mua <b className="num">{h.hd.n}</b> hoá đơn <span className="text-muted text-[11.5px]">gần nhất {day(h.hd.rows[0].off)}</span></span>}
        <span className="ml-auto text-[11.5px] underline"><span className="group-open:hidden">Xem từng lần</span><span className="hidden group-open:inline">Thu gọn</span></span>
      </summary>
      <div className="max-h-44 overflow-auto border-t border-line">
        <table className="w-full border-collapse text-[12px]"><tbody>{h.rows.map((r) => (
          <tr key={r.no} className="border-b border-line align-top">
            <td className="p-1.5 whitespace-nowrap num">{day(r.off)}</td>
            <td className="p-1.5 min-w-0 [overflow-wrap:anywhere]"><b>{r.no}</b> · {r.items} · <b className="num">{fmt(r.total)}</b> · {r.staff}</td>
            <td className="p-1.5 [overflow-wrap:break-word]"><span className="whitespace-nowrap">{res(r).split(' · ')[0]}</span>{res(r).includes(' · ') && <span className="whitespace-nowrap"> · {res(r).split(' · ')[1]}</span>}
              {load(r.no) && <button type="button" className={go + ' pri mt-1 block'} data-testid="th-load" onClick={() => pos.loadDoc(load(r.no)!, undefined, pos.bill.lines.length ? undefined : pos.bill.id)}>Nạp vào giỏ</button>}</td>
          </tr>))}
          {h.hd.rows.map((r) => (
          <tr key={r.no} className="border-b border-line align-top" data-testid="th-hdr">
            <td className="p-1.5 whitespace-nowrap num">{day(r.off)}</td>
            <td className="p-1.5 min-w-0 [overflow-wrap:anywhere]"><b>{r.no}</b> · {r.items} · <b className="num">{fmt(r.total)}</b> · {r.staff}</td>
            <td className="p-1.5"><span className="block">đã mua{r.ret && ' · có trả hàng'}</span>{cart && <a className={go + ' mt-1'} data-testid="th-open" aria-label={'Xem hoá đơn ' + r.no} href={r.off > -90 ? '#/?hd=' + r.no : '#/so-chung-tu?q=' + r.no}>Xem</a>}</td>
          </tr>))}</tbody></table>
        {h.hd.n > h.hd.rows.length && <p className="text-[11px] text-muted px-2 my-1">Hiện {h.hd.rows.length} hoá đơn gần nhất.</p>}
        {h.n > h.rows.length && <p className="text-[11px] text-muted px-2 my-1">Hiện {h.rows.length} lần gần nhất.</p>}
      </div>
    </details>
  );
}
