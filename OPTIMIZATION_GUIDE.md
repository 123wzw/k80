# 低延迟视频传输优化方案

## 问题分析

网络不佳时出现的高延迟（>5秒）和花屏问题，根本原因是：

1. **TCP 队头阻塞**：WebSocket 使用 TCP 协议，丢包时会重传，造成累积延迟
2. **JPEG 压缩效率低**：单帧 JPEG 压缩比 H.264 高 3-5 倍码率
3. **无缓冲控制**：帧到达时间不稳定造成播放卡顿
4. **无错误恢复**：帧损坏后直接显示花屏

## 解决方案对比

| 方案 | 延迟 | 抗丢包 | 复杂度 | 推荐场景 |
|------|------|--------|--------|----------|
| WebSocket + JPEG | 高 (>500ms) | 差 | 低 | 局域网 |
| **优化 WebSocket** | 中 (200-500ms) | 一般 | 中 | 通用 |
| **WebRTC (H.264)** | **低 (<100ms)** | **好** | 高 | **弱网推荐** |

---

## 方案一：WebSocket 优化（快速见效）

### 1.1 启用自适应摄像头节点

使用优化后的摄像头发布节点：

```bash
# 停止原摄像头节点，启动优化版
ros2 run sensor_publishers camera_publisher_optimized

# 或使用低带宽模式（推荐弱网）
ros2 run sensor_publishers camera_publisher_optimized --ros-args \
    -p low_bandwidth_mode:=true \
    -p target_bitrate_kbps:=500
```

**优化特性**：
- ✅ 动态 JPEG 质量 (30-90) 根据带宽自适应
- ✅ 自适应帧率 (10-30 FPS)
- ✅ 帧跳过机制
- ✅ 带宽反馈闭环控制
- ✅ 低带宽模式（320x240 + 15FPS + 低质量）

### 1.2 使用优化版前端

访问 `index_optimized.html` 启用网络优化功能：

```bash
cd web
python3 -m http.server 8080
# 浏览器访问: http://localhost:8080/index_optimized.html
```

**前端优化**：
- ✅ 自适应缓冲（动态调整缓冲大小）
- ✅ 错误隐藏（帧损坏时显示上一帧）
- ✅ 网络质量实时监控
- ✅ 带宽估算与反馈

---

## 方案二：WebRTC 低延迟传输（推荐弱网）

### 2.1 安装依赖

```bash
# Python 依赖
pip install fastapi uvicorn websockets aiortc opencv-python av

# 系统依赖（Ubuntu）
sudo apt install python3-av libavdevice-dev libavfilter-dev
```

### 2.2 启动信令服务器

```bash
cd webrtc_server
python signaling_server.py
# 默认端口: 8765
```

### 2.3 启动 WebRTC 视频桥接

```bash
# 先启动优化版摄像头
ros2 run sensor_publishers camera_publisher_optimized --ros-args -p use_compressed:=true

# 启动 WebRTC 桥接
ros2 run robot_bridge webrtc_bridge --ros-args \
    -p signaling_server:=ws://localhost:8765 \
    -p robot_id:=robot_001
```

### 2.4 前端连接

1. 访问 `index_optimized.html`
2. 传输模式选择 **WebRTC (H.264)**
3. 配置信令服务器地址
4. 点击连接

**WebRTC 优势**：
- ✅ **UDP 传输**：丢包不阻塞后续帧
- ✅ **H.264 编码**：码率降低 70%+
- ✅ **NACK/PLI**：丢包重传和关键帧请求
- ✅ **Jitter Buffer**：抗网络抖动
- ✅ **带宽估计**：动态调整编码码率

---

## 参数调优指南

### 带宽有限 (<1Mbps)

```bash
ros2 run sensor_publishers camera_publisher_optimized --ros-args \
    -p width:=320 \
    -p height:=240 \
    -p base_fps:=15 \
    -p base_quality:=50 \
    -p target_bitrate_kbps:=500
```

### 中等带宽 (1-3Mbps)

```bash
ros2 run sensor_publishers camera_publisher_optimized --ros-args \
    -p width:=640 \
    -p height:=480 \
    -p base_fps:=20 \
    -p base_quality:=70 \
    -p target_bitrate_kbps:=1500
```

### 高带宽 (>5Mbps)

```bash
ros2 run sensor_publishers camera_publisher_optimized --ros-args \
    -p width:=1280 \
    -p height:=720 \
    -p base_fps:=30 \
    -p base_quality:=85 \
    -p target_bitrate_kbps:=4000
```

---

## 网络质量诊断

优化版前端提供实时网络监控：

| 指标 | 优秀 | 良好 | 一般 | 较差 | 很差 |
|------|------|------|------|------|------|
| RTT | <100ms | 100-200ms | 200-400ms | 400-800ms | >800ms |
| 丢包率 | <1% | 1-3% | 3-5% | 5-10% | >10% |
| 抖动 | <20ms | 20-50ms | 50-100ms | 100-200ms | >200ms |

## 预期效果

| 优化前 | 优化后 (WebSocket) | 优化后 (WebRTC) |
|--------|-------------------|-----------------|
| 延迟 >5000ms | 延迟 200-500ms | **延迟 50-150ms** |
| 花屏严重 | 偶见模糊 **无花屏** | **几乎无花屏** |
| 画面卡顿 | 偶有丢帧 | 平滑播放 |
| 码率 >4Mbps | 码率 0.5-2Mbps | **码率 0.3-1.5Mbps** |

## 快速测试

```bash
# 一键启动所有服务（Linux）
bash scripts/start_optimized.sh

# 或分步启动
# 1. 启动信令服务器
python webrtc_server/signaling_server.py

# 2. 启动摄像头（新终端）
ros2 run sensor_publishers camera_publisher_optimized

# 3. 启动 WebRTC 桥接（新终端）
ros2 run robot_bridge webrtc_bridge

# 4. 启动 Web 服务（新终端）
cd web && python3 -m http.server 8080
```
