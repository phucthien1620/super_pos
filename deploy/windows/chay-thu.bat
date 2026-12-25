@echo off
rem WIN-1: chay thu Super POS (lan dau hoi IP, ten Chu, PIN). Dong cua so nay = dung phan mem.
chcp 65001 >nul
cd /d "%~dp0"
python\python.exe spos_win.py chay-thu
pause
