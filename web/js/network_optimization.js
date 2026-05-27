class NetworkMonitor {
    constructor(options = {}) {
        this.pingInterval = options.pingInterval || 1000;
        this.historySize = options.historySize || 30;
        
        this.rttHistory = [];
        this.lastPingTime = 0;
        this.estimatedBandwidth = 0;
        this.packetLoss = 0;
        
        this.pingCount = 0;
        this.pongCount = 0;
        
        this.onNetworkQualityChange = options.onNetworkQualityChange || null;
    }
    
    recordPing() {
        this.lastPingTime = performance.now();
        this.pingCount++;
    }
    
    recordPong() {
        const rtt = performance.now() - this.lastPingTime;
        this.rttHistory.push(rtt);
        
        if (this.rttHistory.length > this.historySize) {
            this.rttHistory.shift();
        }
        
        this.pongCount++;
        this.updatePacketLoss();
    }
    
    recordFrameBytes(bytes) {
        const now = performance.now();
        if (this.lastByteTime) {
            const interval = (now - this.lastByteTime) / 1000;
            if (interval > 0) {
                const bps = bytes / interval;
                this.estimatedBandwidth = this.estimatedBandwidth * 0.8 + bps * 0.2;
            }
        }
        this.lastByteTime = now;
    }
    
    updatePacketLoss() {
        if (this.pingCount > 0) {
            this.packetLoss = ((this.pingCount - this.pongCount) / this.pingCount) * 100;
        }
    }
    
    getAverageRTT() {
        if (this.rttHistory.length === 0) return 0;
        return this.rttHistory.reduce((a, b) => a + b, 0) / this.rttHistory.length;
    }
    
    getJitter() {
        if (this.rttHistory.length < 2) return 0;
        let jitterSum = 0;
        for (let i = 1; i < this.rttHistory.length; i++) {
            jitterSum += Math.abs(this.rttHistory[i] - this.rttHistory[i - 1]);
        }
        return jitterSum / (this.rttHistory.length - 1);
    }
    
    getBandwidthKbps() {
        return this.estimatedBandwidth / 1000;
    }
    
    getNetworkQuality() {
        const rtt = this.getAverageRTT();
        const jitter = this.getJitter();
        const loss = this.packetLoss;
        
        let score = 100;
        
        if (rtt > 100) score -= Math.min(30, (rtt - 100) / 10);
        if (rtt > 300) score -= 20;
        
        if (jitter > 50) score -= Math.min(20, (jitter - 50) / 5);
        
        if (loss > 1) score -= Math.min(30, loss * 3);
        
        score = Math.max(0, Math.min(100, score));
        
        let level;
        if (score >= 80) level = 'excellent';
        else if (score >= 60) level = 'good';
        else if (score >= 40) level = 'fair';
        else if (score >= 20) level = 'poor';
        else level = 'bad';
        
        if (this.onNetworkQualityChange) {
            this.onNetworkQualityChange({ score, level, rtt, jitter, loss });
        }
        
        return { score, level, rtt, jitter, loss };
    }
    
    reset() {
        this.rttHistory = [];
        this.estimatedBandwidth = 0;
        this.packetLoss = 0;
        this.pingCount = 0;
        this.pongCount = 0;
    }
}

class AdaptiveBuffer {
    constructor(options = {}) {
        this.maxBufferSize = options.maxBufferSize || 5;
        this.minBufferSize = options.minBufferSize || 1;
        this.targetLatency = options.targetLatency || 100;
        
        this.frameBuffer = [];
        this.lastFrameTime = 0;
        this.frameInterval = 33;
        
        this.onFrameReady = options.onFrameReady || null;
        this.onBufferOverflow = options.onBufferOverflow || null;
        this.onBufferUnderrun = options.onBufferUnderrun || null;
    }
    
    addFrame(frameData) {
        const now = performance.now();
        
        if (this.lastFrameTime > 0) {
            this.frameInterval = this.frameInterval * 0.9 + (now - this.lastFrameTime) * 0.1;
        }
        this.lastFrameTime = now;
        
        this.frameBuffer.push({
            data: frameData,
            timestamp: now
        });
        
        const overflow = this.frameBuffer.length - this.maxBufferSize;
        if (overflow > 0) {
            this.frameBuffer.splice(0, overflow);
            if (this.onBufferOverflow) {
                this.onBufferOverflow(overflow);
            }
        }
        
        this.processBuffer();
    }
    
    processBuffer() {
        const now = performance.now();
        
        while (this.frameBuffer.length > 0) {
            const frame = this.frameBuffer[0];
            const age = now - frame.timestamp;
            
            if (this.frameBuffer.length > this.minBufferSize || age > this.targetLatency) {
                this.frameBuffer.shift();
                
                if (this.onFrameReady) {
                    this.onFrameReady(frame.data, age);
                }
            } else {
                break;
            }
        }
        
        if (this.frameBuffer.length === 0) {
            if (this.onBufferUnderrun) {
                this.onBufferUnderrun();
            }
        }
    }
    
    getBufferLevel() {
        return this.frameBuffer.length;
    }
    
    getAverageLatency() {
        if (this.frameBuffer.length === 0) return 0;
        const now = performance.now();
        return this.frameBuffer.reduce((sum, f) => sum + (now - f.timestamp), 0) / this.frameBuffer.length;
    }
    
    clear() {
        this.frameBuffer = [];
    }
}

class ErrorConcealment {
    constructor(canvasElement) {
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d');
        this.lastGoodFrame = null;
        this.errorCount = 0;
        this.consecutiveErrors = 0;
    }
    
    processFrame(imageData, isCorrupted = false) {
        if (isCorrupted) {
            this.errorCount++;
            this.consecutiveErrors++;
            
            if (this.lastGoodFrame) {
                this.applyErrorConcealment();
                return this.lastGoodFrame;
            }
            return null;
        }
        
        this.consecutiveErrors = 0;
        this.lastGoodFrame = imageData;
        return imageData;
    }
    
    applyErrorConcealment() {
        if (!this.lastGoodFrame) return;
        
        const alpha = Math.max(0.3, 1 - this.consecutiveErrors * 0.1);
        
        this.ctx.globalAlpha = alpha;
        this.ctx.filter = `blur(${Math.min(3, this.consecutiveErrors * 0.5)}px)`;
    }
    
    reset() {
        this.lastGoodFrame = null;
        this.errorCount = 0;
        this.consecutiveErrors = 0;
        this.ctx.globalAlpha = 1;
        this.ctx.filter = 'none';
    }
    
    getErrorStats() {
        return {
            totalErrors: this.errorCount,
            consecutiveErrors: this.consecutiveErrors
        };
    }
}

export { NetworkMonitor, AdaptiveBuffer, ErrorConcealment };
