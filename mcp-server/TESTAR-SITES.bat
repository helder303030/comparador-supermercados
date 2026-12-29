@echo off
cd /d "%~dp0"
title Teste dos sites dos supermercados
where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar o Node.js.
  echo Vai abrir a pagina: instala a versao LTS e corre este ficheiro outra vez.
  start https://nodejs.org/
  pause
  exit /b 1
)
echo A preparar, pode demorar um minuto...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo Nao foi possivel instalar. Verifica a internet e tenta de novo.
  pause
  exit /b 1
)
echo.
echo Vai abrir uma janela do browser. Nao precisas de mexer em nada.
echo.
node teste-sites.js
if exist resultado-teste.txt explorer /select,resultado-teste.txt
pause
