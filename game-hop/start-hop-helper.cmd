@echo off
rem Starts the helper that lets the LBA2 editor hop into the real game (see hop_server.py).
cd /d "%~dp0"
python hop_server.py %*
pause
