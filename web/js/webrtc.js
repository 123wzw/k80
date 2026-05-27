class WebRTCManager {
    constructor(videoElement, options = {}) {
        this.videoElement = videoElement;
        this.peerConnection = null;
        this.localStream = null;
        this.remoteStream = null;
        
        this.signalingCallback = options.onSignalingMessage || null;
        this.onStreamCallback = options.onStream || null;
        this.onErrorCallback = options.onError || null;
        
        this.configuration = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        };
        
        this.dataChannel = null;
    }
    
    async createOffer() {
        try {
            this.peerConnection = new RTCPeerConnection(this.configuration);
            
            this.peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE candidate:', event.candidate);
                }
            };
            
            this.peerConnection.ontrack = (event) => {
                console.log('Received remote track');
                this.remoteStream = event.streams[0];
                this.videoElement.srcObject = this.remoteStream;
                
                if (this.onStreamCallback) {
                    this.onStreamCallback(this.remoteStream);
                }
            };
            
            this.peerConnection.onconnectionstatechange = () => {
                console.log('Connection state:', this.peerConnection.connectionState);
            };
            
            this.peerConnection.oniceconnectionstatechange = () => {
                console.log('ICE state:', this.peerConnection.iceConnectionState);
            };
            
            const offer = await this.peerConnection.createOffer();
            await this.peerConnection.setLocalDescription(offer);
            
            console.log('Created offer:', offer);
            return offer;
            
        } catch (error) {
            console.error('Error creating offer:', error);
            if (this.onErrorCallback) {
                this.onErrorCallback(error);
            }
            throw error;
        }
    }
    
    async handleAnswer(answer) {
        try {
            await this.peerConnection.setRemoteDescription(
                new RTCSessionDescription(answer)
            );
            console.log('Remote description set');
        } catch (error) {
            console.error('Error handling answer:', error);
            throw error;
        }
    }
    
    async handleOffer(offer) {
        try {
            this.peerConnection = new RTCPeerConnection(this.configuration);
            
            this.peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE candidate:', event.candidate);
                }
            };
            
            this.peerConnection.ontrack = (event) => {
                console.log('Received remote track');
                this.remoteStream = event.streams[0];
                this.videoElement.srcObject = this.remoteStream;
                
                if (this.onStreamCallback) {
                    this.onStreamCallback(this.remoteStream);
                }
            };
            
            await this.peerConnection.setRemoteDescription(
                new RTCSessionDescription(offer)
            );
            
            const answer = await this.peerConnection.createAnswer();
            await this.peerConnection.setLocalDescription(answer);
            
            return answer;
            
        } catch (error) {
            console.error('Error handling offer:', error);
            throw error;
        }
    }
    
    addIceCandidate(candidate) {
        return this.peerConnection.addIceCandidate(
            new RTCIceCandidate(candidate)
        );
    }
    
    createDataChannel(label) {
        this.dataChannel = this.peerConnection.createDataChannel(label);
        
        this.dataChannel.onopen = () => {
            console.log('Data channel opened');
        };
        
        this.dataChannel.onmessage = (event) => {
            console.log('Received data:', event.data);
        };
        
        this.dataChannel.onclose = () => {
            console.log('Data channel closed');
        };
        
        return this.dataChannel;
    }
    
    sendData(data) {
        if (this.dataChannel && this.dataChannel.readyState === 'open') {
            this.dataChannel.send(data);
        }
    }
    
    close() {
        if (this.peerConnection) {
            this.peerConnection.close();
            this.peerConnection = null;
        }
        if (this.videoElement) {
            this.videoElement.srcObject = null;
        }
    }
}
