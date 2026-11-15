/* HH-2 / HH-6: tên gọi khác của loại "(DN15)" kèm tên trên màn hình — không in cho khách */
import { byId } from '../data/mock';
import { alTxt } from '../lib/variant';

export function AlT({ pid, vid }: { pid: string; vid: string | null | undefined }) {
  const p = byId(pid), t = p && vid ? alTxt(p, vid) : '';
  return t ? <span className="font-normal text-muted whitespace-nowrap" data-testid="al"> ({t})</span> : null;
}
