// Shapes and helpers shared by the background scenes.
// A stage is { context, width, height, dark }: the size is in CSS pixels, and colors are 'r,g,b' or CSS strings.
export const TURN = Math.PI * 2;
const PHONE_WIDTH = 700;

export const isPhone = (stage) => stage.width < PHONE_WIDTH;
export const clamp = (value) => Math.min(1, Math.max(0, value));
export const wrap = (value, size) => ((value % size) + size) % size;

/** Pseudo-random number from 0 to 1. The same seed always gives the same picture, so scenes only depend on time. */
export function random(seed) {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}

/** Builds `count` items. `make` receives a function giving stable random numbers for the item, and its index. */
export const scatter = (count, make) =>
  Array.from({ length: count }, (_, index) => make((key) => random(index * 17 + key + 1), index));

export function disc({ context }, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, TURN);
  context.fill();
}

export function glow({ context }, x, y, radius, rgb, alpha) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

/** Runs `draw` around a point, then restores the canvas. */
export function placed({ context }, x, y, angle, draw) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  draw();
  context.restore();
}

export const hillTop = ({ height }, x, { base, relief, length, phase }) =>
  height -
  base -
  relief * Math.sin(x / length + phase) -
  relief * 0.4 * Math.sin((x / length) * 2.3 + phase);

export function hill(stage, shape, color) {
  const { context, width, height } = stage;
  const step = 20;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, height);
  for (let x = 0; x <= width + step; x += step) context.lineTo(x, hillTop(stage, x, shape));
  context.lineTo(width + step, height);
  context.fill();
}

/** Items falling across the stage, with a slight sway. `draw` receives the item and its position. */
export function drift({ width, height }, items, time, { side, sideDepth, fall, fallDepth, sway }, draw) {
  const margin = 20;
  for (const item of items) {
    const x =
      wrap(
        item.x * width +
          time * (side + item.depth * sideDepth) +
          Math.sin(time * 0.55 + item.phase) * sway,
        width + 2 * margin,
      ) - margin;
    const y =
      wrap(item.y * height + time * (fall + item.depth * fallDepth), height + 2 * margin) - margin;
    draw(item, x, y);
  }
}

export const floating = (count) =>
  scatter(count, (pick) => ({
    x: pick(1),
    y: pick(2),
    depth: pick(3),
    phase: pick(4) * TURN,
  }));

/** Stars that shine slowly. */
export function starfield(stage, count) {
  const stars = scatter(count, (pick) => ({
    x: pick(1),
    y: pick(2),
    size: 0.8 + pick(3) * 1.1,
    phase: pick(4) * TURN,
  }));
  return (time, strength = 1) => {
    const rgb = stage.dark ? '230,239,234' : '92,124,140';
    for (const star of stars) {
      stage.context.fillStyle = `rgba(${rgb},${(0.45 + 0.3 * Math.sin(time * 0.8 + star.phase)) * strength})`;
      disc(stage, star.x * stage.width, star.y * stage.height, star.size);
    }
  };
}
