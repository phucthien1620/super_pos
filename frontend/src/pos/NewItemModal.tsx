import { useRef, useState } from 'react';
import { products } from '../data/mock';
import { blank } from '../items/ItemEditor';
import { cf, ccNum } from '../lib/cc';
import { adjStock, autoCode, cmOf, defCat, dupOf, leafItems, ROLES } from '../lib/items';
import { vn } from '../lib/variant';
import { fmt } from '../lib/pricing';
import type { Product } from '../lib/types';
import { warParse } from '../lib/war';
import { MOCK } from '../lib/api';
import { barOk, barOwner, issue } from '../lib/bars';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { AskLoai, useAsk } from '../items/MergeBox';
import { addLoai } from '../lib/merge';
import { usePos } from './usePos';
import { Gallery, movePend } from '../items/Gallery';

/* INV-09 + H10 + H11 (DUYỆT WIREFRAME POS bán hàng): thêm hàng mới ngay trên POS, chống trùng tên; 3 nút lưu:
   LƯU (Ctrl+Enter) · LƯU & THÊM MỚI (Alt+N: hồ sơ trống, giữ nhóm) · LƯU & TẠO BẢN SAO (Ctrl+Shift+Enter: giữ thông số, đơn vị, giá, BH, vốn; xoá tên, mã vạch, tồn).
   Ghi máy chủ qua đường danh mục (lib/sync); nhân viên ngoài tạo hàng thì máy chủ để "chờ duyệt" */
type Form = { name: string; alias: string; spec: string; cat: string; barcode: string; unit: string; price: string; unit2: string; f2: string; p2: string; stock: string; war: string; cost: string; add: boolean; bu: '1' | '2'; qty: string; buy: string };
const empty = (cat = '', add = true, qty = '1'): Form => ({ name: '', alias: '', spec: '', cat, barcode: '', unit: 'cái', price: '', unit2: '', f2: '', p2: '', stock: '', war: '', cost: '', add, bu: '2', qty, buy: '' });
/* MH-14 ("đồng ý" 2026-12-07, wireframe mh-14.html): mở từ phiếu nhập → SL nhập, đơn vị nhập, giá nhập (vai trò thấy vốn) đi thẳng vào dòng phiếu */
export type PurX = { qty: number; unit: string; price?: number };

/* onLoai: G3 — tên giống hàng nhiều loại có sẵn → thêm thành loại / dùng loại có sẵn (vào giỏ khi tick) */
export function NewItemModal({ name0, onClose, onAdded, onLoai, pur }: { name0?: string; onClose: () => void; onAdded: (p: Product, add: boolean, x?: PurX) => void; onLoai?: (p: Product, k: string) => void; pur?: { qty?: number; no?: string } }) {
  const pos = usePos(), leaves = leafItems();
  const [f, setF] = useState<Form>(() => ({ ...empty(defCat(), true, String(pur?.qty ?? 1)), ...(name0 && barOk(name0) ? { barcode: name0 } : { name: name0 ?? '' }) })) /* QM-1: quét mã lạ → Tạo hàng: mã vào ô Mã vạch */;
  const [batch, setBatch] = useState<string[]>([]), [copy, setCopy] = useState(false), [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const dr = useRef({ imgs: [] } as unknown as Product), [, bump] = useState(0); /* người dùng 2026-12-07: chọn ảnh ngay khi tạo hàng (giữ ở máy, lưu hàng xong mới gửi) */
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const dup = dupOf(f.name)?.p, ask = useAsk(f.name);
  /* G3: loại mới lấy giá lẻ + tồn đang gõ (tồn qua phiếu điều chỉnh) */
  const toLoai = () => {
    const a = ask.a!, price = +f.price.replace(/\D/g, ''), st = +f.stock.replace(',', '.') || 0;
    if (!a.has) {
      if (!(price > 0)) { setErr('gõ giá lẻ cho loại mới'); return; }
      addLoai(a.p, a.k, price);
      if (st && !pur) adjStock([{ pid: a.p.id, vid: a.k, v: st }], 'Tồn khi thêm loại', ROLES[pos.role]);
    }
    if (f.add || a.has || pur) onLoai?.(a.p, a.k);
    pos.toast(a.has ? `Dùng loại có sẵn ${a.p.name} ${vn(a.p, a.k)}` : `Đã thêm loại ${vn(a.p, a.k)} vào ${a.p.name}${pur ? ' · đã vào phiếu' : f.add ? ' · đã thêm vào giỏ' : ''}`);
    onClose();
  };
  const focusName = () => setTimeout(() => box.current?.querySelector<HTMLInputElement>('#np-name')?.focus(), 30);

  const save = (mode?: 'new' | 'copy') => {
    const price = +f.price.replace(/\D/g, ''), w = warParse(f.war), f2 = +f.f2, p2 = +f.p2.replace(/\D/g, ''), cost = pur ? 0 : ccNum(f.cost), qty = +f.qty.replace(',', '.') || 0, buy = +f.buy.replace(/\D/g, '');
    const er = [!f.name.trim() && 'nhập tên hàng', !pur && !(price > 0) && 'giá lẻ > 0', pur && !(qty > 0) && 'SL nhập > 0', pur && pos.canCost && !(buy > 0) && 'giá nhập > 0', !f.cat && 'chọn nhóm hàng', w.k === 'err' && 'bảo hành: ' + w.err, f.unit2.trim() && !(f2 >= 2) && 'đơn vị phụ cần hệ số ≥ 2'].filter(Boolean);
    if (er.length) { setErr(er.join(' · ')); return; }
    const bar = f.barcode.trim();
    if (bar && !barOk(bar)) { setErr('mã vạch là 8–14 chữ số (trống = máy tự sinh)'); return; }
    { const o = bar ? barOwner(products, bar, '') : null; if (o) { setErr(`mã vạch đã thuộc ${o.p.name}`); return; } }
    const u = f.unit.trim() || 'cái', units = [{ n: u, f: 1 }, ...(f.unit2.trim() ? [{ n: f.unit2.trim(), f: f2, ...(p2 > 0 ? { fixed: p2 } : {}) }] : [])];
    let code = autoCode(f.name); /* Lát 0: ≤ 8 ký tự, đã bỏ mã trùng */
    if (code === 'tự sinh') code = 'SP' + String(Date.now()).slice(-6);
    const p: Product = {
      ...blank(), id: 'p' + Date.now(), code, name: f.name.trim(), alias: f.alias.trim(), spec: f.spec.trim(), cat: f.cat, barcode: bar, bars: bar ? [{ c: bar, u, k: '', src: 'hang' }] : [], /* H8: mã tự sinh 828… máy chủ cấp khi lưu */
      base: price, floor: 0, /* HM-1C1: như Hàng hoá, sàn do Chủ đặt */ stock: pur ? 0 : +f.stock.replace(',', '.') || 0, units, saleUnit: u, buyUnit: units.length > 1 && (!pur || f.bu === '2') ? units[1].n : u,
      warranty: w.k === 'val' ? w.text : 'Không', warrantyOwn: w.k === 'val' || w.k === 'none',
      ...(pos.canCost && cost > 0 ? (cmOf({ ...blank(), cat: f.cat } as Product) === 'cd' ? { costFix: cost, costR: cost / price } : { cost0: cost, costR: cost / price }) : {}), /* theo cách tính vốn của nhóm; BQ = vốn đầu (không ép sang cố định) */ st: pos.canCost ? 'ban' : 'cho', by: pos.canCost ? undefined : 'Nhân viên',
    };
    if (dr.current.imgs?.length) { p.imgs = dr.current.imgs; movePend(dr.current, p.id); }
    dr.current = { imgs: [] } as unknown as Product;
    products.push(p);
    if (MOCK) issue(p, products);
    onAdded(p, !pur && f.add, pur ? { qty, unit: p.buyUnit, ...(pos.canCost && buy > 0 ? { price: buy } : {}) } : undefined);
    pos.toast(`Đã tạo ${p.name} (${p.code})${p.st === 'cho' ? ' · chờ Người nhà duyệt' : ''}${pur ? ` · đã vào phiếu, SL ${String(qty).replace('.', ',')}` : f.add ? ' · đã thêm vào giỏ' : ''}`);
    if (!mode) { onClose(); return; }
    setBatch((b) => [...b, p.name]); setErr(''); setCopy(mode === 'copy');
    setF(mode === 'copy' ? { ...f, name: '', barcode: '', stock: '' } : empty(f.cat, f.add, String(pur?.qty ?? 1)));
    focusName();
  };
  const key = (e: React.KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); save(e.shiftKey ? 'copy' : undefined); } };
  const inp = (k: keyof Form, lb: string, ph = '', extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0"><label className="lbl" htmlFor={'np-' + k}>{lb}</label>
      <input id={'np-' + k} className="fld" placeholder={ph} value={f[k] as string} onChange={(e) => set(k, e.target.value)} autoComplete="off" {...extra} /></div>
  );

  return (
    <Modal ce size="md" title={pur ? `Hàng mới · vào phiếu ${pur.no || 'nhập'}` : 'Thêm hàng mới'} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{batch.length ? 'Xong' : 'Huỷ'}</button>
        <button className="btn" data-testid="np-copy" title="Ctrl+Shift+Enter: lưu rồi mở bản sao (giữ thông số, đơn vị, giá, bảo hành, vốn; xoá tên, mã vạch, tồn)" onClick={() => save('copy')}>LƯU &amp; TẠO BẢN SAO</button>
        <button className="btn" data-k="n" data-testid="np-new" title="Alt+N: lưu rồi mở hồ sơ trống (giữ nhóm hàng)" onClick={() => save('new')}>LƯU &amp; THÊM MỚI</button>
        <button className="btn pri xl" data-testid="np-save" title="Ctrl+Enter" onClick={() => save()}>{pur ? 'LƯU VÀO PHIẾU' : 'LƯU'}</button>
      </>}>
      <div ref={box} onKeyDown={key} className="grid gap-2 sm:grid-cols-2">
        {batch.length > 0 && <div className="sm:col-span-2 alert !block text-[12px]" data-testid="np-batch">Lượt này đã thêm <b>{batch.length} hàng</b>{pur ? ' vào phiếu' : ''}: {batch.join(' · ')}{copy && <> · <b>đang tạo bản sao</b>: đổi tên, mã vạch</>}</div>}
        <div className="sm:col-span-2">{inp('name', 'Tên hàng *', 'VD: Van bi inox Ø34', { autoFocus: true })}
          {ask.a && <AskLoai a={ask.a} unit={f.unit} mgr={pos.canCost} onAdd={toLoai} onUse={toLoai} onOwn={ask.own} />}
          {!ask.a && dup && <div className="alert warn mt-1"><span>Giống <b>{dup.name}</b>: nên dùng hàng có sẵn để tránh trùng. <button className="btn sm ml-1" onClick={() => { onClose(); onAdded(dup, true); }}>Dùng hàng này</button></span></div>}</div>
        <div className="sm:col-span-2 min-w-0"><span className="lbl">Ảnh (tuỳ chọn, tối đa 3)</span><Gallery p={dr.current} draft mgr toast={pos.toast} onChange={() => bump((x) => x + 1)} /></div>
        {inp('alias', 'Tên phụ nội bộ', 'VD: van bi 34')}{inp('spec', 'Quy cách (chữ)', 'VD: Ø34 · inox 304')}
        <div className="min-w-0"><label className="lbl" htmlFor="np-cat">Nhóm hàng (nhóm lá) *</label>
          {/* người dùng 2026-12-02: gõ tìm chọn nhóm (không dấu, cả đường nhóm cha) */}
          <Combo id="np-cat" label="Nhóm hàng (nhóm lá)" ph="Gõ tìm nhóm…" items={() => leaves} text={(v) => leaves.find((x) => x.v === v)?.t} value={f.cat} onPick={(v) => set('cat', v)} /></div>
        {inp('barcode', 'Mã vạch (quét hoặc gõ)', 'trống = máy tự sinh')}
        {inp('unit', 'Đơn vị bán (chính) *')}{!pur && inp('price', 'Giá lẻ / đơn vị chính (đ) *', '', { inputMode: 'numeric' })}
        <div className="min-w-0"><label className="lbl" htmlFor="np-unit2">Đơn vị phụ · = bao nhiêu</label>
          <div className="flex gap-1.5"><input id="np-unit2" className="fld" placeholder="VD: hộp" value={f.unit2} onChange={(e) => set('unit2', e.target.value)} />
            <input className="fld !w-24" aria-label="Hệ số đơn vị phụ" inputMode="numeric" placeholder="10" value={f.f2} onChange={(e) => set('f2', e.target.value)} /></div></div>
        {inp('p2', 'Giá cố định đơn vị phụ (đ)', 'tuỳ chọn', { inputMode: 'numeric' })}
        {pur ? <>
          {f.unit2.trim() && <div className="min-w-0"><span className="lbl" id="np-bu-l">Nhập theo</span><div className="flex flex-wrap gap-1" role="radiogroup" aria-labelledby="np-bu-l">{(['1', '2'] as const).map((k) => { const on = f.bu === k; return (
            <button key={k} type="button" role="radio" aria-checked={on} data-bu={k} className={`btn sm max-sm:min-h-11 ${on ? 'pri' : ''}`} onClick={() => set('bu', k)}
              onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set('bu', k === '1' ? '2' : '1'); setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-bu="${k === '1' ? '2' : '1'}"]`)?.focus(), 0); } }}>
              {k === '1' ? f.unit.trim() || 'cái' : `${f.unit2.trim()}${+f.f2 >= 2 ? ` (${f.f2} ${f.unit.trim() || 'cái'})` : ''}`}</button>); })}</div></div>}
          {inp('qty', 'SL nhập *', '1', { inputMode: 'decimal' })}
          {pos.canCost && inp('buy', `Giá nhập / ${(f.bu === '2' && f.unit2.trim()) || f.unit.trim() || 'cái'} (đ) *`, '', { inputMode: 'numeric' })}
          {inp('price', 'Giá lẻ / đơn vị chính (đ) · tuỳ chọn', 'trống = đặt sau', { inputMode: 'numeric' })}
          {inp('war', 'Bảo hành', '12 = 12 tháng · 7n = 7 ngày · trống = không')}
          {!+f.price.replace(/\D/g, '') && <div className="sm:col-span-2 alert warn text-[12px]" data-testid="np-nop">Chưa gõ giá lẻ: hàng vào phiếu được; bán ở POS sẽ báo "chưa có giá" tới khi Chủ / Người nhà đặt giá ở hồ sơ hàng.</div>}
        </> : <>
        {inp('stock', 'Tồn (đơn vị chính)', '0', { inputMode: 'decimal' })}{inp('war', 'Bảo hành', '12 = 12 tháng · 7n = 7 ngày · trống = không')}
        {pos.canCost && inp('cost', 'Giá vốn / đơn vị chính', 'số hoặc mã chữ (KFV.R)')}
        {pos.canCost && f.cost && <div className="text-[11.5px] text-muted self-end pb-2">= {fmt(ccNum(f.cost))}đ · mã {cf(ccNum(f.cost))}</div>}
        <label className="sm:col-span-2 flex gap-2 items-center text-[12.5px]"><input type="checkbox" checked={f.add} onChange={(e) => set('add', e.target.checked)} />Thêm 1 vào giỏ ngay sau khi tạo</label></>}
        {!pos.canCost && pos.can('hang_moi') && <div className="sm:col-span-2 alert warn" data-testid="ni-ban">Bạn được tạo hàng <b>bán ngay</b>: vốn để trống, Chủ / Người nhà điền vốn sau (Việc cần làm nhắc).</div>}
        {!pos.canCost && !pos.can('hang_moi') && <div className="sm:col-span-2 alert warn">Nhân viên ngoài tạo hàng: hàng có nhãn <b>chờ duyệt</b> để Người nhà bổ sung vốn, kiểm nhóm và giá sàn.</div>}
        {err && <div className="sm:col-span-2 alert bad" role="alert"><b>Chưa lưu được:</b> {err}</div>}
      </div>
    </Modal>
  );
}
