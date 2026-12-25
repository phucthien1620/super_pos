import { Lock, Minus, Plus, Scissors, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { byId } from '../data/mock';
import { chipText, inBase, ml, planBad, planList, r2, specOf, type Cut } from '../lib/cut';
import { calc, fmt, groupOf } from '../lib/pricing';
import { anchors, mkAs } from '../lib/small';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

const WHY = ['Chưa tìm thấy đoạn dở trên kệ', 'Đoạn dở hỏng / bẩn', 'Khách cần cuộn nguyên', 'Khác'];
const QUICK = [1, 2, 5, 10]; /* CL-4: hàng chưa khai mốc lượng nhỏ */

/* CUT-06/07/08: hộp thoại cắt lẻ ngay trên POS. lineKey có = sửa dòng giỏ; không có = thêm một đoạn cắt mới.
   CL-4 ("đồng ý CL-4C1…C6"): chọn đơn vị (m · kg · cuộn…, Alt+U) — ô "Khách cần" gõ theo đơn vị, kế hoạch cắt vẫn theo mét ·
   đơn vị "cân" theo POS-5b (quyền / PIN, wm = số mét cắt) · bảng giá gọn · chip mốc / 1 đơn vị lớn / nguyên cuộn */
export function CutModal({ pid, lineKey, qty0, onClose, onMore, askPin }: {
  pid: string; lineKey?: number; qty0?: number; onClose: () => void; onMore: () => void; askPin: (msg: string, ok: (tok?: string, by?: string) => void) => void;
}) {
  const pos = usePos(), b = pos.bill, p = byId(pid), sp = specOf(p), CUTMIN = sp.keep, g = groupOf(b), base = p.units[0].n;
  const orig = b.lines.find((l) => l.key === lineKey);
  const [un, setUn] = useState(orig?.unit ?? base);
  const [uq, setUq] = useState(orig ? orig.qty : qty0 ?? 1); /* số lượng theo đơn vị đang chọn */
  const [wm, setWm] = useState<number | undefined>(orig?.wm); /* dòng cân đã có: giữ số mét đã cắt tới khi đổi số */
  const [ap, setAp] = useState<{ tok?: string; by?: string }>({ tok: orig?.pka, by: orig?.pkBy });
  const [cut, setCut] = useState<Cut>(orig?.cut ?? { src: 'auto', why: '', keepOvr: false });
  const isNew = !orig;
  const u = p.units.find((x) => x.n === un) ?? p.units[0], isW = !!u.w && u.f !== 1;
  const qty = isW && wm != null ? wm : r2(uq * u.f); /* số mét cho kế hoạch cắt */

  const draft = { key: lineKey ?? -1, qty, cut };
  const mine = inBase(p, b.lines.filter((l) => l.pid === pid)).map((l) => (l.key === lineKey ? draft : l));
  const pl = planList(isNew ? [...mine, draft] : mine, pos.rm[pid] ?? [], pos.rolls[pid] ?? 0, sp).get(draft.key)!;
  const r = calc({ pid, vid: null, unit: un, qty: uq, wm: isW ? qty : undefined, override: orig?.override ?? null }, g);
  const pick = (src: string) => setCut({ src, why: '', keepOvr: false });
  /* CL-3 ("đồng ý CL-3C1…C5"): lấy từ nhiều đoạn — điền sẵn đoạn dài trước, người bán sửa số mét mỗi đoạn; mở được cả khi có đoạn đủ dài */
  const segs = pl.open.filter((x) => !x.fresh).sort((a, c) => c.len - a.len), mode = cut.src === 'roll' ? 'roll' : cut.src === 'join' ? 'many' : 'one';
  const useNow = cut.use ?? pl.use ?? [], tOf = (id: string) => useNow.find((x) => x.id === id)?.t, sum = r2(useNow.reduce((x, y) => x + y.t, 0));
  const putUse = (use: { id: string; t: number }[]) => setCut({ src: 'join', why: '', keepOvr: false, use: segs.flatMap((x) => use.filter((y) => y.id === x.id && y.t > 0)) });
  const prefill = (q = qty) => { let need = q; const use = []; for (const x of segs) { if (need <= 0) break; const t = r2(Math.min(x.len, need)); use.push({ id: x.id, t }); need = r2(need - t); } putUse(use); };
  const setT = (id: string, t: number | null) => putUse([...useNow.filter((x) => x.id !== id), ...(t && t > 0 ? [{ id, t: r2(t) }] : [])]);
  const toggle = (id: string) => { const len = segs.find((x) => x.id === id)!.len, rest = r2(qty - sum); setT(id, tOf(id) != null ? null : rest > 0 ? Math.min(len, rest) : len); };
  const changeQty = (v: number) => { if (v > 0) { setUq(r2(v)); setWm(undefined); if (cut.src === 'join') prefill(r2(v * u.f)); else if (cut.src === 'roll') pick('auto'); } };
  const whole = (id: string, len: number) => { setUn(base); setUq(len); setWm(undefined); pick(id); };
  /* đơn vị cân: nhân viên chưa có quyền "Được áp giá gói" → PIN (POS-5b C6) */
  const setUnit = (n: string, q?: number, then?: () => void) => {
    const x = p.units.find((y) => y.n === n); if (!x) return;
    const go = (tok?: string, by?: string) => { setUn(n); setWm(undefined); setAp({ tok, by }); if (q != null) setUq(q); if (then) then(); else if (cut.src === 'roll') pick('auto'); };
    if (x.w && x.f !== 1 && !pos.canPk && n !== un) askPin(`Bán theo ${n}: ${p.name}`, go); else go(ap.tok, ap.by);
  };
  const rollU = p.units.find((x) => x.f === sp.roll), big = p.units.filter((x) => x.f > 1 && x !== rollU);
  const mks = anchors(p), rollOn = cut.src === 'roll' && r2(qty) === sp.roll;
  const takeRoll = () => setUnit(rollU?.n ?? base, rollU ? 1 : sp.roll, () => setCut({ src: 'roll', why: 'Khách cần cuộn nguyên', keepOvr: false }));
  const needWhy = pl.mode === 'roll' && pl.tot > 0 && !cut.why;
  const block = planBad(pl) || needWhy;
  const step = u.f === 1 || isW ? 0.5 : 1;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.altKey || e.key.toLowerCase() !== 'u' || p.units.length < 2) return;
      e.preventDefault(); const n = p.units[(p.units.findIndex((x) => x.n === un) + 1) % p.units.length].n;
      setUnit(n); pos.toast('Đơn vị: ' + n);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  const save = () => {
    const ex = { unit: un, wm: isW ? qty : undefined, pka: isW ? ap.tok : undefined, pkBy: isW ? ap.by : undefined };
    if (isNew) { pos.addCutLine(pid, uq, cut, ex); pos.toast(`Đã thêm ${ml(uq)} ${un}${u.f !== 1 ? ` (${ml(qty)} m)` : ''} ${p.name}${isW ? ' · cân rồi gõ số ' + un : ''}`); }
    else pos.setCut(lineKey!, cut, uq, ex);
    onClose();
  };

  return (
    <Modal ce size="lg" title={<span className="inline-flex items-center gap-2"><Scissors className="size-4" />Cắt lẻ · {p.name}</span>} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{isNew ? 'Huỷ' : 'Đóng'}</button>
        {!isNew && <button className="btn add" onClick={onMore}><Plus />Cắt thêm đoạn khác</button>}
        <button className="btn pri xl" disabled={block} onClick={save} title={block ? 'Chọn cách cắt trước' : undefined}>
          {isNew ? `THÊM VÀO GIỎ · ${ml(uq)} ${un}` : 'XONG'}</button>
      </>}>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="rounded-lg border border-line p-2.5">
            {p.units.length > 1 && <>
              <div className="flex items-center gap-2 mb-2 min-w-0">
                <span className="text-[12px] text-muted flex-none">Đơn vị:</span>
                <div className="flex gap-1 flex-wrap" role="radiogroup" aria-label="Đơn vị bán">
                  {p.units.map((x) => <button key={x.n} role="radio" aria-checked={x.n === un} data-cu={x.n} className={`btn sm ${x.n === un ? 'pri' : ''}`} onClick={() => setUnit(x.n)}>{x.n}</button>)}
                </div>
                <kbd className="hidden md:inline text-[10.5px] text-muted ml-auto flex-none">Alt+U</kbd>
              </div>
              <div className="flex flex-wrap gap-x-1 gap-y-0.5 text-[12px] mb-2" data-testid="cut-pl" aria-label="Bảng giá">
                {p.units.map((x, i) => <span key={x.n} className="whitespace-nowrap">{i > 0 && <span aria-hidden className="text-muted">· </span>}
                  <button className={`num cursor-pointer hover:underline ${x.n === un ? 'font-bold' : ''}`} data-pu={x.n} onClick={() => setUnit(x.n)}>
                    {fmt(calc({ pid, vid: null, unit: x.n, qty: 1, override: null }, g).unitPrice)}đ/{x.n}{x.f > 1 && <span className="text-muted"> ({ml(x.f)} m)</span>}</button></span>)}
              </div>
            </>}
            <span className="lbl">Khách cần ({un})</span>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex h-9 touch-44 border border-line rounded-lg overflow-hidden">
                <button className="w-9 bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label={`Bớt ${ml(step)} ${un}`} onClick={() => changeQty(Math.max(0.1, uq - step))}><Minus className="size-4" /></button>
                <NumInput value={uq} aria-label={u.f === 1 ? 'Số mét khách cần' : `Số ${un} khách cần`} autoFocus className="w-16 border-0 text-center font-bold num bg-surface touch-in" live={(v) => v && changeQty(v)} onCommit={(v) => v && changeQty(v)} />
                <button className="w-9 bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label={`Thêm ${ml(step)} ${un}`} onClick={() => changeQty(uq + step)}><Plus className="size-4" /></button>
              </div>
              <span className="num" data-testid="cut-cv">{u.f !== 1 && <>{ml(uq)} {un} = {isW ? '≈ ' : ''}{ml(qty)} m · </>}{un} × {fmt(r.unitPrice)}đ = <b>{fmt(r.total)}đ</b>{rollOn && <span className="text-muted"> · khui cuộn nguyên, không cắt</span>}</span>
            </div>
            {isW && <p className="text-[11.5px] text-muted mt-1">Cắt ước {ml(qty)} m · vào giỏ rồi cân, gõ số {un} thật{ap.by ? ` · duyệt: ${ap.by}` : ''}</p>}
            <div className="flex gap-1 flex-wrap mt-2" aria-label="Lượng nhanh">
              {mks.length
                ? mks.map((a) => { const t = mkAs(p, a, 1); return <button key={a.at} className="btn sm" title={`Dòng lượng nhỏ riêng · ${t}`} onClick={() => { pos.addSmall(pid, t); onClose(); }}>{t}</button>; })
                : QUICK.map((v) => <button key={v} className={`btn sm ${un === base && v === uq ? 'pri' : ''}`} aria-pressed={un === base && v === uq} onClick={() => { setUnit(base, v); }}>{ml(v)} {base}</button>)}
              {big.map((x) => <button key={x.n} className={`btn sm ${un === x.n && uq === 1 ? 'pri' : ''}`} onClick={() => setUnit(x.n, 1)}>1 {x.n}</button>)}
              <button className={`btn sm ${rollOn ? 'pri' : ''}`} data-c="roll" aria-pressed={rollOn} disabled={pl.rolls < 1 && !rollOn} title={pl.rolls < 1 ? 'Hết cuộn nguyên' : 'Khui cuộn nguyên, không cắt'} onClick={takeRoll}>
                {pl.rolls < 1 && !rollOn ? 'Hết cuộn nguyên' : `Nguyên ${rollU?.n ?? 'cuộn'} ${ml(sp.roll)} m`}</button>
            </div>
          </div>
          {pl.prior.length > 0 && <p className="text-[11.5px] text-muted my-1.5">Dòng trước trong giỏ đã dùng: {pl.prior.join(' · ')} (không dùng lại)</p>}

          <div className="flex items-center gap-2 mt-2.5 min-w-0">
            <span className="text-[12px] text-muted flex-none">Cách cắt:</span>
            <div className="flex gap-1 flex-wrap" role="group" aria-label="Cách cắt">
              <button className={`btn sm ${mode === 'one' ? 'pri' : ''}`} aria-pressed={mode === 'one'} data-how="one" onClick={() => pick('auto')}>Một đoạn</button>
              <button className={`btn sm ${mode === 'many' ? 'pri' : ''}`} aria-pressed={mode === 'many'} data-how="many" disabled={!segs.length} onClick={() => prefill()}>Lấy từ nhiều đoạn</button>
              <button className={`btn sm ${mode === 'roll' ? 'pri' : ''}`} aria-pressed={mode === 'roll'} data-how="roll" onClick={() => pick('roll')}>Khui cuộn nguyên · còn {pl.rolls}</button>
            </div>
          </div>
          {mode === 'many' ? <>
            <span className="lbl mt-2">Đoạn dở (dài → ngắn) · Space chọn / bỏ · gõ số mét vào ô Cắt</span>
            <div className="flex flex-col gap-1" data-testid="cut-many">
              {segs.map((r, i) => {
                const t = tOf(r.id), on = t != null, left = r2(r.len - (t ?? 0));
                return (
                  <div key={r.id} data-r={r.id} role="checkbox" aria-checked={on} aria-label={`${r.id} · ${ml(r.len)} m`} tabIndex={0}
                    className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${on ? 'border-2 border-primary' : 'border-line'}`}
                    onClick={(e) => { if (!(e.target as HTMLElement).closest('input,label')) toggle(r.id); }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      const go = (d: number) => { e.preventDefault(); document.querySelectorAll<HTMLElement>('[data-testid=cut-many] [data-r]')[i + d]?.focus(); };
                      if (e.key === ' ') { e.preventDefault(); toggle(r.id); } else if (e.key === 'ArrowDown') go(1); else if (e.key === 'ArrowUp') go(-1);
                      else if (e.key === 'Enter' && !block) { e.preventDefault(); save(); }
                    }}>
                    <b className="num w-14 flex-none">{ml(r.len)} m</b>
                    <span className="flex-1 min-w-0 truncate whitespace-nowrap text-[12px]">{r.id}</span>
                    <label className="flex items-center gap-1 text-[12px] flex-none">Cắt
                      <NumInput value={t ?? null} data-t aria-label={`Cắt từ ${r.id} (m)`} className="fld !h-7 !w-14 text-center num" live={(v) => setT(r.id, v)} onCommit={(v) => setT(r.id, v)} /></label>
                    <span data-left className={`w-[68px] flex-none text-right whitespace-nowrap text-[11.5px] ${left < -1e-9 ? 'text-danger' : on && left > 0 && left < CUTMIN ? 'text-warning' : 'text-muted'}`}>{on ? (left < -1e-9 ? 'quá đoạn' : `còn ${ml(left)} m`) : ''}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11.5px] text-muted mt-1.5 max-sm:hidden">↑↓ đi giữa các đoạn · Space chọn / bỏ · Enter xác nhận · mỗi đoạn giữ mã cũ</p>
          </> : <>
          <span className="lbl mt-2.5">Đoạn dở còn (ngắn → dài) · chọn đoạn để cắt</span>
          <div className="flex flex-col gap-1">
            {pl.open.map((r) => {
              /* C1 tách cuộn: phần lẻ (rest) mới là phần cắt từ đoạn dở */
              const need = pl.mode === 'split' ? pl.rest! : qty, can = need > 0 && r.len >= need - 1e-9, on = (pl.mode === 'rem' || pl.mode === 'split') && pl.src?.id === r.id, res = r2(r.len - need);
              return (
                <div key={r.id} className={`flex items-center gap-2 p-2 rounded-lg border ${on ? 'border-2 border-primary' : 'border-line'} ${can || r.fresh ? '' : 'opacity-60'}`}>
                  <b className="num w-14 flex-none">{ml(r.len)} m</b>
                  <div className="flex-1 min-w-0 text-[12px]">{r.id}{on && <span className="tag solid ml-1.5">đang chọn</span>}
                    <div className="text-[11.5px] text-muted">
                      {can ? (res === 0 ? 'cắt vừa hết đoạn' : <>cắt xong dư {ml(res)} m{res < CUTMIN && <span className="text-warning"> · ngắn</span>}</>) : `ngắn hơn ${ml(need)} m`}
                      {pl.auto?.id === r.id && <b className="text-fg"> · gợi ý</b>}
                    </div>
                  </div>
                  {!r.fresh && can && !on && <button className="btn sm" onClick={() => pick(r.id)}>Cắt từ đây</button>}
                  {!r.fresh && <button className="btn ghost sm" title="Khách lấy trọn đoạn này" onClick={() => whole(r.id, r.len)}>Lấy trọn</button>}
                </div>
              );
            })}
            {!pl.open.length && <div className="text-muted text-[12px]">Không còn đoạn dở.</div>}
          </div>
          </>}
        </div>

        <div className="flex flex-col gap-2 min-w-0">
          <b>Kế hoạch cắt</b>
          {pl.mode === 'rem' && <>
            <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="cut-plan">
              Cắt <b>{ml(qty)} m</b> từ <b>{pl.src!.id}</b> ({ml(pl.srcLen!)} m) · {pl.manual ? 'bạn chọn' : 'gợi ý tự động'}<br />
              Còn dư <b>{ml(pl.res!)} m</b>{pl.res === 0 && ' → đoạn hết, tự lưu trữ khi hoàn tất bill'}
              {cut.keepOvr && <span className="tag ok ml-1.5"><Lock />đã duyệt giữ dư</span>}
            </div>
            {pl.manual && pl.auto && pl.auto.id !== pl.src!.id && <button className="btn ghost sm self-start" onClick={() => pick('auto')}>Dùng gợi ý {pl.auto.id}</button>}
            {pl.warn && (
              <div className="alert warn">
                <TriangleAlert />
                <div><b>Dư {ml(pl.res!)} m, ngắn hơn {CUTMIN} m</b> (khó bán lại).
                  <div className="flex gap-1.5 flex-wrap mt-1.5">
                    <button className="btn sm" onClick={() => whole(pl.src!.id, pl.srcLen!)}>Bán luôn cả đoạn ({ml(pl.srcLen!)} m)</button>
                    <button className="btn sm" onClick={() => {
                      const ok = () => setCut((c) => ({ ...c, keepOvr: true }));
                      pos.canCost ? ok() : askPin(`Cắt và giữ lại đoạn dư ngắn hơn ${CUTMIN} m.`, ok);
                    }}><Lock />Vẫn cắt, giữ đoạn dư (PIN)</button>
                  </div></div>
              </div>
            )}
          </>}
          {pl.mode === 'split' && <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="cut-plan">
            Cuộn dài {sp.roll} m, không có đoạn liền {ml(qty)} m → <b>{chipText(pl)}</b>.
            <div className="text-[11.5px] text-muted mt-1">{pl.n! + (pl.extra ? 1 : 0) > pl.rolls ? `⚠ Chỉ còn ${pl.rolls} cuộn nguyên trong kho (vẫn bán được, báo âm kho).` : `Kho còn ${pl.rolls} cuộn nguyên.`} Phần lẻ cắt từ đoạn khác: bấm "Cắt từ đây" ở đoạn đó.</div>
          </div>}
          {pl.mode === 'join' && <>
            <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="cut-plan">
              Lấy từ {pl.use!.length} đoạn: {pl.use!.map((x) => `${x.id} ${ml(x.t)} m`).join(' + ') || '—'}<br />
              <span data-testid="cut-tot">Đã chọn <b>{ml(sum)} / {ml(qty)} m</b></span> · mỗi đoạn trừ đúng số đã chọn, giữ mã cũ
            </div>
            {(!!pl.gap || !!pl.bad?.length) && <div className="alert bad" role="alert" data-testid="cut-err"><TriangleAlert /><div>
              {pl.gap ? (pl.gap > 0 ? <b>Còn thiếu {ml(pl.gap)} m</b> : <b>Thừa {ml(-pl.gap)} m</b>) : null}{pl.bad?.length ? <> {pl.bad.join(', ')} không đủ dài</> : null} · sửa số mét mỗi đoạn cho khớp.</div></div>}
            {!pl.gap && !pl.bad?.length && !!pl.short?.length && <div className="alert warn" data-testid="cut-err"><TriangleAlert /><div>
              <b>Cảnh báo:</b> {pl.short.map((id) => `${id} còn ${ml(r2(segs.find((x) => x.id === id)!.len - tOf(id)!))} m`).join(', ')}, ngắn hơn dư tối thiểu {ml(CUTMIN)} m (khó bán lại) · vẫn cắt được.</div></div>}
          </>}
          {pl.mode === 'roll' && <>
            <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="cut-plan">{pl.n! > 1 ? <>Cuộn dài {sp.roll} m, không có đoạn liền {ml(qty)} m: khui <b>{pl.n} cuộn nguyên</b>{pl.n! > pl.rolls && <span className="text-warning"> (còn {pl.rolls} cuộn)</span>}</> : <>Khui <b>cuộn nguyên</b>, cắt {ml(qty)} m</>} · {pl.res ? <>dư <b>{ml(pl.res!)} m</b> thành đoạn dở mới.</> : 'vừa hết, không dư.'}</div>
            {pl.tot > 0 && (
              <div className="rounded-lg border border-dashed border-line p-2.5 text-[12px]" role="group" aria-label="Lý do khui cuộn">
                <b>Không chặn bán.</b> Còn {ml(pl.tot)} m đoạn dở. Chọn lý do để Người nhà/Chủ rà soát (không cần PIN):
                <div className="flex gap-1 flex-wrap mt-1.5">
                  {WHY.map((w) => <button key={w} aria-pressed={cut.why === w} className={`btn sm ${cut.why === w ? 'pri' : ''}`} onClick={() => setCut({ ...cut, why: w })}>{w}</button>)}
                </div>
              </div>
            )}
          </>}
          {pl.mode === 'none' && (
            <div className="alert warn" data-testid="cut-plan"><TriangleAlert /><div><b>Không có đoạn dở dài liền {ml(qty)} m.</b> Tổng đoạn dở {ml(pl.tot)} m. Chọn <b>Lấy từ nhiều đoạn</b> (nếu khách đồng ý) hoặc <b>Khui cuộn nguyên</b>.</div></div>
          )}
          <AdHoc onAdd={(len) => pos.guard(`Tạo đoạn dở ${ml(len)} m (cộng tồn).`, (tok) => void pos.addRem(pid, len, tok).then((id) => pos.toast(`Đã tạo đoạn dở ${id} · ${ml(len)} m (cộng tồn, ưu tiên bán)`), (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))), undefined, 'doan_do')} />
        </div>
      </div>
    </Modal>
  );
}

/* CUT-04: đoạn dư đo được nhưng chưa có mã */
function AdHoc({ onAdd }: { onAdd: (len: number) => void }) {
  const [v, setV] = useState<number | null>(null);
  return (
    <div className="rounded-lg border border-line bg-surface-2 p-2.5 mt-auto">
      <label className="lbl" htmlFor="cut-ad">Tạo đoạn dở nhanh · đoạn dư chưa có mã</label>
      <div className="flex gap-1.5">
        <NumInput id="cut-ad" className="fld" placeholder="Chiều dài đo (m)" value={v} live={setV} onCommit={setV} />
        <button className="btn" disabled={!v} onClick={() => { if (v) { onAdd(r2(v)); setV(null); } }}>Tạo</button>
      </div>
    </div>
  );
}
