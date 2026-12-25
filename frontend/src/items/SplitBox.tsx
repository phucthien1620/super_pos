/* Hồ sơ v3 · GĐ4: hộp Rã thành hàng thường / Tách ra hàng riêng / Chuyển thành hàng nhiều loại (wireframe hang-hoa-ho-so-v3.html). */
import { useEffect, useState } from 'react';
import { attrDefs } from '../data/mock';
import { def, qf, vkeys, vnE } from '../lib/items';
import { fmt, skuOf } from '../lib/pricing';
import { doSplit, doToMulti, splitRefs, type SplitRes } from '../lib/split';
import type { Product, Role } from '../lib/types';
import { Combo } from '../ui/Combo';
import { Modal, K } from '../ui/Modal';

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SplitModal({ p, keys, role, dirty, onClose, onDone }: { p: Product; keys: string[]; role: Role; dirty: boolean; onClose: () => void; onDone: (r: SplitRes) => void }) {
  const all = keys.length === vkeys(p).length, mu = p.units[0].n, verb = all ? 'rã' : 'tách';
  const [refs, setRefs] = useState<string[] | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => { splitRefs(p.id, keys).then(setRefs, (e) => { setRefs([]); setMsg(err(e)); }); }, []);
  const why = role !== 'chu' ? 'Chỉ Chủ được ' + verb + ' hàng.' : dirty ? `Hồ sơ có thay đổi chưa lưu: lưu trước rồi ${verb}.` : '';
  const off = busy || refs == null || !!refs.length || !!why;
  const go = async () => { if (off) return; setBusy(true); try { onDone(await doSplit(p, keys)); } catch (e) { setMsg(err(e)); setBusy(false); } };
  return <Modal size="lg" title={all ? `Rã thành hàng thường · ${p.name}` : `Tách ra hàng riêng · ${vnE(p, keys[0])}${keys.length > 1 ? ` (+${keys.length - 1})` : ''}`} onClose={onClose}
    footer={<><span className="flex-1" /><button className="btn" onClick={onClose}>Huỷ</button>
      <button className="btn pri" id="split-ok" disabled={off} onClick={go}>{busy ? 'Đang làm…' : all ? `RÃ ${keys.length} HÀNG` : 'TÁCH'}<K>Ctrl+Enter</K></button></>}>
    <div data-testid="split-box" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); void go(); } }} tabIndex={-1}>
      <p className="mt-0 text-[12.5px]">{all ? `${keys.length} loại → ${keys.length} hàng mới. Hàng cũ chuyển "Lưu trữ", tồn về 0.` : `${keys.length} loại → ${keys.length} hàng mới; hàng còn ${vkeys(p).length - keys.length} loại.`}
        {' '}Tồn chuyển bằng phiếu <b>"Rã hàng"</b> (giữ vốn). Phần chung + ô riêng ● chép thành thông tin của hàng mới, giữ nguyên giá đang bán.</p>
      <table className="w-full text-[12.5px]"><thead><tr className="text-muted"><th className="text-left font-medium">Hàng mới</th><th className="text-left font-medium">Mã SP</th><th className="text-right font-medium">Tồn chuyển</th><th className="text-right font-medium">Giá lẻ</th></tr></thead>
        <tbody>{keys.map((k) => <tr key={k} className="border-b border-line"><td>{p.name} {vnE(p, k)}</td><td>{skuOf(p, k)}</td><td className="text-right num">{qf(p.variants!.stock[k] ?? 0)} {mu}</td><td className="text-right num">{p.variants!.price[k] ? fmt(p.variants!.price[k]) : '—'}</td></tr>)}</tbody></table>
      {refs == null && <p className="text-[12px] text-muted">Đang kiểm chứng từ đang mở…</p>}
      {!!refs?.length && <p className="alert warn" data-testid="split-blk">⚠ Còn chứng từ đang mở: {refs.join('; ')} → xử lý trước (giao xong / huỷ / đổi hàng) rồi {verb}.</p>}
      {why && <p className="alert warn" data-testid="split-why">{why}</p>}
      {msg && <p className="alert warn">{msg}</p>}
      <p className="text-[11.5px] text-muted mb-0">Chỉ Chủ. Máy tự sao lưu trước khi {verb} và ghi nhật ký. Hoàn tác được khi các hàng mới chưa bán / nhập. Báo cáo theo hàng: trước ngày {verb} nằm ở hàng cũ.
        Mã vạch từng loại làm cùng H8: hàng mới chưa có mã vạch (trống = tự sinh khi lưu hồ sơ).</p>
    </div>
  </Modal>;
}

/* hàng thường đang có → hàng nhiều loại: tồn, vốn, giá vào loại đầu tiên (phiếu Chuyển loại) */
export function MultiModal({ p, role, dirty, onClose, onDone }: { p: Product; role: Role; dirty: boolean; onClose: () => void; onDone: (no: string) => void }) {
  const [a, setA] = useState(''), [v, setV] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const why = role !== 'chu' ? 'Chỉ Chủ được chuyển hàng thành nhiều loại.' : dirty ? 'Hồ sơ có thay đổi chưa lưu: lưu trước rồi chuyển.' : '';
  const go = async () => {
    const d = def(a);
    if (why || busy) return;
    if (!d || !v.trim()) { setMsg('Chọn thuộc tính và gõ giá trị của hàng đang có'); return; }
    setBusy(true); try { onDone((await doToMulti(p, d, v.trim())).no); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  return <Modal fit size="md" title={'Chuyển thành hàng nhiều loại · ' + p.name} onClose={onClose}
    footer={<><span className="flex-1" /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="on-ok" disabled={busy || !!why} onClick={go}>{busy ? 'Đang làm…' : 'CHUYỂN'}<K>Ctrl+Enter</K></button></>}>
    <div data-testid="on-box" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); void go(); } }}>
      <p className="mt-0 text-[12.5px]">Tồn <b>{qf(p.stock)} {p.units[0].n}</b>, vốn, giá lẻ chuyển vào <b>loại đầu tiên</b> (phiếu "Chuyển loại"). Hoá đơn cũ giữ nguyên. Giá · đơn vị · kho thành phần <b>dùng chung</b>.</p>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2">
        <div><label className="lbl" htmlFor="on-a">Thuộc tính đầu tiên</label><Combo id="on-a" label="Thuộc tính đầu tiên" type="attr" ph="VD Màu, Cỡ, Dung tích…" value={a} items={() => attrDefs.filter((d) => !d.arch).map((d) => ({ v: d.key, t: d.label, s: d.values.length + ' giá trị' }))} onPick={setA} /></div>
        <div><label className="lbl" htmlFor="on-v">Giá trị của hàng đang có</label><input className="fld" id="on-v" placeholder="VD 200g" value={v} onChange={(e) => setV(e.target.value)} /></div></div>
      {why && <p className="alert warn">{why}</p>}{msg && <p className="alert warn">{msg}</p>}
    </div>
  </Modal>;
}
