/* OFF-1 Đợt 1 · 1G Hệ thống › Bán khi mất kết nối (wireframe off-1.html mục 6; chỉ Chủ): công tắc chung · mã · máy được bật · tình trạng máy đang dùng */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { asApp, devOff, devOn, ios, offSync, useOff, whenAt } from '../lib/off';
import { quayOf } from '../lib/mm';
import { store } from '../data/mock';
import { askTxt, sure } from '../ui/Sure';
import { agPing, agPrint, pairDone, pairGet, pairStart, touchOnly, unpair, type Ping } from '../lib/offprint';
import { page } from '../lib/printq';

interface May { id: number; no: number; name: string; may: string; seen: string | null; pend: number; von: boolean }
interface Cfg { ban: boolean; on: boolean; code: boolean; codeAt: string | null; vk: boolean; vkAt: string | null; mays: May[] }
const st = (m: May): [string, string] => { const a = m.seen ? Date.now() - Date.parse(m.seen) : Infinity; return a === Infinity ? ['Chưa chép dữ liệu', 'warn'] : a < 15 * 6e4 ? ['Sẵn sàng', 'ok'] : a < 3 * 864e5 ? ['Không mở gần đây', ''] : ['Quá 3 ngày chưa nối', 'warn']; };

export function OffPanel({ chu, toast }: { chu: boolean; toast: (t: string) => void }) {
  const q = useQuery({ queryKey: ['off-cfg'], enabled: chu && !MOCK, refetchInterval: 15_000, queryFn: () => api.get<Cfg>('off/cfg') }), c = q.data, s = useOff();
  const [pw, setPw] = useState(''), [pwE, setPwE] = useState(false); /* OFF-2 */
  const [code, setCode] = useState(''), [edit, setEdit] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [use, setUse] = useState<{ mb: number; per: boolean } | null>(null);
  useEffect(() => { if (s.meta) void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, p]) => setUse({ mb: (e?.usage ?? 0) / 1048576, per: !!p })); }, [s.meta]);
  const run = async (k: string, f: () => Promise<unknown>) => { setBusy(k); setErr(''); try { await f(); await q.refetch(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(''); };
  if (!chu) return <section className="p-3" data-testid="off-set"><h1 className="text-[16px] font-bold m-0">Bán khi mất kết nối</h1><p className="text-muted">Chỉ Chủ xem và đổi mục này.</p></section>;
  const mine = c?.mays.find((m) => m.id === s.dev?.id), iosBad = ios() && !asApp(), safe = isSecureContext;
  const onHere = () => run('here', async () => {
    const n = mine?.name ?? await askTxt('Tên máy này', quayOf() || store.quay, { d: 'VD: PC quầy, Điện thoại Lan. Dùng để nhận ra máy khi cần gỡ.', ok: 'Bật máy này' });
    if (!n?.trim()) return;
    const r = await devOn(n.trim());
    if (r.k === 'ok') toast(`Máy T${r.dev.no} đã sẵn sàng · ${r.meta.n.toLocaleString('vi-VN')} hàng`); else throw new Error(r.k === 'err' ? r.m : 'Đã bật máy nhưng chưa chép được dữ liệu. Máy tự thử lại sau ít phút.');
  });
  return <section className="overflow-auto p-3 flex flex-col gap-3 min-w-0 max-w-3xl [&_.btn]:min-h-11 [&>*]:shrink-0" data-testid="off-set">
    <h1 className="text-[16px] font-bold m-0">Bán khi mất kết nối</h1>
    {err && <div className="alert bad" role="alert" data-testid="off-err">{err}</div>}
    {q.isError && <div className="alert bad" role="alert">Không tải được cài đặt. <button className="btn" onClick={() => void q.refetch()}>Thử lại</button></div>}
    {!c ? !q.isError && <p className="text-muted m-0">Đang tải…</p> : <>
      <div className="rounded-lg border border-line p-3 flex flex-col gap-2"><div className="flex flex-wrap items-center gap-2"><span className="flex-1 min-w-[180px]"><b>Mã mất kết nối</b><br />
        <span className="text-[12px] text-muted">{c.code ? `Đã đặt ${c.codeAt ? whenAt(Date.parse(c.codeAt)) : ''} · máy đang mất mạng dùng mã cũ tới khi nối lại.` : 'Chưa đặt. 6 số, chung cho cả tiệm, khác mọi PIN.'}</span></span>
        {!edit && <button className="btn" id="off-code-e" onClick={() => { setEdit(true); setCode(''); setErr(''); setTimeout(() => document.getElementById('off-code-i')?.focus()); }}>{c.code ? 'Đổi mã' : 'Đặt mã'}</button>}</div>
        {edit && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run('code', async () => { await api.put('off/cfg', { code }); setEdit(false); toast('Đã lưu mã mất kết nối'); void offSync(); }); }}>
          <label className="lbl !m-0 flex-1 min-w-[150px]" htmlFor="off-code-i">Mã mới (6 số)<input id="off-code-i" className="fld !h-11 mt-1 num tracking-[.2em]" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <button className="btn pri" id="off-code-s" disabled={code.length !== 6 || !!busy}>{busy === 'code' ? 'Đang lưu…' : 'Lưu mã'}</button><button type="button" className="btn" onClick={() => setEdit(false)}>Huỷ</button></form>}</div>
      <label className="flex items-center gap-3 min-h-11 cursor-pointer"><input type="checkbox" id="off-on" className="size-5 flex-none" checked={c.on} disabled={!!busy || !c.code} onChange={(e) => { const on = e.target.checked; void run('on', async () => { await api.put('off/cfg', { on }); void offSync(); }); }} />
        <span><b>Cho phép dùng khi mất kết nối</b><br /><span className="text-[12px] text-muted">{c.code ? 'Tắt thì mọi máy chạy như trước; bản sao trên từng máy bị xoá ở lần nối kế.' : 'Đặt mã trước rồi mới bật được.'}</span></span></label>
      <label className={`flex items-center gap-3 min-h-11 ${c.on ? 'cursor-pointer' : 'text-muted'}`}><input type="checkbox" id="off-ban" className="size-5 flex-none" checked={c.ban} disabled={!!busy || !c.on} onChange={(e) => { const ban = e.target.checked; void run('ban', async () => { await api.put('off/cfg', { ban }); void offSync(); }); }} />
        <span><b>Cho thanh toán khi mất kết nối</b><br /><span className="text-[12px] text-muted">Bill có số tạm, lưu trên máy, có mạng thì tự gửi thành hoá đơn. Tắt thì lúc mất kết nối chỉ xem hàng và giá; bill đang chờ vẫn gửi được. In: xem Máy in trên máy này ở dưới.</span></span></label>
      <div className="rounded-lg border border-line p-3 flex flex-col gap-2"><div className="flex flex-wrap items-center gap-2"><span className="flex-1 min-w-[180px]"><b>Mật khẩu xem vốn</b><br />
        <span className="text-[12px] text-muted">{c.vk ? `Đã đặt ${c.vkAt ? whenAt(Date.parse(c.vkAt)) : ''}. Dùng khi vào bằng mã mất kết nối, trên máy được chọn ở dưới.` : 'Chưa đặt. Đặt rồi chọn máy nào được xem vốn khi mất kết nối.'}</span></span>
        {!pwE && <button className="btn" id="off-pw-e" onClick={() => { setPwE(true); setPw(''); setErr(''); setTimeout(() => document.getElementById('off-pw-i')?.focus()); }}>{c.vk ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</button>}</div>
        {pwE && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run('pw', async () => { await api.put('off/cfg', { vpw: pw }); setPwE(false); setPw(''); toast('Đã lưu mật khẩu xem vốn'); void offSync(); }); }}>
          <label className="lbl !m-0 flex-1 min-w-[200px]" htmlFor="off-pw-i">Từ 10 ký tự, có cả chữ và số<input id="off-pw-i" className="fld !h-11 mt-1" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn pri" id="off-pw-s" disabled={pw.length < 10 || !!busy}>{busy === 'pw' ? 'Đang lưu…' : 'Lưu mật khẩu'}</button><button type="button" className="btn" onClick={() => { setPwE(false); setPw(''); }}>Huỷ</button></form>}</div>
      <div className="flex flex-wrap items-center gap-2"><b className="flex-1">Máy được bật</b>
        {!mine && <button className="btn pri" id="off-here" disabled={!c.on || !!busy || iosBad || !safe} onClick={() => void onHere()}>{busy === 'here' ? 'Đang chép dữ liệu…' : 'Bật máy đang dùng'}</button>}</div>
      {iosBad && <div className="alert warn !block">iPhone: mở bằng Safari, Chia sẻ › Thêm vào MH chính, rồi vào lại từ biểu tượng đó mới bật được.</div>}
      {!safe && <div className="alert warn !block">Máy này chưa tin chứng chỉ của tiệm nên không giữ được phần mềm. Cài chứng chỉ rồi bật lại.</div>}
      {c.mays.length ? <ul className="m-0 p-0 list-none rounded-lg border border-line divide-y divide-line" data-testid="off-mays">{c.mays.map((m) => { const [t, k] = st(m); return <li key={m.id} className="p-3 flex flex-wrap items-center gap-2">
        <span className="flex-1 min-w-[180px] [overflow-wrap:anywhere]"><b>T{m.no} · {m.name}</b> {m.id === s.dev?.id && <span className="tag solid">máy này</span>} <span className={`tag ${k}`}>{t}</span><br />
          <span className="text-[12px] text-muted">{m.seen ? `Nối lần cuối ${whenAt(Date.parse(m.seen))}${m.pend ? ` · lúc đó còn ${m.pend} bill chờ gửi` : ''}` : 'Chưa nối lần nào'}</span></span>
        <button className="btn" aria-label={`Đổi tên máy T${m.no}`} disabled={!!busy} onClick={() => void askTxt('Tên máy', m.name, { ok: 'Lưu' }).then((n) => { if (n?.trim()) void run('ren', async () => { await api.patch('off/mays/' + m.id, { name: n.trim() }); if (m.id === s.dev?.id) void offSync(); }); })}>Đổi tên</button>
        <button className="btn !text-danger" aria-label={`Gỡ máy T${m.no}`} disabled={!!busy} onClick={() => void sure(`Gỡ máy T${m.no} · ${m.name}?`, { d: 'Máy đó hết quyền ngay. Bản sao trên máy bị xoá khi nó nối mạng lại. Bill máy đó bán mà chưa gửi vẫn còn trên máy, Chủ / Người nhà đăng nhập ở máy đó là gửi được.', ok: 'Gỡ máy', bad: true }).then((y) => { if (y) void run('del', async () => { await api.del('off/mays/' + m.id); if (m.id === s.dev?.id) await devOff(); }); })}>Gỡ máy</button>
        <label className={`basis-full flex items-center gap-3 min-h-11 ${c.vk ? 'cursor-pointer' : 'text-muted'}`}><input type="checkbox" className="size-5 flex-none" data-testid={'off-von-' + m.no} checked={m.von} disabled={!!busy || !c.vk} onChange={(e) => { const von = e.target.checked; void run('von', async () => { await api.patch('off/mays/' + m.id, { von }); if (m.id === s.dev?.id) void offSync(); }); }} />
          <span>Được xem vốn khi mất kết nối{!c.vk && <span className="text-[12px]"> · đặt mật khẩu xem vốn trước</span>}</span></label></li>; })}</ul>
        : <p className="text-muted m-0">Chưa có máy nào. Mở mục này trên từng máy bán hàng rồi bấm Bật máy đang dùng.</p>}
      <PairBox toast={toast} />
      {s.dev && <div className="alert !block !border-line" data-testid="off-mine" data-ok={!!s.meta && s.sw}><b>Máy này: {s.busy && !s.meta ? 'đang chép dữ liệu…' : !s.meta ? 'chưa có dữ liệu' : s.sw ? 'sẵn sàng' : 'đã chép dữ liệu, đang giữ phần mềm…'}.</b>
        {s.meta && <> {s.meta.n.toLocaleString('vi-VN')} hàng, {s.meta.cn.toLocaleString('vi-VN')} khách · lấy lúc {whenAt(s.meta.at)}{use ? ` · khoảng ${use.mb.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB · ${use.per ? 'trình duyệt đã hứa giữ lâu dài' : 'trình duyệt chưa hứa giữ lâu dài (máy đầy có thể bị xoá)'}` : ''}.</>}
        {s.err && <><br /><span className="text-danger font-semibold">{s.err}</span></>}</div>}
      {c.mays.some((m) => m.von) && <p className="m-0 text-[12px] text-muted">Đổi chọn máy hoặc đổi mật khẩu: máy khác nhận trong khoảng 10 phút khi đang mở và có mạng. Máy đang mất kết nối vẫn theo lần chọn cũ tới khi nối lại.</p>}
      <div className="alert warn !block"><b>Mất điện thoại:</b> bấm Gỡ máy. Nếu máy đó không nối mạng nữa thì tên, SĐT, nợ khách vẫn còn trong máy, nên điện thoại bán hàng phải có khoá màn hình.</div>
    </>}
  </section>;
}

/* OFF-1 Đợt 3 · 3B: ghép đôi trang này với Print Agent trên chính máy này (in khi mất máy chủ) */
const DEVN: [string, string][] = [['k80', 'Bill K80'], ['a4', 'A5 / A4'], ['tem', 'Tem']];
function PairBox({ toast }: { toast: (t: string) => void }) {
  const [p, setP] = useState<Ping | null | 'no'>(null), [code, setCode] = useState<string | null>(null), [busy, setBusy] = useState(''), [msg, setMsg] = useState('');
  const look = () => { setP(null); void agPing().then(setP, () => setP('no')); };
  useEffect(look, []);
  const run = async (k: string, f: () => Promise<unknown>) => { setBusy(k); setMsg(''); try { await f(); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); } setBusy(''); };
  const ok = p && p !== 'no' && p.paired && !!pairGet();
  if (p === 'no' && touchOnly()) return <div className="rounded-lg border border-line p-3" data-testid="pair-box"><b>Máy in trên máy này</b> <span className="tag" data-testid="pair-st">Điện thoại</span><br />
    <span className="text-[12px] text-muted">Điện thoại không in thẳng được khi mất máy chủ: bán xong bấm Gửi ảnh bill. Cần bill giấy: bán trên PC quầy (PC đã ghép Print Agent).</span></div>;
  return <div className="rounded-lg border border-line p-3 flex flex-col gap-2" data-testid="pair-box"><div className="flex flex-wrap items-center gap-2"><span className="flex-1 min-w-[180px]"><b>Máy in trên máy này</b>{' '}
    {p === null ? <span className="tag">Đang tìm…</span> : p === 'no' ? <span className="tag warn" data-testid="pair-st">Không thấy Print Agent</span> : ok ? <span className="tag ok" data-testid="pair-st">Đã ghép · {p.host}</span> : <span className="tag warn" data-testid="pair-st">Chưa ghép · {p.host}</span>}<br />
    <span className="text-[12px] text-muted">{p === 'no' ? 'PC cắm máy in: chạy chay-agent.bat bản mới rồi bấm Tìm lại. Máy khác: lúc mất máy chủ dùng hộp in của trình duyệt (PC) hoặc Gửi ảnh bill (điện thoại).'
      : ok ? 'Mất máy chủ thì bill, tem in thẳng ra máy in của máy này.' : 'Ghép để in được khi mất máy chủ. Lần đầu Chrome có thể hỏi quyền truy cập thiết bị trong mạng: bấm Cho phép.'}</span></span>
    {p === 'no' && <button className="btn" onClick={look}>Tìm lại</button>}
    {p && p !== 'no' && !ok && code === null && <button className="btn pri" data-testid="pair-go" disabled={!!busy} onClick={() => void run('go', async () => { await pairStart(); setCode(''); setTimeout(() => document.getElementById('pair-i')?.focus()); })}>Ghép</button>}
    {ok && <><button className="btn" data-testid="pair-test" disabled={!!busy} onClick={() => void run('test', async () => { await agPrint({ dev: 'k80', title: 'In thử máy in trên máy này', html: page(`<div data-page style="font:14px Arial;width:72mm;padding:3mm 0"><b>IN THỬ</b><br>Máy in trên máy này (in khi mất máy chủ)<br>${new Date().toLocaleString('vi-VN')}</div>`) }); toast('Đã in thử'); })}>{busy === 'test' ? 'Đang in…' : 'In thử'}</button>
      <button className="btn" data-testid="pair-x" disabled={!!busy} onClick={() => void run('x', async () => { await unpair(); look(); })}>Bỏ ghép</button></>}</div>
    {code !== null && !ok && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run('ok', async () => { const h = await pairDone(code); setCode(null); toast('Đã ghép với Print Agent ' + h); look(); }); }}>
      <label className="lbl !m-0 flex-1 min-w-[180px]" htmlFor="pair-i">6 số trong hộp thông báo Print Agent<input id="pair-i" className="fld !h-11 mt-1 num tracking-[.2em]" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
      <button className="btn pri" data-testid="pair-ok" disabled={code.length !== 6 || !!busy}>{busy === 'ok' ? 'Đang ghép…' : 'Xác nhận'}</button><button type="button" className="btn" onClick={() => setCode(null)}>Huỷ</button></form>}
    {ok && <ul className="m-0 p-0 list-none text-[12px] flex flex-wrap gap-x-4 gap-y-1" data-testid="pair-map">{DEVN.map(([k, t]) => <li key={k}>{t}: {p.map[k] ? <b>{p.map[k]}</b> : <span className="text-warning">chưa biết · có máy chủ thì in một phiếu loại này trước</span>}</li>)}</ul>}
    {msg && <p className="m-0 text-danger font-semibold" role="alert">{msg}</p>}</div>;
}
