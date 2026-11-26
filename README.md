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

This prototype demonstrates general computer-vision building blocks—person detection, fixed region-of-interest checks, and a temporally decaying activity visualization. These ideas may be useful when prototyping:

1. **Temporary restricted zones:** flagging detected people whose centers enter a configured image region.
2. **Facility occupancy awareness:** visualizing where detections repeatedly occur in a camera view.
3. **Industrial hazard-zone demonstrations:** showing how a camera-based zone alert might be presented to an operator.

These are illustrative use cases, not validated deployments. No specific IEEE or Wiley paper, dataset, or evaluation was supplied for this project, so PerimeterAI does **not** claim to implement or reproduce a particular publication. The heatmap is a simple decaying accumulation of detections; it is not person tracking, calibrated density estimation, or crowd-flow analysis.

## Run locally

### Backend with Python

Python 3.10 is required. From the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --host 127.0.0.1 --port 8080
```

The first launch downloads the YOLOv8n-seg weights. Check the health endpoint:

```bash
curl http://127.0.0.1:8080/health
```

### Frontend

The default WebSocket URL in `frontend/app.js` is `ws://localhost:8080/ws`. In a second terminal, from the project root, serve the frontend:

```bash
python3 -m http.server 5500 --directory frontend
```

Open [http://localhost:5500](http://localhost:5500), press **Start monitoring**, and allow camera access.

### Backend with Docker

Build and run the inference API:

```bash
docker build -t perimeter-ai:latest .
docker run --rm -p 8080:8080 perimeter-ai:latest
```

Serve the frontend separately using the command above. The browser needs permission to use the camera; `localhost` is considered a secure context by modern browsers.

## AWS deployment outline

1. Create an ECR repository named `perimeter-ai` and an EC2 instance.
2. Configure AWS CLI credentials and install Docker on the machine used to build and push the image.
3. Make the helper executable: `chmod +x deploy/push_to_ecr.sh`.
4. Push the image: `./deploy/push_to_ecr.sh <aws-region> <ecr-repo-uri>`.
5. On EC2, authenticate to ECR, pull the image, and run it with port 8080 exposed.
6. Host the frontend separately and set `WS_URL` in `frontend/app.js` to the backend's secure `wss://` endpoint.
7. Restrict inbound network access. Do not expose the unauthenticated WebSocket endpoint to the public internet as a production service.

CPU inference can run on a general-purpose instance such as `t3.large`; a GPU instance such as `g5.xlarge` needs a compatible NVIDIA container runtime and CUDA-enabled PyTorch setup. The included ECR script pushes an image; it does not provision AWS resources, configure TLS, or host the frontend.

## Configuration and limitations

- The browser center-crops and sends frames at 640 × 480, so the zone is a fixed rectangle in those **image pixel coordinates**; adjust `ZONE` in `backend/main.py` for a different camera framing.
- The browser's `WS_URL` defaults to local development. Use `wss://` when serving the frontend over HTTPS.
- CORS is permissive and the WebSocket has no authentication. Add access controls and TLS termination before any network deployment.
- The count is per-frame detections, not unique people. This project has no multi-object tracker, persistent event store, SQL database, or TypeScript frontend.
- Detection quality, latency, and heatmap interpretation have not been independently evaluated. Do not use the prototype as a certified alarm or sole means of worker protection.
