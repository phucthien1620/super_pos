/* MH-1 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C1"): danh sách dài hiện n dòng (mặc định 5) + "▾ Xem thêm m dòng" mở tại chỗ / "▴ Thu gọn".
   Không nhớ qua lần mở sau: đặt key theo NCC / khách để mỗi lần đổi lại về 5 dòng. wrap: bọc các dòng (VD <table><tbody>), nút nằm ngoài bảng. */
import { useState, type ReactNode } from 'react';

export function MoreList<T>({ id, items, row, n = 5, wrap = (r) => r }: { id: string; items: T[]; row: (x: T, i: number) => ReactNode; n?: number; wrap?: (rows: ReactNode) => ReactNode }) {
  const [open, setOpen] = useState(false), rest = items.length - n;
  return <>
    {wrap((open ? items : items.slice(0, n)).map(row))}
    {rest > 0 && <button type="button" className="btn ghost sm self-start" data-more={id} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '▴ Thu gọn' : `▾ Xem thêm ${rest} dòng`}</button>}
  </>;
}
