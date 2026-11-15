/* Gọi API backend /api/v1 (rules/security.md): access JWT chỉ giữ trong bộ nhớ (không localStorage), refresh ở cookie HttpOnly do máy chủ đặt.
   Hết hạn access (401) → tự refresh một lần rồi gọi lại. Lỗi máy chủ dạng {code, message, details}. */

/* Bản dữ liệu giả để dựng UI / chạy e2e cũ: build với VITE_MOCK=1 (PIN demo 1234 chỉ có ở bản này) */
export const MOCK = import.meta.env.VITE_MOCK === '1';

export class ApiErr extends Error {
  constructor(public code: string, message: string, public details: Record<string, unknown> = {}, public status = 0) { super(message); }
}

let access = '';
let onExpired: () => void = () => {};
export const setAccess = (t: string) => { access = t; };
export const whenExpired = (f: () => void) => { onExpired = f; };
/* Lát E · E-4: máy chủ báo chứng từ thuộc kỳ đã chốt đối chiếu (409 rcn_locked; 423 locked là khoá đăng nhập, không đụng) → hỏi (Chủ: xác nhận · Người nhà: PIN Chủ) rồi gửi lại kèm header.
   Một chỗ cho mọi màn (nhập hàng, trả nợ, bán ghi nợ, thu nợ…); null = huỷ */
let onLocked: ((e: ApiErr) => Promise<Record<string, string> | null>) | null = null;
export const whenLocked = (f: typeof onLocked) => { onLocked = f; };

export interface Me { id: number; name: string; role: 'chu' | 'nha' | 'nv'; must_change: boolean; soan?: boolean; pv?: boolean; perms?: string[] } /* QNV perms: mã quyền Chủ tick (lib/perms) */ /* P20 soan: chỉ soạn đơn · pv: được xem giá bán */

async function raw(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const h = new Headers(init.headers);
  if (access) h.set('Authorization', 'Bearer ' + access);
  if (init.body && !(init.body instanceof FormData)) h.set('Content-Type', 'application/json');
  let r: Response;
  try {
    r = await fetch('/api/v1/' + path, { ...init, headers: h, credentials: 'same-origin' });
  } catch {
    throw new ApiErr('offline', 'Không kết nối được máy chủ trong tiệm');
  }
  if (r.status === 401 && retry && access && !path.startsWith('auth/')) {
    if (await refresh()) return raw(path, init, false);
    onExpired();
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const e = new ApiErr(j.code ?? 'error', j.message ?? `Lỗi máy chủ (${r.status})`, j.details ?? {}, r.status);
    if (r.status === 409 && e.code === 'rcn_locked' && onLocked && !h.has('X-Rcn-Ok') && !h.has('X-Rcn-Appr')) {
      const x = await onLocked(e);
      if (x) { const hh = new Headers(init.headers); for (const [k, v] of Object.entries(x)) hh.set(k, v); return raw(path, { ...init, headers: hh }, retry); }
    }
    throw e;
  }
  return r;
}

const json = async <T,>(r: Response): Promise<T> => (r.status === 204 ? (undefined as T) : r.json());
export const api = {
  get: <T,>(p: string) => raw(p).then(json<T>),
  blob: (p: string) => raw(p).then((r) => r.blob()), /* DV-3 ảnh cần đăng nhập: <img> không gửi kèm token → tải blob */
  /* ms: giới hạn chờ (lệnh hỏi định kỳ không được treo mãi khi máy ngủ / mạng chập) */
  post: <T,>(p: string, body?: unknown, ms?: number) => raw(p, { method: 'POST', body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body), ...(ms ? { signal: AbortSignal.timeout(ms) } : {}) }).then(json<T>),
  put: <T,>(p: string, body: unknown) => raw(p, { method: 'PUT', body: JSON.stringify(body) }).then(json<T>),
  del: <T,>(p: string) => raw(p, { method: 'DELETE' }).then(json<T>),
  patch: <T,>(p: string, body: unknown) => raw(p, { method: 'PATCH', body: JSON.stringify(body) }).then(json<T>),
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

/* cookie refresh còn hạn → access mới + người dùng; không thì null */
export async function refresh(): Promise<Me | null> {
  try {
    const r = await raw('auth/refresh', { method: 'POST' }, false).then(json<{ access: string; user: Me }>);
    access = r.access;
    return r.user;
  } catch {
    access = '';
    return null;
  }
}
