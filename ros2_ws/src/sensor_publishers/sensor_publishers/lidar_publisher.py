#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import LaserScan
import math
import random


class LidarPublisher(Node):
    def __init__(self):
        super().__init__('lidar_publisher')
        
        self.declare_parameter('frame_id', 'laser_link')
        self.declare_parameter('publish_rate', 10.0)
        self.declare_parameter('num_readings', 360)
        self.declare_parameter('min_angle', -math.pi)
        self.declare_parameter('max_angle', math.pi)
        self.declare_parameter('min_range', 0.1)
        self.declare_parameter('max_range', 10.0)
        
        self.frame_id = self.get_parameter('frame_id').value
        publish_rate = self.get_parameter('publish_rate').value
        self.num_readings = self.get_parameter('num_readings').value
        self.min_angle = self.get_parameter('min_angle').value
        self.max_angle = self.get_parameter('max_angle').value
        self.min_range = self.get_parameter('min_range').value
        self.max_range = self.get_parameter('max_range').value
        
        self.publisher = self.create_publisher(
            LaserScan,
            '/scan',
            10
        )
        
        self.timer = self.create_timer(1.0 / publish_rate, self.publish_scan)
        self.scan_count = 0
        self.get_logger().info('LiDAR publisher started')
    
    def publish_scan(self):
        self.scan_count += 1
        
        scan_msg = LaserScan()
        scan_msg.header.stamp = self.get_clock().now().to_msg()
        scan_msg.header.frame_id = self.frame_id
        
        scan_msg.angle_min = self.min_angle
        scan_msg.angle_max = self.max_angle
        scan_msg.angle_increment = (self.max_angle - self.min_angle) / self.num_readings
        scan_msg.time_increment = 0.0
        scan_msg.scan_time = 0.1
        scan_msg.range_min = self.min_range
        scan_msg.range_max = self.max_range
        
        ranges = []
        intensities = []
        
        for i in range(self.num_readings):
            angle = self.min_angle + i * scan_msg.angle_increment
            base_range = 5.0 + 2.0 * math.sin(angle * 3 + self.scan_count * 0.1)
            noise = random.uniform(-0.1, 0.1)
            r = max(self.min_range, min(self.max_range, base_range + noise))
            
            if random.random() < 0.02:
                ranges.append(float('inf'))
            else:
                ranges.append(r)
            
            intensities.append(random.uniform(100, 500))
        
        scan_msg.ranges = ranges
        scan_msg.intensities = intensities
        
        self.publisher.publish(scan_msg)


def main(args=None):
    rclpy.init(args=args)
    node = LidarPublisher()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
