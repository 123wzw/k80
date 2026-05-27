#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "=========================================="
echo "  远程驾驶平台 - AR 视图启动脚本"
echo "=========================================="
echo ""

echo "[1/4] 检查 ROS2 环境..."
if [ -f /opt/ros/humble/setup.bash ]; then
    source /opt/ros/humble/setup.bash
    echo "✓ ROS2 Humble 已加载"
else
    echo "✗ 未找到 ROS2 Humble，请先安装"
    exit 1
fi

echo ""
echo "[2/4] 编译 ROS2 工作空间..."
cd "$PROJECT_DIR/ros2_ws"
if [ ! -d "build" ] || [ ! -d "install" ]; then
    colcon build --symlink-install
fi
source install/setup.bash
echo "✓ 工作空间已就绪"

echo ""
echo "[3/4] 检查必需组件..."
ros2 pkg list | grep -q "sensor_publishers" && echo "✓ sensor_publishers 已编译" || echo "⚠ sensor_publishers 未找到"
ros2 pkg list | grep -q "robot_bridge" && echo "✓ robot_bridge 已编译" || echo "⚠ robot_bridge 未找到"
ros2 pkg list | grep -q "rosbridge_server" && echo "✓ rosbridge_server 已安装" || echo "⚠ rosbridge_server 未安装"

echo ""
echo "[4/4] 启动远程驾驶系统 (AR 视图)..."
echo ""
echo "=================================================="
echo "  启动的节点:"
echo "    ✓ 优化版摄像头 (自适应码率)"
echo "    ✓ 激光雷达 (用于 AR 点云)"
echo "    ✓ IMU (用于姿态显示)"
echo "    ✓ 控制桥接 (接收运动指令)"
echo "    ✓ rosbridge_server (WebSocket)"
echo ""
echo "  前端访问:"
echo "    主页面:    http://localhost:8080/index.html"
echo "    优化版:    http://localhost:8080/index_optimized.html"
echo "    ★ AR 视图: http://localhost:8080/index_ar.html"
echo ""
echo "  按 Ctrl+C 停止所有节点"
echo "=================================================="
echo ""

cd "$PROJECT_DIR"
ros2 launch launch/remote_driving_optimized.launch.py
