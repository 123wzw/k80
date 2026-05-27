class ARViewApp {
    constructor() {
        this.rosBridge = null;
        this.joystick = null;
        this.webRTC = null;
        this.signalingSocket = null;
        this.arOverlay = null;
        
        this.transportMode = 'websocket';
        
        this.lastCmdTime = 0;
        this.cmdInterval = 100;
        
        this.frameCount = 0;
        this.lastFpsUpdate = 0;
        this.currentFps = 0;
        this.frameLatency = 0;
        
        this.animationFrameId = null;
        
        this.networkMonitor = new NetworkMonitor({
            onNetworkQualityChange: (quality) => this.handleNetworkQualityChange(quality)
        });
        
        this.adaptiveBuffer = new AdaptiveBuffer({
            maxBufferSize: 3,
            minBufferSize: 0,
            targetLatency: 50,
            onFrameReady: (data, latency) => this.renderFrame(data, latency),
            onBufferOverflow: (count) => console.warn(`Buffer overflow: dropped ${count} frames`),
            onBufferUnderrun: () => console.debug('Buffer underrun')
        });
        
        this.initElements();
        this.initEventListeners();
        this.initJoystick();
        this.initLidarCanvas();
        this.initAROverlay();
        this.initQualityMonitoring();
        this.startRenderLoop();
    }
    
    initElements() {
        this.btnConnect = document.getElementById('btn-connect');
        this.btnDisconnect = document.getElementById('btn-disconnect');
        this.rosUrlInput = document.getElementById('ros-url');
        
        this.statusDot = document.getElementById('status-dot');
        this.statusText = document.getElementById('status-text');
        
        this.videoPlayer = document.getElementById('video-player');
        this.imageDisplay = document.getElementById('image-display');
        this.canvas = document.getElementById('canvas');
        this.canvasCtx = this.canvas.getContext('2d');
        
        this.arCanvas = document.getElementById('ar-canvas');
        
        this.errorConcealment = new ErrorConcealment(this.canvas);
        
        this.fpsDisplay = document.getElementById('fps-display');
        this.resolutionDisplay = document.getElementById('resolution-display');
        
        this.linearVelocityDisplay = document.getElementById('linear-velocity');
        this.angularVelocityDisplay = document.getElementById('angular-velocity');
        
        this.maxLinearSlider = document.getElementById('max-linear');
        this.maxLinearValue = document.getElementById('max-linear-value');
        this.maxAngularSlider = document.getElementById('max-angular');
        this.maxAngularValue = document.getElementById('max-angular-value');
        
        this.imuOrientation = document.getElementById('imu-orientation');
        this.imuAccel = document.getElementById('imu-accel');
        this.lidarMin = document.getElementById('lidar-min');
        this.lidarMax = document.getElementById('lidar-max');
        
        this.lidarCanvas = document.getElementById('lidar-canvas');
        this.lidarCtx = this.lidarCanvas.getContext('2d');
        
        this.transportModeSelect = document.getElementById('transport-mode');
        this.signalingUrlInput = document.getElementById('signaling-url');
        
        this.networkQualityBar = document.getElementById('network-quality-bar');
        this.networkQualityText = document.getElementById('network-quality-text');
        this.rttDisplay = document.getElementById('rtt-display');
        this.bandwidthDisplay = document.getElementById('bandwidth-display');
        this.packetLossDisplay = document.getElementById('packet-loss-display');
        
        this.obstacleWarning = document.getElementById('obstacle-warning');
        this.warningDistance = document.getElementById('warning-distance');
        
        this.arEnabledCheckbox = document.getElementById('ar-enabled');
        this.arPointcloudCheckbox = document.getElementById('ar-pointcloud');
        this.arObstaclesCheckbox = document.getElementById('ar-obstacles');
        this.arDistanceRingsCheckbox = document.getElementById('ar-distance-rings');
        this.arSafetyZoneCheckbox = document.getElementById('ar-safety-zone');
        this.arImuCheckbox = document.getElementById('ar-imu');
        this.arVelocityCheckbox = document.getElementById('ar-velocity');
        this.arDirectionCheckbox = document.getElementById('ar-direction');
        
        this.arOpacitySlider = document.getElementById('ar-opacity');
        this.arOpacityValue = document.getElementById('ar-opacity-value');
        this.safetyDistanceSlider = document.getElementById('safety-distance');
        this.safetyDistanceValue = document.getElementById('safety-distance-value');
        this.warningDistanceSlider = document.getElementById('warning-distance');
        this.warningDistanceValue = document.getElementById('warning-distance-value');
    }
    
    initEventListeners() {
        this.btnConnect.addEventListener('click', () => this.connect());
        this.btnDisconnect.addEventListener('click', () => this.disconnect());
        
        this.maxLinearSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.maxLinearValue.textContent = value.toFixed(1);
            if (this.joystick) {
                this.joystick.setMaxLinearSpeed(value);
            }
        });
        
        this.maxAngularSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.maxAngularValue.textContent = value.toFixed(1);
            if (this.joystick) {
                this.joystick.setMaxAngularSpeed(value);
            }
        });
        
        this.rosUrlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.connect();
            }
        });
        
        if (this.transportModeSelect) {
            this.transportModeSelect.addEventListener('change', (e) => {
                this.transportMode = e.target.value;
                this.updateTransportUI();
            });
        }
        
        this.arEnabledCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.enabled = e.target.checked;
            }
        });
        
        this.arPointcloudCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showPointCloud = e.target.checked;
            }
        });
        
        this.arObstaclesCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showObstacles = e.target.checked;
            }
        });
        
        this.arDistanceRingsCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showDistanceRings = e.target.checked;
            }
        });
        
        this.arSafetyZoneCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showSafetyZone = e.target.checked;
            }
        });
        
        this.arImuCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showIMUOverlay = e.target.checked;
            }
        });
        
        this.arVelocityCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showVelocityIndicator = e.target.checked;
            }
        });
        
        this.arDirectionCheckbox.addEventListener('change', (e) => {
            if (this.arOverlay) {
                this.arOverlay.showDirectionIndicator = e.target.checked;
            }
        });
        
        this.arOpacitySlider.addEventListener('input', (e) => {
            const value = e.target.value;
            this.arOpacityValue.textContent = value;
            if (this.arCanvas) {
                this.arCanvas.style.opacity = value / 100;
            }
        });
        
        this.safetyDistanceSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.safetyDistanceValue.textContent = value.toFixed(1);
            if (this.arOverlay) {
                this.arOverlay.safetyDistance = value;
            }
        });
        
        this.warningDistanceSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.warningDistanceValue.textContent = value.toFixed(1);
            if (this.arOverlay) {
                this.arOverlay.warningDistance = value;
            }
        });
    }
    
    updateTransportUI() {
        const isWebRTC = this.transportMode === 'webrtc';
        const signalingGroup = document.getElementById('signaling-group');
        if (signalingGroup) {
            signalingGroup.style.display = isWebRTC ? 'flex' : 'none';
        }
    }
    
    initJoystick() {
        this.joystick = new VirtualJoystick('joystick', 'joystick-stick', {
            maxLinearSpeed: parseFloat(this.maxLinearSlider.value),
            maxAngularSpeed: parseFloat(this.maxAngularSlider.value),
            onMove: (velocities) => this.handleJoystickMove(velocities),
            onRelease: () => this.handleJoystickRelease()
        });
    }
    
    initLidarCanvas() {
        this.drawLidarBackground();
    }
    
    initAROverlay() {
        const videoContainer = document.querySelector('.video-container');
        const rect = videoContainer.getBoundingClientRect();
        
        this.arCanvas.width = rect.width;
        this.arCanvas.height = rect.height;
        
        this.arOverlay = new AROverlay(this.arCanvas, {
            cameraFov: 60,
            safetyDistance: parseFloat(this.safetyDistanceSlider.value),
            warningDistance: parseFloat(this.warningDistanceSlider.value)
        });
        
        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                this.arCanvas.width = entry.contentRect.width;
                this.arCanvas.height = entry.contentRect.height;
                if (this.arOverlay) {
                    this.arOverlay.updateCanvasSize(
                        entry.contentRect.width,
                        entry.contentRect.height
                    );
                }
            }
        });
        resizeObserver.observe(videoContainer);
    }
    
    initQualityMonitoring() {
        setInterval(() => {
            if (this.rosBridge && this.rosBridge.isConnected) {
                this.networkMonitor.recordPing();
                this.rosBridge.ros.getParams(['/rosapi/get_time'], (result) => {
                    this.networkMonitor.recordPong();
                });
            }
        }, 1000);
        
        setInterval(() => {
            if (this.rosBridge && this.rosBridge.isConnected) {
                const quality = this.networkMonitor.getNetworkQuality();
                this.updateNetworkDisplay(quality);
                
                const kbps = this.networkMonitor.getBandwidthKbps();
                if (kbps > 0) {
                    this.sendBandwidthFeedback(kbps);
                }
            }
        }, 2000);
    }
    
    startRenderLoop() {
        const render = () => {
            if (this.arOverlay) {
                this.arOverlay.render();
            }
            this.updateObstacleWarning();
            this.animationFrameId = requestAnimationFrame(render);
        };
        render();
    }
    
    drawLidarBackground() {
        const ctx = this.lidarCtx;
        const w = this.lidarCanvas.width;
        const h = this.lidarCanvas.height;
        const centerX = w / 2;
        const centerY = h / 2;
        const maxRadius = Math.min(w, h) / 2 - 10;
        
        ctx.clearRect(0, 0, w, h);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        
        for (let i = 1; i <= 3; i++) {
            ctx.beginPath();
            ctx.arc(centerX, centerY, maxRadius * i / 3, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(w, centerY);
        ctx.moveTo(centerX, 0);
        ctx.lineTo(centerX, h);
        ctx.stroke();
        
        ctx.fillStyle = '#00ff88';
        ctx.beginPath();
        ctx.arc(centerX, centerY, 4, 0, Math.PI * 2);
        ctx.fill();
    }
    
    drawLidarScan(scanData) {
        const ctx = this.lidarCtx;
        const w = this.lidarCanvas.width;
        const h = this.lidarCanvas.height;
        const centerX = w / 2;
        const centerY = h / 2;
        const maxRadius = Math.min(w, h) / 2 - 10;
        const maxRange = scanData.range_max;
        
        this.drawLidarBackground();
        
        ctx.fillStyle = 'rgba(0, 212, 255, 0.8)';
        
        for (let i = 0; i < scanData.ranges.length; i++) {
            const range = scanData.ranges[i];
            if (range === Infinity || range < scanData.range_min || range > scanData.range_max) {
                continue;
            }
            
            const angle = scanData.angle_min + i * scanData.angle_increment;
            const normalizedRange = range / maxRange;
            const radius = normalizedRange * maxRadius;
            
            const x = centerX + radius * Math.cos(angle);
            const y = centerY + radius * Math.sin(angle);
            
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    async connect() {
        const url = this.rosUrlInput.value.trim();
        if (!url) {
            alert('请输入 ROS Bridge 地址');
            return;
        }
        
        this.setStatus('connecting', '连接中...');
        this.btnConnect.disabled = true;
        this.networkMonitor.reset();
        this.adaptiveBuffer.clear();
        
        try {
            if (this.transportMode === 'webrtc') {
                await this.connectWebRTC();
            }
            
            this.rosBridge = new ROSBridge({
                url: url,
                onConnect: () => this.handleConnect(),
                onDisconnect: () => this.handleDisconnect(),
                onError: (error) => this.handleError(error),
                onImage: (image) => this.handleImage(image),
                onImu: (imu) => this.handleImu(imu),
                onLidar: (lidar) => this.handleLidar(lidar)
            });
            
            await this.rosBridge.connect();
            
        } catch (error) {
            console.error('Connection failed:', error);
            this.setStatus('disconnected', '连接失败');
            this.btnConnect.disabled = false;
        }
    }
    
    async connectWebRTC() {
        const signalingUrl = this.signalingUrlInput ? 
            this.signalingUrlInput.value : 'ws://localhost:8765';
        
        this.signalingSocket = new WebSocket(`${signalingUrl}/ws/client_${Date.now()}`);
        
        this.signalingSocket.onopen = () => {
            this.signalingSocket.send(JSON.stringify({ type: 'register_client' }));
        };
        
        this.signalingSocket.onmessage = async (event) => {
            const data = JSON.parse(event.data);
            
            if (data.type === 'robot_available') {
                this.initWebRTCPeerConnection(data.robot_id);
            } else if (data.type === 'answer') {
                await this.webRTC.handleAnswer({ sdp: data.sdp, type: 'answer' });
            } else if (data.type === 'ice_candidate') {
                if (this.webRTC && data.candidate) {
                    this.webRTC.addIceCandidate(data.candidate);
                }
            }
        };
    }
    
    async initWebRTCPeerConnection(robotId) {
        this.webRTC = new WebRTCManager(this.videoPlayer, {
            onStream: (stream) => {
                this.videoPlayer.srcObject = stream;
                this.videoPlayer.style.display = 'block';
                this.imageDisplay.style.display = 'none';
                console.log('WebRTC stream received');
            },
            onError: (error) => {
                console.error('WebRTC error:', error);
            }
        });
        
        const offer = await this.webRTC.createOffer();
        
        if (this.signalingSocket && this.signalingSocket.readyState === WebSocket.OPEN) {
            this.signalingSocket.send(JSON.stringify({
                type: 'offer',
                target: robotId,
                sdp: offer.sdp
            }));
        }
    }
    
    disconnect() {
        if (this.rosBridge) {
            this.rosBridge.disconnect();
        }
        if (this.webRTC) {
            this.webRTC.close();
            this.webRTC = null;
        }
        if (this.signalingSocket) {
            this.signalingSocket.close();
            this.signalingSocket = null;
        }
        
        this.adaptiveBuffer.clear();
        this.errorConcealment.reset();
        
        this.imageDisplay.style.display = 'none';
        this.videoPlayer.style.display = 'block';
        
        this.btnConnect.disabled = false;
        this.btnDisconnect.disabled = true;
        this.obstacleWarning.classList.add('hidden');
    }
    
    handleConnect() {
        this.setStatus('connected', '已连接');
        this.btnConnect.disabled = true;
        this.btnDisconnect.disabled = false;
    }
    
    handleDisconnect() {
        this.setStatus('disconnected', '未连接');
        this.btnConnect.disabled = false;
        this.btnDisconnect.disabled = true;
        this.obstacleWarning.classList.add('hidden');
    }
    
    handleError(error) {
        console.error('ROS Bridge error:', error);
        this.setStatus('disconnected', '错误');
    }
    
    handleNetworkQualityChange(quality) {
        if (quality.level === 'bad' || quality.level === 'poor') {
            this.adaptiveBuffer.maxBufferSize = Math.max(1, this.adaptiveBuffer.maxBufferSize - 1);
        } else if (quality.level === 'excellent') {
            this.adaptiveBuffer.maxBufferSize = Math.min(5, this.adaptiveBuffer.maxBufferSize + 1);
        }
    }
    
    handleImage(imageMsg) {
        const now = performance.now();
        this.frameCount++;
        
        if (now - this.lastFpsUpdate >= 1000) {
            this.currentFps = this.frameCount;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
            this.fpsDisplay.textContent = `FPS: ${this.currentFps}`;
        }
        
        if (this.transportMode === 'websocket') {
            this.adaptiveBuffer.addFrame(imageMsg);
        }
    }
    
    renderFrame(imageMsg, latency) {
        this.frameLatency = latency;
        
        try {
            const base64Data = btoa(
                new Uint8Array(imageMsg.data)
                    .reduce((data, byte) => data + String.fromCharCode(byte), '')
            );
            
            const imageSrc = `data:image/jpeg;base64,${base64Data}`;
            
            this.networkMonitor.recordFrameBytes(imageMsg.data.length);
            
            const img = new Image();
            img.onload = () => {
                this.resolutionDisplay.textContent = `${img.width}x${img.height}`;
                
                this.canvas.width = img.width;
                this.canvas.height = img.height;
                this.canvasCtx.drawImage(img, 0, 0);
                
                if (this.arOverlay) {
                    this.arOverlay.transformer.setImageSize(img.width, img.height);
                }
            };
            img.onerror = () => {
                this.errorConcealment.processFrame(null, true);
            };
            img.src = imageSrc;
            
            this.imageDisplay.src = imageSrc;
            this.imageDisplay.style.display = 'block';
            this.videoPlayer.style.display = 'none';
            
        } catch (e) {
            console.error('Error rendering frame:', e);
        }
    }
    
    sendBandwidthFeedback(kbps) {
        if (this.rosBridge && this.rosBridge.isConnected) {
            try {
                const publisher = new ROSLIB.Topic({
                    ros: this.rosBridge.ros,
                    name: '/camera/bandwidth_feedback',
                    messageType: 'std_msgs/Float32'
                });
                
                const msg = new ROSLIB.Message({ data: kbps });
                publisher.publish(msg);
            } catch (e) {
            }
        }
    }
    
    handleImu(imuMsg) {
        const q = imuMsg.orientation;
        const siny_cosp = 2 * (q.w * q.z + q.x * q.y);
        const cosy_cosp = 1 - 2 * (q.y * q.y + q.z * q.z);
        const yaw = Math.atan2(siny_cosp, cosy_cosp);
        const yawDegrees = (yaw * 180 / Math.PI).toFixed(1);
        
        const accel = imuMsg.linear_acceleration;
        const accelMag = Math.sqrt(
            accel.x * accel.x + accel.y * accel.y + accel.z * accel.z
        ).toFixed(2);
        
        this.imuOrientation.textContent = `${yawDegrees}°`;
        this.imuAccel.textContent = `${accelMag} m/s²`;
        
        if (this.arOverlay) {
            this.arOverlay.setIMUData(imuMsg);
        }
    }
    
    handleLidar(lidarMsg) {
        let minRange = Infinity;
        let maxRange = 0;
        
        for (const range of lidarMsg.ranges) {
            if (range !== Infinity && range >= lidarMsg.range_min && range <= lidarMsg.range_max) {
                minRange = Math.min(minRange, range);
                maxRange = Math.max(maxRange, range);
            }
        }
        
        this.lidarMin.textContent = minRange === Infinity ? '-- m' : `${minRange.toFixed(2)} m`;
        this.lidarMax.textContent = maxRange === 0 ? '-- m' : `${maxRange.toFixed(2)} m`;
        
        this.drawLidarScan(lidarMsg);
        
        if (this.arOverlay) {
            this.arOverlay.setLidarData(lidarMsg);
        }
    }
    
    handleJoystickMove(velocities) {
        this.linearVelocityDisplay.textContent = `${velocities.linear.toFixed(2)} m/s`;
        this.angularVelocityDisplay.textContent = `${velocities.angular.toFixed(2)} rad/s`;
        
        if (this.arOverlay) {
            this.arOverlay.setVelocityData(velocities.linear, velocities.angular);
        }
        
        const now = Date.now();
        if (now - this.lastCmdTime >= this.cmdInterval) {
            if (this.rosBridge && this.rosBridge.isConnected) {
                this.rosBridge.publishCmdVel(velocities.linear, velocities.angular);
            }
            this.lastCmdTime = now;
        }
    }
    
    handleJoystickRelease() {
        this.linearVelocityDisplay.textContent = '0.00 m/s';
        this.angularVelocityDisplay.textContent = '0.00 rad/s';
        
        if (this.arOverlay) {
            this.arOverlay.setVelocityData(0, 0);
        }
        
        if (this.rosBridge && this.rosBridge.isConnected) {
            this.rosBridge.publishCmdVel(0, 0);
        }
    }
    
    updateNetworkDisplay(quality) {
        if (this.networkQualityBar) {
            this.networkQualityBar.value = quality.score;
            
            let color;
            if (quality.score >= 80) color = '#00ff88';
            else if (quality.score >= 60) color = '#00d4ff';
            else if (quality.score >= 40) color = '#ffa502';
            else color = '#ff4757';
            
            this.networkQualityBar.style.accentColor = color;
        }
        
        if (this.networkQualityText) {
            const levelNames = {
                'excellent': '优秀',
                'good': '良好',
                'fair': '一般',
                'poor': '较差',
                'bad': '很差'
            };
            this.networkQualityText.textContent = levelNames[quality.level] || quality.level;
        }
        
        if (this.rttDisplay) {
            this.rttDisplay.textContent = `${quality.rtt.toFixed(0)} ms`;
        }
        
        if (this.bandwidthDisplay) {
            const kbps = this.networkMonitor.getBandwidthKbps();
            this.bandwidthDisplay.textContent = `${kbps.toFixed(0)} kbps`;
        }
        
        if (this.packetLossDisplay) {
            this.packetLossDisplay.textContent = `${quality.loss.toFixed(1)}%`;
        }
    }
    
    updateObstacleWarning() {
        if (!this.arOverlay || !this.arOverlay.enabled) {
            this.obstacleWarning.classList.add('hidden');
            return;
        }
        
        const nearbyObstacles = this.arOverlay.getNearbyObstacles();
        
        if (nearbyObstacles.length > 0) {
            const closest = nearbyObstacles[0];
            const distance = Math.sqrt(
                closest.center.x * closest.center.x + 
                closest.center.z * closest.center.z
            );
            
            this.warningDistance.textContent = `距离: ${distance.toFixed(2)} m`;
            this.obstacleWarning.classList.remove('hidden');
        } else {
            this.obstacleWarning.classList.add('hidden');
        }
    }
    
    setStatus(status, text) {
        this.statusDot.className = `status-dot ${status}`;
        this.statusText.textContent = text;
    }
    
    destroy() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        this.disconnect();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new ARViewApp();
});
