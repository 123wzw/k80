class ROSBridge {
    constructor(options = {}) {
        this.ros = null;
        this.url = options.url || 'ws://localhost:9090';
        this.isConnected = false;
        
        this.onConnectCallback = options.onConnect || null;
        this.onDisconnectCallback = options.onDisconnect || null;
        this.onErrorCallback = options.onError || null;
        
        this.imageListener = null;
        this.imuListener = null;
        this.lidarListener = null;
        this.cmdVelPublisher = null;
        
        this.onImageCallback = options.onImage || null;
        this.onImuCallback = options.onImu || null;
        this.onLidarCallback = options.onLidar || null;
    }
    
    connect(url = null) {
        if (url) {
            this.url = url;
        }
        
        if (this.ros) {
            this.disconnect();
        }
        
        return new Promise((resolve, reject) => {
            try {
                this.ros = new ROSLIB.Ros({
                    url: this.url
                });
                
                this.ros.on('connection', () => {
                    this.isConnected = true;
                    console.log('Connected to ROSBridge');
                    this.setupSubscribers();
                    this.setupPublishers();
                    if (this.onConnectCallback) {
                        this.onConnectCallback();
                    }
                    resolve();
                });
                
                this.ros.on('error', (error) => {
                    console.error('ROSBridge error:', error);
                    if (this.onErrorCallback) {
                        this.onErrorCallback(error);
                    }
                    reject(error);
                });
                
                this.ros.on('close', () => {
                    this.isConnected = false;
                    console.log('Disconnected from ROSBridge');
                    if (this.onDisconnectCallback) {
                        this.onDisconnectCallback();
                    }
                });
                
            } catch (error) {
                console.error('Failed to connect:', error);
                reject(error);
            }
        });
    }
    
    disconnect() {
        if (this.ros) {
            this.ros.close();
            this.ros = null;
        }
        this.isConnected = false;
    }
    
    setupSubscribers() {
        this.imageListener = new ROSLIB.Topic({
            ros: this.ros,
            name: '/camera/image_compressed',
            messageType: 'sensor_msgs/CompressedImage',
            throttle_rate: 30
        });
        
        this.imageListener.subscribe((message) => {
            if (this.onImageCallback) {
                this.onImageCallback(message);
            }
        });
        
        this.imuListener = new ROSLIB.Topic({
            ros: this.ros,
            name: '/imu/data',
            messageType: 'sensor_msgs/Imu',
            throttle_rate: 10
        });
        
        this.imuListener.subscribe((message) => {
            if (this.onImuCallback) {
                this.onImuCallback(message);
            }
        });
        
        this.lidarListener = new ROSLIB.Topic({
            ros: this.ros,
            name: '/scan',
            messageType: 'sensor_msgs/LaserScan',
            throttle_rate: 5
        });
        
        this.lidarListener.subscribe((message) => {
            if (this.onLidarCallback) {
                this.onLidarCallback(message);
            }
        });
    }
    
    setupPublishers() {
        this.cmdVelPublisher = new ROSLIB.Topic({
            ros: this.ros,
            name: '/cmd_vel',
            messageType: 'geometry_msgs/Twist'
        });
    }
    
    publishCmdVel(linear, angular) {
        if (!this.isConnected || !this.cmdVelPublisher) return;
        
        const twist = new ROSLIB.Message({
            linear: {
                x: linear,
                y: 0,
                z: 0
            },
            angular: {
                x: 0,
                y: 0,
                z: angular
            }
        });
        
        this.cmdVelPublisher.publish(twist);
    }
    
    callService(serviceName, serviceType, request = {}) {
        return new Promise((resolve, reject) => {
            if (!this.isConnected) {
                reject(new Error('Not connected to ROS'));
                return;
            }
            
            const service = new ROSLIB.Service({
                ros: this.ros,
                name: serviceName,
                serviceType: serviceType
            });
            
            const requestMsg = new ROSLIB.ServiceRequest(request);
            
            service.callService(requestMsg, (result) => {
                resolve(result);
            }, (error) => {
                reject(error);
            });
        });
    }
    
    getTopics() {
        return this.callService('/rosapi/topics', 'rosapi/Topics');
    }
    
    getNodeDetails(nodeName) {
        return this.callService('/rosapi/node_details', 'rosapi/NodeDetails', {
            node: nodeName
        });
    }
}
