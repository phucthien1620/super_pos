/* HHO-1 A4: trạng thái trống dùng chung — một câu nói rõ + một nút làm tiếp */
import type { ReactNode } from 'react';

export function Empty({ title, children, act, testid = 'empty' }: { title: ReactNode; children?: ReactNode; act?: ReactNode; testid?: string }) {
  return <div className="py-8 px-3 flex flex-col items-center gap-2 text-center" data-testid={testid} role="status">
    <b className="text-[14px]">{title}</b>
    {children && <p className="m-0 text-[12.5px] text-muted max-w-[52ch]">{children}</p>}
    {act}
  </div>;
}
