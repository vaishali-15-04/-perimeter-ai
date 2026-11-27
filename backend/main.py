import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO

app = FastAPI(title="PerimeterAI — Industrial Safety & Crowd Analytics")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = YOLO("yolov8n-seg.pt")
ZONE = [200, 100, 600, 400]
HEATMAP_DECAY = 0.96


@app.get("/health")
def health():
    return {"status": "ok"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected")
    heatmap = None
    previous_intrusion = False
    previous_people_count = 0

    try:
        while True:
            data = await websocket.receive_bytes()
            frame_data = np.frombuffer(data, dtype=np.uint8)
            frame = cv2.imdecode(frame_data, cv2.IMREAD_COLOR)
            if frame is None:
                print("Failed to decode incoming frame")
                continue

            height, width = frame.shape[:2]
            if heatmap is None or heatmap.shape != (height, width):
                heatmap = np.zeros((height, width), dtype=np.float32)

            result = model(frame, classes=[0], verbose=False)[0]
            annotated = result.plot(boxes=False, labels=False)
            heatmap *= HEATMAP_DECAY

            people = []
            if result.boxes is not None:
                boxes = result.boxes.xyxy.cpu().numpy()
                for x1, y1, x2, y2 in boxes:
                    center_x = int((x1 + x2) / 2)
                    center_y = int((y1 + y2) / 2)
                    inside_zone = (
                        ZONE[0] <= center_x <= ZONE[2]
                        and ZONE[1] <= center_y <= ZONE[3]
                    )
                    people.append((x1, y1, x2, y2, center_x, center_y, inside_zone))
                    cv2.circle(heatmap, (center_x, center_y), 20, 1.0, -1)

