/* phiếu giao in từ Giao nhận · BHI-1 in lại từ HĐ (cùng mẫu) · CN-1 tổng chở ~kg (khi Chủ bật) */
import { shop } from '../data/mock';
import { GO } from '../lib/go';
import { barSvg } from '../lib/code128';
import { kgOn, kgSum, kgSumTxt } from '../lib/kg';
import { codTot, orgOf, orgRows, shipParties } from '../pos/prdocs';
import type { PrintDoc } from '../ui/Print';
import type { Ship } from './ShipPage';

const kgRows = (s: Ship) => s.lines.map((l) => ({ pid: l.pid ?? GO, vid: l.vid || null, unit: l.unit, qty: l.qty }));
export const shipKg = (s: Ship) => { const x = kgSum(kgRows(s)); x.miss += Math.max(0, s.n - s.lines.length); return x; };
/* GN-9 W1: mã vạch số PG (quét ở POS khi người giao về) */
export const pgBar = (no: string, h = 40) => { try { return barSvg(no, h); } catch { return ''; } };
/* phiếu giao in từ Giao nhận · BHI-1 in lại từ HĐ (cùng mẫu) */
export const pgDoc = (s: Ship): PrintDoc => ({ type: 'Phiếu giao', title: 'PHIẾU GIAO HÀNG', no: s.no, date: new Date(s.at).toLocaleDateString('vi-VN'), def: 'A5', opts: ['store', 'sign'],
  bar: { svg: pgBar(s.no), cap: s.no + ' · quét ở POS khi người giao về' },
  parties: [...(orgOf(s.cid) ? orgRows(orgOf(s.cid)!).filter((p) => p[0] !== 'Địa chỉ') : []) /* KHG-1 */, ...shipParties({ name: s.name, phone: s.phone, addr: `${s.addr}${s.zone ? ' (' + s.zone + ')' : ''}`, when: s.when, drv: s.drvName ? s.drvName + (s.drvPhone ? ' · ' + s.drvPhone : '') : '' }), ['Chứng từ', s.src + (s.more?.length ? ' + ' + s.more.join(', ') : '')]],
  cols: [{ k: 'n', t: 'Hàng', main: true }, { k: 'q', t: 'SL', r: true }], lines: s.lines.map((l) => ({ n: l.name, sub: l.note, q: `${l.qty} ${l.unit}` })),
  totals: [...codTot(s.need ?? s.cod, s.fee, s.feeBy), ...(kgOn(shop.kgShow, 'pg') ? [[kgSumTxt(shipKg(s)), '', ''] as [string, string, '']] : [])], notes: [s.note, s.hdNote && 'Ghi chú: ' + s.hdNote].filter(Boolean).join(' · ') || undefined, signs: ['Người giao', 'Người nhận'] });
