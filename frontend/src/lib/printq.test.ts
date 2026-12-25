import { expect, test } from 'vitest';
import { page } from './printq';

test('page: thiếu data-page → bọc khung data-page; có rồi → giữ nguyên', () => {
  expect(page('<div style="width:72mm">Việc</div>')).toContain('<body><div data-page style="display:inline-block"><div style="width:72mm">Việc</div></div></body>');
  expect(page('<div class="k8" data-page>x</div>').match(/data-page/g)).toHaveLength(1);
  expect(page('<div class="prt prt-k80">x</div>')).not.toContain('data-page');
});
