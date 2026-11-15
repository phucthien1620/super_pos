"""Cố định dòng/cột trang Excel. openpyxl để ô đang chọn A1 (nằm trong vùng cố định) ở vùng cuộn → Excel chọn / nhấp lệch ô.
Đặt ô chọn = ô đầu vùng cuộn."""


def freeze(ws, cell):
    ws.freeze_panes = cell
    s = ws.sheet_view.selection[-1]
    s.activeCell = s.sqref = cell
