import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def _clear_cache():
    """Giới hạn PIN (20/phút) đếm trong bộ nhớ đệm: xoá trước mỗi test để test không ảnh hưởng nhau."""
    cache.clear()
