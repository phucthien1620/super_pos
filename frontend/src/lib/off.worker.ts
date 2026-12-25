/* OFF-1 1C: chép bản sao ở luồng nền (tải + đọc JSON + ghi 20.000 mã không làm khựng màn bán). Nhiều tab: chỉ một tab chép (Web Locks). */
import { get, put, queue, save, wipe, type Dev, type Meta, type Snap } from './offdb';

export type OffMsg = { k: 'ok'; meta: Meta; dev: Dev } | { k: 'busy' | 'auth' | 'net' | 'gone' | 'off' } | { k: 'err'; m: string };
const sync = async (token: string): Promise<OffMsg> => {
  const dev = await get<Dev>('dev'), old = await get<Meta>('meta');
  if (!dev) return { k: 'gone' };
  let r: Response;
  try {
    r = await fetch('/api/v1/off/snap?' + new URLSearchParams({ pend: String((await queue()).length), ...(old ? { since: old.srv, gen: old.gen, n: String(old.n), ...(old.von ? { vh: old.von.h } : {}) } : {}) }), { headers: { Authorization: 'Bearer ' + token, 'X-Off-Key': dev.key }, cache: 'no-store', signal: AbortSignal.timeout(180_000) });
    if (r.status === 401) return { k: 'auth' };
    if (r.status === 403) {
      const c = ((await r.json().catch(() => ({}))) as { code?: string }).code;
      if (c === 'off_gone') { await wipe(true); return { k: 'gone' }; }
      if (c === 'off_off') { await wipe(false); return { k: 'off' }; }
      return { k: 'auth' };
    }
    if (!r.ok) return { k: 'net' };
    const s = (await r.json()) as Snap, d = { ...dev, ...s.may };
    const meta = await save(s, old);
    if (d.name !== dev.name || d.no !== dev.no) await put('dev', d);
    return { k: 'ok', meta, dev: d };
  } catch (e) {
    return e instanceof DOMException && !/Timeout|Abort/.test(e.name) ? { k: 'err', m: e.name === 'QuotaExceededError' ? 'Máy hết bộ nhớ' : e.message } : { k: 'net' };
  }
};
self.onmessage = async (e: MessageEvent<string>) => {
  let m: OffMsg = { k: 'busy' };
  try { await navigator.locks.request('spos-off', { ifAvailable: true }, async (l) => { if (l) m = await sync(e.data); }); } catch (x) { m = { k: 'err', m: x instanceof Error ? x.message : String(x) }; }
  self.postMessage(m);
};
