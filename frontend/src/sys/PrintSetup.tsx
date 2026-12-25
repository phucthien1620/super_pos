/* Hệ thống › Mẫu in › Thiết lập chung (DUYỆT WIREFRAME Mẫu in · Thiết lập chung, 2026-10-12: docs/wireframes/mau-in.html shopEd / prnEd).
   Thông tin cửa hàng: in đầu / cuối phiếu (L7), chỉ Chủ sửa (máy chủ kiểm). Máy in: trạng thái Print Agent, máy in đích theo loại (L3), In thử, 20 lệnh gần nhất + In lại lệnh lỗi (Chủ / Người nhà). */
import { K } from '../ui/Modal';
import { SaveBar } from './SysShell';
import { NumInput } from '../ui/NumInput';
import { GO_PCT } from '../lib/go';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { shop } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { page, sendPrint, sheetHtml } from '../lib/printq';
import { usePos } from '../pos/usePos';
import { FONTS, fontOf, FZS, LW, Sheet, SIZES, type PrintDoc, type Size } from '../ui/Print';
import { BANKS, type Bank } from '../lib/vietqr';
import { Radios } from '../ui/Combo';
import { KgShowBox, PrioUpBox } from './KgShowBox';

type Store = { name: string; addr: string; phone: string; foot: string; banks: Bank[]; logo: string; logoW: 's' | 'm' | 'l'; fz: Record<Size, number>; font: string };
const FOOT0 = 'Cảm ơn quý khách! Đổi trả trong 7 ngày kèm hoá đơn.';
const st0 = (): Store => ({ name: shop.store?.name ?? '', addr: shop.store?.addr ?? '', phone: shop.store?.phone ?? '', foot: shop.store?.foot ?? '', banks: structuredClone(shop.store?.banks ?? []),
  logo: shop.store?.logo ?? '', logoW: shop.store?.logoW ?? 'm', fz: { K80: 1, A5: 1, A4: 1, ...shop.store?.fz }, font: fontOf(shop.store) });
/* Mẫu in · cỡ chữ + logo ("đồng ý LG-1…LG-4"): ảnh PNG / JPG → thu nhỏ ≤ 576 điểm ngang, nền trắng, PNG (máy chủ nhận PNG ≤ 300 KB) */
const LOGO_W = 576, LOGO_MAX = 300 * 1024;
const toLogo = (f: File) => new Promise<string>((ok, no) => {
  if (!/^image\/(png|jpeg)$/.test(f.type)) { no(new Error('Chỉ nhận ảnh PNG / JPG')); return; }
  const u = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    URL.revokeObjectURL(u);
    const w = Math.min(LOGO_W, im.naturalWidth), h = Math.round((im.naturalHeight * w) / im.naturalWidth), c = document.createElement('canvas');
    c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
    const d = c.toDataURL('image/png');
    if ((d.length - 22) * 0.75 > LOGO_MAX) no(new Error('Ảnh sau khi thu nhỏ vẫn quá 300 KB, chọn logo đơn giản hơn')); else ok(d);
  };
  im.onerror = () => { URL.revokeObjectURL(u); no(new Error('Không đọc được ảnh')); };
  im.src = u;
});
const BOTS: [number, string][] = [[0, 'Không bớt'], [500, 'Bớt số lẻ dưới 500đ'], [1000, 'Bớt số lẻ dưới 1.000đ (mặc định)']];
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));

/* HT-2 C4 / C5: một form, bốn trang (máy chủ lưu chung một lần): info Thông tin cửa hàng · pay Thanh toán (tài khoản QR) · look Giao diện phiếu (logo, phông, cỡ chữ) · rule Quy định bán hàng */
export type ShopPart = 'info' | 'pay' | 'look' | 'rule';
const PART_T: Record<ShopPart, [string, string]> = { info: ['Thông tin cửa hàng', 'Tên, địa chỉ, SĐT in đầu mọi phiếu; dòng cuối phiếu. Logo, phông, cỡ chữ: Giao diện phiếu.'],
  pay: ['Thanh toán · tài khoản QR', 'Tài khoản nhận chuyển khoản: POS hiện mã QR theo tài khoản này.'], look: ['Giao diện phiếu', 'Logo, phông chữ, cỡ chữ áp cho mọi mẫu phiếu. Bật / tắt khối từng phiếu ở Mẫu phiếu.'],
  rule: ['Quy định bán hàng', 'Bớt số lẻ, hoa hồng giới thiệu, vốn hàng gõ tay, cách tính vốn mặc định, chip Hàng ở POS; mã chữ giá vốn, hạn đổi / trả; hạn lưu nháp.'] };
export function ShopPanel({ bill, quote, part = 'info', children }: { bill: PrintDoc; quote: PrintDoc; part?: ShopPart; children?: React.ReactNode }) {
  const P = (x: ShopPart) => part === x;
  const pos = usePos(), can = pos.role === 'chu';
  const [saved, setSaved] = useState(st0), [dr, setDr] = useState(saved), [busy, setBusy] = useState(false);
  const [cm0, setCm0] = useState(shop.cost), [cm, setCm] = useState(shop.cost); /* B9: cách tính vốn mặc định của cửa hàng */
  const [bc0, setBc0] = useState(shop.brandChips !== false), [bc, setBc] = useState(bc0); /* Lát P · P-2: chip Hàng ở POS (POS đợt 24/10) */
  const [bt0, setBt0] = useState(shop.bot ?? 1000), [bt, setBt] = useState(bt0); /* Bớt lẻ: tự bớt số lẻ mọi hình thức trả */
  const [hh0, setHh0] = useState(shop.hh ?? 0), [hh, setHh] = useState<number | null>(hh0); /* KH-1C5 % hoa hồng giới thiệu (0 = tắt) */
  const [gp0, setGp0] = useState(shop.gopct ?? GO_PCT), [gp, setGp] = useState<number | null>(gp0); /* LV % vốn hàng gõ tay */
  const dirty = JSON.stringify(dr) !== JSON.stringify(saved) || cm !== cm0 || bc !== bc0 || bt !== bt0 || (hh ?? 0) !== hh0 || (gp ?? GO_PCT) !== gp0;
  const set = (k: 'name' | 'addr' | 'phone' | 'foot', v: string) => setDr({ ...dr, [k]: v });
  const bks = (f: (b: Bank[]) => void) => { const b = structuredClone(dr.banks); f(b); setDr({ ...dr, banks: b }); };
  const save = async () => {
    if (!can || !dirty || busy) return;
    if (!dr.name.trim()) { pos.toast('Nhập tên cửa hàng'); document.getElementById('s-name')?.focus(); return; }
    if ((gp ?? GO_PCT) < 0 || (gp ?? GO_PCT) > 100) { pos.toast('% vốn hàng gõ tay: từ 0 tới 100'); document.getElementById('s-gp')?.focus(); return; }
    if ((hh ?? 0) < 0 || (hh ?? 0) > 100) { pos.toast('% hoa hồng giới thiệu: từ 0 tới 100'); document.getElementById('s-hh')?.focus(); return; }
    /* Thanh toán · QR: STK 6–19 chữ hoặc số (tài khoản ảo của loa thanh toán có chữ: V3SMS26012209683122), có tên chủ TK (máy chủ kiểm lại) */
    const bad = dr.banks.findIndex((x) => !/^[A-Z0-9]{6,19}$/.test(x.no.replace(/\s/g, '')));
    if (bad > -1) { pos.toast(`Số tài khoản ${bad + 1}: 6–19 chữ / số (VD 0071001234567 hoặc V3SMS26012209683122)`); document.getElementById('bk-no-' + bad)?.focus(); return; }
    const nn = dr.banks.findIndex((x) => !x.name.trim());
    if (nn > -1) { pos.toast(`Nhập tên chủ tài khoản ${nn + 1}`); document.getElementById('bk-nm-' + nn)?.focus(); return; }
    const banks = dr.banks.map((x, i, a) => ({ bank: x.bank, no: x.no.trim(), name: x.name.trim(), def: a.some((y) => y.def) ? !!x.def : i === 0 }));
    const s: Store & { hi?: Record<string, string> } = { name: dr.name.trim(), addr: dr.addr.trim(), phone: dr.phone.trim(), foot: dr.foot.trim(), banks, logo: dr.logo, logoW: dr.logoW, fz: dr.fz, font: dr.font, ...(shop.store?.hi ? { hi: shop.store.hi } : {}) /* BKH-1: giữ dòng chào (sửa ở từng mẫu phiếu) */ };
    setBusy(true);
    try {
      if (!MOCK) await api.put('catalog/settings/shop', { ...shop, store: s, cost: cm, brandChips: bc, bot: bt, hh: hh ?? 0, gopct: gp ?? GO_PCT });
      shop.store = s; shop.cost = cm; shop.brandChips = bc; shop.bot = bt; shop.hh = hh ?? 0; shop.gopct = gp ?? GO_PCT; setGp0(gp ?? GO_PCT); setSaved(s); setDr(s); setCm0(cm); setBc0(bc); setBt0(bt); setHh0(hh ?? 0);
      pos.toast('Đã lưu thông tin cửa hàng · phiếu in từ giờ dùng thông tin mới');
    } catch (e) { pos.toast('Chưa lưu được thông tin cửa hàng: ' + msg(e)); } finally { setBusy(false); }
  };
  const pickLogo = (fl?: File) => { if (fl) toLogo(fl).then((d) => { setDr({ ...dr, logo: d }); pos.toast('Đã chọn logo · bấm LƯU'); }, (e) => pos.toast(msg(e))); };
  const f = (id: string, k: 'name' | 'addr' | 'phone' | 'foot', lb: string, max: number, ph: string) => (
    <label className="flex flex-col gap-0.5"><span className="lbl">{lb}</span>
      <input className="fld" id={id} maxLength={max} placeholder={ph} value={dr[k]} disabled={!can} onChange={(e) => set(k, e.target.value)} /></label>);
  return (
    <section className="overflow-auto p-3 flex flex-col gap-2 min-w-0" data-testid="shop">
      <div className="flex items-center gap-2"><h1 className="text-[16px] font-bold m-0 flex-1">{PART_T[part][0]}</h1>{dirty && <span className="tag" data-testid="shop-dirty">Chưa lưu</span>}</div>
      <p className="text-[12.5px] text-muted m-0" data-testid="shop-desc">{PART_T[part][1]}</p>
      {!can && <p className="border border-dashed border-line rounded-lg p-2 m-0 text-[12.5px]" data-testid="shop-ro">Chỉ Chủ sửa thông tin cửa hàng. Người nhà xem được.</p>}
      <div className={`grid gap-3 items-start ${P('info') || P('look') ? 'lg:grid-cols-[minmax(0,1fr)_300px]' : ''}`}>
        <form className="flex flex-col gap-2 max-w-xl" data-testid="shop-form" onSubmit={(e) => { e.preventDefault(); void save(); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
          {P('info') && <>{f('s-name', 'name', 'Tên cửa hàng *', 60, 'VD: Ngũ kim Minh Phát')}
          {f('s-addr', 'addr', 'Địa chỉ', 120, 'Số nhà, đường, phường, quận')}
          {f('s-phone', 'phone', 'Số điện thoại (nhiều số cách nhau bằng dấu phẩy)', 60, '0909 111 222, 0918 333 444')}
          <label className="flex flex-col gap-0.5"><span className="lbl">Dòng cuối phiếu (tối đa 2 dòng)</span>
            <textarea className="fld !h-auto" id="s-foot" rows={2} maxLength={160} disabled={!can} placeholder={FOOT0} value={dr.foot}
              onChange={(e) => set('foot', e.target.value.split('\n').slice(0, 2).join('\n'))} /></label>
          </>}
          {P('pay') && <fieldset className="flex flex-col gap-1 border-0 p-0 m-0" data-testid="shop-banks"><legend className="lbl">Tài khoản nhận chuyển khoản (mã QR ở POS)</legend>
            {dr.banks.map((x, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_auto_auto] max-sm:grid-cols-2 gap-1 items-center" data-bk={i}>
                <select className="fld" aria-label={'Ngân hàng ' + (i + 1)} disabled={!can} value={x.bank} onChange={(e) => bks((b) => { b[i].bank = e.target.value; })}>{Object.keys(BANKS).map((n) => <option key={n}>{n}</option>)}</select>
                <input className="fld" id={'bk-no-' + i} autoCapitalize="characters" spellCheck={false} maxLength={23} placeholder="Số tài khoản (có thể có chữ)" aria-label={'Số tài khoản ' + (i + 1)} disabled={!can} value={x.no} onChange={(e) => bks((b) => { b[i].no = e.target.value.toUpperCase(); })} />
                <input className="fld" id={'bk-nm-' + i} maxLength={50} placeholder="Tên chủ TK (như trên app NH)" aria-label={'Tên chủ tài khoản ' + (i + 1)} disabled={!can} value={x.name} onChange={(e) => bks((b) => { b[i].name = e.target.value.toUpperCase(); })} />
                <label className="flex items-center gap-1 text-[12px]" title="Hộp thanh toán chọn sẵn tài khoản này"><input type="radio" name="bk-def" disabled={!can} checked={!!x.def} onChange={() => bks((b) => b.forEach((y, j) => { y.def = j === i; }))} />Mặc định</label>
                {can ? <button type="button" className="btn sm" aria-label={'Bỏ tài khoản ' + (i + 1)} onClick={() => bks((b) => { const d = b[i].def; b.splice(i, 1); if (d && b[0]) b[0].def = true; })}>✕</button> : <span />}
              </div>))}
            {can && dr.banks.length < 5 && <button type="button" className="btn sm self-start" id="bk-add" onClick={() => { bks((b) => { b.push({ bank: 'Vietcombank', no: '', name: '', def: !b.length }); }); setTimeout(() => document.getElementById('bk-no-' + dr.banks.length)?.focus()); }}>＋ Thêm tài khoản</button>}
            <span className="text-[11.5px] text-muted">Mã QR theo chuẩn VietQR: khách quét bằng app ngân hàng nào cũng tự điền số tiền + nội dung (HD B12). Chưa có tài khoản thì POS không hiện QR. Tối đa 5. Sau khi lưu nên thử quét một lần bằng điện thoại.</span></fieldset>
          }
          {P('look') && <><fieldset className="flex flex-col gap-1 border-0 p-0 m-0" data-testid="shop-logo"><legend className="lbl">Logo (in giữa, trên tên cửa hàng)</legend>
            <div className="flex flex-wrap items-center gap-2">
              {dr.logo ? <img src={dr.logo} alt="Logo" data-testid="logo-th" className="max-w-[120px] max-h-[60px] border border-line p-0.5 bg-white" /> : <span className="tag" data-testid="logo-none">Chưa có logo</span>}
              {can && <label className="btn sm cursor-pointer">Chọn ảnh…<input type="file" id="s-logo" accept="image/png,image/jpeg" hidden onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ''; }} /></label>}
              {can && dr.logo && <button type="button" className="btn sm" id="s-logo-x" onClick={() => setDr({ ...dr, logo: '' })}>Xoá logo</button>}
              <label className="text-[12px] flex items-center gap-1">Cỡ logo <select className="fld !w-auto" id="s-logow" disabled={!can} value={dr.logoW} onChange={(e) => setDr({ ...dr, logoW: e.target.value as Store['logoW'] })}>
                {(['s', 'm', 'l'] as const).map((k) => <option key={k} value={k}>{{ s: 'Nhỏ', m: 'Vừa', l: 'Lớn' }[k]} ({LW[k]}% bề ngang)</option>)}</select></label></div>
            <span className="text-[11.5px] text-muted">PNG / JPG; máy tự thu nhỏ. Bill K80 (máy in nhiệt) chỉ in đen trắng: logo màu thành chấm xám, nên dùng logo nét đậm nền trắng. Tắt logo cho từng mẫu ở khối hiển thị "Logo".</span></fieldset>
          <fieldset className="flex flex-col gap-1 border-0 p-0 m-0" data-testid="shop-fz"><legend className="lbl">Cỡ chữ theo khổ giấy</legend>
            <div className="flex flex-wrap gap-3">{SIZES.map((k) => <label key={k} className="text-[12px] flex items-center gap-1">{k} <select className="fld !w-auto" id={'s-fz-' + k} disabled={!can} value={dr.fz[k]} onChange={(e) => setDr({ ...dr, fz: { ...dr.fz, [k]: +e.target.value } })}>
              {FZS.map(([v, n]) => <option key={v} value={v}>{n}{v === 1 ? ' (như cũ)' : ''} · {Math.round(v * 100)}%</option>)}</select></label>)}</div>
            <span className="text-[11.5px] text-muted">Phóng cả phiếu đều nhau (tiêu đề, dòng hàng, tổng tiền), bề ngang giấy giữ nguyên. K80 chữ to thì tên hàng dài xuống dòng, không bị cắt. Bấm In thử ở Máy in để xem trên giấy thật.</span></fieldset>
          {/* IN-C4: chọn thử phông; mỗi nút viết bằng chính phông đó, bản in xem trước đổi ngay */}
          <fieldset className="flex flex-col gap-1 border-0 p-0 m-0" data-testid="shop-font"><legend className="lbl">Phông chữ phiếu in (bấm để thử, xem bản in bên cạnh)</legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1" role="radiogroup" aria-label="Phông chữ phiếu in">{FONTS.map(([v, n]) => (
              <button key={v} type="button" role="radio" aria-checked={dr.font === v} data-font={v} disabled={!can} onClick={() => setDr({ ...dr, font: v })}
                className={`btn !h-auto min-h-11 !justify-start text-left !whitespace-normal min-w-0 flex-col !items-start !gap-0 ${dr.font === v ? 'pri' : ''}`} style={{ fontFamily: v ? `'${v}', Arial, sans-serif` : undefined }}>
                <b className="text-[15px]">Ngũ kim Ắ ẩ ợ</b><span className="text-[12px]">{n} · 0903 000 412</span></button>))}</div>
            <span className="text-[11.5px] text-muted">Máy in nhiệt K80 nên chọn phông nét dày, chữ to. Lexend, Be Vietnam Pro đi kèm phần mềm, máy không có mạng vẫn in đúng.</span></fieldset>
          </>}
          {P('rule') && <><label className="flex flex-col gap-0.5" data-testid="shop-bot"><span className="lbl">Tự bớt số lẻ <span className="font-normal text-muted">(mọi hình thức trả: tiền mặt, chuyển khoản, thẻ, nợ)</span></span>
            <select className="fld !w-auto self-start" id="s-bot" disabled={!can} value={bt} onChange={(e) => setBt(+e.target.value)}>{BOTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
            <span className="text-[11.5px] text-muted">VD 45.600 → thu 45.000. Bớt nhiều hơn: nút "Bớt nhanh" cạnh Giảm giá / CẦN THU (ghi vào Giảm giá).</span></label>
          <label className="flex flex-col gap-0.5" data-testid="shop-hh"><span className="lbl">% hoa hồng người giới thiệu <span className="font-normal text-muted">(0 = tắt)</span></span>
            <span className="flex items-center gap-1.5"><NumInput id="s-hh" className="fld !w-24 text-right num" disabled={!can} value={hh} live={setHh} onCommit={(v) => setHh(v ?? 0)} placeholder="0" /><span>%</span></span>
            <span className="text-[11.5px] text-muted">Tính trên tiền hàng sau giảm giá (không tính phí giao, cọc, điểm đổi), chốt lúc bán: đổi % chỉ áp cho HĐ sau. Nhân viên ngoài không thấy số tiền hoa hồng.</span></label>
          <label className="flex flex-col gap-0.5" data-testid="shop-gp"><span className="lbl">% vốn hàng gõ tay <span className="font-normal text-muted">(theo giá bán)</span></span>
            <span className="flex items-center gap-1.5"><NumInput id="s-gp" className="fld !w-24 text-right num" disabled={!can} value={gp} live={setGp} onCommit={(v) => setGp(v ?? GO_PCT)} placeholder={String(GO_PCT)} /><span>%</span></span>
            <span className="text-[11.5px] text-muted">Món bán gõ tay (chưa có trong danh mục) tính vốn = giá bán × %, chốt lúc bán: đổi % chỉ áp cho bill sau. Nhân viên ngoài không thấy.</span></label>
          <fieldset className="flex flex-col gap-0.5 border-0 p-0 m-0" data-testid="shop-cm"><legend className="lbl">Cách tính giá vốn mặc định</legend>
            <div className="flex gap-3 text-[12.5px]">{([['bq', 'Bình quân'], ['cd', 'Cố định']] as const).map(([k, n]) => <label key={k} className="flex items-center gap-1"><input type="radio" name="s-cm" id={'s-cm-' + k} disabled={!can} checked={cm === k} onChange={() => setCm(k)} />{n}</label>)}</div>
            <span className="text-[11.5px] text-muted">Nhóm hàng / hàng để "theo nhóm" thì dùng cách này; hàng mới và file nhập để trống cũng theo.</span></fieldset>
          <label className="flex items-start gap-1.5 text-[12.5px]" data-testid="shop-brand"><input type="checkbox" id="s-brand" disabled={!can} checked={bc} onChange={(e) => setBc(e.target.checked)} />
            <span>Hiện chip <b>Hàng</b> ở POS (hộp chọn loại, chế độ Cả dòng hàng)<span className="block text-[11.5px] text-muted">Chip Hàng ghi phần tên khác nhau giữa các hàng cùng Dòng hàng (sắt · thép · inox), khác hãng thì ghép hãng; chỉ khác hãng thì là tên hãng. Dữ liệu mỗi hàng vẫn riêng. Tắt thì vẫn so được cả dòng, chỉ không có dòng chip.</span></span></label>
          </>}
          {P('info') && <p className="text-[11.5px] text-muted m-0">In trên mọi phiếu có bật khối "Đầu phiếu cửa hàng". Dòng cuối in trên bill khách; trống thì in "{FOOT0}"</p>}
          {can && <SaveBar dirty={dirty}>
            <button type="button" className="btn max-sm:min-h-11" id="shop-undo" disabled={!dirty} onClick={() => { setDr(saved); setCm(cm0); setBc(bc0); setBt(bt0); setHh(hh0); }}>Bỏ thay đổi</button>
            <button className="btn pri max-sm:min-h-11" id="shop-save" disabled={!dirty || busy}>LƯU<K>Ctrl+Enter</K></button></SaveBar>}
        </form>
        {(P('info') || P('look')) && <div data-testid="shop-pv"><p className="text-[11.5px] text-muted m-0 mb-1 text-center">Xem trước bill K80 (đầu + cuối phiếu, logo, cỡ chữ đổi theo ô bên trái · bill in đen trắng)</p>
          <div className="w-fit mx-auto" style={{ zoom: 0.8 }} data-pv="K80"><Sheet d={{ ...bill, foot: dr.foot.trim() || FOOT0 }} size="K80" st={dr} /></div>
          <p className="text-[11.5px] text-muted m-0 mt-2 mb-1 text-center">Báo giá A4 (thu nhỏ)</p>
          <div className="w-fit mx-auto" style={{ zoom: 0.36 }} data-pv="A4"><Sheet d={quote} size="A4" st={dr} /></div></div>}
      </div>
      {P('rule') && <KgShowBox />}
      {P('rule') && <PrioUpBox />}
      {children}
    </section>
  );
}

export interface PrnState {
  agent: { on: boolean; seen: string; printers: string[]; has: boolean; host: string };
  wait: number; map: Record<Dev, string>;
  jobs: { id: number; dev: Dev; title: string; n: number; st: 'cho' | 'in' | 'xong' | 'loi'; err: string; by: string; at: string }[];
}
type Dev = 'k80' | 'a4' | 'tem';
export const PRN0: PrnState = { agent: { on: false, seen: '', printers: [], has: false, host: '' }, wait: 0, map: { k80: '', a4: '', tem: '' }, jobs: [] };
const DEV: [Dev, string, string, string][] = [
  ['k80', 'Bill K80', 'Bill, phiếu soạn, phiếu giao, thu nợ, biên nhận cọc… (mẫu đặt khổ K80)', 'Gửi thẳng lệnh máy in nhiệt, tự cắt giấy'],
  ['a4', 'Chứng từ A5 / A4', 'Báo giá, phiếu đặt, phiếu nhập, bảng giá… (mẫu đặt khổ A5 / A4)', 'Qua driver Windows, đúng khổ giấy'],
  ['tem', 'Tem', 'Tem SP 35×22 / 72×22, tem kệ 50×30 / 60×40, tem gói khách lấy sau, tem sửa chữa', 'Qua driver Windows; khổ tem đặt trong driver máy in tem'],
];
const devName = (d: Dev) => DEV.find((x) => x[0] === d)![1];
/* trạng thái ngắn cho cột trái */
export const agentChip = (s: PrnState) => (s.agent.on ? '● chạy' : s.agent.has ? '✕ mất kết nối' : 'chưa cài');
const testHtml = (d: Dev, printer: string) => {
  const t = new Date().toLocaleString('vi-VN');
  if (d === 'tem') return page(`<div class="tp" data-page><div style="width:35mm;height:22mm;display:flex;flex-direction:column;align-items:center;justify-content:center;font:8pt Arial;border:.3mm solid #000;box-sizing:border-box"><b>IN THỬ TEM</b>${printer}<br>${t}</div></div>`);
  return sheetHtml({ type: 'In thử', title: 'IN THỬ', date: t, def: 'K80', opts: ['store'], parties: [['Máy in', printer], ['Dùng cho', devName(d)]], notes: 'Tiếng Việt có dấu: ẮẰẲẴẶ ếềểễệ ỡởợ ụủứừữự', foot: 'Super POS · Print Agent' }, d === 'k80' ? 'K80' : 'A4', { notes: true });
};

export function PrinterPanel({ s, reload }: { s: PrnState; reload: () => void }) {
  const pos = usePos(), can = pos.role !== 'nv';
  const [map, setMap] = useState<Record<Dev, string> | null>(null), m = map ?? s.map, [lm, setLm] = useState(shop.lsMay ?? 'tem');
  /* LS-1: tem gói khách lấy sau in cùng một máy in ở mọi máy quầy (trước đây theo lựa chọn tem Dịch vụ lưu riêng từng máy) */
  const pickLs = async (v: 'tem' | 'k80') => {
    try { if (!MOCK) await api.put('catalog/settings/shop', { ...shop, lsMay: v }); shop.lsMay = v; setLm(v); pos.toast(`Tem khách lấy sau → ${v === 'k80' ? 'Bill K80' : 'máy in tem'} (mọi máy)`); }
    catch (e) { pos.toast('Chưa lưu được: ' + msg(e)); }
  };
  const pick = async (d: Dev, v: string) => {
    const n = { ...m, [d]: v };
    try { if (!MOCK) await api.put('catalog/settings/printers', n); setMap(n); reload(); pos.toast(v ? `Máy in ${devName(d)} → ${v}` : `Đã bỏ chọn máy in ${devName(d)}`); }
    catch (e) { pos.toast('Chưa lưu được máy in: ' + msg(e)); }
  };
  const test = (d: Dev) => void sendPrint({ html: testHtml(d, m[d]), dev: d, title: 'In thử · ' + devName(d) }, pos.toast)
    .then((t) => { pos.toast(`${t} tới ${m[d]}${s.agent.on ? '' : ' · Agent đang tắt, bật lại là in'}`); reload(); }, (e) => pos.toast('Chưa gửi được lệnh in: ' + msg(e)));
  const again = async (id: number, title: string) => {
    try { await api.post('print/jobs/' + id, {}); reload(); pos.toast('Đã gửi lại lệnh in ' + title); } catch (e) { pos.toast('Chưa gửi lại được: ' + msg(e)); }
  };
  const a = s.agent;
  return (
    <section className="overflow-auto p-3 flex flex-col gap-2 min-w-0" data-testid="prn">
      <h1 className="text-[16px] font-bold m-0">Máy in</h1>
      <div data-testid="ag-st" className={`rounded-lg p-2 text-[12.5px] ${a.on ? 'border border-dashed border-line' : 'border-2 border-current'}`}>
        {a.on ? <><b>● Print Agent đang chạy</b> trên máy chính {a.host || '—'} · hỏi lệnh lần cuối {a.seen.slice(-8)}</>
          : a.has ? <><b>✕ Mất kết nối Print Agent từ {a.seen || '—'}</b> · {s.wait} lệnh đang chờ, bật lại là in.<br />
            <span className="text-muted">Kiểm tra máy chính {a.host} đã bật và đang chạy <b>chay-agent.bat</b> (xem agent/README.md).</span></>
            : <><b>Chưa cài Print Agent</b> trên máy chính{MOCK ? ' (bản dữ liệu giả không có máy in)' : ''}. Cài theo agent/README.md, rồi chọn máy in ở đây.</>}
      </div>
      <div className="flex flex-col border border-line rounded-lg" data-testid="prn-rows">
        <div className="max-md:hidden grid grid-cols-[minmax(0,1.3fr)_220px_minmax(0,1fr)_auto] gap-2 px-2 py-1 text-[11.5px] text-muted font-medium border-b border-line"><span>Dùng cho</span><span>Máy in trên máy chính</span><span>Cách in</span><span className="w-[92px]" /></div>
        {DEV.map(([d, name, use, how]) => {
          const v = m[d], ls = v && !a.printers.includes(v) ? [...a.printers, v] : a.printers;
          return (
            <div key={d} data-dev={d} className="grid md:grid-cols-[minmax(0,1.3fr)_220px_minmax(0,1fr)_auto] gap-x-2 gap-y-1 p-2 items-center border-b border-line last:border-0 text-[12.5px]">
              <div><b>{name}</b><br /><span className="text-[11.5px] text-muted">{use}</span></div>
              <div><select className="fld" id={'pr-' + d} aria-label={'Máy in ' + name} value={v} disabled={!can} onChange={(e) => void pick(d, e.target.value)}>
                <option value="">— chưa chọn —</option>{ls.map((x) => <option key={x} value={x}>{x}{a.printers.includes(x) ? '' : ' (không thấy trên máy chính)'}</option>)}</select>
                {!v && <span className="text-[11.5px] text-muted">Chưa chọn: lệnh in loại này báo lỗi</span>}</div>
              <span className="text-[11.5px] text-muted">{how}</span>
              <button className="btn w-fit" id={'pt-' + d} disabled={!v || !can} onClick={() => test(d)}><Printer />In thử</button>
            </div>);
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border border-line rounded-lg p-2 text-[12.5px]" data-testid="prn-ls">
        <b>Tem gói khách lấy sau</b>
        {can ? <Radios label="Tem gói khách lấy sau in bằng" at="data-lsm" value={lm} opts={[['tem', 'Máy in tem 50×30'], ['k80', 'Bill K80 (cắt rời)']]} onPick={(v) => void pickLs(v)} />
          : <span>{lm === 'k80' ? 'Bill K80 (cắt rời)' : 'Máy in tem 50×30'}</span>}
        <span className="text-[11.5px] text-muted">chung mọi máy quầy</span>
      </div>
      <p className="text-[11.5px] text-muted m-0">Danh sách máy in do Agent đọc từ Windows trên máy chính{a.on || !a.seen ? '' : ` (lần cuối lúc ${a.seen})`}. Đổi máy in là lưu ngay, ghi nhật ký.{can ? '' : ' Chỉ Chủ / Người nhà đổi.'}</p>
      <h2 className="text-[14px] font-bold m-0 mt-2">20 lệnh in gần nhất</h2>
      <div className="overflow-x-auto border border-line rounded-lg">
        <table className="w-full text-[12.5px]" data-testid="jobs"><thead><tr className="text-left text-muted text-[11.5px]"><th className="font-medium p-1.5">Giờ</th><th className="font-medium">Phiếu</th><th className="font-medium">Máy in</th><th className="font-medium">Người gửi</th><th className="font-medium">Trạng thái</th><th /></tr></thead>
          <tbody>{s.jobs.length ? s.jobs.map((j) => (
            <tr key={j.id} data-job={j.id} className="border-t border-line">
              <td className="p-1.5 whitespace-nowrap">{j.at.slice(-8)}</td><td>{j.title}{j.n > 1 ? ` · BẢN IN LẠI lần ${j.n}` : ''}</td><td className="whitespace-nowrap">{devName(j.dev)}</td><td>{j.by}</td>
              <td>{j.st === 'loi' ? <b>✕ Lỗi: {j.err}</b> : j.st === 'cho' ? <span className="tag">Chờ máy chính</span> : j.st === 'in' ? 'Đang in' : 'Đã in'}</td>
              <td className="pr-1.5">{j.st === 'loi' && can && <button className="btn sm" onClick={() => void again(j.id, j.title)}>In lại</button>}</td>
            </tr>)) : <tr><td colSpan={6} className="p-2 text-muted">Chưa có lệnh in nào</td></tr>}</tbody></table>
      </div>
      <p className="text-[11.5px] text-muted m-0">Lệnh lỗi: sửa máy in (thêm giấy, bật máy) rồi bấm In lại. Hoá đơn vẫn đã lưu dù in lỗi.</p>
    </section>
  );
}
