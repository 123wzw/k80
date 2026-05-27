import os
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch_ros.actions import Node
from launch.actions import IncludeLaunchDescription, DeclareLaunchArgument
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch.conditions import IfCondition


def generate_launch_description():
    use_sim_time = LaunchConfiguration('use_sim_time', default='false')
    enable_camera = LaunchConfiguration('enable_camera', default='true')
    enable_imu = LaunchConfiguration('enable_imu', default='true')
    enable_lidar = LaunchConfiguration('enable_lidar', default='true')
    enable_rosbridge = LaunchConfiguration('enable_rosbridge', default='true')
    enable_webrtc = LaunchConfiguration('enable_webrtc', default='true')
    
    signaling_server = LaunchConfiguration('signaling_server', 
                                           default='ws://localhost:8765')
    robot_id = LaunchConfiguration('robot_id', default='robot_001')
    
    config_dir = os.path.join(
        get_package_share_directory('sensor_publishers'),
        '..', '..', '..', '..', 'config'
    )
    params_file = os.path.join(config_dir, 'params.yaml')
    
    ld = LaunchDescription()
    
    ld.add_action(DeclareLaunchArgument(
        'use_sim_time',
        default_value='false',
        description='Use simulation time'
    ))
    ld.add_action(DeclareLaunchArgument(
        'enable_camera',
        default_value='true',
        description='Enable camera publisher'
    ))
    ld.add_action(DeclareLaunchArgument(
        'enable_imu',
        default_value='true',
        description='Enable IMU publisher'
    ))
    ld.add_action(DeclareLaunchArgument(
        'enable_lidar',
        default_value='true',
        description='Enable LiDAR publisher'
    ))
    ld.add_action(DeclareLaunchArgument(
        'enable_rosbridge',
        default_value='true',
        description='Enable rosbridge server for control commands'
    ))
    ld.add_action(DeclareLaunchArgument(
        'enable_webrtc',
        default_value='true',
        description='Enable WebRTC video bridge'
    ))
    ld.add_action(DeclareLaunchArgument(
        'signaling_server',
        default_value='ws://localhost:8765',
        description='WebRTC signaling server URL'
    ))
    ld.add_action(DeclareLaunchArgument(
        'robot_id',
        default_value='robot_001',
        description='Robot ID for WebRTC connection'
    ))
    
    camera_node = Node(
        package='sensor_publishers',
        executable='camera_publisher_optimized',
        name='camera_publisher',
        parameters=[
            params_file, 
            {'use_sim_time': use_sim_time},
            {'enable_adaptive': True},
            {'target_bitrate_kbps': 2000}
        ],
        output='screen',
        condition=IfCondition(enable_camera)
    )
    ld.add_action(camera_node)
    
    imu_node = Node(
        package='sensor_publishers',
        executable='imu_publisher',
        name='imu_publisher',
        parameters=[params_file, {'use_sim_time': use_sim_time}],
        output='screen',
        condition=IfCondition(enable_imu)
    )
    ld.add_action(imu_node)
    
    lidar_node = Node(
        package='sensor_publishers',
        executable='lidar_publisher',
        name='lidar_publisher',
        parameters=[params_file, {'use_sim_time': use_sim_time}],
        output='screen',
        condition=IfCondition(enable_lidar)
    )
    ld.add_action(lidar_node)
    
    cmd_vel_bridge_node = Node(
        package='robot_bridge',
        executable='cmd_vel_bridge',
        name='cmd_vel_bridge',
        parameters=[params_file, {'use_sim_time': use_sim_time}],
        output='screen'
    )
    ld.add_action(cmd_vel_bridge_node)
    
    webrtc_bridge_node = Node(
        package='robot_bridge',
        executable='webrtc_bridge',
        name='webrtc_bridge',
        parameters=[
            {'use_sim_time': use_sim_time},
            {'signaling_server': signaling_server},
            {'robot_id': robot_id},
            {'camera_topic': '/camera/image_compressed'}
        ],
        output='screen',
        condition=IfCondition(enable_webrtc)
    )
    ld.add_action(webrtc_bridge_node)
    
    rosbridge_launch = IncludeLaunchDescription(
        PythonLaunchDescriptionSource([
            os.path.join(
                get_package_share_directory('rosbridge_server'),
                'launch',
                'rosbridge_websocket_launch.xml'
            )
        ]),
        launch_arguments={
            'use_sim_time': use_sim_time,
            'port': '9090',
            'address': '0.0.0.0'
        }.items(),
        condition=IfCondition(enable_rosbridge)
    )
    ld.add_action(rosbridge_launch)
    
    return ld
