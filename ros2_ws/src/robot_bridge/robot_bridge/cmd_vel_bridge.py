#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
from geometry_msgs.msg import Twist
from std_msgs.msg import String


class CmdVelBridge(Node):
    def __init__(self):
        super().__init__('cmd_vel_bridge')
        
        self.declare_parameter('cmd_vel_topic', '/cmd_vel')
        self.declare_parameter('max_linear_speed', 1.0)
        self.declare_parameter('max_angular_speed', 1.5)
        
        cmd_vel_topic = self.get_parameter('cmd_vel_topic').value
        self.max_linear_speed = self.get_parameter('max_linear_speed').value
        self.max_angular_speed = self.get_parameter('max_angular_speed').value
        
        self.subscription = self.create_subscription(
            Twist,
            cmd_vel_topic,
            self.cmd_vel_callback,
            10
        )
        
        self.status_publisher = self.create_publisher(
            String,
            '/robot_status',
            10
        )
        
        self.current_linear = 0.0
        self.current_angular = 0.0
        self.last_cmd_time = self.get_clock().now()
        
        self.watchdog_timer = self.create_timer(0.5, self.watchdog_check)
        
        self.get_logger().info('CmdVel bridge started')
        self.get_logger().info(f'Max linear speed: {self.max_linear_speed} m/s')
        self.get_logger().info(f'Max angular speed: {self.max_angular_speed} rad/s')
    
    def clamp(self, value, min_val, max_val):
        return max(min_val, min(max_val, value))
    
    def cmd_vel_callback(self, msg):
        self.last_cmd_time = self.get_clock().now()
        
        linear_x = self.clamp(msg.linear.x, -self.max_linear_speed, self.max_linear_speed)
        linear_y = self.clamp(msg.linear.y, -self.max_linear_speed, self.max_linear_speed)
        linear_z = self.clamp(msg.linear.z, -self.max_linear_speed, self.max_linear_speed)
        
        angular_x = self.clamp(msg.angular.x, -self.max_angular_speed, self.max_angular_speed)
        angular_y = self.clamp(msg.angular.y, -self.max_angular_speed, self.max_angular_speed)
        angular_z = self.clamp(msg.angular.z, -self.max_angular_speed, self.max_angular_speed)
        
        self.current_linear = linear_x
        self.current_angular = angular_z
        
        self.get_logger().info(
            f'Received cmd_vel - linear: {linear_x:.2f} m/s, angular: {angular_z:.2f} rad/s',
            throttle_duration_sec=0.5
        )
        
        status_msg = String()
        status_msg.data = f'Moving - linear: {linear_x:.2f}, angular: {angular_z:.2f}'
        self.status_publisher.publish(status_msg)
    
    def watchdog_check(self):
        now = self.get_clock().now()
        time_since_last_cmd = (now - self.last_cmd_time).nanoseconds / 1e9
        
        if time_since_last_cmd > 1.0:
            if self.current_linear != 0.0 or self.current_angular != 0.0:
                self.get_logger().warning('Watchdog timeout - stopping robot')
                self.current_linear = 0.0
                self.current_angular = 0.0
                
                status_msg = String()
                status_msg.data = 'Stopped (watchdog timeout)'
                self.status_publisher.publish(status_msg)


def main(args=None):
    rclpy.init(args=args)
    node = CmdVelBridge()
    
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == '__main__':
    main()
