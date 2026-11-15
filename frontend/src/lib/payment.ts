/* Tính tiền thanh toán (chuyển từ needOf/payIn trong pos.html). Bản thật do backend tính và kiểm lại. */
import { pointRule } from '../data/mock';
import type { Customer } from './types';
import { botOf } from './pricing';

export type Method = 'cash' | 'ck' | 'card' | 'salary' | 'debt';
export type Inputs = Record<Method, number>;

export const noDebt = (c: Customer) => c.type === 'walk';

/* Bớt lẻ: số cần thu = tổng sau tự bớt số lẻ, như nhau cho mọi hình thức trả (trước đây chỉ làm tròn khi trả hết tiền mặt) */
/* cod: bill có giao + Thu hộ khi giao (Giao nhận) — phần chưa trả là COD (cả khách mua nhanh), không thành nợ, không xét hạn mức */
export function computePay(grand: number, p: Inputs, payer: Customer, bot?: number, cod = false) {
  const need = botOf(grand, bot);
  let debtAuto = 0;
  const paid0 = p.cash + p.ck + p.card + p.debt + p.salary;
  /* khách thiếu tiền và có hồ sơ: tự ghi nợ phần thiếu */
  if (paid0 < need && (cod || !noDebt(payer))) debtAuto = Math.max(0, need - paid0);
  const paid = paid0 + debtAuto, change = paid - need, debt = p.debt + debtAuto;
  const cur = payer.debt + (cod ? 0 : debt);
  const debtErr = debt > 0 && !cod ? (noDebt(payer) ? 'none' : cur > payer.limit ? 'limit' : null) : null;
  return { need, diff: need - grand, debtAuto, paid, change, debt, curDebt: cur, debtErr };
}

/* điểm tích: chỉ tính trên phần thực thu (tiền mặt, CK, thẻ), không quá số cần thu */
export const earnPoints = (member: boolean, paidReal: number, need: number) =>
  member ? Math.floor(Math.min(paidReal, need) / pointRule.earnPer) : 0;
