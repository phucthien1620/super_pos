@echo off
rem Super POS Print Agent: chay nen, tu chay lai neu dung (dat loi tat file nay vao shell:startup)
cd /d "%~dp0"
:loop
py -3 spos_agent.py >> agent.log 2>&1
timeout /t 5 /nobreak >nul
goto loop
