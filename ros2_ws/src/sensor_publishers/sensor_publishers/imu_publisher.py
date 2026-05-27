#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Imu
from geometry_msgs.msg import Vector3
import math
import time


class IMUPublisher(Node):
    def __init__(self):
        super().__init__('imu_publisher')
        
        self.declare_parameter('frame_id', 'imu_link')
        self.declare_parameter('publish_rate', 50.0)
        
        self.frame_id = self.get_parameter('frame_id').value
        publish_rate = self.get_parameter('publish_rate').value
        
        self.publisher = self.create_publisher(
            Imu,
            '/imu/data',
            10
        )
        
        self.timer = self.create_timer(1.0 / publish_rate, self.publish_imu)
        self.start_time = time.time()
        self.get_logger().info('IMU publisher started')
    
    def publish_imu(self):
        current_time = time.time() - self.start_time
        
        imu_msg = Imu()
        imu_msg.header.stamp = self.get_clock().now().to_msg()
        imu_msg.header.frame_id = self.frame_id
        
        roll = 0.1 * math.sin(current_time * 2.0)
        pitch = 0.05 * math.cos(current_time * 1.5)
        yaw = current_time * 0.1
        
        imu_msg.orientation.x = math.sin(roll/2) * math.cos(pitch/2) * math.cos(yaw/2) - math.cos(roll/2) * math.sin(pitch/2) * math.sin(yaw/2)
        imu_msg.orientation.y = math.cos(roll/2) * math.sin(pitch/2) * math.cos(yaw/2) + math.sin(roll/2) * math.cos(pitch/2) * math.sin(yaw/2)
        imu_msg.orientation.z = math.cos(roll/2) * math.cos(pitch/2) * math.sin(yaw/2) - math.sin(roll/2) * math.sin(pitch/2) * math.cos(yaw/2)
        imu_msg.orientation.w = math.cos(roll/2) * math.cos(pitch/2) * math.cos(yaw/2) + math.sin(roll/2) * math.sin(pitch/2) * math.sin(yaw/2)
        
        imu_msg.angular_velocity.x = 0.2 * math.cos(current_time * 3.0)
        imu_msg.angular_velocity.y = 0.1 * math.sin(current_time * 2.5)
        imu_msg.angular_velocity.z = 0.05 * math.cos(current_time * 1.0)
        
        imu_msg.linear_acceleration.x = 0.01 * math.sin(current_time * 5.0)
        imu_msg.linear_acceleration.y = 0.01 * math.cos(current_time * 4.0)
        imu_msg.linear_acceleration.z = 9.81 + 0.02 * math.sin(current_time * 3.0)
        
        for i in range(9):
            imu_msg.orientation_covariance[i] = 0.0
            imu_msg.angular_velocity_covariance[i] = 0.0
            imu_msg.linear_acceleration_covariance[i] = 0.0
        imu_msg.orientation_covariance[0] = 0.01
        imu_msg.orientation_covariance[4] = 0.01
        imu_msg.orientation_covariance[8] = 0.01
        imu_msg.angular_velocity_covariance[0] = 0.001
        imu_msg.angular_velocity_covariance[4] = 0.001
        imu_msg.angular_velocity_covariance[8] = 0.001
        imu_msg.linear_acceleration_covariance[0] = 0.01
        imu_msg.linear_acceleration_covariance[4] = 0.01
        imu_msg.linear_acceleration_covariance[8] = 0.01
        
        self.publisher.publish(imu_msg)


def main(args=None):
    rclpy.init(args=args)
    node = IMUPublisher()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
