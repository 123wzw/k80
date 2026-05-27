@echo off
chcp 65001 >nul
title 远程驾驶平台 - Web 前端

echo ==========================================
echo   远程驾驶平台 - Web 前端启动脚本
echo ==========================================
echo.

cd /d "%~dp0.."
cd web

set PORT=8080

echo 启动 Web 服务器，端口: %PORT%
echo.
echo 请在浏览器中访问: http://localhost:%PORT%
echo.
echo 按 Ctrl+C 停止服务器
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server %PORT%
) else (
    echo 错误: 未找到 Python，请先安装 Python 3
    pause
    exit /b 1
)
