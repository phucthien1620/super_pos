"""Tạo người dùng, hoặc đặt lại PIN + mở khoá (Chủ làm): python manage.py adduser "Tên" --role chu   (PIN nhập ẩn, không qua tham số dòng lệnh).
PIN do người khác đặt lại thì người dùng phải đổi ở lần đăng nhập kế (must_change)."""
import getpass
import sys

from django.core.management.base import BaseCommand, CommandError

from core.models import ROLES, User
from core.pin import weak


class Command(BaseCommand):
    help = 'Tạo người dùng (tên + vai trò + PIN 6 số) hoặc đặt lại PIN nếu tên đã có'

    def add_arguments(self, p):
        p.add_argument('name')
        p.add_argument('--role', choices=[r for r, _ in ROLES])
        p.add_argument('--pin-stdin', action='store_true', help='đọc PIN từ stdin (script cài đặt)')

    def handle(self, name, role, pin_stdin, **_):
        u = User.objects.filter(name=name).first()
        if not u and not role:
            raise CommandError('Người dùng mới cần --role')
        pin = sys.stdin.readline().strip() if pin_stdin else getpass.getpass('PIN 6 số: ')
        if not pin_stdin and getpass.getpass('Nhập lại PIN: ') != pin:
            raise CommandError('Hai lần nhập PIN không khớp')
        if why := weak(pin):
            raise CommandError(why)
        reset = bool(u)
        u = u or User(name=name)
        if role:
            u.role = role
        u.set_pin(pin)
        u.fails, u.locked_until, u.must_change = 0, None, reset or u.role != 'chu'
        u.save()
        self.stdout.write(f'Đã lưu {u.name} ({u.get_role_display()})')
