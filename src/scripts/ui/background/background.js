// Animated background of the pages. It follows the calendar and stops as soon as nobody can see it.
import { eclipseProgress, sceneFor } from './calendar.js';
import { SCENES } from './scenes.js';

const STORAGE_KEY = 'pecule:background';
export const BACKGROUND_MODES = [
  ['off', 'Désactivé'],
  ['seasons', 'Saisons'],
  ['events', 'Saisons et fêtes'],
];
const DEFAULT_MODE = 'events';
const FRAME_MS = 1000 / 30;
// A frame can arrive up to one screen refresh early.
const FRAME_TOLERANCE_MS = 4;
const MAX_FRAME_STEP_MS = 100;
const MAX_PIXEL_RATIO = 2;
const CALENDAR_CHECK_MS = 60000;

const stage = {
  context: null,
  width: 1,
  height: 1,
  dark: false,
  eclipse: null,
};

let canvas, reducedMotion;
let mode = DEFAULT_MODE;
let previewed = null;
let failed = false;
let scene, draw, time, frame, lastFrame, calendarTimer;

function savedMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return BACKGROUND_MODES.some(([value]) => value === saved) ? saved : DEFAULT_MODE;
  } catch (error) {
    console.warn('Background setting could not be read', error);
    return DEFAULT_MODE;
  }
}

export const backgroundMode = () => mode;

/** Applies the setting and keeps it on this device. */
export function setBackgroundMode(value) {
  mode = value;
  update();
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch (error) {
    console.warn('Background setting could not be saved', error);
  }
}

/** Shows a scene whatever the date, until the next page. */
export function previewBackground(name) {
  previewed = name;
  update();
}

export function endBackgroundPreview() {
  if (previewed) previewBackground(null);
}

function paint() {
  const { context, width, height } = stage;
  try {
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.clearRect(0, 0, width, height);
    context.save();
    draw(time);
    context.restore();
  } catch (error) {
    // A decoration must never disturb the page.
    console.error('Background stopped', error);
    failed = true;
    update();
  }
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  const elapsed = now - lastFrame;
  if (elapsed < FRAME_MS - FRAME_TOLERANCE_MS) return;
  lastFrame = now;
  time += Math.min(elapsed, MAX_FRAME_STEP_MS) / 1000;
  paint();
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  stage.width = canvas.clientWidth || 1;
  stage.height = canvas.clientHeight || 1;
  canvas.width = Math.round(stage.width * ratio);
  canvas.height = Math.round(stage.height * ratio);
}

function selectScene() {
  const now = new Date();
  const name = previewed ?? sceneFor(now, { events: mode === 'events' });
  stage.eclipse = previewed ? null : eclipseProgress(now);
  if (name === scene) return;
  scene = name;
  draw = SCENES[name].create(stage);
  time = SCENES[name].start;
}

function stop() {
  cancelAnimationFrame(frame);
  clearInterval(calendarTimer);
  frame = calendarTimer = undefined;
}

function update() {
  stop();
  canvas.hidden = failed || (mode === 'off' && !previewed);
  if (canvas.hidden || document.hidden) return;
  resize();
  stage.dark = document.documentElement.dataset.theme === 'dark';
  selectScene();
  // An installed application can stay open for days.
  calendarTimer = setInterval(update, CALENDAR_CHECK_MS);
  if (reducedMotion.matches) {
    time = SCENES[scene].still ?? SCENES[scene].start;
  } else {
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
  paint();
}

/** Everything that needs the page is read here, so the settings can be tested without a browser. */
export function initializeBackground() {
  canvas = document.getElementById('background');
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  stage.context = canvas.getContext('2d');
  mode = savedMode();
  document.addEventListener('visibilitychange', update);
  window.addEventListener('nicolabz-theme-change', update);
  reducedMotion.addEventListener('change', update);
  new ResizeObserver(() => {
    if (!canvas.hidden) update();
  }).observe(canvas);
  update();
}
