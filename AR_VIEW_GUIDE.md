# AR 视图使用指南

## 功能概述

AR 叠加层在视频画面上实时显示机器人传感器数据，提供增强现实辅助驾驶体验。

### 主要功能

- 🎯 **激光雷达点云叠加**：在视频画面上实时绘制点云数据
- 🚧 **障碍物检测与标记**：自动识别障碍物并标注距离
- 📏 **距离参考环**：显示 1m/2m/3m/5m 距离参考线
- ⚠️ **安全区域警告**：显示安全区域和警告区域
- 🎮 **IMU 姿态指示器**：实时显示机器人姿态
- 🏎️ **速度与转向指示**：显示当前速度和转向方向

---

## 快速开始

### 1. 启动 ROS2 节点

```bash
# 启动优化版摄像头（必须）
ros2 run sensor_publishers camera_publisher_optimized

# 启动激光雷达（必须，用于 AR 点云）
ros2 run sensor_publishers lidar_publisher

# 启动 IMU（可选，用于姿态显示）
ros2 run sensor_publishers imu_publisher

# 启动控制桥接（必须）
ros2 run robot_bridge cmd_vel_bridge

# 启动 rosbridge（必须）
ros2 launch rosbridge_server rosbridge_websocket_launch.xml
```

或使用一键启动：

```bash
cd ros2_ws
source install/setup.bash
ros2 launch launch/remote_driving_optimized.launch.py
```

### 2. 启动 Web 前端

```bash
cd web
python3 -m http.server 8080
```

### 3. 访问 AR 视图

在浏览器中打开：

```
http://localhost:8080/index_ar.html
```

### 4. 连接并使用

1. 确认 ROS 地址（默认 `ws://localhost:9090`）
2. 点击「连接」按钮
3. 视频画面上会自动叠加 AR 元素
4. 使用虚拟摇杆控制机器人

---

## 控制面板说明

### AR 叠加层开关

| 开关 | 功能 | 说明 |
|------|------|------|
| 启用 AR | 总开关 | 控制所有 AR 元素的显示/隐藏 |
| 点云显示 | 激光点云 | 在视频上绘制激光雷达点云 |
| 障碍物标记 | 障碍物框 | 自动检测障碍物并标注距离 |
| 距离环 | 距离参考 | 显示 1m/2m/3m/5m 距离参考线 |
| 安全区域 | 警告区域 | 显示红色安全区和橙色警告区 |
| IMU 姿态 | 姿态指示 | 右上角显示机器人水平仪 |
| 速度显示 | 速度表 | 左下角显示当前速度 |
| 转向指示 | 转向箭头 | 底部显示转向方向和幅度 |

### 滑块控制

| 滑块 | 范围 | 说明 |
|------|------|------|
| AR 透明度 | 20% - 100% | 调整 AR 叠加层的透明度 |
| 安全距离 | 0.3m - 3.0m | 设置安全区域的距离阈值 |
| 警告距离 | 0.5m - 5.0m | 设置警告区域的距离阈值 |

---

## 颜色说明

### 点云颜色

| 颜色 | 距离 | 含义 |
|------|------|------|
| 🔴 红色 | < 安全距离 | 危险，需要立即避让 |
| 🟠 橙色 | 安全距离 ~ 警告距离 | 警告，需要注意 |
| 🟢 绿色 | > 警告距离 | 安全，正常行驶 |

### 障碍物框

| 颜色 | 距离 | 含义 |
|------|------|------|
| 🔴 红色框 | < 安全距离 | 危险障碍物 |
| 🟠 橙色框 | 安全距离 ~ 警告距离 | 警告障碍物 |
| 🟢 绿色框 | > 警告距离 | 远距离障碍物 |

---

## 障碍物警告

当检测到障碍物进入警告区域时，视频画面顶部会显示警告横幅：

```
┌─────────────────────────────┐
│  ⚠️  障碍物警告              │
│  距离: 0.85 m                │
└─────────────────────────────┘
```

警告会自动消失当障碍物离开警告区域。

---

## 坐标系说明

### 激光雷达坐标系

```
        z (前)
        |
        |
        |
   y (上)------ x (左)
```

### 图像坐标系

```
    (0,0) ───────────────► x
      │
      │
      │
      ▼
      y
```

### 坐标转换流程

```
激光雷达 (极坐标) 
    ↓ lidarPolarToCartesian()
世界坐标系 (3D)
    ↓ lidarToCamera()
相机坐标系 (3D)
    ↓ worldToImage()
图像坐标系 (2D)
```

---

## 参数调优

### 摄像头参数

如果点云与实际物体位置不匹配，需要校准摄像头参数：

```javascript
// 在 ar_overlay.js 构造函数中
this.transformer = new CoordinateTransformer({
    cameraFov: 60,        // 摄像头水平视场角 (度)
    imageWidth: 640,       // 图像宽度
    imageHeight: 480,      // 图像高度
    lidarHeight: 0.5,      // 激光雷达高度 (m)
    cameraHeight: 1.2,     // 摄像头高度 (m)
    lidarToCameraOffset: { // 雷达到摄像头的偏移
        x: 0,              // 左右偏移 (m)
        y: 0.3,            // 上下偏移 (m)
        z: 0               // 前后偏移 (m)
    }
});
```

### 性能调优

如果点云显示卡顿，可以调整滤波参数：

```javascript
// 在 ar_overlay.js 构造函数中
this.pointFilter = new PointCloudFilter({
    minRange: 0.3,      // 最小显示距离 (m)
    maxRange: 8.0,      // 最大显示距离 (m)
    voxelSize: 0.1,     // 体素大小 (m)，越大数据点越少
    maxPoints: 1500     // 最大点云数量
});
```

### 障碍物检测

调整障碍物聚类灵敏度：

```javascript
// 在 ar_overlay.js 的 processLidarData() 中
this.obstacleClusters = this.pointFilter.clusterPoints(
    downsampledPoints,
    0.5  // 聚类距离阈值 (m)，越小越灵敏
);
```

---

## 故障排除

### 点云不显示

1. 检查激光雷达节点是否运行：`ros2 topic echo /scan`
2. 检查 rosbridge 是否连接
3. 确认「点云显示」开关已打开

### 点云位置偏移

1. 检查摄像头 FOV 设置是否正确
2. 校准激光雷达到摄像头的偏移
3. 确认激光雷达和摄像头的物理位置

### 性能问题

1. 降低 `maxPoints` 参数
2. 增大 `voxelSize` 参数
3. 关闭不需要的 AR 元素
4. 使用低带宽模式

### 障碍物检测不准

1. 调整聚类距离阈值 `distanceThreshold`
2. 增加 `maxPoints` 以保留更多点
3. 检查激光雷达数据质量

---

## 开发计划

- [ ] 添加多激光雷达支持
- [ ] 实现障碍物跟踪
- [ ] 添加路径规划可视化
- [ ] 支持自定义 AR 元素
- [ ] 实现 SLAM 地图叠加
- [ ] 添加物体识别（YOLO）
