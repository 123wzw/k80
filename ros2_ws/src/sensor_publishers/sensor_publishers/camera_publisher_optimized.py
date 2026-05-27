#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image, CompressedImage
from std_msgs.msg import Float32, Int32
from cv_bridge import CvBridge
import cv2
import numpy as np
import time
from collections import deque


class OptimizedCameraPublisher(Node):
    def __init__(self):
        super().__init__('optimized_camera_publisher')
        
        self.declare_parameter('camera_index', 0)
        self.declare_parameter('width', 640)
        self.declare_parameter('height', 480)
        self.declare_parameter('base_fps', 30)
        self.declare_parameter('min_fps', 10)
        self.declare_parameter('max_fps', 30)
        self.declare_parameter('base_quality', 80)
        self.declare_parameter('min_quality', 30)
        self.declare_parameter('max_quality', 90)
        self.declare_parameter('enable_adaptive', True)
        self.declare_parameter('target_bitrate_kbps', 1000)
        self.declare_parameter('use_compressed', True)
        self.declare_parameter('low_bandwidth_mode', False)
        self.declare_parameter('enable_frame_skip', True)
        
        camera_index = self.get_parameter('camera_index').value
        self.width = self.get_parameter('width').value
        self.height = self.get_parameter('height').value
        self.base_fps = self.get_parameter('base_fps').value
        self.min_fps = self.get_parameter('min_fps').value
        self.max_fps = self.get_parameter('max_fps').value
        self.base_quality = self.get_parameter('base_quality').value
        self.min_quality = self.get_parameter('min_quality').value
        self.max_quality = self.get_parameter('max_quality').value
        self.enable_adaptive = self.get_parameter('enable_adaptive').value
        self.target_bitrate = self.get_parameter('target_bitrate_kbps').value * 1000
        self.use_compressed = self.get_parameter('use_compressed').value
        self.low_bandwidth_mode = self.get_parameter('low_bandwidth_mode').value
        self.enable_frame_skip = self.get_parameter('enable_frame_skip').value
        
        if self.low_bandwidth_mode:
            self.width = min(self.width, 320)
            self.height = min(self.height, 240)
            self.base_fps = min(self.base_fps, 15)
            self.base_quality = min(self.base_quality, 60)
        
        self.current_quality = self.base_quality
        self.current_fps = self.base_fps
        self.frame_skip_count = 0
        
        self.bridge = CvBridge()
        self.cap = cv2.VideoCapture(camera_index)
        
        if not self.cap.isOpened():
            self.get_logger().error(f'Failed to open camera index {camera_index}')
            self.get_logger().info('Using test pattern instead...')
            self.cap = None
            self.frame_count = 0
        
        if self.cap is not None:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.width)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.height)
            self.cap.set(cv2.CAP_PROP_FPS, self.base_fps)
        
        self.raw_publisher = self.create_publisher(
            Image,
            '/camera/image_raw',
            10
        )
        
        if self.use_compressed:
            self.compressed_publisher = self.create_publisher(
                CompressedImage,
                '/camera/image_compressed',
                10
            )
        
        self.bandwidth_feedback_sub = self.create_subscription(
            Float32,
            '/camera/bandwidth_feedback',
            self.bandwidth_feedback_callback,
            10
        )
        
        self.quality_publisher = self.create_publisher(
            Int32,
            '/camera/current_quality',
            10
        )
        
        self.fps_publisher = self.create_publisher(
            Float32,
            '/camera/current_fps',
            10
        )
        
        self.bitrate_publisher = self.create_publisher(
            Float32,
            '/camera/current_bitrate_kbps',
            10
        )
        
        self.frame_sizes = deque(maxlen=30)
        self.last_publish_time = time.time()
        self.bitrate_estimate = 0
        
        self.timer = self.create_timer(1.0 / self.max_fps, self.publish_frame)
        self.adaptation_timer = self.create_timer(1.0, self.adapt_quality)
        
        self.get_logger().info('Optimized camera publisher started')
        self.get_logger().info(f'Resolution: {self.width}x{self.height}')
        self.get_logger().info(f'Adaptive mode: {"ON" if self.enable_adaptive else "OFF"}')
        self.get_logger().info(f'Low bandwidth mode: {"ON" if self.low_bandwidth_mode else "OFF"}')
    
    def generate_test_pattern(self, width=None, height=None):
        w = width or self.width
        h = height or self.height
        self.frame_count += 1
        frame = np.zeros((h, w, 3), dtype=np.uint8)
        
        center_x = w // 2 + int(100 * np.sin(self.frame_count * 0.05))
        center_y = h // 2 + int(80 * np.cos(self.frame_count * 0.03))
        
        cv2.circle(frame, (center_x, center_y), 50, (0, 255, 0), -1)
        cv2.rectangle(frame, (50, 50), (150, 150), (255, 0, 0), 3)
        cv2.putText(frame, f'Frame: {self.frame_count}', (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
        cv2.putText(frame, f'Q: {int(self.current_quality)} FPS: {int(self.current_fps)}', (10, h - 20),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        
        return frame
    
    def bandwidth_feedback_callback(self, msg):
        if not self.enable_adaptive:
            return
        
        received_kbps = msg.data
        self.get_logger().info(f'Received bandwidth feedback: {received_kbps:.1f} kbps', 
                               throttle_duration_sec=2.0)
        
        if received_kbps < 500:
            self.current_quality = max(self.min_quality, self.current_quality - 10)
            self.current_fps = max(self.min_fps, self.current_fps - 5)
        elif received_kbps < 1000:
            self.current_quality = max(self.min_quality, self.current_quality - 5)
            self.current_fps = max(self.min_fps, self.current_fps - 2)
        elif received_kbps > 3000:
            self.current_quality = min(self.max_quality, self.current_quality + 5)
            self.current_fps = min(self.max_fps, self.current_fps + 2)
        
        self.timer.timer_period_ns = int(1.0 / self.current_fps * 1e9)
    
    def adapt_quality(self):
        if not self.enable_adaptive or len(self.frame_sizes) < 10:
            return
        
        avg_frame_size = sum(self.frame_sizes) / len(self.frame_sizes)
        estimated_bitrate = avg_frame_size * self.current_fps * 8
        
        self.bitrate_estimate = estimated_bitrate / 1000
        
        bitrate_msg = Float32()
        bitrate_msg.data = self.bitrate_estimate
        self.bitrate_publisher.publish(bitrate_msg)
        
        quality_msg = Int32()
        quality_msg.data = int(self.current_quality)
        self.quality_publisher.publish(quality_msg)
        
        fps_msg = Float32()
        fps_msg.data = self.current_fps
        self.fps_publisher.publish(fps_msg)
        
        bitrate_diff = self.target_bitrate - estimated_bitrate
        
        if abs(bitrate_diff) > self.target_bitrate * 0.2:
            if bitrate_diff > 0 and self.current_quality < self.max_quality:
                self.current_quality = min(self.max_quality, self.current_quality + 2)
            elif bitrate_diff < 0 and self.current_quality > self.min_quality:
                self.current_quality = max(self.min_quality, self.current_quality - 2)
            
            self.get_logger().debug(
                f'Bitrate: {estimated_bitrate/1000:.1f} kbps, '
                f'Quality adjusted to: {self.current_quality:.0f}'
            )
    
    def publish_frame(self):
        current_time = time.time()
        time_since_last = current_time - self.last_publish_time
        required_interval = 1.0 / self.current_fps
        
        if self.enable_frame_skip and time_since_last < required_interval * 0.9:
            self.frame_skip_count += 1
            return
        
        self.last_publish_time = current_time
        
        if self.cap is not None:
            ret, frame = self.cap.read()
            if not ret:
                self.get_logger().warning('Failed to read frame', throttle_duration_sec=5.0)
                frame = self.generate_test_pattern()
            else:
                if frame.shape[1] != self.width or frame.shape[0] != self.height:
                    frame = cv2.resize(frame, (self.width, self.height))
        else:
            frame = self.generate_test_pattern()
        
        try:
            raw_msg = self.bridge.cv2_to_imgmsg(frame, encoding='bgr8')
            raw_msg.header.stamp = self.get_clock().now().to_msg()
            raw_msg.header.frame_id = 'camera_link'
            self.raw_publisher.publish(raw_msg)
            
            if self.use_compressed:
                quality = int(self.current_quality)
                _, compressed = cv2.imencode('.jpg', frame, [
                    cv2.IMWRITE_JPEG_QUALITY, quality,
                    cv2.IMWRITE_JPEG_OPTIMIZE, 1
                ])
                
                frame_size = len(compressed)
                self.frame_sizes.append(frame_size)
                
                compressed_msg = CompressedImage()
                compressed_msg.header.stamp = self.get_clock().now().to_msg()
                compressed_msg.header.frame_id = 'camera_link'
                compressed_msg.format = 'jpeg'
                compressed_msg.data = compressed.tobytes()
                self.compressed_publisher.publish(compressed_msg)
                
        except Exception as e:
            self.get_logger().error(f'Error publishing frame: {str(e)}', 
                                   throttle_duration_sec=2.0)
    
    def destroy_node(self):
        if self.cap is not None:
            self.cap.release()
        super().destroy_node()


def main(args=None):
    rclpy.init(args=args)
    node = OptimizedCameraPublisher()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
