#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "=========================================="
echo "  远程驾驶平台 - 机器人端启动脚本"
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
else
    echo "  工作空间已编译，跳过..."
fi
source install/setup.bash
echo "✓ 工作空间已就绪"

echo ""
echo "[3/4] 检查 rosbridge_server..."
if ros2 pkg list | grep -q "rosbridge_server"; then
    echo "✓ rosbridge_server 已安装"
else
    echo "✗ 未找到 rosbridge_server，正在安装..."
    sudo apt update
    sudo apt install -y ros-humble-rosbridge-suite
fi

echo ""
echo "[4/4] 启动远程驾驶系统..."
echo ""
echo "  摄像头话题: /camera/image_raw, /camera/image_compressed"
echo "  IMU 话题: /imu/data"
echo "  激光雷达话题: /scan"
echo "  控制话题: /cmd_vel"
echo "  WebSocket 端口: 9090"
echo ""
echo "  按 Ctrl+C 停止所有节点"
echo ""

cd "$PROJECT_DIR"
ros2 launch launch/remote_driving.launch.py
