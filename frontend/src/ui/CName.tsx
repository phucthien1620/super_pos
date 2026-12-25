import { Building2 } from 'lucide-react';
import { customers } from '../data/mock';

/* KHG-1 (DUYỆT WIREFRAME khg-1.html, "duyệt code thẳng" 2026-12-24): tên khách trên MÀN HÌNH = tên thật · tên gợi nhớ (mờ, sau).
   Chỉ dùng cho màn hình — bill / báo giá / phiếu / tin nhắn gửi khách dùng c.name, không bao giờ có tên gợi nhớ.
   Không truyền nick thì tra theo cid (danh sách HĐ chỉ có mã + tên khách). */
export const nickOf = (cid?: string | null) => (cid ? customers.find((x) => x.id === cid)?.nick : undefined);
export const isOrg = (cid?: string | null) => !!cid && customers.find((x) => x.id === cid)?.kind === 'tc';

export function CName({ name, nick, cid, org }: { name: string; nick?: string; cid?: string | null; org?: boolean }) {
  const k = nick ?? nickOf(cid), o = org ?? isOrg(cid);
  return <>{o && <Building2 className="inline size-3.5 -mt-0.5 mr-0.5" role="img" aria-label="Tổ chức" data-testid="c-org" />}{name}{k && <span className="font-normal text-muted" data-testid="c-nick"> · {k}</span>}</>;
}
