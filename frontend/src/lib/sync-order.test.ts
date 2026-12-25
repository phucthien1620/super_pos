/* Lỗi 2026-12-05 (giá lẻ mới sau phiếu nhập bị máy khác đè về giá cũ): hàng máy chủ trả về có ô mới (pAt…) → nối cuối hồ sơ trên máy,
   thứ tự ô khác bản máy chủ → máy tưởng "đang sửa dở" → bỏ qua mọi lần đổi giá sau đó và gửi bản cũ đè lên máy chủ. */
import { describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { prodPull, srvProducts } from './sync';
import type { Product } from './types';

describe('hàng máy chủ trả về không bị coi là sửa dở', () => {
  it('ô mới từ máy chủ (khác thứ tự) → lần đổi giá kế vẫn nhận', () => {
    const p = { ...structuredClone(products[0]), id: 'ord-x', base: 40000 } as Product & { pAt?: string };
    delete p.pAt;
    products.push(p);
    const s1 = { pAt: '2026-12-05', ...structuredClone(p), base: 50000 } as Product; /* máy chủ: pAt nằm đầu, máy này chưa có */
    srvProducts([s1]);
    expect(p.base).toBe(50000);
    prodPull([{ ...structuredClone(s1), base: 55000 }]);
    expect(p.base).toBe(55000);
    products.splice(products.indexOf(p), 1);
  });
});
