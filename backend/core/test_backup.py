"""B5 (bước 10): trạng thái sao lưu cho POS; quyền; chưa cấu hình thì không cảnh báo. B6: backupreq.py gửi yêu cầu và đợi."""
import os
import subprocess
import sys
import threading
import time

import pytest

from catalog.tests import user
from core import backup


def test_status_and_perm(db, settings, tmp_path):
    chu, lan = user('Chủ', 'chu'), user('Lan', 'nv')
    assert lan.get('/api/v1/system/backup').status_code == 403
    r = chu.get('/api/v1/system/backup').json()
    assert r['on'] is False and r['ok'] is True  # chưa cấu hình: không báo động
    f = tmp_path / 'status'
    settings.BACKUP_STATUS = str(f)
    assert chu.get('/api/v1/system/backup').json()['ok'] is False  # đã cấu hình mà chưa có bản nào
    now = time.time()
    f.write_text(f'last={int(now) - 3600 * 5}\nfile=dem-20261012-020000.sql.gz\nsize=96629\nerr=\n')
    r = chu.get('/api/v1/system/backup').json()
    assert r['ok'] and r['ageH'] == 5.0 and r['file'].startswith('dem-') and r['size'] == 96629
    f.write_text(f'last={int(now) - 3600 * 40}\nfile=x\nsize=1\nerr=\n')
    assert backup.status(now)['ok'] is False  # quá 36 giờ
    f.write_text(f'last={int(now)}\nfile=\nsize=0\nerr=connection refused\n')
    assert chu.get('/api/v1/system/backup').json()['err'] == 'connection refused'


def test_backupreq_waits_for_container(tmp_path):
    """Giả làm container backup: thấy req-<tên> thì ghi done-<tên>; backupreq.py in tên file; lỗi thì thoát mã ≠ 0."""
    env = {'BKREQ_DIR': str(tmp_path), 'PATH': '/usr/bin:/bin'}

    def fake(answer):
        for _ in range(100):
            if (tmp_path / 'req-truoc-NX-0001').exists():
                (tmp_path / 'req-truoc-NX-0001').unlink()
                (tmp_path / 'done-truoc-NX-0001').write_text(answer)
                return
            time.sleep(0.05)
    for answer, code in (('truoc-NX-0001-20261012-1.sql.gz\n', 0), ('ERR pg_dump: lỗi kết nối', 1)):
        t = threading.Thread(target=fake, args=(answer,))
        t.start()
        r = subprocess.run([sys.executable, 'backupreq.py', 'truoc-NX-0001'], env=env, capture_output=True, text=True, timeout=30)
        t.join()
        assert r.returncode == code, r.stderr
        assert (r.stdout.strip() == 'truoc-NX-0001-20261012-1.sql.gz') if code == 0 else ('ERR pg_dump' in r.stderr)


@pytest.mark.django_db(transaction=True)  # như chạy thật: request lỗi không hoàn tác số lần sai PIN
def test_list_now_download(settings, tmp_path):
    """Màn Dữ liệu & sao lưu: danh sách (Chủ / Người nhà), Sao lưu ngay (Chủ), Tải về (Chủ + PIN, sai PIN đếm khoá, chặn tên lạ, ghi nhật ký)."""
    from core.models import AuditLog, User
    chu, nha, lan = user('Chủ', 'chu'), user('Cô Hoa', 'nha'), user('Lan', 'nv')
    assert chu.get('/api/v1/system/backups').json()['list'] == []  # chưa cấu hình
    assert chu.post('/api/v1/system/backup'.replace('backup', 'backups'), format='json').json()['code'] == 'not_configured'
    d = tmp_path / 'bk'
    d.mkdir()
    for f, t in (('dem-20261019-020001.sql.gz', 1), ('truoc-NX-0004-20261019-211530.sql.gz', 3), ('truoc-reset-20261013-084230.sql', 0), ('ghi-chu.txt', 4)):
        (d / f).write_bytes(b'x' * 300)
        os.utime(d / f, (1_700_000_000 + t, 1_700_000_000 + t))
    (tmp_path / 'secret.sql.gz').write_bytes(b'bi mat')
    settings.BACKUP_DIR = str(d)
    assert lan.get('/api/v1/system/backups').status_code == 403
    ls = nha.get('/api/v1/system/backups').json()['list']
    # mới nhất trước, bỏ file lạ
    assert [(x['f'][:8], x['kind'], x['size']) for x in ls] == [('truoc-NX', 'nx', 300), ('dem-2026', 'dem', 300), ('truoc-re', 'reset', 300)]
    assert nha.post('/api/v1/system/backups', format='json').status_code == 403
    fk = tmp_path / 'fake.py'
    fk.write_text(f"import sys\nopen({str(d / 'tay-20261020-101010.sql.gz')!r}, 'w').write('x' * 300)\nprint(sys.argv[1] + '-20261020-101010.sql.gz')\n")  # !r: đường dẫn Windows có dấu \\
    settings.BACKUP_CMD = f'{sys.executable} {fk}'
    r = chu.post('/api/v1/system/backups', format='json').json()
    assert r['made'] == 'tay-20261020-101010.sql.gz' and r['list'][0]['kind'] == 'tay'
    dl = '/api/v1/system/backups/download'
    assert nha.post(dl, {'f': 'dem-20261019-020001.sql.gz', 'pin': '204816'}, format='json').status_code == 403
    for bad in ('../secret.sql.gz', str(tmp_path / 'secret.sql.gz'), 'ghi-chu.txt', 'dem-20991231-000000.sql.gz'):
        assert chu.post(dl, {'f': bad, 'pin': '204816'}, format='json').status_code == 404
    r = chu.post(dl, {'f': 'dem-20261019-020001.sql.gz', 'pin': '111111'}, format='json')
    assert r.status_code == 400 and r.json()['code'] == 'bad_pin' and User.objects.get(name='Chủ').fails == 1
    r = chu.post(dl, {'f': 'dem-20261019-020001.sql.gz', 'pin': '204816'}, format='json')
    assert r.status_code == 200 and b''.join(r.streaming_content) == b'x' * 300 and 'attachment' in r['Content-Disposition']
    assert AuditLog.objects.filter(action='backup_download', obj='dem-20261019-020001.sql.gz').exists()
    assert AuditLog.objects.filter(action='backup_now').exists()


def test_cloud_status(db, settings, tmp_path):
    """GD-1: chưa cài Drive = không cảnh báo; đã cài mà quá 48 giờ không đẩy được = cảnh báo; lỗi hiện ra."""
    chu = user('Chủ', 'chu')
    settings.BACKUP_STATUS = str(tmp_path / 'status')
    assert chu.get('/api/v1/system/backup').json()['cloud'] == {'on': False, 'ok': True}
    now = int(time.time())
    (tmp_path / 'cloud').write_text(f'on=1\nlast={now - 3600 * 30}\nfile=dem-20261114-020000.sql.gz\nn=12\nerr=\n')
    c = chu.get('/api/v1/system/backup').json()['cloud']
    assert c['on'] and c['ok'] and c['n'] == 12 and c['ageH'] == 30.0
    (tmp_path / 'cloud').write_text(f'on=1\nlast={now - 3600 * 50}\nfile=x\nn=12\nerr=token expired\n')
    c = backup.cloud(now)
    assert c['ok'] is False and c['err'] == 'token expired'
    (tmp_path / 'cloud').write_text('on=1\nlast=\nfile=\nn=\nerr=\n')
    assert backup.cloud(now)['ok'] is False  # đã cài, chưa đẩy được lần nào


FAKE_RCLONE = r'''#!/bin/sh
# rclone giả cho test: "spos:" = thư mục $FAKE_DRIVE
p() { echo "$1" | sed "s#^spos:#$FAKE_DRIVE/#"; }
case "$1" in
obscure) echo "$2" ;;
lsf) ls -1 "$(p "$2")" 2>/dev/null | grep '^dem-' ;;
lsl) ls -l "$(p "$2")" ;;
deletefile) rm "$(p "$2")" ;;
copy) d=$(p "$3"); mkdir -p "$d"; if [ "${3#spos:}" = db ]; then cp "$2"/dem-*.sql.gz "$d"/ 2>/dev/null; true; else cp -r "$2"/. "$d"/; fi ;;
esac
'''


@pytest.mark.skipif(os.name == 'nt', reason='cloud-loop.sh chỉ chạy trong Docker (Linux); Windows: WIN-1 đợt 2')
def test_cloud_loop_push_and_keep(tmp_path):
    """GD-1: cloud-loop.sh với rclone giả: chưa cài thì on=0; đã cài → đẩy mọi bản đêm + ảnh, giữ 30 bản mới + bản đầu mỗi tháng (12 tháng)."""
    loop = os.path.join(os.path.dirname(__file__), '..', '..', 'deploy', 'cloud-loop.sh')
    bin_, bk, drive, conf = tmp_path / 'bin', tmp_path / 'bk', tmp_path / 'drive', tmp_path / 'rclone.conf'
    bin_.mkdir(); bk.mkdir(); (bk / 'media' / 'sc').mkdir(parents=True)  # noqa: E702
    (bin_ / 'rclone').write_text(FAKE_RCLONE); (bin_ / 'rclone').chmod(0o755)  # noqa: E702
    (bk / 'media' / 'sc' / 'a.webp').write_bytes(b'x')
    (drive / 'db').mkdir(parents=True)
    for y, m in [(2025, mm) for mm in range(1, 13)] + [(2026, mm) for mm in range(1, 11)]:  # trên Drive: 2 bản mỗi tháng, 22 tháng
        for d in (3, 17):
            (drive / 'db' / f'dem-{y}{m:02d}{d:02d}-020000.sql.gz').write_bytes(b'z')
    for d in range(1, 15):  # máy: 14 bản đêm tháng 11/2026 + một bản trước nhập lớn (không đẩy)
        (bk / f'dem-202611{d:02d}-020000.sql.gz').write_bytes(b'y')
    (bk / 'truoc-NX-0004-20261101-120000.sql.gz').write_bytes(b'y')
    env = {**os.environ, 'PATH': f'{bin_}:{os.environ["PATH"]}', 'FAKE_DRIVE': str(drive), 'BACKUP_DIR': str(bk),
           'CLOUD_STATUS': str(tmp_path / 'cloud'), 'RCLONE_CONFIG': str(conf), 'CLOUD_ONCE': '1', 'TZ': 'UTC'}
    env.pop('BACKUP_CRYPT_PASS', None)
    proc = subprocess.Popen(['sh', loop], env={**env, 'CLOUD_IDLE': '0.1'})
    time.sleep(0.5); proc.kill()  # noqa: E702
    assert (tmp_path / 'cloud').read_text().startswith('on=0')  # chưa cài: chờ, không báo lỗi
    conf.write_text('[gdrive]\ntype = drive\n')
    r = subprocess.run(['sh', loop], env={**env, 'BACKUP_CRYPT_PASS': 'p'}, timeout=20, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    kv = dict(x.split('=', 1) for x in (tmp_path / 'cloud').read_text().splitlines())
    names = sorted(os.listdir(drive / 'db'))
    assert kv['on'] == '1' and kv['err'] == '' and kv['file'] == 'dem-20261114-020000.sql.gz' and int(kv['n']) == len(names)
    assert not any(n.startswith('truoc-') for n in names) and (drive / 'media' / 'sc' / 'a.webp').exists()
    last30 = sorted([f'dem-202611{d:02d}-020000.sql.gz' for d in range(1, 15)]
                    + [f'dem-2026{m:02d}{d:02d}-020000.sql.gz' for m in range(1, 11) for d in (3, 17)])[-30:]
    months = [f'dem-{y}{m:02d}03-020000.sql.gz' for y, m in [(2025, 12)] + [(2026, mm) for mm in range(1, 11)]] + ['dem-20261101-020000.sql.gz']
    assert names == sorted(set(last30) | set(months))  # 30 bản mới nhất + bản đầu của 12 tháng gần nhất
