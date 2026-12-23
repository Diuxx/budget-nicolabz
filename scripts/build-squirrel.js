import { realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

/*
 * Draws the animated header squirrel as an animated PNG.
 * An image needs no script, and the browser only wakes up when a frame changes
 * and pauses it by itself when it is not visible.
 */

const SIZE = 21;
const SQUIRREL_WIDTH = 20;
const HEAD_COLUMN = 12;
const TURNED_HEAD_COLUMN = 9;

const PALETTE = {
  '.': [0, 0, 0, 0],
  '#': [82, 25, 0, 255],
  o: [255, 112, 0, 255],
  l: [255, 184, 112, 255],
  w: [255, 250, 244, 255],
  n: [190, 104, 44, 255],
  t: [240, 186, 124, 255],
};

const TAIL = { row: 1, pixels: [
  '...#####...',
  '..##ooo##..',
  '.##oollo##.',
  '##olllooo##',
  '#olloooooo#',
  '#olooooooo#',
  '#ooooooooo#',
  '#ooo###ooo#',
  '.#o##.#oo#.',
  '.###.#oo##.',
  '....#ooo#..',
  '....#oo#...',
  '....#o#....',
  '....#o#....',
  '....#o#....',
  '.....##....',
] };

const BODY = { row: 10, pixels: [
  '........#####.......',
  '........#ooooooo#...',
  '.......#oooooooo#...',
  '......#oooo#oooo#...',
  '......#oolll#ooo#...',
  '......#ooloo#####...',
  '......#ooooo#l#.....',
  '......##ooo#####....',
  '.......##oooo#oo#...',
  '.......##########...',
] };

const HEAD = { row: 3, pixels: [
  '##......',
  '#o#.....',
  '#oo#....',
  '##o###..',
  '.#ooo##.',
  '#ooo#wo#',
  '#ooo##o#',
  'oooooo#.',
  'oolll#..',
  'oll#....',
] };

const BLINKING_HEAD = replaceRows(HEAD, { 5: '#oooooo#' });
/** Looking back exposes the nape, which needs its own outline. */
const TURNED_HEAD = replaceRows(HEAD, { 7: '#ooooo#.', 8: '#olll#..', 9: '#ll#....' });

const NUT = ['.##.', '#tn#', '#nn#', '.##.'];
const BITTEN_NUT = ['....', '.##.', '#nn#', '.##.'];

const NUT_ON_GROUND = { pixels: NUT, column: 16, row: 16 };
const NUT_LIFTED = { pixels: NUT, column: 16, row: 13 };
const NUT_IN_PAWS = { pixels: NUT, column: 15, row: 10 };
const NUT_CHEWED = { pixels: NUT, column: 15, row: 11 };
const BITTEN_IN_PAWS = { pixels: BITTEN_NUT, column: 15, row: 10 };
const BITTEN_CHEWED = { pixels: BITTEN_NUT, column: 15, row: 11 };

const REST = {};
const BLINK = { blink: true };
const TAIL_UP = { tailLift: 1 };
const LOOK_BACK = { lookBack: true };
const chew = (up, down) => [
  [{ flipped: true, nut: up }, 180],
  [{ flipped: true, nut: down, headDrop: 1 }, 140],
];

/** Each entry is a pose and its duration in milliseconds. The loop starts and ends at rest. */
export const TIMELINE = [
  [REST, 3000],
  [BLINK, 120],
  [REST, 1400],
  [TAIL_UP, 150],
  [REST, 150],
  [TAIL_UP, 150],
  [REST, 900],
  [LOOK_BACK, 600],
  [{ flipped: true, nut: NUT_ON_GROUND }, 500],
  [{ flipped: true, nut: NUT_ON_GROUND, blink: true }, 120],
  [{ flipped: true, nut: NUT_ON_GROUND }, 250],
  [{ flipped: true, nut: NUT_ON_GROUND, headDrop: 3 }, 130],
  [{ flipped: true, nut: NUT_ON_GROUND, headDrop: 6 }, 320],
  [{ flipped: true, nut: NUT_LIFTED, headDrop: 3 }, 130],
  [{ flipped: true, nut: NUT_IN_PAWS }, 450],
  ...chew(NUT_IN_PAWS, NUT_CHEWED),
  ...chew(NUT_IN_PAWS, NUT_CHEWED),
  ...chew(BITTEN_IN_PAWS, BITTEN_CHEWED),
  ...chew(BITTEN_IN_PAWS, BITTEN_CHEWED),
  [{ flipped: true, blink: true }, 200],
  [{ flipped: true }, 450],
  [{ flipped: true, lookBack: true }, 450],
  [REST, 1500],
];

function replaceRows(part, rows) {
  return { ...part, pixels: part.pixels.map((line, index) => rows[index] ?? line) };
}

const mirror = line => [...line].reverse().join('');

function paint(grid, pixels, column, row) {
  pixels.forEach((line, y) => [...line].forEach((color, x) => {
    if (color !== '.') grid[row + y][column + x] = color;
  }));
}

/** Returns the rows of one pose. Coordinates are those of a squirrel facing right. */
export function drawPose({ flipped, lookBack, blink, nut, headDrop = 0, tailLift = 0 }) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill('.'));
  // The resting tail stays underneath so that a lifted one keeps touching the body.
  if (tailLift) paint(grid, TAIL.pixels.slice(12), 0, TAIL.row + 12);
  paint(grid, TAIL.pixels, 0, TAIL.row - tailLift);
  paint(grid, BODY.pixels, 0, BODY.row);
  if (lookBack) paint(grid, TURNED_HEAD.pixels.map(mirror), TURNED_HEAD_COLUMN, HEAD.row);
  else paint(grid, (blink ? BLINKING_HEAD : HEAD).pixels, HEAD_COLUMN, HEAD.row + headDrop);
  if (nut) paint(grid, nut.pixels, nut.column, nut.row);
  const rows = grid.map(row => row.join(''));
  return flipped ? rows.map(row => mirror(row.slice(0, SQUIRREL_WIDTH)) + row.slice(SQUIRREL_WIDTH)) : rows;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const result = Buffer.alloc(body.length + 8);
  result.writeUInt32BE(data.length, 0);
  body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 4);
  return result;
}

function uint32(...values) {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeUInt32BE(value, index * 4));
  return buffer;
}

function frameControl(sequence, duration) {
  const timing = Buffer.alloc(6);
  timing.writeUInt16BE(duration, 0);
  timing.writeUInt16BE(1000, 2);
  return chunk('fcTL', Buffer.concat([uint32(sequence, SIZE, SIZE, 0, 0), timing]));
}

/** Encodes the timeline as an endlessly looping, indexed-color animated PNG. */
export function encodeSquirrel() {
  const symbols = Object.keys(PALETTE);
  const colors = Object.values(PALETTE);
  const compress = rows => deflateSync(
    Buffer.concat(rows.map(row => Buffer.from([0, ...[...row].map(color => symbols.indexOf(color))]))),
    { level: 9 },
  );
  let sequence = 0;
  const frames = TIMELINE.flatMap(([pose, duration], index) => {
    const control = frameControl(sequence++, duration);
    const data = compress(drawPose(pose));
    return [control, index ? chunk('fdAT', Buffer.concat([uint32(sequence++), data])) : chunk('IDAT', data)];
  });
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([uint32(SIZE, SIZE), Buffer.from([8, 3, 0, 0, 0])])),
    chunk('acTL', uint32(TIMELINE.length, 0)),
    chunk('PLTE', Buffer.from(colors.flatMap(color => color.slice(0, 3)))),
    chunk('tRNS', Buffer.from(colors.map(color => color[3]))),
    ...frames,
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('../src/assets/brand/pecule-idle.png', import.meta.url), encodeSquirrel());
}
