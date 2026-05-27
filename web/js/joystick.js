class VirtualJoystick {
    constructor(containerId, stickId, options = {}) {
        this.container = document.getElementById(containerId);
        this.stick = document.getElementById(stickId);
        
        this.baseRadius = 90;
        this.stickRadius = 35;
        this.maxDistance = this.baseRadius - this.stickRadius;
        
        this.isDragging = false;
        this.startX = 0;
        this.startY = 0;
        this.currentX = 0;
        this.currentY = 0;
        
        this.maxLinearSpeed = options.maxLinearSpeed || 1.0;
        this.maxAngularSpeed = options.maxAngularSpeed || 1.5;
        
        this.onMoveCallback = options.onMove || null;
        this.onReleaseCallback = options.onRelease || null;
        
        this.init();
    }
    
    init() {
        const base = this.container.querySelector('.joystick-base');
        
        base.addEventListener('mousedown', (e) => this.handleStart(e));
        base.addEventListener('touchstart', (e) => this.handleStart(e), { passive: false });
        
        document.addEventListener('mousemove', (e) => this.handleMove(e));
        document.addEventListener('touchmove', (e) => this.handleMove(e), { passive: false });
        
        document.addEventListener('mouseup', () => this.handleEnd());
        document.addEventListener('touchend', () => this.handleEnd());
        document.addEventListener('touchcancel', () => this.handleEnd());
    }
    
    handleStart(e) {
        e.preventDefault();
        this.isDragging = true;
        
        const base = this.container.querySelector('.joystick-base');
        const rect = base.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        
        this.startX = centerX;
        this.startY = centerY;
        
        this.updatePosition(clientX, clientY);
    }
    
    handleMove(e) {
        if (!this.isDragging) return;
        e.preventDefault();
        
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        
        this.updatePosition(clientX, clientY);
    }
    
    handleEnd() {
        if (!this.isDragging) return;
        this.isDragging = false;
        
        this.currentX = 0;
        this.currentY = 0;
        this.updateStickPosition(0, 0);
        
        if (this.onReleaseCallback) {
            this.onReleaseCallback();
        }
    }
    
    updatePosition(clientX, clientY) {
        let deltaX = clientX - this.startX;
        let deltaY = clientY - this.startY;
        
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        
        if (distance > this.maxDistance) {
            const angle = Math.atan2(deltaY, deltaX);
            deltaX = Math.cos(angle) * this.maxDistance;
            deltaY = Math.sin(angle) * this.maxDistance;
        }
        
        this.currentX = deltaX;
        this.currentY = deltaY;
        
        this.updateStickPosition(deltaX, deltaY);
        
        if (this.onMoveCallback) {
            const velocities = this.calculateVelocities();
            this.onMoveCallback(velocities);
        }
    }
    
    updateStickPosition(x, y) {
        this.stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }
    
    calculateVelocities() {
        const normalizedX = this.currentX / this.maxDistance;
        const normalizedY = this.currentY / this.maxDistance;
        
        const linear = -normalizedY * this.maxLinearSpeed;
        const angular = -normalizedX * this.maxAngularSpeed;
        
        return {
            linear: Math.round(linear * 100) / 100,
            angular: Math.round(angular * 100) / 100
        };
    }
    
    setMaxLinearSpeed(speed) {
        this.maxLinearSpeed = speed;
    }
    
    setMaxAngularSpeed(speed) {
        this.maxAngularSpeed = speed;
    }
}
