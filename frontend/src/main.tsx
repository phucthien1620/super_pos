import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource-variable/lexend'; /* IN-C4 phông phiếu in mặc định (xem trước trên màn hình) */
import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installScanFix } from './lib/scanfix';
import { ErrorBoundary } from './ui/ErrorBoundary';

/* 2026-12-19 (người dùng báo: điện thoại không sửa được giá / SL trong giỏ): Android chạm ô số → chữ được bôi đen → trình duyệt bắn thêm contextmenu;
   dòng giỏ / thẻ hàng tưởng là nhấn giữ, mở menu ⋯ cướp con trỏ. Chạm trong ô nhập: để menu dán / chép của máy, không tới menu của app. Chuột phải máy tính như cũ. */
document.addEventListener('contextmenu', (e) => {
  if ((e.target as Element | null)?.closest?.('input,textarea,select') && ((e as PointerEvent).pointerType === 'touch' || matchMedia('(pointer: coarse)').matches)) e.stopPropagation();
}, true);
installScanFix(); /* quét mã khi bật bộ gõ tiếng Việt */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })}>
      <ErrorBoundary><App /></ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
