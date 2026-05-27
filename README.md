# 远程驾驶平台 (Remote Driving Platform)

基于 ROS2 Humble 和 WebRTC 的远程驾驶系统，支持实时视频传输和机器人运动控制。

## 系统架构

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│   机器人端      │         │  rosbridge_server│         │   Web 前端      │
│                 │         │                 │         │                 │
│  - 摄像头采集   │◄───────►│  - WebSocket    │◄───────►│  - 视频显示     │
│  - IMU 数据     │  ROS2   │  - WebRTC 桥接  │  网络   │  - 虚拟摇杆     │
│  - 激光雷达     │  话题   │                 │         │  - 控制指令     │
│  - 运动控制     │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

## 功能特性

- 🎥 **实时视频传输**：通过 WebRTC 实现低延迟视频流
- 🕹️ **虚拟摇杆控制**：触摸/鼠标控制机器人运动
- 📡 **多传感器数据**：支持摄像头、IMU、激光雷达数据
- 🔄 **双向通信**：WebSocket 实现控制指令与传感器数据双向传输
- 📱 **响应式设计**：支持桌面和移动设备

## 目录结构

```
k80/
├── ros2_ws/                    # ROS2 工作空间
│   └── src/
│       ├── sensor_publishers/  # 传感器数据发布包
│       │   ├── camera.py       # 摄像头发布节点
│       │   ├── imu.py          # IMU 数据发布节点
│       │   └── lidar.py        # 激光雷达发布节点
│       └── robot_bridge/       # 机器人控制桥接包
│           └── cmd_vel_bridge.py # 控制指令接收节点
├── web/                        # Web 前端
│   ├── index.html              # 主页面
│   ├── css/
│   │   └── style.css           # 样式文件
│   └── js/
│       ├── main.js             # 主逻辑
│       ├── joystick.js         # 虚拟摇杆
│       ├── rosbridge.js        # ROS2 WebSocket 连接
│       └── webrtc.js           # WebRTC 视频流
├── launch/                     # ROS2 启动文件
│   └── remote_driving.launch.py
├── config/                     # 配置文件
│   └── params.yaml
└── scripts/                    # 辅助脚本
    ├── start_robot.sh          # 启动机器人端
    └── start_web.sh            # 启动 Web 服务
```

## 快速开始

### 1. 环境准备

```bash
# 安装 ROS2 Humble (Ubuntu 22.04)
sudo apt install ros-humble-desktop-full

# 安装 rosbridge
sudo apt install ros-humble-rosbridge-suite

# 安装 WebRTC 相关依赖
sudo apt install ros-humble-webrtc-ros
```

### 2. 编译 ROS2 包

```bash
cd ros2_ws
colcon build --symlink-install
source install/setup.bash
```

### 3. 启动机器人端

```bash
# 方式一：使用启动文件（推荐）
ros2 launch launch/remote_driving.launch.py

# 方式二：分别启动
ros2 run sensor_publishers camera_publisher
ros2 run sensor_publishers imu_publisher
ros2 run sensor_publishers lidar_publisher
ros2 launch rosbridge_server rosbridge_websocket_launch.xml
```

### 4. 启动 Web 前端

```bash
cd web
python3 -m http.server 8080
```

然后在浏览器中访问 `http://localhost:8080`

## ROS2 话题列表

| 话题名称 | 消息类型 | 方向 | 说明 |
|---------|---------|------|------|
| `/camera/image_raw` | `sensor_msgs/Image` | 机器人→前端 | 原始摄像头图像 |
| `/camera/image_compressed` | `sensor_msgs/CompressedImage` | 机器人→前端 | 压缩后的图像 |
| `/imu/data` | `sensor_msgs/Imu` | 机器人→前端 | IMU 数据 |
| `/scan` | `sensor_msgs/LaserScan` | 机器人→前端 | 激光雷达数据 |
| `/cmd_vel` | `geometry_msgs/Twist` | 前端→机器人 | 运动控制指令 |

## WebRTC 配置

如需使用 WebRTC 进行视频传输（推荐用于低延迟场景），需要配置：

1. 安装 `webrtc_ros` 包
2. 配置 STUN/TURN 服务器（如使用公网）
3. 在前端配置相应的信令服务器

## 虚拟摇杆控制

- **向上拖动**：前进
- **向下拖动**：后退
- **向左拖动**：左转
- **向右拖动**：右转
- **松开摇杆**：停止

## 故障排除

### 连接失败
- 检查 `rosbridge_server` 是否正常运行
- 确认 WebSocket 端口（默认 9090）未被防火墙阻挡
- 检查前端配置的 IP 地址是否正确

### 视频延迟高
- 尝试降低摄像头分辨率和帧率
- 使用 WebRTC 替代 WebSocket 传输视频
- 确保网络带宽充足

## 开发计划

- [ ] 添加多摄像头支持
- [ ] 实现地图显示和导航
- [ ] 添加语音对讲功能
- [ ] 支持录制和回放
- [ ] 实现多机器人协同控制
