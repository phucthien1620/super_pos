/* DV-C1 hộp Tiếp nhận sửa / bảo hành (wireframe sua-chua.html mục 1): tra bảo hành (SĐT / tên khách — cả khách lẻ ghi trên HĐ — / số HĐ / tên hàng) → Thêm món
   (loại tự gợi ý theo hạn; đổi loại cần PIN), món từ danh mục / mua nơi khác (luôn Sửa chữa). Bắt tên + SĐT + tình trạng khi nhận. Lưu: in phiếu tiếp nhận + tự in tem nội bộ.
   DV-4 (wireframe dich-vu-4.html mục 3): phí từng món tự điền theo Mẫu in › Dịch vụ, gõ đè được · "In khi lưu" phiếu K80 / không in, tem máy in tem / K80 / không in (máy nhớ).
   DV-5 (wireframe dich-vu-5.html): món của khách khác → hỏi Tách phiếu riêng / Cùng người mang đến, Lưu một lần ra nhiều phiếu · HĐ không SĐT vào phiếu người đang mang đến · kết quả tra có số lần BH. */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { byId, customers, products, svcp } from '../data/mock';
import { api, ApiErr } from '../lib/api';
import { fmt, pkey, skuOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import { ddm, scApi, type Look, type Sc } from '../lib/sc';
import { setTemMay, setTnMay, temBody, temHtml, temMay, tnHtml, tnMay } from './scPrint';
import { sendPrint } from '../lib/printq';
import { usePos } from '../pos/usePos';
import { usePpl } from '../pos/WhoModal';
import { useSession } from '../auth/Auth';
import { Combo, Radios } from '../ui/Combo';
import { NumInput } from '../ui/NumInput';
import { K, Modal } from '../ui/Modal';
import { SrcBox } from '../pur/SrcBox';
import { Strip } from './Photos';
import { phErr, phOut, phsDef, ScPhones, type P } from './ScPhones';
import { phonesOf } from '../lib/party';
import { TvEd, type Tv } from './TvEd';
import { HenChips, henOut, type HK } from './HenChips';

interface It { xp?: { d?: number; s?: number }; xo?: boolean /* BH-5 phí xe gửi NCC theo HĐ */; hd?: string; hdi?: number; pid?: string; vid?: string | null; name: string; sug: 'bh' | 'sc'; kind: 'bh' | 'sc' | 'tv'; tv?: Tv /* DV-16 D7 */; free?: boolean; loi: string; tt: string; pk: string; ke: string; wty?: string; ph?: { blob: Blob; url: string }[] /* DV-3 ảnh tình trạng chưa lưu */; g: number /* DV-5 phiếu thứ mấy */; own?: string; note?: string; via?: string; lan?: number; ngq?: string /* NG-1 mã lô gõ ở ô Nguồn */; fee?: number /* DV-4 gõ đè; thiếu = theo mặc định loại món */ }
const feeOf = (x: It) => (x.kind === 'tv' ? 0 : x.fee ?? (x.kind === 'bh' ? svcp.bh : svcp.ck));
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const plus = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
interface G { name: string; phone: string; cid: string; hen: string; hk?: HK /* HEN-1 phiếu có Thay vật tư; thiếu = Mai */; ps?: P[] /* DV-15 số phụ; thiếu = mặc định theo hồ sơ */ }
const d9 = (x: string) => x.replace(/\D/g, '').slice(-9);

export function ScNew({ onClose, onDone }: { onClose: () => void; onDone?: (s: Sc) => void }) {
  const pos = usePos();
  const [q, setQ] = useState(''), [res, setRes] = useState<Look[] | null>(null), [its, setIts] = useState<It[]>([]);
  const w0 = pos.bill.cust.type === 'walk', [gs, setGs] = useState<G[]>([{ name: w0 ? '' : pos.bill.cust.name, phone: w0 ? '' : pos.bill.cust.phone ?? '', cid: w0 ? '' : pos.bill.cust.id, hen: '' }]); /* DV-10C1 mặc định hẹn sau khi kiểm tra */
  const [ask, setAsk] = useState<Look | null>(null), at = gs.length - 1; /* at: phiếu đang nhập (món từ danh mục vào đây) */
  const hsOf = (g: G) => (g.cid ? phonesOf(customers.find((c) => c.id === g.cid)) : []), psOf = (g: G) => g.ps ?? phsDef(hsOf(g), g.phone); /* DV-15 */
  const upG = (j: number, o: Partial<G>) => setGs((a) => a.map((x, k) => (k === j ? { ...x, ...o } : x)));
  const [pt, setPt] = useState(tnMay), [pm, setPm] = useState(temMay), [ng, setNg] = useState<{ pid: string; vid: string | null; q: string } | null>(null); /* NG-1 */
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [kt, setKt] = useState(''), ppl = usePpl().data, me = useSession().me;
  /* DV-14 ("đồng ý DV-14" 2026-11-14): danh sách tra BH thu gọn sau khi Thêm (giữ chữ) · Đóng / Esc · gõ lại thì mở · món đã thêm không thêm trùng · ↓↑ Enter */
  const [fold, setFold] = useState<string | null>(null), had = (l: Look) => its.filter((x) => x.hd === l.hd && x.hdi === l.hdi).length >= Math.max(1, l.qty || 1); /* dòng HĐ mua SL 2 → thêm được 2 món */
  const toRes = (d: 1 | -1) => { const bs = [...document.querySelectorAll<HTMLButtonElement>('[data-add]:not(:disabled)')], i = bs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0 && d < 0) return; if (i === 0 && d < 0) { document.getElementById('sn-q')?.focus(); return; } bs[Math.min(bs.length - 1, i + d)]?.focus(); };
  useEffect(() => {
    if (q.trim().length < 3) { setRes(null); return; }
    const t = setTimeout(() => void scApi.look(q.trim()).then(setRes, (e) => setErr(msg(e))), 300);
    return () => clearTimeout(t);
  }, [q]);
  const up = (i: number, o: Partial<It>) => setIts((a) => a.map((x, j) => (j === i ? { ...x, ...o } : x)));
  const add = (x: It) => { setIts((a) => [...a, x]); setErr(''); };
  const put = (l: Look, g: number, own = '') => {
    const byName = !l.ph && !l.cid && l.via !== 'sc' && !q.trim().toUpperCase().includes(l.hd);
    setFold(nameOf(l)); setTimeout(() => document.getElementById('sn-q')?.focus());
    add({ g, own, hd: l.hd, hdi: l.hdi, pid: l.pid, vid: l.vid, name: nameOf(l), sug: l.ok ? 'bh' : 'sc', kind: l.ok ? 'bh' : 'sc', loi: '', tt: '', pk: '', ke: '', wty: l.wty, xp: l.xp, xo: l.xo, lan: l.bhN + 1, via: byName ? 'ten' : '',
      note: !l.ph && !l.cid ? (byName ? 'Tìm bằng tên hàng, HĐ không có SĐT: dễ nhận nhầm hàng người khác, xem bill gốc' : 'HĐ không có SĐT: xem bill gốc') : undefined });
  };
  /* DV-5C2: cùng khách (mã khách hoặc 9 số cuối SĐT) → thêm thẳng · HĐ không có chủ để so → phiếu đang nhập · khác khách → hỏi */
  const fromHd = (l: Look) => {
    if (!l.ph && !l.cid) return put(l, at);
    const j = gs.findIndex((g) => (l.cid && g.cid === l.cid) || (d9(l.ph) && d9(g.phone) === d9(l.ph)));
    if (j >= 0) return put(l, j);
    if (!its.some((x) => x.g === at) && !gs[at].phone.replace(/\D/g, '')) { upG(at, { name: gs[at].name || l.who, phone: l.ph, cid: gs[at].cid || l.cid }); return put(l, at); }
    setAsk(l);
  };
  const pick = (k: 'tach' | 'chung') => {
    const l = ask!; setAsk(null);
    if (k === 'chung') return put(l, at, l.who || 'Khách mua nhanh');
    setGs((a) => [...a, { name: l.who, phone: l.ph, cid: l.cid, hen: a[a.length - 1].hen }]); put(l, gs.length);
  };
  const drop = (i: number) => { /* bỏ món cuối của phiếu tách → bỏ luôn phiếu đó */
    const g = its[i].g, rest = its.filter((_, j) => j !== i);
    if (g > 0 && !rest.some((x) => x.g === g)) { setGs((a) => a.filter((_, k) => k !== g)); setIts(rest.map((x) => (x.g > g ? { ...x, g: x.g - 1 } : x))); } else setIts(rest);
  };
  const items = () => products.filter((p) => !p.svc).flatMap((p) => (p.variants ? Object.keys(p.variants.price).map((v) => ({ pid: p.id, vid: v as string | null })) : [{ pid: p.id, vid: null }]))
    .map((x) => ({ v: pkey(x.pid, x.vid), t: nameOf(x), s: skuOf(byId(x.pid), x.vid) }));
  const save = async (appr?: string) => {
    if (busy) return;
    const bad = (t: string, id?: string) => { setErr(t); if (id) document.getElementById(id)?.focus(); };
    if (!its.length) return bad('Chưa có món: tra HĐ rồi bấm Thêm, chọn hàng trong danh mục, hoặc + Món mua nơi khác', 'sn-q');
    const use = gs.map((g, j) => ({ g, j, rows: its.filter((x) => x.g === j) })).filter((x) => x.rows.length);
    for (const { g, j } of use) if (!g.name.trim() || !g.phone.replace(/\D/g, '')) return bad('Nhập tên + SĐT khách (để báo xong, nhắc lấy)', (!g.name.trim() ? 'sn-name' : 'sn-ph') + (j ? '-' + j : ''));
    for (const { g, j } of use) { const k = phErr(g.phone, psOf(g)).findIndex(Boolean); if (k >= 0) return bad(`SĐT khác ${k + 1}: ${phErr(g.phone, psOf(g))[k]}`, `sn-px${j ? '-' + j : ''}-${k}`); }
    for (let i = 0; i < its.length; i++) {
      if (its[i].free && !its[i].name.trim()) return bad(`Món ${i + 1}: mô tả hàng`, 'sn-n-' + i);
      if (!its[i].tt.trim()) return bad(`Món ${i + 1}: ghi tình trạng khi nhận (bằng chứng khi trả)`, 'sn-t-' + i);
      if (its[i].kind === 'tv' && !its[i].tv?.lk.length && !its[i].tv?.cong) return bad(`Món ${i + 1}: Thay vật tư cần ít nhất một vật tư hoặc tiền công`, 'sn-tvl-' + i);
    }
    setBusy(true); setErr('');
    try {
      const list = await api.post<Sc[]>('svc/sc', { appr, ...(kt ? { kt } : {}), groups: use.map(({ g, rows }) => ({ cid: g.cid, name: g.name.trim(), phone: g.phone.trim(), phones: phOut(psOf(g)), ...(rows.some((x) => x.kind === 'tv') ? henOut(g.hk ?? 'mai', g.hen) : { hen: g.hen }),
        items: rows.map((x) => ({ hd: x.hd, hdi: x.hdi, pid: x.hd ? undefined : x.pid, vid: x.vid, name: x.name, kind: x.kind, loi: x.loi, tt: x.tt, pk: x.pk, ke: x.ke, fee: feeOf(x), via: x.via, ...(x.kind === 'tv' && x.tv ? { lk: x.tv.lk, amts: x.tv.lk.map((y) => Math.round((y.gia ?? 0) * y.q)), cong: x.tv.cong ?? 0, ...(x.tv.who ? { who: x.tv.who } : {}) } : {}), ...(x.ngq?.trim() ? { ng: { how: 'lot', q: x.ngq.trim() } } : {}) })) })) });
      for (const [gi, s] of list.entries()) {
      const rows = use[gi].rows;
      /* DV-3: phiếu đã lưu rồi mới gửi ảnh từng món; món gửi lỗi → thông báo có "Gửi lại" (phiếu vẫn lưu) */
      const ups = async (rows: [number, Blob[]][]) => {
        const ok: Sc['photos'] = [], bad: [number, Blob[]][] = [];
        for (const [i, bs] of rows) { try { ok.push(...await scApi.photo(s.no, i, bs)); } catch { bad.push([i, bs]); } }
        if (bad.length) pos.toast(`${s.no}: chưa gửi được ảnh ${bad.length} món (mạng?)`, { label: 'Gửi lại', ms: 20000, fn: () => void ups(bad) });
        else if (rows.length) pos.toast(`${s.no}: đã lưu ${ok!.length} ảnh`);
        return ok!;
      };
      const ph = await ups(rows.map((x, i): [number, Blob[]] => [s.items[i].i, (x.ph ?? []).map((p) => p.blob)]).filter(([, bs]) => bs.length));
      /* DV-4 In khi lưu: phiếu tiếp nhận (K80, ghi số ảnh đã lưu) + tem nội bộ từng món theo máy đã chọn; lỗi máy in → thông báo ghi tên máy, phiếu vẫn lưu */
      const fail = (m: string) => (e: unknown) => pos.toast(`${s.no}: ${m} chưa in được (${msg(e)}) · in lại bằng nút trên phiếu`);
      if (pt === 'k80') void sendPrint({ html: tnHtml({ ...s, photos: ph }), dev: 'k80', title: 'phiếu tiếp nhận ' + s.no, ref: s.no }, pos.toast).then(pos.toast, fail('phiếu tiếp nhận · máy K80'));
      if (pm !== '0') {
        void sendPrint({ html: temHtml(temBody(s, s.items, { mau: 'noi', pk: true }), pm), dev: pm, title: 'tem ' + s.no, ref: s.no + '-tem' }, pos.toast).catch(fail(pm === 'k80' ? 'tem · máy K80' : 'tem · máy in tem'));
        void scApi.tem(s.no, { mau: 'noi', may: pm });
      }
      const what = [pt === 'k80' && 'phiếu (K80)', pm !== '0' && `tem (${pm === 'k80' ? 'K80' : 'máy in tem'})`].filter(Boolean).join(' + ');
      pos.toast(`${s.no}: đã tiếp nhận ${s.items.length} món · ${what ? 'đang in ' + what : 'không in (in sau trên phiếu)'} · xem lại ở nút Sửa / BH (Alt+Z)`); /* DV-7B */
      if (gi === list.length - 1) { onClose(); onDone?.(list[0]); }
      }
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiErr && e.code === 'need_approval') pos.askPin(e.message, (tok) => void save(tok));
      else setErr(msg(e));
    }
  };
  return (
    <Modal size="lg" title="Tiếp nhận sửa chữa / bảo hành / thay vật tư" onClose={onClose}
      footer={<><div className="flex flex-wrap items-center gap-x-3 gap-y-1 mr-auto min-w-0" data-testid="sn-print" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}><b className="text-[12.5px] whitespace-nowrap">In khi lưu</b>
        <span className="inline-flex flex-wrap items-center gap-1"><span className="text-[12px] text-muted whitespace-nowrap">Phiếu tiếp nhận</span>
          <Radios label="Phiếu tiếp nhận" at="data-pt" value={pt} opts={[['k80', 'In K80'], ['0', 'Không in']]} onPick={(v) => { setPt(v); setTnMay(v); }} /></span>
        <span className="inline-flex flex-wrap items-center gap-1"><span className="text-[12px] text-muted whitespace-nowrap">Tem</span>
          <Radios label="In tem" at="data-pm" value={pm} opts={[['tem', 'Máy in tem 50×30'], ['k80', 'K80 (cắt rời)'], ['0', 'Không in tem']]} onPick={(v) => { setPm(v); setTemMay(v); }} /></span>
        <span className="text-[11.5px] text-muted whitespace-nowrap">máy này nhớ</span></div>
        <button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" id="sn-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>{pt === 'k80' || pm !== '0' ? 'LƯU & IN' : 'LƯU'}{new Set(its.map((x) => x.g)).size > 1 && ` ${new Set(its.map((x) => x.g)).size} PHIẾU`} <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col gap-2" data-testid="sc-new" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
        {err && <div className="alert bad" role="alert">{err}</div>}
        <label className="lbl" htmlFor="sn-q">Tra bảo hành / khách: SĐT, tên (cả khách lẻ trên HĐ), số HĐ, tên hàng, serial / model</label>
        <input id="sn-q" className="fld" autoFocus autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setFold(null); }} placeholder="vd 0912 555 777 · HD000812 · bơm"
          onKeyDown={(e) => { if (e.key === 'Escape' && res && fold == null) { e.preventDefault(); e.stopPropagation(); setFold(''); } else if (e.key === 'ArrowDown' && res?.length && fold == null) { e.preventDefault(); toRes(1); } }} />
        {res && fold != null && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="sn-fold">{fold && <span className="min-w-0">Đã thêm <b>{fold}</b> ·</span>}
          <button className="btn sm" id="sn-more" onClick={() => setFold(null)}>Hiện lại kết quả ({res.length})</button></div>}
        {res && fold == null && (res.length ? <div className="flex flex-col gap-1 max-h-52 overflow-auto" data-testid="sn-res"
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); toRes(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFold(''); document.getElementById('sn-q')?.focus(); } }}>
          <div className="flex items-center gap-2 text-[11.5px] text-muted sticky top-0 bg-surface"><span className="flex-1">Kết quả ({res.length}) · ↓↑ chọn · Enter thêm</span><button className="btn sm ghost" id="sn-close" onClick={() => { setFold(''); document.getElementById('sn-q')?.focus(); }}>Đóng<K>Esc</K></button></div>
          {res.map((l) => <div key={l.hd + l.hdi} data-res={`${l.hd}-${l.hdi}`}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 items-center rounded-lg border border-line px-2 py-1 text-[12.5px]">
          <span className="truncate" title={nameOf(l)}><b>{nameOf(l)}</b> <span className="text-muted">· {l.hd} · {ddm(l.d)}{l.who && ' · ' + l.who}</span></span>
          <button className="btn sm row-span-2" data-add={`${l.hd}-${l.hdi}`} disabled={had(l)} onClick={() => fromHd(l)}>{had(l) ? 'Đã thêm' : 'Thêm'}</button>
          <span className="text-[11.5px]"><b className={l.ok ? 'text-success' : l.end ? 'text-danger' : ''}>{l.end ? (l.ok ? 'Còn BH đến ' : 'Hết hạn BH ') + ddm(l.end) + '/' + l.end.slice(0, 4) : 'Không bảo hành'}</b>{(l.m || l.sn?.length) && <span className={l.snHit ? 'font-bold' : 'text-muted'} data-testid="sn-hit"> · {l.snHit ? 'khớp ' : ''}{[l.m && 'model ' + l.m, l.sn?.length && 'SN ' + l.sn.join(', ')].filter(Boolean).join(' · ')}</span>}
            <span className="text-muted"> · {l.ph ? 'SĐT ' + l.ph : 'HĐ không có SĐT'}{l.qty > 1 && ` · SL mua ${l.qty}`}</span></span>
          <span className="col-span-2 flex flex-wrap gap-1 text-[11.5px]" data-testid="sn-hist"><span className="tag whitespace-nowrap">{l.bhN ? `Đã BH ${l.bhN} lần` : 'Chưa BH lần nào'}</span>
            {l.last && <span className="text-muted whitespace-nowrap">gần nhất {l.last.no} · {ddm(l.last.d)}</span>}
            {l.open.length > 0 && <span className="tag warn whitespace-nowrap">Đang ở tiệm{l.open.length > 1 ? ' ' + l.open.length : ''} · {l.open[0]}</span>}
            {l.doi && <span className="tag whitespace-nowrap">Đã đổi ở {l.doi.no}{l.end ? `, BH đến ${ddm(l.end)}/${l.end.slice(0, 4)}` : ''}</span>}</span></div>)}</div>
          : <p className="text-[12px] text-muted m-0">Không thấy HĐ. Chọn hàng trong danh mục hoặc + Món mua nơi khác (Sửa chữa). Khách lẻ không ghi tên / SĐT trên HĐ: tìm bằng số HĐ.</p>)}
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="flex-[2_1_220px]"><Combo id="sn-p" label="Món từ danh mục" type="item" ph="+ Từ danh mục: gõ tên / mã hàng" items={items} value=""
            onPick={(k) => { const [pid, vid] = k.split('|'); add({ g: at, pid, vid: vid || null, name: nameOf({ pid, vid: vid || null }), sug: 'sc', kind: 'sc', loi: '', tt: '', pk: '', ke: '' }); }} /></span>
          <button className="btn sm" id="sn-free" onClick={() => { add({ g: at, name: '', free: true, sug: 'sc', kind: 'sc', loi: '', tt: '', pk: '', ke: '' }); setTimeout(() => document.getElementById('sn-n-' + its.length)?.focus()); }}>+ Món mua nơi khác</button>
        </div>
        {gs.map((g, j) => { const sf = j ? '-' + j : ''; return <div key={j} className={`flex flex-col gap-2 min-w-0 ${gs.length > 1 ? 'rounded-lg border border-line p-2' : ''}`} data-g={j}>
        {gs.length > 1 && <b className="text-[12.5px]">Phiếu {j + 1}</b>}
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="min-w-0"><label className="lbl" htmlFor={'sn-name' + sf}>Khách</label><input id={'sn-name' + sf} className="fld" value={g.name} onChange={(e) => upG(j, { name: e.target.value })} /></div>
          <div className="min-w-0"><label className="lbl" htmlFor={'sn-ph' + sf}>SĐT chính</label><input id={'sn-ph' + sf} className="fld" inputMode="tel" value={g.phone} onChange={(e) => upG(j, { phone: e.target.value })} /></div>
        </div>
        <ScPhones sf={sf} main={g.phone} ps={psOf(g)} hs={hsOf(g)} onMain={(n) => upG(j, { phone: n })} onPs={(ps) => upG(j, { ps })} />
        {its.map((x, i) => x.g === j && <div key={i} className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5" data-ti={i}>
          <div className="flex flex-wrap items-center gap-1.5">
            <b className="whitespace-nowrap">Món {i + 1}</b>
            {x.free ? <input id={'sn-n-' + i} className="fld flex-[1_1_200px] !h-9" aria-label={`Mô tả món ${i + 1}`} placeholder="mô tả hàng (mua nơi khác)" value={x.name} onChange={(e) => up(i, { name: e.target.value })} />
              : <span className="flex-[1_1_200px] min-w-0 truncate" title={x.name}>{x.name}<span className="text-[11.5px] text-muted">{x.hd ? ` · ${x.hd} · BH ${x.wty}` : ' · không theo HĐ'}</span></span>}
            <div role="radiogroup" aria-label={`Loại món ${i + 1}`} className="flex gap-1">
              {(['bh', 'sc', 'tv'] as const).map((k) => <button key={k} role="radio" aria-checked={x.kind === k} data-k={k} disabled={k === 'bh' && !x.hd} className={`btn sm ${x.kind === k ? 'pri' : ''}`}
                title={k === 'bh' && !x.hd ? 'Hàng không theo HĐ của cửa hàng: Sửa chữa (WAR-07)' : k === 'tv' ? 'Thay vật tư hao mòn theo bảng giá: không kiểm tra, không báo giá' : undefined}
                onClick={() => up(i, { kind: k, ...(k === 'tv' && !x.tv ? { tv: { lk: [], cong: null, who: '' } } : {}) })}>{k === 'bh' ? 'Bảo hành' : k === 'sc' ? 'Sửa chữa' : 'Thay vật tư'}</button>)}
            </div>
            <button className="btn ghost sm ib" aria-label={`Bỏ món ${i + 1}`} onClick={() => drop(i)}><X /></button>
          </div>
          {(x.own || (x.hd && x.kind === 'bh' && x.lan)) && <div className="flex flex-wrap gap-1">{x.hd && x.kind === 'bh' && <span className="tag whitespace-nowrap">BH lần {x.lan}</span>}{x.own && <span className="tag whitespace-nowrap" data-testid="sn-own">HĐ của {x.own}</span>}</div>}
          {x.note && <span className="text-[11.5px] font-bold" data-testid="sn-note">{x.note}</span>}
          {x.kind === 'bh' && (x.xp?.d || x.xp?.s) ? <span className="text-[12px]" data-testid={'sn-xp-' + i}>Nếu gửi NCC: phí xe <b>NCC đổi {fmt(x.xp.d ?? 0)}</b> · <b>NCC sửa {fmt(x.xp.s ?? 0)}</b> (khách chịu, thu khi trả)<span className="text-muted"> · {x.xo ? 'theo hàng hiện tại' : 'theo HĐ ' + x.hd}</span></span> : null}{/* BH-5 W6 */}
          {x.kind !== x.sug && x.kind !== 'tv' && <span className="text-[11.5px] font-bold" data-testid="sn-pin">Khác gợi ý ({x.sug === 'bh' ? 'còn hạn → Bảo hành' : 'hết hạn / không HĐ → Sửa chữa'}): lưu cần PIN Người nhà / Chủ</span>}
          <div className="grid gap-1.5 sm:grid-cols-2">
            {x.kind !== 'tv' && <input className="fld" aria-label={`Lỗi khách báo món ${i + 1}`} placeholder="Lỗi khách báo" value={x.loi} onChange={(e) => up(i, { loi: e.target.value })} />}
            <input id={'sn-t-' + i} className="fld" aria-label={`Tình trạng khi nhận món ${i + 1}`} placeholder="Tình trạng khi nhận * (trầy, móp, đủ / thiếu…)" value={x.tt} onChange={(e) => up(i, { tt: e.target.value })} />
            <input className="fld" aria-label={`Phụ kiện kèm món ${i + 1}`} placeholder="Phụ kiện kèm (sạc, pin…)" value={x.pk} onChange={(e) => up(i, { pk: e.target.value })} />
            <input className="fld" aria-label={`Vị trí kệ món ${i + 1}`} placeholder="Vị trí kệ (vd K2-03)" value={x.ke} onChange={(e) => up(i, { ke: e.target.value })} />
          </div>
          {x.pid && !x.free && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid={'sn-ng-w-' + i}><label htmlFor={'sn-ng-' + i} className="whitespace-nowrap">Nguồn</label>
            <input id={'sn-ng-' + i} className="fld !w-40 !h-9" placeholder="Mã lô trên tem (L0123)" value={x.ngq ?? ''} onChange={(e) => up(i, { ngq: e.target.value.slice(0, 30) })} />
            <button type="button" className="btn sm max-sm:!min-h-11" data-testid={'sn-ng-go-' + i} onClick={() => setNg({ pid: x.pid!, vid: x.vid ?? null, q: x.ngq?.trim() || x.hd || '' })}>Tra nguồn…</button>
            <span className="text-[11.5px] text-muted">{x.ngq?.trim() ? 'theo tem' : x.hd ? 'trống = máy đoán theo HĐ ' + x.hd : 'không theo HĐ: gõ mã lô nếu có'}</span></div>}
          {x.kind === 'tv' && <TvEd i={i} t={x.tv ?? { lk: [], cong: null, who: '' }} g={customers.find((c) => c.id === gs[x.g]?.cid)?.group ?? 'Lẻ'} set={(tv) => up(i, { tv })} />}
          {x.kind !== 'tv' && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]"><label htmlFor={'sn-fee-' + i} className="whitespace-nowrap">{x.kind === 'bh' ? 'Phí BH' : 'Phí kiểm tra'}</label>
            <NumInput id={'sn-fee-' + i} money className="fld !w-28 !h-9 text-right num" placeholder="không thu" value={feeOf(x) || null} onCommit={(v) => up(i, { fee: v ?? 0 })} />
            <span className="text-[11.5px] text-muted">{x.fee == null ? 'theo Mẫu in' : 'lần này'}{x.kind === 'sc' && feeOf(x) > 0 ? (svcp.how === 'mien' ? ' · miễn nếu khách đồng ý sửa' : ' · thu thêm khi sửa') : ''}</span></div>}
          <span className="text-[11.5px] text-muted">Ảnh tình trạng <span className="num">{(x.ph ?? []).length} / 6</span> · thu nhỏ trước khi gửi</span>
          <Strip testid={'sn-ph-' + i} label={`Ảnh tình trạng món ${i + 1}`} pics={(x.ph ?? []).map((p) => ({ url: p.url, cap: 'lúc nhận · chưa lưu' }))}
            onAdd={(bs) => up(i, { ph: [...(x.ph ?? []), ...bs] })} onDel={(k) => up(i, { ph: (x.ph ?? []).filter((_, j) => j !== k) })} />
        </div>)}
        <div className="grid gap-2 sm:grid-cols-2 items-end">
          {its.some((x) => x.g === j && x.kind === 'tv') ? <div className="sm:col-span-2 min-w-0"><HenChips id={'sn-hk' + sf} k={g.hk ?? 'mai'} d={g.hen} mix={its.some((x) => x.g === j && x.kind !== 'tv')} set={(hk, hen) => upG(j, { hk, hen })} /></div> : <>
          <div className="min-w-0"><label className="lbl" htmlFor={'sn-hens' + sf}>Hẹn trả</label>
            <select id={'sn-hens' + sf} className="fld" value={g.hen ? 'd' : ''} onChange={(e) => upG(j, { hen: e.target.value ? plus(3) : '' })}><option value="">Hẹn sau khi kiểm tra</option><option value="d">Chọn ngày…</option></select></div>
          {g.hen ? <div className="min-w-0"><label className="lbl" htmlFor={'sn-hen' + sf}>Ngày hẹn trả</label><input id={'sn-hen' + sf} type="date" className="fld" min={plus(0)} value={g.hen} onChange={(e) => upG(j, { hen: e.target.value || plus(3) })} /></div>
            : <span className="text-[11.5px] text-muted" data-testid="sn-henx">Phiếu in "cửa hàng sẽ báo lại sau khi kiểm tra"; hẹn khi khách đồng ý báo giá. Chưa hẹn quá 2 ngày → Việc cần làm.</span>}</>}
        </div></div>; })}
        {!me?.kt && <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-2 items-center" data-testid="sn-kt">{/* SCX-1 C1: thợ kiểm tra (không bắt buộc) */}
          <label className="lbl" htmlFor="sn-kt">Thợ kiểm tra (không bắt buộc)</label>
          <select id="sn-kt" className="fld" value={kt} onChange={(e) => setKt(e.target.value)}><option value="">— chưa giao (thợ bấm "Tôi làm") —</option>{(ppl?.users ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
      </div>
      {ask && <Modal size="sm" title="Món của khách khác" onClose={() => setAsk(null)}
        footer={<><button className="btn" onClick={() => setAsk(null)}>Huỷ</button><button className="btn" id="sn-chung" onClick={() => pick('chung')}>Cùng người mang đến</button><button className="btn pri" id="sn-tach" autoFocus onClick={() => pick('tach')}>Tách phiếu riêng</button></>}>
        <p className="m-0 text-[12.5px]" data-testid="sn-ask"><b>{nameOf(ask)}</b> là của <b>{ask.who || 'Khách mua nhanh'}</b>{ask.ph && ` · ${ask.ph}`}, khác {gs[at].name}.</p></Modal>}
      {ng && <SrcBox pid={ng.pid} vid={ng.vid} q0={ng.q} onClose={() => setNg(null)} />}
    </Modal>
  );
}
