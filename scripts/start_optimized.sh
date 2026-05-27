#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "=========================================="
echo "  远程驾驶平台 - 优化版启动脚本"
echo "=========================================="
echo ""

echo "[1/5] 检查 ROS2 环境..."
if [ -f /opt/ros/humble/setup.bash ]; then
    source /opt/ros/humble/setup.bash
    echo "✓ ROS2 Humble 已加载"
else
    echo "✗ 未找到 ROS2 Humble，请先安装"
    exit 1
fi

echo ""
echo "[2/5] 编译 ROS2 工作空间..."
cd "$PROJECT_DIR/ros2_ws"
if [ ! -d "build" ] || [ ! -d "install" ]; then
    colcon build --symlink-install
fi
source install/setup.bash
echo "✓ 工作空间已就绪"

echo ""
echo "[3/5] 检查 Python 依赖..."
python3 -c "import fastapi; print('✓ fastapi 可用')" 2>/dev/null || echo "⚠ fastapi 未安装，WebRTC 功能不可用"
python3 -c "import aiortc; print('✓ aiortc 可用')" 2>/dev/null || echo "⚠ aiortc 未安装，WebRTC 功能不可用"
python3 -c "import av; print('✓ av 可用')" 2>/dev/null || echo "⚠ av 未安装，WebRTC 功能不可用"

echo ""
echo "[4/5] 启动服务..."
echo ""

echo "请选择启动模式:"
echo "  1) WebSocket 模式 (快速稳定)"
echo "  2) WebRTC 模式 (低延迟)"
echo "  3) 低带宽模式"
read -p "请输入选项 [1-3]: " mode

echo ""
echo "[5/5] 启动节点..."
echo ""

case $mode in
    1)
        echo "启动 WebSocket 模式..."
        echo "  - 优化版摄像头 (自适应码率)"
        echo "  - IMU 数据"
        echo "  - 激光雷达"
        echo "  - rosbridge_server"
        echo ""
        echo "前端访问: http://localhost:8080/index_optimized.html"
        echo ""
        
        cd "$PROJECT_DIR/ros2_ws"
        ros2 launch launch/remote_driving_optimized.launch.py
        ;;
        
    2)
        echo "启动 WebRTC 模式..."
        echo "  - 启动信令服务器 (端口 8765)"
        echo "  - 优化版摄像头"
        echo "  - WebRTC 视频桥接"
        echo "  - rosbridge_server (控制指令)"
        echo ""
        echo "前端访问: http://localhost:8080/index_optimized.html"
        echo "传输模式选择: WebRTC (H.264)"
        echo ""
        
        gnome-terminal -- bash -c "cd $PROJECT_DIR/webrtc_server && python3 signaling_server.py" &
        sleep 2
        
        cd "$PROJECT_DIR/ros2_ws"
        ros2 launch launch/remote_driving_webrtc.launch.py
        ;;
        
    3)
        echo "启动低带宽模式..."
        echo "  - 低分辨率 (320x240)"
        echo "  - 低帧率 (15 FPS)"
        echo "  - 低质量压缩"
        echo "  - 目标码率: 500 kbps"
        echo ""
        echo "前端访问: http://localhost:8080/index_optimized.html"
        echo ""
        
        cd "$PROJECT_DIR/ros2_ws"
        ros2 run sensor_publishers camera_publisher_optimized --ros-args \
            -p low_bandwidth_mode:=true \
            -p target_bitrate_kbps:=500 \
            -p enable_adaptive:=true
        ;;
        
    *)
        echo "无效选项"
        exit 1
        ;;
esac
