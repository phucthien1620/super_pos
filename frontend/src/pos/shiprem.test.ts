import { describe, expect, it } from 'vitest';
import type { Ship } from '../ship/ShipPage';
import { shipTasks } from './RemModal';

/* GP-1/2: Việc cần làm · phiếu giao — Chờ giao + Đang giao cho mọi người, Chờ nộp tiền chỉ Chủ / Người nhà, trễ hẹn lên đầu */
const s = (no: string, st: Ship['st'], when = '', x: Partial<Ship> = {}) => ({ no, st, when, name: 'K', zone: '', drvName: '', cod: 0, got: 0, ...x }) as Ship;
const ss = [s('PG1', 'cho'), s('PG2', 'dang', '', { drvName: 'Lan', cod: 50000 }), s('PG3', 'nop', '', { drvName: 'Lan', got: 50000 }), s('PG4', 'xong'), s('PG5', 'cho', '2020-01-02')];
describe('shipTasks', () => {
  it('Chủ: chờ / đang / chờ nộp, bỏ phiếu xong; trễ hẹn lên đầu', () => {
    const t = shipTasks(ss, true);
    expect(t.map((x) => x.code)).toEqual(['PG5', 'PG1', 'PG2', 'PG3']);
    expect(t[0].info).toMatch(/^Chờ giao · hẹn 02\/01 · chưa chọn người giao/);
    expect(t[0].due).toMatchObject({ late: true }); expect(t[0].due!.txt).toMatch(/^Trễ hẹn \d+ ngày$/); /* TRE */
    expect(t[1].due).toBeUndefined(); expect(t[3].due).toBeUndefined();
    expect(t[2].info).toBe('Đang giao · Lan · COD 50.000');
  });
  it('GN-11 chờ nộp: đã thu bao nhiêu, ai đang giữ, ai bấm ở máy nào', () => {
    const at = new Date(); at.setHours(14, 5, 0, 0);
    const t = shipTasks([s('PG3', 'nop', '', { drvName: 'Lan', got: 50000, log: [{ st: 'dang', at: at.toISOString(), by: 'Chủ' }, { st: 'nop', at: at.toISOString(), by: 'Chủ', may: 'Quầy 2' }] })], true);
    expect(t[0].info).toBe('Đã thu 50.000đ · Lan đang giữ · Chủ bấm ở Quầy 2 14:05');
  });
  it('Nhân viên ngoài: không thấy phiếu chờ nộp tiền', () => expect(shipTasks(ss, false).map((x) => x.code)).toEqual(['PG5', 'PG1', 'PG2']));
});
