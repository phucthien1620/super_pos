"""Lát 0: cùng bộ ví dụ (frontend/src/lib/code_cases.json) với frontend/src/lib/codes.test.ts (hai bản quy tắc mã phải giống nhau)."""
import json
from pathlib import Path

import pytest

from catalog.codes import code_clash, code_sugs, norm_val, val_code

# bộ ví dụ để ở frontend (build Docker của web chỉ thấy thư mục frontend); image backend không có frontend → bỏ qua
F = Path(__file__).resolve().parents[2] / 'frontend/src/lib/code_cases.json'
C = json.loads(F.read_text()) if F.exists() else None


@pytest.mark.skipif(C is None, reason='không có frontend/src/lib/code_cases.json (image backend)')
def test_cung_bo_vi_du():
    for i, o in C['normVal']:
        assert norm_val(i) == o, i
    for v, p, o in C['valCode']:
        assert val_code(v, p) == o, v
    for n, b, u, o in C['codeSugs']:
        assert code_sugs(n, b, u) == o, n
    for a, o in C['clash']:
        assert code_clash(a) == o
