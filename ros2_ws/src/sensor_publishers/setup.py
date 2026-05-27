from setuptools import setup
from glob import glob
import os

package_name = 'sensor_publishers'

setup(
    name=package_name,
    version='1.0.0',
    packages=[package_name],
    data_files=[
        ('share/ament_index/resource_index/packages',
            ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
        (os.path.join('share', package_name, 'launch'), glob('launch/*.py')),
    ],
    install_requires=['setuptools'],
    zip_safe=True,
    maintainer='Developer',
    maintainer_email='developer@example.com',
    description='ROS2 package for publishing sensor data',
    license='Apache-2.0',
    tests_require=['pytest'],
    entry_points={
        'console_scripts': [
            'camera_publisher = sensor_publishers.camera_publisher:main',
            'camera_publisher_optimized = sensor_publishers.camera_publisher_optimized:main',
            'imu_publisher = sensor_publishers.imu_publisher:main',
            'lidar_publisher = sensor_publishers.lidar_publisher:main',
        ],
    },
)
