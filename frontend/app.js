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
