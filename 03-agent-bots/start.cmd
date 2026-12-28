@echo off
rem Double-click to build (first time) and open Agent Bots.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if errorlevel 1 pause
