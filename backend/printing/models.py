"""In thật (bước 8 · L1–L7): máy quầy gửi lệnh in (HTML đúng mẫu đã duyệt), Print Agent trên máy chính lấy lệnh và in ra máy in Windows."""
from django.conf import settings
from django.db import models


class Job(models.Model):
    """dev: k80 (bill, ZY307) | a4 (chứng từ A5 / A4) | tem (máy in tem). st: cho → in (Agent đã lấy) → xong | loi.
    ref = chứng từ: n = lần in thứ mấy của chứng từ đó (BẢN IN LẠI lần n, C5)."""
    DEV = [('k80', 'Bill K80'), ('a4', 'Chứng từ A5 / A4'), ('tem', 'Tem')]
    dev = models.CharField(max_length=4, choices=DEV)
    title = models.CharField(max_length=120)
    ref = models.CharField(max_length=40, blank=True, db_index=True)
    n = models.PositiveIntegerField(default=1)
    html = models.TextField()
    copies = models.PositiveSmallIntegerField(default=1)
    st = models.CharField(max_length=4, default='cho', db_index=True)
    err = models.CharField(max_length=200, blank=True)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    at = models.DateTimeField(auto_now_add=True)
    done = models.DateTimeField(null=True, blank=True)


class Agent(models.Model):
    """Print Agent (một máy chính): khoá lưu dạng băm SHA-256 (khoá chỉ hiện một lần lúc tạo), lần cuối hỏi lệnh, danh sách máy in Windows."""
    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    key = models.CharField(max_length=64)
    seen = models.DateTimeField(null=True, blank=True)
    printers = models.JSONField(default=list)
    host = models.CharField(max_length=60, blank=True)  # tên máy chính (Mẫu in › Máy in)
