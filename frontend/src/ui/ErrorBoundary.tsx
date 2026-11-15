/* Chốt chặn lỗi toàn app: một lỗi hiển thị bất kỳ không làm trắng cả màn hình. Hiện lý do ngắn + cách thoát; dữ liệu đã lưu trên máy chủ không mất. */
import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('Lỗi hiển thị:', err); }
  render() {
    const { err } = this.state;
    if (!err) return this.props.children;
    return (
      <div role="alert" data-testid="crash" className="min-h-dvh grid place-items-center p-4 bg-bg text-fg">
        <div className="max-w-md border-2 border-current rounded-xl p-4 flex flex-col gap-2">
          <b className="text-[15px]">Màn hình này gặp lỗi và không hiển thị được</b>
          <p className="m-0 text-[12.5px]">Dữ liệu đã lưu trên máy chủ vẫn còn. Thử tải lại trang; nếu vẫn lỗi, chụp màn hình này gửi người cài đặt.</p>
          <code className="text-[11.5px] break-words bg-surface-2 rounded p-2">{err.message}</code>
          <div className="flex gap-2">
            <button className="btn pri" onClick={() => location.reload()}>Tải lại trang</button>
            <button className="btn" onClick={() => { location.hash = '#/'; this.setState({ err: null }); }}>Về trang bán hàng</button>
          </div>
        </div>
      </div>
    );
  }
}
