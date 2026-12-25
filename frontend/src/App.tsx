import { SureHost } from './ui/Sure';
import { SysHome } from './sys/SysShell';
import { BooksPage } from './books/BooksPage';
import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './auth/Auth';
import { DocsPage } from './docs/DocsPage';
import { DocHost } from './docs/QDoc';
import { ItemsPage } from './items/ItemsPage';
import { PicPage } from './items/PicPage';
import { PurPage } from './pur/PurPage';
import { ImportPage } from './sys/ImportPage';
import { PrintPage } from './sys/PrintPage';
import { CashBook } from './fin/CashBook';
import { KhoPage } from './kho/KhoPage';
import { ShipPage } from './ship/ShipPage';
import { WorkPage } from './svc/WorkPage';
import { DataPage } from './sys/DataPage';
import { PinModal, SelfAppr } from './pos/Modals';
import { PosPage } from './pos/PosPage';
import { MmHost } from './pos/Mm';
import { LiveHost } from './pos/Live';
import { NeedSrv } from './pos/Off';
import { ReportPage } from './reports/ReportPage';
import { PartyPage } from './party/PartyPage';
import { PosCtx, usePosState } from './pos/usePos';
import { KeysLayer } from './ui/Keys';
import { CmdK } from './ui/CmdK';
import { Toast } from './ui/Toast';
import { AskHost } from './pos/AskModal';

/* Các trang dùng chung trạng thái (bill, phiếu, mua hàng, vai trò). Điều hướng hash: #/ bán hàng · #/bao-gia · #/mua-hang · #/hang-hoa · #/mau-in · #/nhap-xuat · #/du-lieu */
export function App() {
  const pos = usePosState();
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const doneToast = useCallback(() => pos.setToastMsg(null), [pos.setToastMsg]);
  return (
    <PosCtx.Provider value={pos}>
      <AuthGate>
        <NeedSrv hash={hash}>{hash.startsWith('#/bao-gia') ? <DocsPage /> : hash.startsWith('#/mua-hang') ? <PurPage /> : hash.startsWith('#/hang-hoa/anh') ? <PicPage /> : hash.startsWith('#/hang-hoa') ? <ItemsPage />
          : hash.startsWith('#/mau-in') ? <PrintPage key="mau" /> : hash.startsWith('#/cai-dat') ? <PrintPage key="set" set /> : hash.startsWith('#/nhap-xuat') ? <ImportPage key="nhap" /> : hash.startsWith('#/xuat-excel') ? <ImportPage key="xuat" xuat /> : hash.startsWith('#/so-chung-tu') ? <BooksPage /> : hash.startsWith('#/du-lieu') ? <DataPage /> : hash.startsWith('#/he-thong') ? <SysHome /> : hash.startsWith('#/so-quy') ? <CashBook /> : hash.startsWith('#/kho') ? <KhoPage /> : hash.startsWith('#/giao-nhan') ? <ShipPage /> : hash.startsWith('#/dich-vu') ? <WorkPage /> : hash.startsWith('#/doi-tac') ? <PartyPage /> : hash.startsWith('#/bao-cao') ? <ReportPage /> : <PosPage />}</NeedSrv>
        <DocHost />
        <AskHost />
        <MmHost />
        <LiveHost />
        {pos.pin && (pos.pin.self ? <SelfAppr msg={pos.pin.msg} onOk={pos.pin.ok} onClose={() => pos.setPin(null)} />
          : <PinModal msg={pos.pin.msg} onOk={pos.pin.ok} rq={pos.pin.rq} onClose={() => pos.setPin(null)} />)}
      </AuthGate>
      <Toast msg={pos.toastMsg} onDone={doneToast} />
      <SureHost />
      <KeysLayer />
      <CmdK />
    </PosCtx.Provider>
  );
}
