#!/bin/bash

echo "=========================================="
echo "  远程驾驶平台 - 系统测试脚本"
echo "=========================================="
echo ""

echo "[1/5] 检查 ROS2 环境..."
if [ -f /opt/ros/humble/setup.bash ]; then
    source /opt/ros/humble/setup.bash
    echo "✓ ROS2 Humble: $(ros2 --version)"
else
    echo "✗ 未找到 ROS2 Humble"
    exit 1
fi

echo ""
echo "[2/5] 检查 Python 依赖..."
python3 -c "import rclpy; print('✓ rclpy 可用')" 2>/dev/null || echo "✗ rclpy 不可用"
python3 -c "import cv2; print('✓ OpenCV 可用')" 2>/dev/null || echo "✗ OpenCV 不可用"
python3 -c "import cv_bridge; print('✓ cv_bridge 可用')" 2>/dev/null || echo "✗ cv_bridge 不可用"

echo ""
echo "[3/5] 检查 rosbridge..."
ros2 pkg list | grep -q "rosbridge_server" && echo "✓ rosbridge_server 已安装" || echo "✗ rosbridge_server 未安装"

echo ""
echo "[4/5] 检查目录结构..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

check_dir() {
    if [ -d "$1" ]; then
        echo "✓ $(basename "$1") 存在"
    else
        echo "✗ $(basename "$1") 不存在"
    fi
}

check_dir "$PROJECT_DIR/ros2_ws/src/sensor_publishers"
check_dir "$PROJECT_DIR/ros2_ws/src/robot_bridge"
check_dir "$PROJECT_DIR/web"
check_dir "$PROJECT_DIR/launch"
check_dir "$PROJECT_DIR/config"

echo ""
echo "[5/5] 检查 Python 文件..."
check_file() {
    if [ -f "$1" ]; then
        echo "✓ $(basename "$1") 存在"
    else
        echo "✗ $(basename "$1") 不存在"
    fi
}

check_file "$PROJECT_DIR/ros2_ws/src/sensor_publishers/sensor_publishers/camera_publisher.py"
check_file "$PROJECT_DIR/ros2_ws/src/sensor_publishers/sensor_publishers/imu_publisher.py"
check_file "$PROJECT_DIR/ros2_ws/src/sensor_publishers/sensor_publishers/lidar_publisher.py"
check_file "$PROJECT_DIR/ros2_ws/src/robot_bridge/robot_bridge/cmd_vel_bridge.py"
check_file "$PROJECT_DIR/web/index.html"
check_file "$PROJECT_DIR/web/js/main.js"

echo ""
echo "=========================================="
echo "  测试完成！"
echo "=========================================="
echo ""
echo "下一步操作:"
echo "1. cd ros2_ws && colcon build --symlink-install"
echo "2. source install/setup.bash"
echo "3. 运行启动脚本: bash scripts/start_robot.sh"
echo "4. 在另一个终端运行: bash scripts/start_web.sh"
echo "5. 浏览器访问 http://localhost:8080"
