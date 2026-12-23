@echo off
cd /d "%~dp0backend"
node scripts\seed-users.js
pause
