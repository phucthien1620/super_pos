"""WIN-1 đợt 2 · "Quản lý Super POS": menu chữ, chọn bằng số (WIN-1 mục 4.3). Lối tắt trong menu Start (đợt 3) mở file này.
Tự xin quyền quản trị (dịch vụ, chứng chỉ, khôi phục cần quyền này). Mọi việc gọi lại các lệnh của spos_win.py.
"""
import os
import subprocess
import sys

import agent_win as A
import spos_win as W

MENU = [
    ('Trạng thái dịch vụ', 'trangthai'),
    ('Khởi động lại phần mềm', 'batlai'),
    ('Sao lưu ngay', 'saoluu'),
    ('Mở thư mục sao lưu', 'mothumuc'),
    ('Khôi phục từ một bản sao lưu', 'khoiphuc'),
    ('Đổi IP máy chủ', 'doiip'),
    ('Tạo khoá Print Agent mới (cho máy quầy cắm máy in)', 'agentkey'),
    ('Print Agent trên máy này: trạng thái / đặt lại máy chủ + khoá', 'agent'),
    ('Cài sao lưu Google Drive', 'drive'),
    ('Thêm người dùng Chủ (khi quên PIN Chủ)', 'themchu'),
    ('Gom nhật ký lỗi gửi hỗ trợ', 'nhatky'),
    ('Hỗ trợ từ xa (Tailscale + SSH): bật / tắt', 'hotro'),
]


def elevate():
    """Chưa có quyền quản trị: mở lại chính file này bằng "Run as administrator" (Windows hỏi Có / Không)."""
    if not W.WIN or W.is_admin():
        return
    import ctypes
    args = ' '.join(f'"{a}"' for a in [os.path.abspath(__file__), *sys.argv[1:]])
    if ctypes.windll.shell32.ShellExecuteW(None, 'runas', sys.executable, args, None, 1) <= 32:
        print('Cần quyền quản trị để quản lý Super POS.')
        input('Bấm Enter để đóng… ')
    sys.exit(0)


def pick_backup(d):
    files = sorted((d.root / 'backups').glob('*.sql.gz'), key=lambda p: p.stat().st_mtime, reverse=True)[:20]
    if not files:
        print('Chưa có bản sao lưu nào.')
        return None
    for i, p in enumerate(files, 1):
        print(f'  {i:2}. {p.name}  ({p.stat().st_size // 1024:,} KB)')
    s = input('Chọn số bản cần khôi phục (Enter = thôi): ').strip()
    return files[int(s) - 1] if s.isdigit() and 1 <= int(s) <= len(files) else None


def do(d, k):
    if k == 'trangthai':
        W.dichvu_trangthai(d)
    elif k == 'batlai':
        W.dichvu_batlai(d)
    elif k == 'saoluu':
        W.saoluu(d)
    elif k == 'mothumuc':
        p = d.root / 'backups'
        subprocess.run(['explorer', str(p)]) if W.WIN else print(p)
    elif k == 'khoiphuc':
        p = pick_backup(d)
        if p:
            W.khoiphuc(d, str(p))
    elif k == 'doiip':
        ip0 = W.lan_ip()
        ip = input(f'IP mới của máy chủ [{ip0}]: ').strip() or ip0
        W.doi_ip(d, ip)
    elif k == 'agent':
        agent(d)
    elif k == 'agentkey' and (d.root / 'agent' / 'agent.env').exists() and \
            input('Máy này đang chạy Print Agent: tạo khoá mới thì Agent trên máy này NGỪNG IN (mỗi tiệm một Agent).\n'
                  'Chỉ làm khi chuyển máy in sang máy quầy khác. Gõ CO để tiếp: ').strip().upper() != 'CO':
        print('(đã huỷ)')
    elif k in ('agentkey', 'themchu'):
        started = W.db_on(d)  # dịch vụ đang chạy thì CSDL đã bật sẵn
        try:
            if k == 'agentkey':
                W.manage(d, 'agentkey')
                print('Dán khoá này vào máy cắm máy in (Print Agent). Khoá cũ hết dùng được.')
            else:
                name = input('Tên Chủ mới (VD Chú Tư 2): ').strip()
                if name:
                    W.manage(d, 'adduser', name, '--role', 'chu', check=False)
        finally:
            if started:
                W.pg_stop(d)
    elif k == 'drive':
        W.drive_cai(d)
    elif k == 'nhatky':
        W.gom_nhat_ky(d)
    elif k == 'hotro':
        W.ho_tro_trangthai(d)
        print('Chỉ bật khi chủ tiệm đồng ý cho người hỗ trợ vào máy này qua Tailscale.')
        c = input('1 = bật (dán khoá công khai của người hỗ trợ) · 2 = tắt · Enter = thôi: ').strip()
        if c == '1':
            W.ho_tro_bat(d, input('Khoá công khai (một dòng, bắt đầu bằng ssh-ed25519): ').strip())
        elif c == '2':
            W.ho_tro_tat(d)


def agent(d):
    a = A.Dir(d.root)
    A.trangthai(a)
    if not A.AGENT.exists():
        print('Bản cài này chưa có Print Agent: chạy lại bộ cài, chọn kiểu "Máy chủ + Print Agent" hoặc "Chỉ Print Agent".')
        return
    if input('\nĐặt lại máy chủ + khoá cho Print Agent trên máy này? Gõ CO để tiếp (Enter = thôi): ').strip().upper() != 'CO':
        return
    if d.cfg.exists():  # máy chủ: Agent nối chính máy này, cấp khoá mới
        sys.argv = ['agent_win', '--data', str(d.root), 'cai', '--tu-may-chu', '--moi']
    else:
        old = A.read_env(a.env).get('SPOS_SERVER', '')
        srv = input(f'Địa chỉ máy chủ [{old}]: ').strip() or old
        key = input('Khoá Print Agent (máy chủ › Quản lý Super POS › Tạo khoá Print Agent mới): ').strip()
        a.make()
        kf = a.p / 'khoa-tam.txt'
        kf.write_text(key, encoding='utf-8')
        sys.argv = ['agent_win', '--data', str(d.root), 'cai', '--server', srv, '--key-file', str(kf)]
    A.main()
    A.bat(a)


def main():
    elevate()
    d = W.Data(os.environ.get('SPOS_DATA') or W.DEFAULT_DATA)
    while True:
        print('\n========== QUẢN LÝ SUPER POS ==========')
        for i, (t, _) in enumerate(MENU, 1):
            print(f' {i:2}. {t}')
        print('  0. Thoát')
        s = input('Chọn số: ').strip()
        if s in ('0', ''):
            return
        if not (s.isdigit() and 1 <= int(s) <= len(MENU)):
            continue
        try:
            do(d, MENU[int(s) - 1][1])
        except SystemExit as e:  # các lệnh báo lỗi bằng sys.exit: in ra rồi quay lại menu, không đóng cửa sổ
            if e.code not in (None, 0):
                print(e.code)
        except KeyboardInterrupt:
            print('\n(đã huỷ)')
        input('\nBấm Enter để quay lại menu… ')


if __name__ == '__main__':
    if W.WIN:
        os.system('')
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass
    main()
