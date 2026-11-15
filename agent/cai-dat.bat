@echo off
rem Super POS Print Agent: cai thu vien (chay mot lan tren may chinh)
cd /d "%~dp0"
py -3 -m pip install -r requirements.txt || goto :err
py -3 -m playwright install chromium || goto :err
echo Da cai xong. Dat SPOS_SERVER va SPOS_AGENT_KEY roi chay chay-agent.bat
pause
exit /b 0
:err
echo Cai loi - xem thong bao phia tren.
pause
