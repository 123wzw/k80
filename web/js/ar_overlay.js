class AROverlay {
    constructor(canvasElement, options = {}) {
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d');
        
        this.transformer = new CoordinateTransformer({
            cameraFov: options.cameraFov || 60,
            imageWidth: canvasElement.width,
            imageHeight: canvasElement.height
        });
        
        this.pointFilter = new PointCloudFilter({
            minRange: 0.3,
            maxRange: 8.0,
            voxelSize: 0.1,
            maxPoints: 1500
        });
        
        this.enabled = true;
        this.showPointCloud = true;
        this.showObstacles = true;
        this.showDistanceRings = true;
        this.showSafetyZone = true;
        this.showIMUOverlay = true;
        this.showVelocityIndicator = true;
        this.showDirectionIndicator = true;
        
        this.safetyDistance = options.safetyDistance || 1.0;
        this.warningDistance = options.warningDistance || 2.0;
        
        this.lidarData = null;
        this.imuData = null;
        this.velocityData = { linear: 0, angular: 0 };
        
        this.obstacleClusters = [];
        
        this.initEventListeners();
    }
    
    initEventListeners() {
        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                this.updateCanvasSize(entry.contentRect.width, entry.contentRect.height);
            }
        });
        resizeObserver.observe(this.canvas);
    }
    
    updateCanvasSize(width, height) {
        this.canvas.width = width;
        this.canvas.height = height;
        this.transformer.setImageSize(width, height);
    }
    
    setLidarData(lidarMsg) {
        this.lidarData = lidarMsg;
        this.processLidarData();
    }
    
    setIMUData(imuMsg) {
        this.imuData = imuMsg;
    }
    
    setVelocityData(linear, angular) {
        this.velocityData = { linear, angular };
    }
    
    processLidarData() {
        if (!this.lidarData) return;
        
        const points = [];
        const { ranges, angle_min, angle_increment, range_min, range_max } = this.lidarData;
        
        for (let i = 0; i < ranges.length; i++) {
            const range = ranges[i];
            if (range === Infinity || range < range_min || range > range_max) continue;
            
            const angle = angle_min + i * angle_increment;
            
            if (!this.pointFilter.filterPoint(range, angle)) continue;
            
            const worldPoint = this.transformer.lidarPolarToCartesian(range, angle);
            const imagePoint = this.transformer.lidarPointToImage(range, angle);
            
            if (imagePoint && 
                imagePoint.x >= 0 && imagePoint.x < this.canvas.width &&
                imagePoint.y >= 0 && imagePoint.y < this.canvas.height) {
                
                points.push({
                    ...worldPoint,
                    imageX: imagePoint.x,
                    imageY: imagePoint.y,
                    range,
                    angle
                });
            }
        }
        
        const downsampledPoints = this.pointFilter.downsample(points);
        this.obstacleClusters = this.pointFilter.clusterPoints(downsampledPoints, 0.5);
        
        this.currentPoints = downsampledPoints;
    }
    
    render() {
        if (!this.enabled) return;
        
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        if (this.showPointCloud && this.currentPoints) {
            this.renderPointCloud();
        }
        
        if (this.showObstacles && this.obstacleClusters.length > 0) {
            this.renderObstacleClusters();
        }
        
        if (this.showDistanceRings) {
            this.renderDistanceRings();
        }
        
        if (this.showSafetyZone) {
            this.renderSafetyZone();
        }
        
        if (this.showIMUOverlay && this.imuData) {
            this.renderIMUOverlay();
        }
        
        if (this.showVelocityIndicator) {
            this.renderVelocityIndicator();
        }
        
        if (this.showDirectionIndicator) {
            this.renderDirectionIndicator();
        }
    }
    
    renderPointCloud() {
        const fovBounds = this.transformer.getFovBounds();
        
        for (const point of this.currentPoints) {
            if (point.angle < fovBounds.minAngle || point.angle > fovBounds.maxAngle) continue;
            
            const distanceRatio = point.range / this.pointFilter.maxRange;
            const hue = 120 * (1 - distanceRatio);
            
            let alpha = 0.8;
            if (point.range < this.safetyDistance) alpha = 1.0;
            else if (point.range < this.warningDistance) alpha = 0.9;
            
            this.ctx.fillStyle = `hsla(${hue}, 100%, 50%, ${alpha})`;
            
            const size = point.range < this.safetyDistance ? 4 : 3;
            
            this.ctx.beginPath();
            this.ctx.arc(point.imageX, point.imageY, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    renderObstacleClusters() {
        for (const cluster of this.obstacleClusters) {
            const { center, size } = cluster;
            
            const imagePoint = this.transformer.worldToImage(center);
            if (!imagePoint) continue;
            
            const distance = Math.sqrt(center.x * center.x + center.z * center.z);
            
            let color = '#00ff88';
            if (distance < this.safetyDistance) color = '#ff4757';
            else if (distance < this.warningDistance) color = '#ffa502';
            
            this.ctx.strokeStyle = color;
            this.ctx.lineWidth = 2;
            
            let minX = Infinity, maxX = -Infinity;
            let minY = Infinity, maxY = -Infinity;
            
            for (const point of cluster.points) {
                const imgPt = this.transformer.worldToImage(point);
                if (imgPt) {
                    minX = Math.min(minX, imgPt.x);
                    maxX = Math.max(maxX, imgPt.x);
                    minY = Math.min(minY, imgPt.y);
                    maxY = Math.max(maxY, imgPt.y);
                }
            }
            
            const padding = 5;
            const boxX = minX - padding;
            const boxY = minY - padding;
            const boxWidth = maxX - minX + padding * 2;
            const boxHeight = maxY - minY + padding * 2;
            
            this.ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);
            
            this.ctx.fillStyle = color;
            this.ctx.font = 'bold 11px Arial';
            this.ctx.fillText(
                `${distance.toFixed(2)}m`,
                boxX,
                boxY - 5
            );
            
            if (distance < this.safetyDistance) {
                this.ctx.fillStyle = 'rgba(255, 71, 87, 0.1)';
                this.ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
            }
        }
    }
    
    renderDistanceRings() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height * 0.8;
        
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        this.ctx.lineWidth = 1;
        this.ctx.setLineDash([5, 5]);
        
        const distances = [1, 2, 3, 5];
        
        for (const dist of distances) {
            const worldPoint = { x: 0, y: 0, z: dist };
            const imagePoint = this.transformer.worldToImage(worldPoint);
            
            if (imagePoint) {
                const radius = Math.abs(imagePoint.y - centerY);
                
                this.ctx.beginPath();
                this.ctx.ellipse(
                    centerX,
                    imagePoint.y,
                    this.canvas.width * 0.3,
                    radius * 0.5,
                    0,
                    0,
                    Math.PI * 2
                );
                this.ctx.stroke();
                
                this.ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
                this.ctx.font = '10px Arial';
                this.ctx.fillText(`${dist}m`, centerX + 10, imagePoint.y);
            }
        }
        
        this.ctx.setLineDash([]);
    }
    
    renderSafetyZone() {
        const centerX = this.canvas.width / 2;
        const bottomY = this.canvas.height;
        
        const safetyWorldPoint = { x: 0, y: 0, z: this.safetyDistance };
        const safetyImagePoint = this.transformer.worldToImage(safetyWorldPoint);
        
        if (safetyImagePoint) {
            const gradient = this.ctx.createLinearGradient(
                centerX, bottomY,
                centerX, safetyImagePoint.y
            );
            gradient.addColorStop(0, 'rgba(255, 71, 87, 0.3)');
            gradient.addColorStop(1, 'rgba(255, 71, 87, 0)');
            
            this.ctx.fillStyle = gradient;
            
            this.ctx.beginPath();
            this.ctx.moveTo(centerX - this.canvas.width * 0.4, bottomY);
            this.ctx.lineTo(centerX - this.canvas.width * 0.15, safetyImagePoint.y);
            this.ctx.lineTo(centerX + this.canvas.width * 0.15, safetyImagePoint.y);
            this.ctx.lineTo(centerX + this.canvas.width * 0.4, bottomY);
            this.ctx.closePath();
            this.ctx.fill();
            
            this.ctx.strokeStyle = 'rgba(255, 71, 87, 0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
        }
        
        const warningWorldPoint = { x: 0, y: 0, z: this.warningDistance };
        const warningImagePoint = this.transformer.worldToImage(warningWorldPoint);
        
        if (warningImagePoint) {
            this.ctx.strokeStyle = 'rgba(255, 165, 2, 0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([10, 5]);
            
            this.ctx.beginPath();
            this.ctx.moveTo(centerX - this.canvas.width * 0.35, bottomY);
            this.ctx.lineTo(centerX - this.canvas.width * 0.2, warningImagePoint.y);
            this.ctx.lineTo(centerX + this.canvas.width * 0.2, warningImagePoint.y);
            this.ctx.lineTo(centerX + this.canvas.width * 0.35, bottomY);
            this.ctx.stroke();
            
            this.ctx.setLineDash([]);
        }
    }
    
    renderIMUOverlay() {
        if (!this.imuData) return;
        
        const { orientation } = this.imuData;
        const { x, y, z, w } = orientation;
        
        const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
        const pitch = Math.asin(2 * (w * y - z * x));
        
        const centerX = this.canvas.width - 60;
        const centerY = 60;
        const radius = 40;
        
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        this.ctx.beginPath();
        this.ctx.arc(centerX, centerY, radius + 10, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.save();
        this.ctx.translate(centerX, centerY);
        this.ctx.rotate(roll);
        
        this.ctx.strokeStyle = '#00d4ff';
        this.ctx.lineWidth = 2;
        
        this.ctx.beginPath();
        this.ctx.arc(0, 0, radius, 0, Math.PI * 2);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(-radius, 0);
        this.ctx.lineTo(radius, 0);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(0, -radius);
        this.ctx.lineTo(0, radius);
        this.ctx.stroke();
        
        this.ctx.restore();
        
        const pitchOffset = Math.sin(pitch) * radius * 0.5;
        
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.font = 'bold 10px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('HORIZON', centerX, centerY - radius - 5);
        
        this.ctx.fillStyle = pitch > 0.1 ? '#ff4757' : pitch < -0.1 ? '#ffa502' : '#00ff88';
        this.ctx.fillText(
            `${(pitch * 180 / Math.PI).toFixed(1)}°`,
            centerX,
            centerY + radius + 15
        );
    }
    
    renderVelocityIndicator() {
        const { linear, angular } = this.velocityData;
        
        const x = 20;
        const y = this.canvas.height - 80;
        const width = 150;
        const height = 60;
        
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        this.roundRect(x, y, width, height, 8);
        this.ctx.fill();
        
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 14px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText('SPEED', x + 10, y + 20);
        
        const speed = Math.abs(linear);
        const speedColor = speed > 0.8 ? '#ff4757' : speed > 0.4 ? '#ffa502' : '#00ff88';
        
        this.ctx.fillStyle = speedColor;
        this.ctx.font = 'bold 24px Arial';
        this.ctx.fillText(`${speed.toFixed(2)}`, x + 10, y + 48);
        
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        this.ctx.font = '12px Arial';
        this.ctx.fillText('m/s', x + 75, y + 48);
        
        const direction = linear > 0 ? 'FWD' : linear < 0 ? 'REV' : 'STOP';
        this.ctx.fillStyle = direction === 'FWD' ? '#00ff88' : direction === 'REV' ? '#ffa502' : '#888888';
        this.ctx.font = 'bold 10px Arial';
        this.ctx.fillText(direction, x + width - 40, y + 48);
    }
    
    renderDirectionIndicator() {
        const { angular } = this.velocityData;
        
        if (Math.abs(angular) < 0.1) return;
        
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height - 40;
        
        this.ctx.save();
        this.ctx.translate(centerX, centerY);
        
        const arrowLength = 40 + Math.abs(angular) * 30;
        const arrowAngle = angular > 0 ? -Math.PI / 2 : Math.PI / 2;
        
        this.ctx.rotate(arrowAngle);
        
        this.ctx.strokeStyle = Math.abs(angular) > 1.0 ? '#ff4757' : '#00d4ff';
        this.ctx.lineWidth = 3;
        this.ctx.lineCap = 'round';
        
        this.ctx.beginPath();
        this.ctx.moveTo(0, 0);
        this.ctx.lineTo(0, -arrowLength);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(0, -arrowLength);
        this.ctx.lineTo(-10, -arrowLength + 15);
        this.ctx.moveTo(0, -arrowLength);
        this.ctx.lineTo(10, -arrowLength + 15);
        this.ctx.stroke();
        
        this.ctx.restore();
        
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.font = 'bold 12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(
            angular > 0 ? 'LEFT' : 'RIGHT',
            centerX,
            centerY + 25
        );
    }
    
    roundRect(x, y, width, height, radius) {
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.closePath();
    }
    
    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }
    
    setOption(option, value) {
        if (this.hasOwnProperty(option)) {
            this[option] = value;
        }
    }
    
    getNearbyObstacles() {
        return this.obstacleClusters
            .filter(cluster => {
                const dist = Math.sqrt(
                    cluster.center.x * cluster.center.x + 
                    cluster.center.z * cluster.center.z
                );
                return dist < this.warningDistance;
            })
            .sort((a, b) => {
                const distA = Math.sqrt(a.center.x * a.center.x + a.center.z * a.center.z);
                const distB = Math.sqrt(b.center.x * b.center.x + b.center.z * b.center.z);
                return distA - distB;
            });
    }
}
