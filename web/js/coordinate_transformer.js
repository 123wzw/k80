class CoordinateTransformer {
    constructor(options = {}) {
        this.cameraFov = options.cameraFov || 60;
        this.cameraAspect = options.cameraAspect || 16 / 9;
        this.lidarHeight = options.lidarHeight || 0.5;
        this.cameraHeight = options.cameraHeight || 1.2;
        this.lidarToCameraOffset = options.lidarToCameraOffset || { x: 0, y: 0.3, z: 0 };
        
        this.imageWidth = options.imageWidth || 640;
        this.imageHeight = options.imageHeight || 480;
        
        this.updateIntrinsics();
    }
    
    updateIntrinsics() {
        const fovRad = this.cameraFov * Math.PI / 180;
        this.focalLength = (this.imageWidth / 2) / Math.tan(fovRad / 2);
        this.principalPoint = {
            x: this.imageWidth / 2,
            y: this.imageHeight / 2
        };
    }
    
    setImageSize(width, height) {
        this.imageWidth = width;
        this.imageHeight = height;
        this.updateIntrinsics();
    }
    
    lidarToCamera(lidarPoint) {
        return {
            x: lidarPoint.x - this.lidarToCameraOffset.x,
            y: lidarPoint.y - this.lidarToCameraOffset.y,
            z: lidarPoint.z - this.lidarToCameraOffset.z
        };
    }
    
    worldToImage(worldPoint) {
        if (worldPoint.z <= 0) return null;
        
        const imageX = this.principalPoint.x + (worldPoint.x / worldPoint.z) * this.focalLength;
        const imageY = this.principalPoint.y + (worldPoint.y / worldPoint.z) * this.focalLength;
        
        return {
            x: imageX,
            y: imageY
        };
    }
    
    lidarPolarToCartesian(range, angle, height = 0) {
        return {
            x: range * Math.sin(angle),
            y: height,
            z: range * Math.cos(angle)
        };
    }
    
    lidarPointToImage(range, angle) {
        const worldPoint = this.lidarPolarToCartesian(range, angle, this.lidarHeight);
        const cameraPoint = this.lidarToCamera(worldPoint);
        return this.worldToImage(cameraPoint);
    }
    
    imageToWorld(imageX, imageY, depth) {
        return {
            x: (imageX - this.principalPoint.x) * depth / this.focalLength,
            y: (imageY - this.principalPoint.y) * depth / this.focalLength,
            z: depth
        };
    }
    
    getFovBounds() {
        const halfFovRad = (this.cameraFov / 2) * Math.PI / 180;
        return {
            minAngle: -halfFovRad,
            maxAngle: halfFovRad
        };
    }
}

class PointCloudFilter {
    constructor(options = {}) {
        this.minRange = options.minRange || 0.1;
        this.maxRange = options.maxRange || 10.0;
        this.minHeight = options.minHeight || -0.5;
        this.maxHeight = options.maxHeight || 2.0;
        this.voxelSize = options.voxelSize || 0.05;
        this.maxPoints = options.maxPoints || 2000;
        
        this.voxelGrid = new Map();
    }
    
    filterPoint(range, angle) {
        if (range < this.minRange || range > this.maxRange) return false;
        return true;
    }
    
    downsample(points) {
        this.voxelGrid.clear();
        
        for (const point of points) {
            const voxelKey = [
                Math.floor(point.x / this.voxelSize),
                Math.floor(point.y / this.voxelSize),
                Math.floor(point.z / this.voxelSize)
            ].join(',');
            
            if (!this.voxelGrid.has(voxelKey)) {
                this.voxelGrid.set(voxelKey, point);
            }
            
            if (this.voxelGrid.size >= this.maxPoints) break;
        }
        
        return Array.from(this.voxelGrid.values());
    }
    
    clusterPoints(points, distanceThreshold = 0.3) {
        const clusters = [];
        const visited = new Set();
        
        for (let i = 0; i < points.length; i++) {
            if (visited.has(i)) continue;
            
            const cluster = [];
            const stack = [i];
            
            while (stack.length > 0) {
                const idx = stack.pop();
                if (visited.has(idx)) continue;
                
                visited.add(idx);
                cluster.push(points[idx]);
                
                for (let j = 0; j < points.length; j++) {
                    if (visited.has(j)) continue;
                    
                    const dist = Math.sqrt(
                        Math.pow(points[idx].x - points[j].x, 2) +
                        Math.pow(points[idx].y - points[j].y, 2) +
                        Math.pow(points[idx].z - points[j].z, 2)
                    );
                    
                    if (dist < distanceThreshold) {
                        stack.push(j);
                    }
                }
            }
            
            if (cluster.length >= 3) {
                clusters.push({
                    points: cluster,
                    center: this.calculateClusterCenter(cluster),
                    size: cluster.length
                });
            }
        }
        
        return clusters;
    }
    
    calculateClusterCenter(points) {
        if (points.length === 0) return { x: 0, y: 0, z: 0 };
        
        const sum = points.reduce((acc, p) => ({
            x: acc.x + p.x,
            y: acc.y + p.y,
            z: acc.z + p.z
        }), { x: 0, y: 0, z: 0 });
        
        return {
            x: sum.x / points.length,
            y: sum.y / points.length,
            z: sum.z / points.length
        };
    }
}

export { CoordinateTransformer, PointCloudFilter };
