#!/usr/bin/env python3
import asyncio
import json
import logging
from typing import Dict, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="WebRTC Signaling Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.robot_peer: Optional[str] = None
        self.client_peers: Dict[str, str] = {}

    async def connect(self, client_id: str, websocket: WebSocket):
        await websocket.accept()
        self.active_connections[client_id] = websocket
        logger.info(f"Client {client_id} connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, client_id: str):
        if client_id in self.active_connections:
            del self.active_connections[client_id]
        if client_id == self.robot_peer:
            self.robot_peer = None
        if client_id in self.client_peers:
            del self.client_peers[client_id]
        logger.info(f"Client {client_id} disconnected. Total connections: {len(self.active_connections)}")

    async def send_personal_message(self, message: dict, client_id: str):
        if client_id in self.active_connections:
            await self.active_connections[client_id].send_json(message)

    async def broadcast(self, message: dict, exclude: str = None):
        for client_id, connection in self.active_connections.items():
            if client_id != exclude:
                await connection.send_json(message)

    def set_robot_peer(self, client_id: str):
        self.robot_peer = client_id
        logger.info(f"Robot peer set to: {client_id}")

    def get_robot_peer(self) -> Optional[str]:
        return self.robot_peer


manager = ConnectionManager()


class OfferRequest(BaseModel):
    sdp: str
    type: str = "offer"


class AnswerRequest(BaseModel):
    sdp: str
    type: str = "answer"


class ICERequest(BaseModel):
    candidate: str
    sdpMid: str
    sdpMLineIndex: int


@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    await manager.connect(client_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            message_type = data.get("type", "unknown")
            
            if message_type == "register_robot":
                manager.set_robot_peer(client_id)
                await manager.send_personal_message({
                    "type": "registered",
                    "role": "robot"
                }, client_id)
                logger.info(f"Robot registered: {client_id}")
                
            elif message_type == "register_client":
                robot_id = manager.get_robot_peer()
                if robot_id:
                    await manager.send_personal_message({
                        "type": "robot_available",
                        "robot_id": robot_id
                    }, client_id)
                await manager.send_personal_message({
                    "type": "registered",
                    "role": "client"
                }, client_id)
                logger.info(f"Client registered: {client_id}")
                
            elif message_type == "offer":
                target = data.get("target")
                if target and target in manager.active_connections:
                    await manager.send_personal_message({
                        "type": "offer",
                        "from": client_id,
                        "sdp": data.get("sdp")
                    }, target)
                    logger.info(f"Offer forwarded from {client_id} to {target}")
                    
            elif message_type == "answer":
                target = data.get("target")
                if target and target in manager.active_connections:
                    await manager.send_personal_message({
                        "type": "answer",
                        "from": client_id,
                        "sdp": data.get("sdp")
                    }, target)
                    logger.info(f"Answer forwarded from {client_id} to {target}")
                    
            elif message_type == "ice_candidate":
                target = data.get("target")
                if target and target in manager.active_connections:
                    await manager.send_personal_message({
                        "type": "ice_candidate",
                        "from": client_id,
                        "candidate": data.get("candidate")
                    }, target)
                    
            elif message_type == "stats":
                await manager.broadcast({
                    "type": "stats_update",
                    "from": client_id,
                    "data": data.get("data", {})
                }, exclude=client_id)
                
            else:
                logger.warning(f"Unknown message type: {message_type} from {client_id}")

    except WebSocketDisconnect:
        manager.disconnect(client_id)
    except Exception as e:
        logger.error(f"Error with client {client_id}: {e}")
        manager.disconnect(client_id)


@app.get("/api/status")
async def get_status():
    return {
        "total_connections": len(manager.active_connections),
        "robot_connected": manager.robot_peer is not None,
        "robot_id": manager.robot_peer,
        "client_count": len([c for c in manager.active_connections if c != manager.robot_peer])
    }


@app.get("/api/connections")
async def get_connections():
    return {
        "connections": list(manager.active_connections.keys()),
        "robot_peer": manager.robot_peer
    }


if __name__ == "__main__":
    import sys
    
    host = "0.0.0.0"
    port = 8765
    
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    
    print("=" * 50)
    print("  WebRTC Signaling Server")
    print("=" * 50)
    print(f"  Listening on: ws://{host}:{port}")
    print(f"  Status API: http://{host}:{port}/api/status")
    print("=" * 50)
    print()
    
    uvicorn.run(app, host=host, port=port, log_level="info")
