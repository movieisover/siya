@echo off
REM Siya live dashboard relay (plan A) - must run on a Korean IP (KIS blocks cloud IPs).
REM Register in Windows Task Scheduler: weekdays 08:35. Runs 08:40-15:40 KST, then exits by itself.
REM Calls siya python directly (avoids conda-activate flakiness in batch), same as run_fx.bat.

set PYTHONIOENCODING=utf-8
cd /d C:\projects\stock-analyzer
if not exist logs mkdir logs
C:\Users\easte\.conda\envs\siya\python.exe src\live\live_relay.py >> logs\live_relay.log 2>&1
