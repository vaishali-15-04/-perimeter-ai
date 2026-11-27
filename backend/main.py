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

            intrusion = any(person[6] for person in people)
            heatmap_intensity = np.clip(heatmap * 32, 0, 255).astype(np.uint8)
            heatmap_color = cv2.applyColorMap(heatmap_intensity, cv2.COLORMAP_JET)
            blended = cv2.addWeighted(annotated, 0.7, heatmap_color, 0.3, 0)
            heatmap_mask = cv2.threshold(
                heatmap_intensity, 1, 255, cv2.THRESH_BINARY
            )[1]
            cv2.copyTo(blended, heatmap_mask, annotated)

            zone_color = (0, 0, 255) if intrusion else (60, 220, 120)
            cv2.rectangle(
                annotated,
                (ZONE[0], ZONE[1]),
                (ZONE[2], ZONE[3]),
                zone_color,
                4 if intrusion else 2,
            )

            for x1, y1, x2, y2, _, _, inside_zone in people:
                color = (0, 0, 255) if inside_zone else (60, 220, 120)
                thickness = 4 if inside_zone else 2
                top_left = (int(x1), int(y1))
                bottom_right = (int(x2), int(y2))
                cv2.rectangle(annotated, top_left, bottom_right, color, thickness)
                cv2.putText(
                    annotated,
                    "PERSON",
                    (top_left[0], max(24, top_left[1] - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.65,
                    color,
                    2,
                    cv2.LINE_AA,
                )

            banner_color = (0, 0, 190) if intrusion else (35, 75, 55)
            banner_text = (
                "ALERT: ZONE INTRUSION!" if intrusion else "ZONE A: CLEAR"
            )
            cv2.rectangle(annotated, (12, 12), (340, 82), banner_color, -1)
            cv2.putText(
                annotated,
                f"People: {len(people)}",
                (24, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.72,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )
            cv2.putText(
                annotated,
                banner_text,
                (24, 68),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.56,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )

            events = []
            if intrusion and not previous_intrusion:
                events.append("ALERT: Intrusion detected in Zone A")
            elif previous_intrusion and not intrusion:
                events.append("Zone A intrusion cleared")
            if len(people) != previous_people_count:
                events.append(f"People count changed: {len(people)}")
            previous_intrusion = intrusion
            previous_people_count = len(people)

            ok, encoded = cv2.imencode(
                ".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 80]
            )
            if not ok:
                print("Failed to encode annotated frame")
                continue

            await websocket.send_json(
                {
                    "type": "analytics",
                    "people_count": len(people),
                    "intrusion": intrusion,
                    "zone": ZONE,
                    "events": events,
                }
            )
            await websocket.send_bytes(encoded.tobytes())
    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as error:
        print(f"WebSocket processing error: {error}")
