/* BC-1: điện thoại mặc định là danh sách gọn ở Hàng hoá. Bộ kiểm cũ sửa thẳng trên bảng ở cỡ 390 → bật sẵn "Xem dạng bảng" (máy nhớ);
   danh sách gọn do bc1-real kiểm riêng. Bộ nào tự đặt lựa chọn thì giữ nguyên. */
export function bang(br) {
  const nc = br.newContext.bind(br);
  br.newContext = async (o) => {
    const c = await nc(o);
    await c.addInitScript(() => { try { if (!localStorage.getItem('spos.hh.view')) localStorage.setItem('spos.hh.view', '"bang"'); } catch { /* riêng tư */ } });
    return c;
  };
  br.newPage = async (o) => (await br.newContext(o)).newPage();
  return br;
}

/* BC-1: trên điện thoại (≤ 760px) Mua hàng / Báo giá gom Excel, nút thêm vào ⋯ và bộ lọc vào Lọc — mở trước khi bấm */
export async function reveal(pg, sel) {
  const l = pg.locator(sel).first();
  if (await l.isVisible()) return;
  for (const b of ['#b-more', '#b-tools', '#b-lo']) {
    if (!(await pg.locator(b).isVisible())) continue;
    await pg.click(b); await pg.waitForTimeout(250);
    if (await l.isVisible()) return;
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  }
}
/* đóng bảng Lọc (nếu đang mở) bằng nút XEM */
export async function shut(pg) { const b = pg.getByTestId('lo-ok'); if (await b.isVisible()) { await b.click(); await pg.waitForTimeout(200); } }
