#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image, CompressedImage
from cv_bridge import CvBridge
import cv2
import numpy as np


class CameraPublisher(Node):
    def __init__(self):
        super().__init__('camera_publisher')
        
        self.declare_parameter('camera_index', 0)
        self.declare_parameter('width', 640)
        self.declare_parameter('height', 480)
        self.declare_parameter('fps', 30)
        self.declare_parameter('use_compressed', True)
        
        camera_index = self.get_parameter('camera_index').value
        width = self.get_parameter('width').value
        height = self.get_parameter('height').value
        fps = self.get_parameter('fps').value
        self.use_compressed = self.get_parameter('use_compressed').value
        
        self.bridge = CvBridge()
        self.cap = cv2.VideoCapture(camera_index)
        
        if not self.cap.isOpened():
            self.get_logger().error(f'Failed to open camera index {camera_index}')
            self.get_logger().info('Using test pattern instead...')
            self.cap = None
            self.frame_count = 0
        
        if self.cap is not None:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
            self.cap.set(cv2.CAP_PROP_FPS, fps)
        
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
        
        self.timer = self.create_timer(1.0 / fps, self.publish_frame)
        self.get_logger().info('Camera publisher started')
    
    def generate_test_pattern(self, width=640, height=480):
        self.frame_count += 1
        frame = np.zeros((height, width, 3), dtype=np.uint8)
        
        center_x = width // 2 + int(100 * np.sin(self.frame_count * 0.05))
        center_y = height // 2 + int(80 * np.cos(self.frame_count * 0.03))
        
        cv2.circle(frame, (center_x, center_y), 50, (0, 255, 0), -1)
        cv2.rectangle(frame, (50, 50), (150, 150), (255, 0, 0), 3)
        cv2.putText(frame, f'Frame: {self.frame_count}', (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
        cv2.putText(frame, 'Test Pattern', (10, height - 20),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 255), 2)
        
        return frame
    
    def publish_frame(self):
        if self.cap is not None:
            ret, frame = self.cap.read()
            if not ret:
                self.get_logger().warning('Failed to read frame')
                frame = self.generate_test_pattern()
        else:
            frame = self.generate_test_pattern()
        
        try:
            raw_msg = self.bridge.cv2_to_imgmsg(frame, encoding='bgr8')
            raw_msg.header.stamp = self.get_clock().now().to_msg()
            raw_msg.header.frame_id = 'camera_link'
            self.raw_publisher.publish(raw_msg)
            
            if self.use_compressed:
                _, compressed = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
                compressed_msg = CompressedImage()
                compressed_msg.header.stamp = self.get_clock().now().to_msg()
                compressed_msg.header.frame_id = 'camera_link'
                compressed_msg.format = 'jpeg'
                compressed_msg.data = compressed.tobytes()
                self.compressed_publisher.publish(compressed_msg)
                
        except Exception as e:
            self.get_logger().error(f'Error publishing frame: {str(e)}')
    
    def destroy_node(self):
        if self.cap is not None:
            self.cap.release()
        super().destroy_node()


def main(args=None):
    rclpy.init(args=args)
    node = CameraPublisher()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
