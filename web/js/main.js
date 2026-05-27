class RemoteDrivingApp {
    constructor() {
        this.rosBridge = null;
        this.joystick = null;
        this.webRTC = null;
        
        this.lastCmdTime = 0;
        this.cmdInterval = 100;
        
        this.frameCount = 0;
        this.lastFpsUpdate = 0;
        this.currentFps = 0;
        
        this.initElements();
        this.initEventListeners();
        this.initJoystick();
        this.initLidarCanvas();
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
        
        try {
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
    
    disconnect() {
        if (this.rosBridge) {
            this.rosBridge.disconnect();
        }
        if (this.webRTC) {
            this.webRTC.close();
        }
        
        this.imageDisplay.style.display = 'none';
        this.videoPlayer.style.display = 'block';
        
        this.btnConnect.disabled = false;
        this.btnDisconnect.disabled = true;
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
    }
    
    handleError(error) {
        console.error('ROS Bridge error:', error);
        this.setStatus('disconnected', '错误');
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
        
        const base64Data = btoa(
            new Uint8Array(imageMsg.data)
                .reduce((data, byte) => data + String.fromCharCode(byte), '')
        );
        
        const imageSrc = `data:image/jpeg;base64,${base64Data}`;
        
        this.imageDisplay.src = imageSrc;
        this.imageDisplay.style.display = 'block';
        this.videoPlayer.style.display = 'none';
        
        const img = new Image();
        img.onload = () => {
            this.resolutionDisplay.textContent = `${img.width}x${img.height}`;
        };
        img.src = imageSrc;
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
    }
    
    handleJoystickMove(velocities) {
        this.linearVelocityDisplay.textContent = `${velocities.linear.toFixed(2)} m/s`;
        this.angularVelocityDisplay.textContent = `${velocities.angular.toFixed(2)} rad/s`;
        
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
        
        if (this.rosBridge && this.rosBridge.isConnected) {
            this.rosBridge.publishCmdVel(0, 0);
        }
    }
    
    setStatus(status, text) {
        this.statusDot.className = `status-dot ${status}`;
        this.statusText.textContent = text;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new RemoteDrivingApp();
});
