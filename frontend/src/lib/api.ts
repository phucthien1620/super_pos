/* Gọi API backend /api/v1 (rules/security.md): access JWT chỉ giữ trong bộ nhớ (không localStorage), refresh ở cookie HttpOnly do máy chủ đặt.
   Hết hạn access (401) → tự refresh một lần rồi gọi lại. Lỗi máy chủ dạng {code, message, details}. */

/* Bản dữ liệu giả để dựng UI / chạy e2e cũ: build với VITE_MOCK=1 (PIN demo 1234 chỉ có ở bản này) */
export const MOCK = import.meta.env.VITE_MOCK === '1';

export class ApiErr extends Error {
  method = 'GET'; /* NV-3: lệnh ghi (POST/PUT/…) lỗi → khung lỗi nói rõ đã ghi hay chưa */
  constructor(public code: string, message: string, public details: Record<string, unknown> = {}, public status = 0) { super(message); recent.unshift({ e: this, at: Date.now() }); recent.length = Math.min(recent.length, 10); }
}
/* UX-3 / NV-3: lỗi máy chủ vừa xảy ra — thông báo nào chứa đúng lời máy chủ thì là thông báo lỗi (một chỗ cho ~470 nơi gọi toast) */
export const recent: { e: ApiErr; at: number }[] = [];

let access = '';
let onExpired: () => void = () => {};
export const setAccess = (t: string) => { access = t; };
export const tokenNow = () => access; /* OFF-1: luồng nền chép bản sao */
/* OFF-1: đang bán bằng mã mất kết nối (không có phiên) → chặn mọi lệnh gọi máy chủ ở một chỗ, trừ đăng nhập. down: lần refresh gần nhất không tới được máy chủ (khác với hết phiên) */
export const net = { off: false, down: false, have: false /* máy đã bật bán khi mất kết nối: có chip riêng báo mất máy chủ */ };
/* giới hạn chờ mặc định: máy chủ treo / mạng chập thì báo lỗi, không quay mãi. Việc nặng (nhập Excel, sao lưu, cả danh mục, gộp) chờ lâu hơn; tải file không giới hạn */
const limit = (p: string) => (/^(imports|system|catalog$|catalog\/(merge|attrs|settings|cats))/.test(p) ? 300_000 : 60_000);
export const whenExpired = (f: () => void) => { onExpired = f; };
/* Lát E · E-4: máy chủ báo chứng từ thuộc kỳ đã chốt đối chiếu (409 rcn_locked; 423 locked là khoá đăng nhập, không đụng) → hỏi (Chủ: xác nhận · Người nhà: PIN Chủ) rồi gửi lại kèm header.
   Một chỗ cho mọi màn (nhập hàng, trả nợ, bán ghi nợ, thu nợ…); null = huỷ */
let onLocked: ((e: ApiErr) => Promise<Record<string, string> | null>) | null = null;
export const whenLocked = (f: typeof onLocked) => { onLocked = f; };

export interface Me { id: number; name: string; role: 'chu' | 'nha' | 'nv'; must_change: boolean; soan?: boolean; kt?: boolean /* NV-5 nhân viên kỹ thuật */; pv?: boolean; perms?: string[]; nl?: boolean /* NV-6 người làm không đăng nhập */ } /* QNV perms: mã quyền Chủ tick (lib/perms) */ /* P20 soan: chỉ soạn đơn · pv: được xem giá bán */

async function raw(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  if (net.off && !path.startsWith('auth/')) throw Object.assign(new ApiErr('offline', 'Việc này cần máy chủ · đang mất kết nối'), { method: init.method ?? 'GET' });
  const h = new Headers(init.headers);
  if (access) h.set('Authorization', 'Bearer ' + access);
  if (init.body && !(init.body instanceof FormData)) h.set('Content-Type', 'application/json');
  let r: Response;
  try {
    r = await fetch('/api/v1/' + path, { ...init, headers: h, credentials: 'same-origin' });
    if (r.status >= 502 && r.status <= 504) throw new Error('máy chủ phía sau Caddy đang tắt');
  } catch {
    throw Object.assign(new ApiErr('offline', 'Không kết nối được máy chủ trong tiệm'), { method: init.method ?? 'GET' });
  }
  if (r.status === 401 && retry && access && !path.startsWith('auth/')) {
    if (await refresh()) return raw(path, init, false);
    onExpired();
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const e = Object.assign(new ApiErr(j.code ?? 'error', j.message ?? `Lỗi máy chủ (${r.status})`, j.details ?? {}, r.status), { method: init.method ?? 'GET' });
    if (r.status === 409 && e.code === 'rcn_locked' && onLocked && !h.has('X-Rcn-Ok') && !h.has('X-Rcn-Appr')) {
      const x = await onLocked(e);
      if (x) { const hh = new Headers(init.headers); for (const [k, v] of Object.entries(x)) hh.set(k, v); return raw(path, { ...init, headers: hh }, retry); }
    }
    throw e;
  }
  return r;
}

const json = async <T,>(r: Response): Promise<T> => (r.status === 204 ? (undefined as T) : r.json().catch((e) => { if (e instanceof DOMException) throw new ApiErr('offline', 'Máy chủ ngừng trả lời giữa chừng'); throw e; }));
const cut = (p: string, ms = limit(p)) => ({ signal: AbortSignal.timeout(ms) });
export const api = {
  get: <T,>(p: string, ms?: number) => raw(p, cut(p, ms)).then(json<T>),
  blob: (p: string) => raw(p).then((r) => r.blob()), /* DV-3 ảnh cần đăng nhập: <img> không gửi kèm token → tải blob */
  /* ms: giới hạn chờ (lệnh hỏi định kỳ không được treo mãi khi máy ngủ / mạng chập) */
  post: <T,>(p: string, body?: unknown, ms?: number) => raw(p, { method: 'POST', body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body), ...(body instanceof FormData && !ms ? {} : cut(p, ms)) }).then(json<T>),
  put: <T,>(p: string, body: unknown) => raw(p, { method: 'PUT', body: JSON.stringify(body), ...cut(p) }).then(json<T>),
  del: <T,>(p: string) => raw(p, { method: 'DELETE', ...cut(p) }).then(json<T>),
  patch: <T,>(p: string, body: unknown) => raw(p, { method: 'PATCH', body: JSON.stringify(body), ...cut(p) }).then(json<T>),
  /* tải file (mẫu Excel, file lỗi, file gốc): lấy tên từ Content-Disposition */
  async download(p: string, fallback: string, body?: unknown) { /* body: tải bằng POST (VD bản sao lưu kèm PIN Chủ) */
    const r = await raw(p, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), b = await r.blob();
    const cd = r.headers.get('Content-Disposition') ?? '', m = /filename\*=UTF-8''([^;]+)/.exec(cd) ?? /filename="?([^";]+)/.exec(cd);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = m ? decodeURIComponent(m[1]) : fallback;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return a.download;
  },
};

/* OFF-1 Đợt 2: gửi bù một bill bán khi mất kết nối, kèm khoá máy đã bán bill đó */
export const offSale = <T,>(key: string, body: unknown) => raw('off/sales', { method: 'POST', headers: { 'X-Off-Key': key }, body: JSON.stringify(body), ...cut('', 30_000) }).then(json<T>);

/* cookie refresh còn hạn → access mới + người dùng; không thì null */
export async function refresh(): Promise<Me | null> {
  try {
    const r = await raw('auth/refresh', { method: 'POST', signal: AbortSignal.timeout(8000) }, false).then(json<{ access: string; user: Me }>);
    access = r.access; net.down = false;
    return r.user;
  } catch (e) {
    net.down = !(e instanceof ApiErr && e.status);
    access = '';
    return null;
  }
}
