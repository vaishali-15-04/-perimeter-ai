// Use localhost for development; replace this with the deployed WSS endpoint for HTTPS hosting.
const WS_URL = 'ws://localhost:8080/ws';

const video = document.getElementById('inputVideo');
const outputCanvas = document.getElementById('outputCanvas');
const outputCtx = outputCanvas.getContext('2d');
const statusEl = document.getElementById('systemState');
const statusTextEl = document.getElementById('systemStateText');
const startButton = document.getElementById('startButton');
const startButtonText = document.getElementById('startButtonText');
const feedPill = document.getElementById('feedPill');
const feedPillText = document.getElementById('feedPillText');
const analysisLabel = document.getElementById('analysisLabel');
const feedEmpty = document.getElementById('feedEmpty');
const peopleCountEl = document.getElementById('peopleCount');
const warningBanner = document.getElementById('warningBanner');
const warningTitle = document.getElementById('warningTitle');
const warningDescription = document.getElementById('warningDescription');
const warningState = document.getElementById('warningState');
const zoneStatus = document.getElementById('zoneStatus');
const zoneBox = document.querySelector('.zone-box');
const zoneCoordinates = document.getElementById('zoneCoordinates');
const eventLog = document.getElementById('eventLog');
const emptyEvent = document.getElementById('emptyEvent');
const eventCount = document.getElementById('eventCount');

const frameWidth = 640;
const frameHeight = 480;
const tempCanvas = document.createElement('canvas');
const tempCtx = tempCanvas.getContext('2d');

let started = false;
let socket = null;
let intervalId = null;
let eventTotal = 0;
const maxVisibleEvents = 50;

function setSystemState(text, active = false) {
  statusTextEl.textContent = text;
  statusEl.classList.toggle('active', active);
}

function setFeedState(text, active = false) {
  feedPillText.textContent = text;
  feedPill.classList.toggle('active', active);
}

function addEvent(message) {
  if (emptyEvent.isConnected) emptyEvent.remove();

  const item = document.createElement('li');
  const timestamp = document.createElement('time');
  const messageEl = document.createElement('span');
  const alert = /alert|intrusion/i.test(message);

  timestamp.className = 'event-time';
  timestamp.dateTime = new Date().toISOString();
  timestamp.textContent = `[${new Date().toLocaleTimeString()}]`;
  messageEl.className = 'event-message';
  messageEl.textContent = message;
  item.className = alert ? 'alert-event' : 'normal-event';
  item.append(timestamp, messageEl);
  eventLog.prepend(item);

  while (eventLog.children.length > maxVisibleEvents) {
    eventLog.lastElementChild.remove();
  }

  eventTotal += 1;
  eventCount.textContent = `${eventTotal} EVENT${eventTotal === 1 ? '' : 'S'}`;
}

function updateAnalytics(payload) {
  if (!Number.isInteger(payload.people_count) || typeof payload.intrusion !== 'boolean') {
    addEvent('Received incomplete analytics data from backend');
    return;
  }

  peopleCountEl.textContent = String(payload.people_count);
  const intrusion = payload.intrusion;
  warningBanner.classList.toggle('intrusion', intrusion);
  zoneBox.classList.toggle('intrusion', intrusion);
  zoneStatus.classList.toggle('active', intrusion);
  warningTitle.textContent = intrusion ? 'Zone intrusion detected' : 'Zone clear';
  warningDescription.textContent = intrusion
    ? 'A person is inside the restricted boundary.'
    : 'No person detected inside Zone A.';
  warningState.textContent = intrusion ? 'INTRUSION' : 'CLEAR';
  zoneStatus.querySelector('span').textContent = intrusion ? 'ALERT' : 'ARMED';

  if (
    Array.isArray(payload.zone)
    && payload.zone.length === 4
    && payload.zone.every(Number.isFinite)
  ) {
    zoneCoordinates.textContent =
      `X: ${payload.zone[0]}–${payload.zone[2]}  Y: ${payload.zone[1]}–${payload.zone[3]}`;
  }

  if (Array.isArray(payload.events)) {
    payload.events.forEach((message) => {
      if (typeof message === 'string') addEvent(message);
    });
  }
}

function captureAndSend() {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 1024 * 1024) return;
  if (!video.videoWidth || !video.videoHeight) return;

  tempCanvas.width = frameWidth;
  tempCanvas.height = frameHeight;
  const scale = Math.max(
    frameWidth / video.videoWidth,
    frameHeight / video.videoHeight
  );
  const drawWidth = video.videoWidth * scale;
  const drawHeight = video.videoHeight * scale;
  const offsetX = (frameWidth - drawWidth) / 2;
  const offsetY = (frameHeight - drawHeight) / 2;
  tempCtx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);

  tempCanvas.toBlob((blob) => {
    if (blob && socket && socket.readyState === WebSocket.OPEN) {
      socket.send(blob);
    }
  }, 'image/jpeg', 0.7);
}

function stopCamera() {
  const stream = video.srcObject;
  if (stream instanceof MediaStream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  video.srcObject = null;
}

async function startMonitoring() {
  if (started) return;
  started = true;
  startButton.disabled = true;
  startButtonText.textContent = 'Connecting…';
  setSystemState('CONNECTING');
  setFeedState('CONNECTING');
  addEvent('Starting camera and connecting to inference service');

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480 }
    });
    video.srcObject = stream;
    await video.play();

    socket = new WebSocket(WS_URL);
    socket.binaryType = 'blob';

    socket.onopen = () => {
      setSystemState('ACTIVE', true);
      setFeedState('LIVE', true);
      analysisLabel.textContent = 'LIVE ANALYSIS';
      startButtonText.textContent = 'Monitoring active';
      feedEmpty.classList.add('hidden');
      addEvent('WebSocket connected — monitoring active');
      intervalId = setInterval(captureAndSend, 100);
    };

    socket.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'analytics') updateAnalytics(payload);
        } catch (error) {
          addEvent(`Invalid analytics message: ${error.message}`);
        }
        return;
      }

      const imageUrl = URL.createObjectURL(event.data);
      const image = new Image();
      image.onload = () => {
        outputCanvas.width = image.width;
        outputCanvas.height = image.height;
        outputCtx.drawImage(image, 0, 0);
        URL.revokeObjectURL(imageUrl);
      };
      image.onerror = () => {
        URL.revokeObjectURL(imageUrl);
        addEvent('Could not render an annotated frame');
      };
      image.src = imageUrl;
    };

    socket.onerror = () => {
      setSystemState('CONNECTION ERROR');
      setFeedState('ERROR');
      startButtonText.textContent = 'Connection error';
      addEvent('WebSocket connection error — check backend URL and availability');
    };

    socket.onclose = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      started = false;
      startButton.disabled = false;
      startButtonText.textContent = 'Start monitoring';
      setSystemState('STANDBY');
      setFeedState('OFFLINE');
      analysisLabel.textContent = 'OFFLINE';
      feedEmpty.classList.remove('hidden');
      stopCamera();
      addEvent('Monitoring connection closed');
    };
  } catch (error) {
    started = false;
    startButton.disabled = false;
    startButtonText.textContent = 'Start monitoring';
    setSystemState('CAMERA / CONNECTION ERROR');
    setFeedState('ERROR');
    stopCamera();
    addEvent(`Could not start monitoring: ${error.message}`);
  }
}

startButton.addEventListener('click', startMonitoring);
