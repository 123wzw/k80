#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WEB_DIR="$PROJECT_DIR/web"

echo "=========================================="
echo "  远程驾驶平台 - Web 前端启动脚本"
echo "=========================================="
echo ""

echo "Web 目录: $WEB_DIR"
echo ""

DEFAULT_PORT=8080
PORT=${1:-$DEFAULT_PORT}

echo "启动 Web 服务器，端口: $PORT"
echo ""
echo "请在浏览器中访问: http://localhost:$PORT"
echo ""
echo "按 Ctrl+C 停止服务器"
echo ""

cd "$WEB_DIR"

if command -v python3 &> /dev/null; then
    python3 -m http.server $PORT
elif command -v python &> /dev/null; then
    python -m http.server $PORT
elif command -v npx &> /dev/null; then
    npx http-server -p $PORT
else
    echo "错误: 未找到 python 或 node.js，请先安装"
    exit 1
fi
