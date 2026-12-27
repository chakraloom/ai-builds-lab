@echo off
title Regicide
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node server.cjs
pause
exit /b
:nonode
echo.
echo  Node.js is not installed, so friends cannot join yet.
echo  Opening the game for this computer only: computer opponent, two players and duels all work.
echo  To switch on invites, install Node.js from nodejs.org and open this file again.
echo.
start "" "%~dp0index.html"
pause
