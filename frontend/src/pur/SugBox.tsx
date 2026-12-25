/* MH-8 (DUYỆT WIREFRAME MH-8 · gn-5.html · t136, "đồng ý MH-8C1…C4"): bảng gợi ý giá bán sau phiếu nhập — dùng ở hộp "Đã nhập kho" và hộp mở từ Việc cần làm.
   Cột nhóm = nhóm giá đang khai · làm tròn (bước + Lên / Gần nhất, máy nhớ) · giá nhóm "% mặc định" | "giữ chênh lệch cũ" · mỗi dòng Áp / Giữ giá cũ,
   chưa chọn = Để sau · sửa giá = tự Áp · dòng Áp có giá nhóm dưới vốn phải "Đồng ý dưới vốn". LƯU: Áp → giá máy chủ (nhật ký cũ → mới), Giữ → bỏ, Để sau → Việc cần làm */
import { sure } from '../ui/Sure';
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { applySug, setSugCfg, sugCalc, sugCfg, sugUnits, type Sug, type SugCfg, type SugG } from '../lib/pur';
import { saved } from '../lib/sync';
import { HH, P } from '../lib/items';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from '../pos/usePos';

type Pos = ReturnType<typeof usePos>;
const same = (a: Sug, b: Sug) => a.k === b.k && a.no === b.no;
/* LƯU: áp dòng Áp (gửi máy chủ), bỏ dòng Giữ, dòng còn lại (Để sau) thay vào danh sách chờ. Trả lời nhắn gọn */
/* MHG-1 A2: mỗi hàng một dòng — dòng của phiếu mới thay dòng cũ cùng hàng (ghi "thay dòng PN-…") */
export function saveSug(pos: Pos, rows: Sug[], c = sugCfg()) {
  const ids = applySug(rows, c), sau = rows.filter((r) => r.st !== 'ap' && r.st !== 'giu');
  for (const id of ids) void saved(id).then((e) => e && pos.toast('Chưa lưu được giá: ' + e));
  pos.setPur((s) => {
    const left = sau.map((r) => { const o = s.sug.find((x) => x.k === r.k && x.no !== r.no); return { ...r, st: 'sau' as const, ...(o && !r.rep ? { rep: o.no } : {}) }; });
    return { ...s, sug: [...s.sug.filter((x) => !rows.some((r) => r.k === x.k)), ...left] };
  });
  const n = (k: Sug['st']) => rows.filter((r) => r.st === k).length;
  return { ap: n('ap'), giu: n('giu'), sau: sau.length };
}
/* MHG-1 A3: Bỏ dòng khỏi danh sách ngay (cả danh sách chờ trên máy chủ) · Hoàn tác 10 giây */
export function useSugDrop(pos: Pos, rows: Sug[], set: (r: Sug[]) => void) {
  return (rs: Sug[]) => {
    const had = rs.filter((r) => pos.pur.sug.some((x) => same(x, r)));
    set(rows.filter((r) => !rs.some((x) => same(x, r))));
    pos.setPur((s) => ({ ...s, sug: s.sug.filter((x) => !rs.some((r) => same(r, x))) }));
    pos.toast(`Đã bỏ ${rs.length === 1 ? rs[0].nm : rs.length + ' hàng'} khỏi gợi ý giá bán`, { label: 'Hoàn tác', ms: 10000, fn: () => {
      set([...rows]); if (had.length) pos.setPur((s) => ({ ...s, sug: [...s.sug.filter((x) => !had.some((r) => same(r, x))), ...had] }));
    } });
  };
}
const dd = (iso?: string) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
export const sugMsg = (r: { ap: number; giu: number; sau: number }) => `Đã lưu: áp giá mới ${r.ap} hàng · giữ giá cũ ${r.giu}${r.sau ? ` · ${r.sau} hàng vào Việc cần làm` : ''}`;
export const sugBlock = (rows: Sug[], c: SugCfg) => rows.filter((r) => r.st === 'ap' && !r.below && sugCalc(r, c).bad);

export function SugBox({ rows, set, cfg, setCfg, onDrop }: { rows: Sug[]; set: (r: Sug[]) => void; cfg: SugCfg; setCfg: (c: SugCfg) => void; onDrop: (r: Sug[]) => void }) {
  const up = (i: number, x: Partial<Sug>) => set(rows.map((r, j) => (j === i ? { ...r, ...x } : r)));
  const cf = (x: Partial<SugCfg>) => { const c = { ...cfg, ...x }; setCfg(c); setSugCfg(c); set(rows.map((r) => ({ ...r, gs: undefined }))); }; /* đổi cách tính → bỏ giá nhóm gõ tay, giữ giá lẻ gõ tay */
  const cs = rows.map((r) => sugCalc(r, cfg)), block = sugBlock(rows, cfg);
  const seg = (r: Sug, i: number) => <span className="inline-flex flex-wrap items-center gap-1 mt-1" role="group" aria-label={'Xử lý ' + r.nm}>
    {(['ap', 'giu'] as const).map((k) => <button key={k} type="button" className={`btn sm !h-6 ${r.st === k ? 'pri' : ''}`} data-sg={k} aria-pressed={r.st === k} aria-label={(k === 'ap' ? 'Áp ' : 'Giữ giá cũ ') + r.nm}
      onClick={() => up(i, { st: r.st === k ? 'sau' : k })}>{k === 'ap' ? 'Áp' : 'Giữ giá cũ'}</button>)}
    {(r.st ?? 'sau') === 'sau' && <span className="text-[11px] border border-dashed border-line rounded-full px-1.5 whitespace-nowrap" data-testid="sg-sau">Để sau</span>}</span>;
  /* lỗi 2026-12-03: Áp đổi cả giá riêng đơn vị phụ → báo trước trên dòng */
  const uln = (r: Sug) => { const us = sugUnits(r, cfg); return us.length ? <span className="block text-[11px]" data-testid="sg-units">{us.map((u) => `${u.n} ${fmt(u.o)} → ${fmt(u.v)}`).join(' · ')}</span> : null; };
  const src = (r: Sug) => <>{uln(r)}<span className="block text-muted text-[11px]" data-testid="sg-src">từ {r.no}{r.at ? ' · ' + dd(r.at) : ''}{r.rep && <span className="tag ml-1 !text-[10.5px]">thay dòng {r.rep}</span>}</span></>;
  const drop = (r: Sug, cls = '') => <button type="button" className={`btn sm ${cls}`} data-testid="sg-drop" aria-label={'Bỏ khỏi danh sách: ' + r.nm} title="Bỏ khỏi danh sách (không đổi giá) · Hoàn tác được" onClick={() => onDrop([r])}>Bỏ</button>;
  const below = (r: Sug, i: number) => (cs[i].bad && r.st === 'ap' ? <label className="flex gap-1.5 items-center text-[11.5px] mt-1"><input type="checkbox" data-testid="sg-below" checked={!!r.below} onChange={(e) => up(i, { below: e.target.checked })} />Đồng ý dưới vốn</label> : null);
  const nbIn = (r: Sug, i: number) => <NumInput money className={`fld !h-7 !w-24 text-right num font-bold ${r.st === 'giu' ? 'opacity-45' : ''}`} aria-label={'Giá lẻ mới ' + r.nm} value={cs[i].nb}
    onCommit={(v) => { if (v && v !== cs[i].nb) up(i, { nb: v, nbm: true, gs: undefined, st: 'ap' }); }} />;
  const gCell = (r: Sug, i: number, x: SugG) => x.na ? <span className="text-muted">—</span> : x.ro
    ? <span className="italic text-muted num" data-g={x.n}>{fmt(x.v!)}<span className="block text-[10.5px] not-italic">{x.ro}</span></span>
    : <span className="inline-block text-right">
      <NumInput money className={`fld !h-7 !w-24 text-right num ${x.bad ? '!border-danger !border-dashed !border-2' : ''} ${r.st === 'giu' ? 'opacity-45' : ''}`} aria-label={`Giá ${x.n} mới ${r.nm}`} aria-invalid={x.bad || undefined} value={x.v!}
        onCommit={(v) => { if (v != null && v !== x.v) up(i, { gs: { ...r.gs, [x.n]: v }, st: 'ap' }); }} />
      <span className="block text-[10.5px] text-muted num">cũ {fmt(x.o!)}</span>{x.bad && <b className="block text-[10.5px] text-danger">dưới vốn</b>}</span>;
  return <div data-testid="pn-sug">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] mb-2">
      <label className="flex items-center gap-1.5 whitespace-nowrap">Làm tròn
        <select className="fld !h-8 !w-auto" aria-label="Bước làm tròn" data-testid="sg-step" value={cfg.step} onChange={(e) => cf({ step: +e.target.value })}>{[0, 100, 500, 1000, 5000, 10000].map((n) => <option key={n} value={n}>{n ? fmt(n) : 'Không'}</option>)}</select>
        <select className="fld !h-8 !w-auto" aria-label="Kiểu làm tròn" data-testid="sg-up" value={cfg.up ? 'up' : 'near'} onChange={(e) => cf({ up: e.target.value === 'up' })}><option value="up">Lên</option><option value="near">Gần nhất</option></select></label>
      {HH.groups.length > 0 && <span className="flex flex-wrap gap-x-3" role="radiogroup" aria-label="Giá nhóm đổi theo">
        <label className="flex items-center gap-1.5 whitespace-nowrap"><input type="radio" name="sg-gm" data-testid="sg-def" checked={!cfg.keep} onChange={() => cf({ keep: false })} />Theo % mặc định của nhóm</label>
        <label className="flex items-center gap-1.5 whitespace-nowrap"><input type="radio" name="sg-gm" data-testid="sg-keep" checked={cfg.keep} onChange={() => cf({ keep: true })} />Giữ chênh lệch cũ của hàng</label></span>}
      {rows.length > 1 && <button type="button" className="btn sm ml-auto" data-testid="sg-dropall" onClick={() => { void sure(`Bỏ cả ${rows.length} hàng khỏi gợi ý giá bán?`, { d: 'Giá bán giữ nguyên. Hoàn tác được.', ok: `Bỏ ${rows.length} hàng` }).then((y) => { if (y) onDrop(rows); }); }}>Bỏ tất cả</button>}
    </div>
    <div className="overflow-x-auto max-sm:hidden border border-line rounded-md">
      <table className="w-full text-[12.5px] border-collapse">
        <thead><tr className="text-left text-[11.5px] text-muted border-b border-line [&>th]:px-1.5 [&>th]:py-1.5 [&>th]:font-medium [&>th]:whitespace-nowrap">
          <th className="sticky left-0 bg-surface z-[1]">Hàng</th><th className="text-right">Vốn cũ → mới</th><th className="text-right">Giá lẻ cũ</th><th className="text-right">Giá lẻ mới</th>
          {HH.groups.map((g) => <th key={g.n} className="text-right" data-gh={g.n}>{g.n} <span className="font-normal">(−{Math.round((1 - g.k) * 100)}%)</span></th>)}<th className="text-right">Lãi lẻ</th><th /></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.k + r.no} className="border-b border-line align-top [&>td]:px-1.5 [&>td]:py-1.5" data-sr={i} data-st={r.st ?? 'sau'}>
          <td className="sticky left-0 bg-surface z-[1] min-w-[180px] max-w-[240px]"><span className="break-words">{r.nm}</span>{src(r)}<div>{seg(r, i)}</div>{below(r, i)}</td>
          <td className="text-right num whitespace-nowrap">{fmt(r.oc)} → <b>{fmt(r.nc)}</b></td><td className="text-right num">{r.ob ? fmt(r.ob) : <span className="text-muted">chưa có</span>}</td>
          <td className="text-right">{nbIn(r, i)}{r.nbm && <span className="block text-[10.5px] text-muted">gõ tay</span>}</td>
          {cs[i].gs.map((x) => <td key={x.n} className="text-right">{gCell(r, i, x)}</td>)}<td className="text-right num">{cs[i].pct}%</td><td>{drop(r)}</td></tr>)}</tbody>
      </table>
    </div>
    <div className="sm:hidden flex flex-col gap-2">{rows.map((r, i) => <div key={r.k + r.no} className="rounded-lg border border-line p-2 text-[12.5px]" data-sc={i} data-st={r.st ?? 'sau'}>
      <div className="flex items-start gap-2"><b className="break-words flex-1 min-w-0">{r.nm}</b>{drop(r, 'min-h-11 min-w-11')}</div>{src(r)}<div>{seg(r, i)}</div>
      <div className="flex justify-between gap-2 mt-1"><span>Vốn</span><span className="num">{fmt(r.oc)} → <b>{fmt(r.nc)}</b></span></div>
      <div className="flex justify-between items-center gap-2 mt-1"><span>Giá lẻ (cũ {r.ob ? fmt(r.ob) : "chưa có"}) · lãi {cs[i].pct}%</span>{nbIn(r, i)}</div>
      {cs[i].gs.map((x) => <div key={x.n} className="flex justify-between items-start gap-2 mt-1"><span>{x.n}</span>{gCell(r, i, x)}</div>)}
      {below(r, i)}</div>)}</div>
    {block.length > 0 && <p className="text-[12px] text-danger mt-1.5 mb-0" role="alert" data-testid="sg-block"><b>Chưa lưu được:</b> {block.map((r) => r.nm).join(', ')} có giá nhóm dưới vốn: tick "Đồng ý dưới vốn", sửa giá hoặc chọn "Giữ giá cũ".</p>}
  </div>;
}

/* nút cuối hộp: Áp tất cả dòng chưa chọn · LƯU · áp N · giữ giá cũ M · để sau K */
export function SugBtns({ rows, set, cfg, onSave }: { rows: Sug[]; set: (r: Sug[]) => void; cfg: SugCfg; onSave: () => void }) {
  const n = (k: string) => rows.filter((r) => (r.st ?? 'sau') === k).length;
  return <>
    {n('sau') > 0 && <button className="btn" data-testid="sg-all" onClick={() => set(rows.map((r) => ((r.st ?? 'sau') === 'sau' ? { ...r, st: 'ap' } : r)))}>Áp tất cả dòng chưa chọn</button>}
    <button className="btn pri xl" data-testid="sg-ok" disabled={!rows.length || sugBlock(rows, cfg).length > 0} onClick={onSave}>LƯU · áp {n('ap')} · giữ giá cũ {n('giu')} · để sau {n('sau')}</button>
  </>;
}
export const useSugCfg = () => useState(sugCfg);

/* PUR-06 · MH-8C3: gợi ý giá bán để sau (Mua hàng · Việc cần làm) — cùng bảng với hộp Đã nhập kho, xử lý từng phần, đóng hộp = giữ nguyên chờ */
export function SugModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), [g, setG] = useState(() => pos.pur.sug.filter((x) => !!P(x.pid))), [cfg, setCfg] = useSugCfg(); /* MHG-1: hàng đã xoá → ẩn dòng (trước: cả màn lỗi) */
  const drop = useSugDrop(pos, g, setG);
  const save = () => { pos.toast(sugMsg(saveSug(pos, g, cfg))); onClose(); };
  const close = () => { saveSug(pos, g.map((r) => ({ ...r, st: 'sau' as const })), cfg); onClose(); }; /* giữ giá đang sửa dở */
  return (
    <Modal size="xxl" title={`Gợi ý giá bán mới · ${g.length} hàng`} onClose={close} footer={<><button className="btn" onClick={close}>Đóng (để sau)</button><SugBtns rows={g} set={setG} cfg={cfg} onSave={save} /></>}>
      <SugBox rows={g} set={setG} cfg={cfg} setCfg={setCfg} onDrop={drop} />
    </Modal>
  );
}
