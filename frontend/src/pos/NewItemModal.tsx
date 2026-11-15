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
import { Modal } from '../ui/Modal';
import { AskLoai, useAsk } from '../items/MergeBox';
import { addLoai } from '../lib/merge';
import { usePos } from './usePos';

/* INV-09 + H10 + H11 (DUYỆT WIREFRAME POS bán hàng): thêm hàng mới ngay trên POS, chống trùng tên; 3 nút lưu:
   LƯU (Ctrl+Enter) · LƯU & THÊM MỚI (Alt+N: hồ sơ trống, giữ nhóm) · LƯU & TẠO BẢN SAO (Ctrl+Shift+Enter: giữ thông số, đơn vị, giá, BH, vốn; xoá tên, mã vạch, tồn).
   Ghi máy chủ qua đường danh mục (lib/sync); nhân viên ngoài tạo hàng thì máy chủ để "chờ duyệt" */
type Form = { name: string; alias: string; spec: string; cat: string; barcode: string; unit: string; price: string; unit2: string; f2: string; p2: string; stock: string; war: string; cost: string; add: boolean };
const empty = (cat = '', add = true): Form => ({ name: '', alias: '', spec: '', cat, barcode: '', unit: 'cái', price: '', unit2: '', f2: '', p2: '', stock: '', war: '', cost: '', add });

/* onLoai: G3 — tên giống hàng nhiều loại có sẵn → thêm thành loại / dùng loại có sẵn (vào giỏ khi tick) */
export function NewItemModal({ name0, onClose, onAdded, onLoai }: { name0?: string; onClose: () => void; onAdded: (p: Product, add: boolean) => void; onLoai?: (p: Product, k: string) => void }) {
  const pos = usePos(), leaves = leafItems();
  const [f, setF] = useState<Form>(() => ({ ...empty(defCat()), name: name0 ?? '' }));
  const [batch, setBatch] = useState<string[]>([]), [copy, setCopy] = useState(false), [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const dup = dupOf(f.name)?.p, ask = useAsk(f.name);
  /* G3: loại mới lấy giá lẻ + tồn đang gõ (tồn qua phiếu điều chỉnh) */
  const toLoai = () => {
    const a = ask.a!, price = +f.price.replace(/\D/g, ''), st = +f.stock.replace(',', '.') || 0;
    if (!a.has) {
      if (!(price > 0)) { setErr('gõ giá lẻ cho loại mới'); return; }
      addLoai(a.p, a.k, price);
      if (st) adjStock([{ pid: a.p.id, vid: a.k, v: st }], 'Tồn khi thêm loại', ROLES[pos.role]);
    }
    if (f.add || a.has) onLoai?.(a.p, a.k);
    pos.toast(a.has ? `Dùng loại có sẵn ${a.p.name} ${vn(a.p, a.k)}` : `Đã thêm loại ${vn(a.p, a.k)} vào ${a.p.name}${f.add ? ' · đã thêm vào giỏ' : ''}`);
    onClose();
  };
  const focusName = () => setTimeout(() => box.current?.querySelector<HTMLInputElement>('#np-name')?.focus(), 30);

  const save = (mode?: 'new' | 'copy') => {
    const price = +f.price.replace(/\D/g, ''), w = warParse(f.war), f2 = +f.f2, p2 = +f.p2.replace(/\D/g, ''), cost = ccNum(f.cost);
    const er = [!f.name.trim() && 'nhập tên hàng', !(price > 0) && 'giá lẻ > 0', !f.cat && 'chọn nhóm hàng', w.k === 'err' && 'bảo hành: ' + w.err, f.unit2.trim() && !(f2 >= 2) && 'đơn vị phụ cần hệ số ≥ 2'].filter(Boolean);
    if (er.length) { setErr(er.join(' · ')); return; }
    const bar = f.barcode.trim();
    if (bar && !barOk(bar)) { setErr('mã vạch là 8–14 chữ số (trống = máy tự sinh)'); return; }
    { const o = bar ? barOwner(products, bar, '') : null; if (o) { setErr(`mã vạch đã thuộc ${o.p.name}`); return; } }
    const u = f.unit.trim() || 'cái', units = [{ n: u, f: 1 }, ...(f.unit2.trim() ? [{ n: f.unit2.trim(), f: f2, ...(p2 > 0 ? { fixed: p2 } : {}) }] : [])];
    let code = autoCode(f.name); /* Lát 0: ≤ 8 ký tự, đã bỏ mã trùng */
    if (code === 'tự sinh') code = 'SP' + String(Date.now()).slice(-6);
    const p: Product = {
      ...blank(), id: 'p' + Date.now(), code, name: f.name.trim(), alias: f.alias.trim(), spec: f.spec.trim(), cat: f.cat, barcode: bar, bars: bar ? [{ c: bar, u, k: '', src: 'hang' }] : [], /* H8: mã tự sinh 828… máy chủ cấp khi lưu */
      base: price, floor: 0, /* HM-1C1: như Hàng hoá, sàn do Chủ đặt */ stock: +f.stock.replace(',', '.') || 0, units, saleUnit: u, buyUnit: units.length > 1 ? units[1].n : u,
      warranty: w.k === 'val' ? w.text : 'Không', warrantyOwn: w.k === 'val' || w.k === 'none',
      ...(pos.canCost && cost > 0 ? (cmOf({ ...blank(), cat: f.cat } as Product) === 'cd' ? { costFix: cost, costR: cost / price } : { cost0: cost, costR: cost / price }) : {}), /* theo cách tính vốn của nhóm; BQ = vốn đầu (không ép sang cố định) */ st: pos.canCost ? 'ban' : 'cho', by: pos.canCost ? undefined : 'Nhân viên',
    };
    products.push(p);
    if (MOCK) issue(p, products);
    onAdded(p, f.add);
    pos.toast(`Đã tạo ${p.name} (${p.code})${p.st === 'cho' ? ' · chờ Người nhà duyệt' : ''}${f.add ? ' · đã thêm vào giỏ' : ''}`);
    if (!mode) { onClose(); return; }
    setBatch((b) => [...b, p.name]); setErr(''); setCopy(mode === 'copy');
    setF(mode === 'copy' ? { ...f, name: '', barcode: '', stock: '' } : empty(f.cat, f.add));
    focusName();
  };
  const key = (e: React.KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); save(e.shiftKey ? 'copy' : undefined); } };
  const inp = (k: keyof Form, lb: string, ph = '', extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0"><label className="lbl" htmlFor={'np-' + k}>{lb}</label>
      <input id={'np-' + k} className="fld" placeholder={ph} value={f[k] as string} onChange={(e) => set(k, e.target.value)} autoComplete="off" {...extra} /></div>
  );

  return (
    <Modal size="md" title="Thêm hàng mới" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{batch.length ? 'Xong' : 'Huỷ'}</button>
        <button className="btn" data-testid="np-copy" title="Ctrl+Shift+Enter: lưu rồi mở bản sao (giữ thông số, đơn vị, giá, bảo hành, vốn; xoá tên, mã vạch, tồn)" onClick={() => save('copy')}>LƯU &amp; TẠO BẢN SAO</button>
        <button className="btn" data-k="n" data-testid="np-new" title="Alt+N: lưu rồi mở hồ sơ trống (giữ nhóm hàng)" onClick={() => save('new')}>LƯU &amp; THÊM MỚI</button>
        <button className="btn pri xl" data-testid="np-save" title="Ctrl+Enter" onClick={() => save()}>LƯU</button>
      </>}>
      <div ref={box} onKeyDown={key} className="grid gap-2 sm:grid-cols-2">
        {batch.length > 0 && <div className="sm:col-span-2 alert !block text-[12px]" data-testid="np-batch">Lượt này đã thêm <b>{batch.length} hàng</b>: {batch.join(' · ')}{copy && <> · <b>đang tạo bản sao</b>: đổi tên, mã vạch</>}</div>}
        <div className="sm:col-span-2">{inp('name', 'Tên hàng *', 'VD: Van bi inox Ø34', { autoFocus: true })}
          {ask.a && <AskLoai a={ask.a} unit={f.unit} mgr={pos.canCost} onAdd={toLoai} onUse={toLoai} onOwn={ask.own} />}
          {!ask.a && dup && <div className="alert warn mt-1"><span>Giống <b>{dup.name}</b>: nên dùng hàng có sẵn để tránh trùng. <button className="btn sm ml-1" onClick={() => { onClose(); onAdded(dup, true); }}>Dùng hàng này</button></span></div>}</div>
        {inp('alias', 'Tên phụ nội bộ', 'VD: van bi 34')}{inp('spec', 'Thông số', 'VD: Ø34 · inox 304')}
        <div className="min-w-0"><label className="lbl" htmlFor="np-cat">Nhóm hàng (nhóm lá) *</label>
          <select id="np-cat" className="fld" value={f.cat} onChange={(e) => set('cat', e.target.value)}>
            <option value="">— chọn —</option>{leaves.map((x) => <option key={x.v} value={x.v}>{x.s ? x.s + ' › ' : ''}{x.t}</option>)}
          </select></div>
        {inp('barcode', 'Mã vạch (quét hoặc gõ)', 'trống = máy tự sinh')}
        {inp('unit', 'Đơn vị bán (chính) *')}{inp('price', 'Giá lẻ / đơn vị chính (đ) *', '', { inputMode: 'numeric' })}
        <div className="min-w-0"><label className="lbl" htmlFor="np-unit2">Đơn vị phụ · = bao nhiêu</label>
          <div className="flex gap-1.5"><input id="np-unit2" className="fld" placeholder="VD: hộp" value={f.unit2} onChange={(e) => set('unit2', e.target.value)} />
            <input className="fld !w-24" aria-label="Hệ số đơn vị phụ" inputMode="numeric" placeholder="10" value={f.f2} onChange={(e) => set('f2', e.target.value)} /></div></div>
        {inp('p2', 'Giá cố định đơn vị phụ (đ)', 'tuỳ chọn', { inputMode: 'numeric' })}
        {inp('stock', 'Tồn (đơn vị chính)', '0', { inputMode: 'decimal' })}{inp('war', 'Bảo hành', '12 = 12 tháng · 7n = 7 ngày · trống = không')}
        {pos.canCost && inp('cost', 'Giá vốn / đơn vị chính', 'số hoặc mã chữ (KFV.R)')}
        {pos.canCost && f.cost && <div className="text-[11.5px] text-muted self-end pb-2">= {fmt(ccNum(f.cost))}đ · mã {cf(ccNum(f.cost))}</div>}
        <label className="sm:col-span-2 flex gap-2 items-center text-[12.5px]"><input type="checkbox" checked={f.add} onChange={(e) => set('add', e.target.checked)} />Thêm 1 vào giỏ ngay sau khi tạo</label>
        {!pos.canCost && pos.can('hang_moi') && <div className="sm:col-span-2 alert warn" data-testid="ni-ban">Bạn được tạo hàng <b>bán ngay</b>: vốn để trống, Chủ / Người nhà điền vốn sau (Việc cần làm nhắc).</div>}
        {!pos.canCost && !pos.can('hang_moi') && <div className="sm:col-span-2 alert warn">Nhân viên ngoài tạo hàng: hàng có nhãn <b>chờ duyệt</b> để Người nhà bổ sung vốn, kiểm nhóm và giá sàn.</div>}
        {err && <div className="sm:col-span-2 alert bad" role="alert"><b>Chưa lưu được:</b> {err}</div>}
      </div>
    </Modal>
  );
}
