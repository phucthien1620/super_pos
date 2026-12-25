/* CN-1 + RT-1: mảng dữ liệu (máy chủ core/ver.AREAS) ↔ truy vấn của máy này. Dùng ở pos/Live.tsx. */
export const SKIP = new Set(['catalog', 'users', 'staff', 'backup', 'backups', 'photo-cfg', 'sd-cat', 'rst']);
export const NAME: Record<string, string> = { sc: 'Bảo hành / Sửa chữa', gn: 'Giao nhận', hd: 'Hoá đơn', hang: 'Hàng hoá / tồn', quy: 'Sổ quỹ', mua: 'Mua hàng', bg: 'Báo giá' };
/* RT-1 ("làm RT-1" 2026-11-18): truy vấn → mảng của nó (máy chủ core/ver.AREAS). Mảng đổi thì chỉ tải lại truy vấn của mảng đó
   (trước: mọi truy vấn đang mở tải lại sau MỖI thay đổi). Truy vấn chưa khai: tải lại khi mảng dữ liệu chính đổi (như cũ). */
export const QA: Record<string, string[]> = {
  shorts: ['hd'], 'off-sales': ['hd'], ships: ['gn'], 'ships-rem': ['gn'], 'tn-stale': ['mua'], 'work-rem': ['hd', 'sc'], sc: ['sc'], 'sc-kiem': ['sc'], 'ask-rem': ['mua'],
  kk: ['kk', 'hang'], print: ['in'], 'me-perms': ['nv'], tpl: ['tpl'] /* GM-1 giỏ mẫu */,
};
const MAIN = new Set(Object.keys(NAME));
/* mảng chỉ làm mới danh sách (kiểm kho, lệnh in, quyền): tải lại ngay kể cả đang mở hộp — không ghi đè ô đang gõ, không hiện chip "Tải lại" */
export const QUIET = new Set(['kk', 'in', 'nv', 'tpl']);
export const hit = (key: unknown, ks: Set<string>) => { const k = String(key); return !SKIP.has(k) && (QA[k] ? QA[k].some((a) => ks.has(a)) : [...ks].some((a) => MAIN.has(a))); };
export const listed = (key: unknown) => String(key) in QA;
