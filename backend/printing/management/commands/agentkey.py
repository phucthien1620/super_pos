"""Tạo khoá cho Print Agent trên máy chính (L2, Chủ chạy một lần trên máy chủ): python manage.py agentkey
Khoá chỉ in ra một lần; khoá cũ hết hiệu lực. Dán khoá vào biến môi trường SPOS_AGENT_KEY trên máy chính (không ghi vào file trong mã nguồn)."""
from django.core.management.base import BaseCommand

from printing.services import new_key


class Command(BaseCommand):
    help = 'Tạo khoá Print Agent mới (khoá cũ hết hiệu lực)'

    def handle(self, **_):
        self.stdout.write(new_key())
