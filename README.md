# PerimeterAI — Industrial Safety & Crowd Analytics (YOLOv8 + AWS)

**Industrial Safety & Crowd Analytics System** — a real-time computer-vision prototype that streams browser camera frames to a YOLOv8 segmentation backend, highlights people entering a configured region, and visualizes recent detection activity as a heatmap.

> **Prototype status:** This project is intended for demonstration and experimentation, not as a certified industrial safety system. It does not provide identity tracking, crowd-flow estimation, SQL storage, or a deployed AWS endpoint. Do not rely on it as the sole safety control.

## Features

- Detect people (COCO class `0`) with `yolov8n-seg.pt`.
- Check each detection's center against Zone A (`[200, 100, 600, 400]` pixels).
- Draw green boxes outside the zone and red boxes for detections inside it.
- Accumulate and decay a spatial activity heatmap over recent frames.
- Stream the people count, intrusion state, event changes, and annotated JPEG frames to the dashboard over WebSocket.
- Package the inference backend in Docker and provide a helper to push its image to Amazon ECR.

## Dashboard

The PerimeterAI interface includes a live annotated feed, people count, intrusion warning, zone status, heatmap legend, and a timestamped event console. The browser camera is started only after the user presses **Start monitoring** and grants camera access.

## Architecture

```text
Browser camera
    │ JPEG frames
    ▼
FastAPI WebSocket ── YOLOv8n-seg person inference
    │ analytics JSON, then annotated JPEG for each frame
    ▼
PerimeterAI dashboard
```

For each processed frame, the server sends one JSON analytics message followed by one binary JPEG message. The frontend consumes both to update metrics and draw the annotated image.

## Research & Real-World Use Cases
