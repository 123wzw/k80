#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import CompressedImage
from cv_bridge import CvBridge
import cv2
import numpy as np
import asyncio
import threading
import websockets
import json
import logging
from aiortc import RTCPeerConnection, RTCSessionDescription, VideoStreamTrack
from av import VideoFrame

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger('webrtc_bridge')


class ROSVideoTrack(VideoStreamTrack):
    def __init__(self):
        super().__init__()
        self.frame = None
        self.frame_lock = threading.Lock()
        self.frame_count = 0

    def update_frame(self, cv_image):
        with self.frame_lock:
            self.frame = cv_image

    async def recv(self):
        pts, time_base = await self.next_timestamp()
        
        with self.frame_lock:
            if self.frame is None:
                frame = np.zeros((480, 640, 3), dtype=np.uint8)
            else:
                frame = self.frame.copy()
        
        img = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        video_frame = VideoFrame.from_ndarray(img, format="rgb24")
        video_frame.pts = pts
        video_frame.time_base = time_base
        
        return video_frame


class WebRTCBridge(Node):
    def __init__(self):
        super().__init__('webrtc_bridge')
        
        self.declare_parameter('signaling_server', 'ws://localhost:8765')
        self.declare_parameter('robot_id', 'robot_001')
        self.declare_parameter('camera_topic', '/camera/image_compressed')
        
        self.signaling_server = self.get_parameter('signaling_server').value
        self.robot_id = self.get_parameter('robot_id').value
        self.camera_topic = self.get_parameter('camera_topic').value
        
        self.bridge = CvBridge()
        self.video_track = ROSVideoTrack()
        self.pc = None
        self.websocket = None
        self.running = True
        
        self.image_sub = self.create_subscription(
            CompressedImage,
            self.camera_topic,
            self.image_callback,
            10
        )
        
        self.loop = asyncio.new_event_loop()
        self.webrtc_thread = threading.Thread(target=self.run_webrtc, daemon=True)
        self.webrtc_thread.start()
        
        self.get_logger().info(f'WebRTC Bridge started')
        self.get_logger().info(f'Signaling server: {self.signaling_server}')
        self.get_logger().info(f'Robot ID: {self.robot_id}')

    def image_callback(self, msg):
        try:
            np_arr = np.frombuffer(msg.data, np.uint8)
            cv_image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if cv_image is not None:
                self.video_track.update_frame(cv_image)
        except Exception as e:
            self.get_logger().error(f'Error decoding image: {str(e)}', throttle_duration_sec=2.0)

    def run_webrtc(self):
        asyncio.set_event_loop(self.loop)
        self.loop.run_until_complete(self.connect_signaling())

    async def connect_signaling(self):
        retry_count = 0
        max_retries = 10
        
        while self.running:
            try:
                self.get_logger().info(f'Connecting to signaling server (attempt {retry_count + 1})...')
                
                async with websockets.connect(self.signaling_server) as websocket:
                    self.websocket = websocket
                    retry_count = 0
                    
                    await websocket.send(json.dumps({
                        "type": "register_robot",
                        "robot_id": self.robot_id
                    }))
                    
                    self.get_logger().info('Connected to signaling server')
                    
                    async for message in websocket:
                        try:
                            data = json.loads(message)
                            await self.handle_signaling_message(data)
                        except json.JSONDecodeError:
                            logger.error(f'Invalid JSON: {message}')
                            
            except Exception as e:
                self.get_logger().error(f'Signaling connection error: {str(e)}')
                retry_count += 1
                if retry_count >= max_retries:
                    self.get_logger().error('Max retries reached, waiting 30s...')
                    await asyncio.sleep(30)
                    retry_count = 0
                else:
                    await asyncio.sleep(5)

    async def handle_signaling_message(self, data):
        msg_type = data.get('type')
        
        if msg_type == 'offer':
            await self.handle_offer(data)
        elif msg_type == 'answer':
            await self.handle_answer(data)
        elif msg_type == 'ice_candidate':
            await self.handle_ice_candidate(data)
        elif msg_type == 'registered':
            logger.info('Successfully registered as robot')

    async def handle_offer(self, data):
        self.get_logger().info(f'Received offer from {data.get("from")}')
        
        if self.pc:
            await self.pc.close()
        
        self.pc = RTCPeerConnection({
            'iceServers': [
                {'urls': 'stun:stun.l.google.com:19302'},
                {'urls': 'stun:stun1.l.google.com:19302'}
            ]
        })
        
        self.pc.addTrack(self.video_track)
        
        @self.pc.on('icecandidate')
        async def on_icecandidate(candidate):
            if candidate and self.websocket:
                await self.websocket.send(json.dumps({
                    'type': 'ice_candidate',
                    'target': data.get('from'),
                    'candidate': candidate.toJSON() if hasattr(candidate, 'toJSON') else str(candidate)
                }))
        
        @self.pc.on('connectionstatechange')
        async def on_connectionstatechange():
            self.get_logger().info(f'Connection state: {self.pc.connectionState}')
        
        offer = RTCSessionDescription(sdp=data['sdp'], type='offer')
        await self.pc.setRemoteDescription(offer)
        
        answer = await self.pc.createAnswer()
        await self.pc.setLocalDescription(answer)
        
        if self.websocket:
            await self.websocket.send(json.dumps({
                'type': 'answer',
                'target': data.get('from'),
                'sdp': self.pc.localDescription.sdp
            }))
            self.get_logger().info('Sent answer')

    async def handle_answer(self, data):
        if self.pc:
            answer = RTCSessionDescription(sdp=data['sdp'], type='answer')
            await self.pc.setRemoteDescription(answer)
            self.get_logger().info('Set remote description')

    async def handle_ice_candidate(self, data):
        if self.pc and data.get('candidate'):
            try:
                from aiortc import RTCIceCandidate
                candidate = RTCIceCandidate.fromJSON(data['candidate'])
                await self.pc.addIceCandidate(candidate)
            except Exception as e:
                logger.error(f'Error adding ICE candidate: {e}')

    def destroy_node(self):
        self.running = False
        if self.pc:
            self.loop.call_soon_threadsafe(
                lambda: asyncio.create_task(self.pc.close())
            )
        if self.websocket:
            self.loop.call_soon_threadsafe(
                lambda: asyncio.create_task(self.websocket.close())
            )
        super().destroy_node()


def main(args=None):
    rclpy.init(args=args)
    node = WebRTCBridge()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
