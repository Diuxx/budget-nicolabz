// One function per scene. It receives the stage once and returns `draw(time)`, with the time in seconds.
import {
  TURN,
  clamp,
  disc,
  drift,
  floating,
  glow,
  hill,
  hillTop,
  isPhone,
  placed,
  random,
  scatter,
  starfield,
  wrap,
} from './shapes.js';

const { sin, cos, abs, min, max, floor } = Math;

/* Winter and Christmas */

function snowflake({ context }) {
  context.beginPath();
  for (let arm = 0; arm < 6; arm += 1) {
    context.rotate(TURN / 6);
    context.moveTo(0, 0);
    context.lineTo(0, 11);
    context.moveTo(-3.2, 9.5);
    context.lineTo(0, 6.3);
    context.lineTo(3.2, 9.5);
  }
  context.stroke();
}

function snowfall(stage, count) {
  const flakes = floating(count);
  const fall = { side: 4, sideDepth: 9, fall: 14, fallDepth: 30, sway: 22 };
  return (time) => {
    const { context, dark } = stage;
    context.lineWidth = 1.3;
    context.strokeStyle = dark ? '#dcebe6' : '#7fa79c';
    drift(stage, flakes, time, fall, ({ depth, phase }, x, y) => {
      context.globalAlpha = 0.45 + depth * 0.5;
      if (depth > 0.84) {
        placed(stage, x, y, time * 0.15 + phase, () => snowflake(stage));
        return;
      }
      const lightColor = depth > 0.55 ? '#fff' : '#a5c1b9';
      context.fillStyle = dark ? '#dcebe6' : lightColor;
      disc(stage, x, y, 1.6 + depth * depth * 5.5);
    });
    context.globalAlpha = 1;
  };
}

function winter(stage) {
  const snow = snowfall(stage, 90);
  return (time) => {
    hill(stage, { base: 70, relief: 20, length: 210, phase: 0.6 }, stage.dark ? '#16241e' : '#dbe7e2');
    hill(stage, { base: 34, relief: 14, length: 150, phase: 2.2 }, stage.dark ? '#22342c' : '#f8fbfa');
    snow(time);
  };
}

function firTree({ context }, x, y, height) {
  for (let tier = 0; tier < 3; tier += 1) {
    const halfWidth = height * (0.2 + tier * 0.09);
    const top = y - height + tier * height * 0.24;
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x + halfWidth, top + height * 0.42);
    context.lineTo(x - halfWidth, top + height * 0.42);
    context.fill();
  }
  context.fillRect(x - height * 0.03, y - height * 0.14, height * 0.06, height * 0.18);
}

const BULBS = ['226,84,66', '240,178,62', '86,160,120', '96,150,190'];
const BULBS_PER_SPAN = 8;

function garland(stage, time) {
  const { context, width, dark } = stage;
  const spans = isPhone(stage) ? 2 : 4;
  const span = width / spans;
  const drop = 110;
  const wire = dark ? '#3d5648' : '#6f8f80';
  context.lineWidth = 1.8;
  for (let index = 0; index < spans; index += 1) {
    const left = index * span;
    context.strokeStyle = wire;
    context.beginPath();
    context.moveTo(left, -2);
    context.quadraticCurveTo(left + span / 2, drop - 2, left + span, -2);
    context.stroke();
    for (let bulb = 1; bulb <= BULBS_PER_SPAN; bulb += 1) {
      const along = bulb / (BULBS_PER_SPAN + 1);
      const x = left + along * span;
      const y = -2 + 2 * along * (1 - along) * drop;
      const id = index * BULBS_PER_SPAN + bulb;
      const light = 0.55 + 0.45 * sin(time * 0.9 + id * 1.9);
      const rgb = BULBS[id % BULBS.length];
      glow(stage, x, y + 9, 30, rgb, (dark ? 0.42 : 0.3) * light);
      context.fillStyle = `rgba(${rgb},${0.6 + 0.4 * light})`;
      context.beginPath();
      context.ellipse(x, y + 10, 4.6, 7, 0, 0, TURN);
      context.fill();
      context.fillStyle = wire;
      context.fillRect(x - 2.5, y, 5, 4);
    }
  }
}

function christmas(stage) {
  const snow = snowfall(stage, 38);
  const trees = scatter(13, (pick, index) => ({
    x: (index + 0.2 + pick(1) * 0.6) / 13,
    height: 46 + pick(2) * 64,
  }));
  const back = { base: 58, relief: 18, length: 230, phase: 1.2 };
  return (time) => {
    const { context, width, dark } = stage;
    hill(stage, back, dark ? '#14231d' : '#d9e6e0');
    context.fillStyle = dark ? '#1d3a2d' : '#a9c6b8';
    for (const tree of trees)
      firTree(stage, tree.x * width, hillTop(stage, tree.x * width, back) + 8, tree.height);
    hill(stage, { base: 26, relief: 12, length: 170, phase: 3 }, dark ? '#25382f' : '#fbfdfc');
    garland(stage, time);
    snow(time);
  };
}

/* Fireworks: New Year and Bastille Day */

const NEW_YEAR_COLORS = {
  dark: ['244,196,92', '236,120,104', '134,196,232', '178,222,170', '214,160,232'],
  light: ['205,140,24', '200,76,62', '48,120,170', '44,130,92', '140,84,170'],
};
const FRENCH_COLORS = {
  dark: ['112,150,240', '240,244,248', '236,92,92'],
  light: ['40,78,170', '255,255,255', '206,52,58'],
};
const ROCKETS = 6;
const ROCKET_PERIOD = 7.8;
const RISE = 1.5;
const BURST = 4.6;
const RAYS = 40;

function risingRocket({ context, height }, x, burstY, rgb, progress) {
  const y = height - 60 + (burstY - height + 60) * (1 - (1 - progress) ** 2);
  const trail = context.createLinearGradient(x, y, x, y + 70);
  trail.addColorStop(0, `rgba(${rgb},.8)`);
  trail.addColorStop(1, `rgba(${rgb},0)`);
  context.strokeStyle = trail;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x, y + 70 * (1 - progress) + 4);
  context.stroke();
}

function burst(stage, x, y, rgb, radius, age, seed) {
  const { context, dark } = stage;
  const fade = (1 - age / BURST) ** 1.4;
  glow(stage, x, y, radius * 1.5, rgb, (dark ? 0.24 : 0.17) * fade);
  context.lineCap = 'round';
  context.lineWidth = 1.7;
  for (let ray = 0; ray < RAYS; ray += 1) {
    const angle = (ray / RAYS) * TURN + random(seed) * 2;
    const reach = radius * (ray % 2 ? 1 : 0.62);
    const pointAt = (seconds) => {
      const distance = reach * (1 - Math.exp(-seconds * 1.9));
      return [x + cos(angle) * distance, y + sin(angle) * distance + 7 * seconds * seconds];
    };
    const head = pointAt(age);
    context.strokeStyle = `rgba(${rgb},${0.62 * fade})`;
    context.beginPath();
    context.moveTo(...pointAt(max(0, age - 0.42)));
    context.lineTo(...head);
    context.stroke();
    context.fillStyle = `rgba(${rgb},${fade})`;
    disc(stage, ...head, 2.3);
  }
}

function skyline(stage, roofs) {
  const { context, width, height, dark } = stage;
  for (const roof of roofs) {
    const left = roof.x * width;
    const roofWidth = roof.width * width;
    context.fillStyle = dark ? '#16261f' : '#cbdad2';
    context.fillRect(left, height - roof.height, roofWidth, roof.height);
    context.fillStyle = dark ? 'rgba(240,200,110,.5)' : 'rgba(255,255,255,.8)';
    for (let pane = 0; pane < 4; pane += 1) {
      if (random(roof.seed * 99 + pane) <= 0.45) continue;
      context.fillRect(
        left + roofWidth * (0.25 + (pane % 2) * 0.3),
        height - roof.height + 10 + floor(pane / 2) * 15,
        4,
        6,
      );
    }
  }
}

function fireworks(stage, colors) {
  const roofs = scatter(34, (pick, index) => ({
    x: index / 34,
    width: 1.25 / 34,
    height: 22 + pick(1) * 74,
    seed: pick(2),
  }));
  return (time) => {
    const { width, height, dark } = stage;
    const palette = dark ? colors.dark : colors.light;
    for (let rocket = 0; rocket < ROCKETS; rocket += 1) {
      const cycles = time / ROCKET_PERIOD + rocket / ROCKETS;
      const launch = floor(cycles);
      const age = (cycles - launch) * ROCKET_PERIOD;
      const seed = rocket * 31 + launch * 7;
      // Both sides in turn, to leave the center to the text.
      const x = width * ((rocket % 2 ? 0.6 : 0.08) + random(seed + 1) * 0.32);
      const y = height * (0.14 + random(seed + 2) * 0.3);
      const rgb = palette[floor(random(seed + 3) * palette.length)];
      if (age < RISE) risingRocket(stage, x, y, rgb, age / RISE);
      else if (age < RISE + BURST)
        burst(stage, x, y, rgb, min(width, height) * (0.17 + random(seed + 4) * 0.1), age - RISE, seed);
    }
    skyline(stage, roofs);
  };
}

/* Lunar New Year */

function lantern({ context, dark }, size, lean) {
  const paper = context.createRadialGradient(0, size * 0.25, 0, 0, 0, size * 1.25);
  paper.addColorStop(0, dark ? '#ffb867' : '#f79a56');
  paper.addColorStop(0.55, dark ? '#dd5138' : '#dc4a36');
  paper.addColorStop(1, dark ? '#a42c26' : '#bd342c');
  context.fillStyle = paper;
  context.beginPath();
  context.ellipse(0, 0, size * 1.1, size * 0.9, 0, 0, TURN);
  context.fill();
  context.strokeStyle = 'rgba(255,214,140,.42)';
  context.lineWidth = 1;
  for (const rib of [0.36, 0.74]) {
    context.beginPath();
    context.ellipse(0, 0, size * 1.1 * rib, size * 0.9, 0, 0, TURN);
    context.stroke();
  }
  context.fillStyle = context.strokeStyle = '#dba640';
  context.fillRect(-size * 0.45, -size * 1.02, size * 0.9, size * 0.2);
  context.fillRect(-size * 0.45, size * 0.82, size * 0.9, size * 0.2);
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(0, -size);
  context.lineTo(0, -size * 1.4);
  for (const thread of [-0.18, 0, 0.18]) {
    context.moveTo(size * thread, size);
    context.lineTo(size * thread * 1.5 - lean * size * 2, size * 1.75);
  }
  context.stroke();
}

function lunarNewYear(stage) {
  const lanterns = scatter(15, (pick) => ({
    x: pick(1),
    y: pick(2),
    depth: 0.45 + pick(3) * 0.75,
    phase: pick(4) * TURN,
  })).sort((a, b) => a.depth - b.depth);
  return (time) => {
    const { context, width, height, dark } = stage;
    glow(stage, width * 0.5, height * 1.05, max(width, height) * 0.6, '222,96,48', 0.2);
    for (const { x: column, y: row, depth, phase } of lanterns) {
      const size = 26 * depth;
      const x = column * width + sin(time * 0.35 + phase) * 26;
      const y = wrap(row * (height + 200) - time * (9 + depth * 13), height + 200) - 100;
      const lean = sin(time * 0.7 + phase) * 0.09;
      glow(stage, x, y, size * 3.4, '240,120,50', (dark ? 0.3 : 0.22) * depth);
      context.globalAlpha = min(1, 0.5 + 0.42 * depth);
      placed(stage, x, y, lean, () => lantern(stage, size, lean));
      context.globalAlpha = 1;
    }
  };
}

/* Spring */

// Points of the branches, as fractions of the stage. A negative x stays outside, in pixels.
const TWIGS = [
  [
    [-20, 0.5],
    [0.09, 0.4],
    [0.2, 0.43],
    [0.31, 0.34],
  ],
  [
    [0.09, 0.4],
    [0.13, 0.3],
    [0.19, 0.24],
  ],
  [
    [0.2, 0.43],
    [0.25, 0.5],
    [0.3, 0.52],
  ],
];

function petal({ context }, size) {
  context.beginPath();
  context.moveTo(0, size);
  context.bezierCurveTo(-size * 0.95, size * 0.2, -size * 0.7, -size, -size * 0.12, -size * 0.82);
  context.lineTo(0, -size * 0.62);
  context.lineTo(size * 0.12, -size * 0.82);
  context.bezierCurveTo(size * 0.7, -size, size * 0.95, size * 0.2, 0, size);
  context.fill();
}

function blossom(stage, x, y, size, angle, color) {
  const { context, dark } = stage;
  placed(stage, x, y, angle, () => {
    context.fillStyle = color;
    for (let index = 0; index < 5; index += 1) {
      context.rotate(TURN / 5);
      context.translate(0, -size * 0.75);
      petal(stage, size * 0.72);
      context.translate(0, size * 0.75);
    }
    context.fillStyle = dark ? '#f2d38c' : '#c8566f';
    disc(stage, 0, 0, size * 0.2);
  });
}

function cherryBranch(stage, time, colors) {
  const { context, width, height, dark } = stage;
  const phone = isPhone(stage);
  const reach = phone ? 1.5 : 0.84;
  const sway = sin(time * 0.5) * 5;
  const place = ([x, y]) => [
    x < 0 ? x : x * width * reach,
    (phone ? y * 0.72 : y - 0.05) * height + sway * max(0, x) * 3,
  ];
  const twigs = TWIGS.map((twig) => twig.map(place));
  context.strokeStyle = dark ? '#4a3f3a' : '#8d766b';
  context.lineCap = context.lineJoin = 'round';
  twigs.forEach((points, twig) => {
    for (let index = 1; index < points.length; index += 1) {
      context.lineWidth = twig ? 4 - index * 1.1 : 8 - index * 1.9;
      context.beginPath();
      context.moveTo(...points[index - 1]);
      context.lineTo(...points[index]);
      context.stroke();
    }
  });
  twigs.forEach((points, twig) => {
    for (let index = 1; index < points.length; index += 1) {
      const [fromX, fromY] = points[index - 1];
      const [toX, toY] = points[index];
      for (let flower = 0; flower < 5; flower += 1) {
        const id = twig * 50 + index * 9 + flower;
        const along = 0.15 + random(id) * 0.9;
        const x = fromX + (toX - fromX) * along + (random(id + 3) - 0.5) * 34;
        const y = fromY + (toY - fromY) * along + (random(id + 5) - 0.5) * 34;
        blossom(stage, x, y, 10 + random(id + 7) * 8, random(id + 9) * TURN, colors[id % colors.length]);
      }
    }
  });
}

function spring(stage) {
  const petals = floating(44);
  const wind = { side: 24, sideDepth: 14, fall: 19, fallDepth: 12, sway: 24 };
  return (time) => {
    const { context, dark } = stage;
    const colors = dark ? ['#d99bab', '#b97a90', '#ecc0c9'] : ['#eba9b8', '#f7ccd5', '#dd8ea2'];
    cherryBranch(stage, time, colors);
    drift(stage, petals, time, wind, ({ depth, phase }, x, y) => {
      context.globalAlpha = 0.62 + depth * 0.33;
      context.fillStyle = colors[floor(phase) % colors.length];
      placed(stage, x, y, time * 0.5 + phase, () => {
        context.scale(1, 0.35 + 0.65 * abs(cos(time * 0.8 + phase)));
        petal(stage, 7.4 + depth * 3.6);
      });
    });
    context.globalAlpha = 1;
  };
}

/* Eid */

function eid(stage) {
  const stars = starfield(stage, 60);
  const ornaments = scatter(5, (pick, index) => ({
    x: 0.56 + index * 0.1,
    length: 0.1 + pick(1) * 0.2,
    size: 7 + pick(2) * 6,
    phase: pick(3) * TURN,
  }));
  return (time) => {
    const { context, width, height, dark } = stage;
    const gold = dark ? '#efcf86' : '#c4922e';
    const phone = isPhone(stage);
    const radius = phone ? width * 0.15 : min(width * 0.075, height * 0.15);
    const x = width * (phone ? 0.32 : 0.18);
    const y = height * 0.28;
    stars(time);
    glow(stage, x, y, radius * 3.4, '240,200,110', dark ? 0.22 : 0.34);
    placed(stage, x, y, -0.45, () => {
      context.fillStyle = gold;
      context.beginPath();
      // The inner arc is a circle moved to the right that meets the tips of the outer one.
      context.arc(0, 0, radius, 0.7, TURN - 0.7);
      context.arc(radius * 0.42, 0, radius * 0.727, TURN - 1.089, 1.089, true);
      context.fill();
    });
    context.strokeStyle = gold;
    context.lineWidth = 1;
    for (const { x: column, length, size, phase } of ornaments) {
      const left = column * width;
      const bottom = height * length;
      const lean = sin(time * 0.6 + phase) * 5;
      context.globalAlpha = 0.6;
      context.beginPath();
      context.moveTo(left, 0);
      context.quadraticCurveTo(left, bottom * 0.6, left + lean, bottom);
      context.stroke();
      context.globalAlpha = 1;
      glow(stage, left + lean, bottom + size, size * 4, '240,200,110', 0.22 + 0.1 * sin(time + phase));
      context.fillStyle = gold;
      star(stage, left + lean, bottom + size, size, lean * 0.02);
    }
  };
}

/** Eight-pointed star. */
function star(stage, x, y, size, angle) {
  const { context } = stage;
  placed(stage, x, y, angle, () => {
    context.beginPath();
    for (let point = 0; point < 16; point += 1) {
      const reach = point % 2 ? size * 0.62 : size;
      context.lineTo(sin((point / 16) * TURN) * reach, -cos((point / 16) * TURN) * reach);
    }
    context.fill();
  });
}

/* Holi */

const POWDERS = ['232,72,132', '250,176,40', '64,170,120', '70,130,214', '150,84,190'];
const CLOUD_PERIOD = 14;

function holi(stage) {
  const clouds = scatter(9, (pick, index) => ({
    offset: index / 9,
    puffs: scatter(7, (_, puff) => ({
      angle: pick(puff + 2) * TURN,
      reach: pick(puff + 9),
      size: 0.5 + pick(puff + 5) * 0.5,
    })),
  }));
  const grains = floating(50);
  return (time) => {
    const { context, width, height, dark } = stage;
    const unit = min(width, height) * 0.3 + 60;
    clouds.forEach(({ offset, puffs }, index) => {
      const cycles = time / CLOUD_PERIOD + offset;
      const age = cycles - floor(cycles);
      const seed = index * 13 + floor(cycles) * 5;
      const x = width * random(seed + 1);
      const y = height * (0.2 + random(seed + 2) * 0.75) - age * 40;
      const alpha = (dark ? 0.1 : 0.12) * sin(age * Math.PI);
      const spread = unit * (0.35 + 0.65 * (1 - (1 - age) ** 3));
      for (const { angle, reach, size } of puffs) {
        glow(
          stage,
          x + cos(angle) * reach * spread,
          y + sin(angle) * reach * spread * 0.7,
          spread * size,
          POWDERS[index % POWDERS.length],
          alpha,
        );
      }
    });
    drift(
      stage,
      grains,
      time,
      { side: 5, sideDepth: 8, fall: 6, fallDepth: 10, sway: 18 },
      ({ depth, phase }, x, y) => {
        context.fillStyle = `rgba(${POWDERS[floor(phase) % POWDERS.length]},${0.35 + depth * 0.4})`;
        disc(stage, x, y, 1.2 + depth * 2.2);
      },
    );
  };
}

/* Summer */

function dandelionSeed({ context }, size) {
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, size);
  context.lineTo(0, 0);
  for (let hair = -3; hair <= 3; hair += 1) {
    context.moveTo(0, 0);
    context.lineTo(sin(hair * 0.38) * size * 0.8, -cos(hair * 0.38) * size * 0.8);
  }
  context.stroke();
  context.fillRect(-1, size, 2, 4);
}

function dandelion(stage, x, stemHeight, sway) {
  const { context, height } = stage;
  const top = height - stemHeight;
  context.strokeStyle = '#8db093';
  context.lineWidth = 2.4;
  context.beginPath();
  context.moveTo(x, height);
  context.quadraticCurveTo(x, height - stemHeight * 0.5, x + sway, top);
  context.stroke();
  context.fillStyle = 'rgba(255,255,255,.7)';
  disc(stage, x + sway, top, 20);
  context.strokeStyle = '#8fa79a';
  context.lineWidth = 0.9;
  context.beginPath();
  for (let hair = 0; hair < 26; hair += 1) {
    const angle = (hair / 26) * TURN;
    context.moveTo(x + sway + cos(angle) * 4, top + sin(angle) * 4);
    context.lineTo(x + sway + cos(angle) * 20, top + sin(angle) * 20);
  }
  context.stroke();
  context.fillStyle = '#8a9d84';
  disc(stage, x + sway, top, 4);
}

function meadow(stage, blades, time) {
  const { context, width, height, dark } = stage;
  const greens = dark ? ['#18302a', '#1f3a2a'] : ['#bdd5c2', '#a9c8ad'];
  context.lineCap = 'round';
  context.lineWidth = 2.6;
  for (const blade of blades) {
    const x = blade.x * width;
    const sway = sin(time * 0.8 + blade.phase + blade.x * 4) * 7;
    context.strokeStyle = greens[blade.phase > Math.PI ? 1 : 0];
    context.beginPath();
    context.moveTo(x, height);
    context.quadraticCurveTo(
      x,
      height - blade.height * 0.6,
      x + blade.lean + sway,
      height - blade.height,
    );
    context.stroke();
  }
}

function firefly(stage, { x: column, y: row, depth, phase }, time) {
  const x = column * stage.width + sin(time * 0.23 + phase) * 60 + sin(time * 0.6 + phase * 2) * 14;
  const y = stage.height * (0.22 + row * 0.72) + cos(time * 0.28 + phase * 1.7) * 38;
  const light = max(0, sin(time * 0.75 + phase * 3)) ** 1.5;
  glow(stage, x, y, 28 + depth * 12, '214,232,110', 0.55 * light);
  stage.context.fillStyle = `rgba(244,250,180,${0.15 + 0.85 * light})`;
  disc(stage, x, y, 2.1 + depth * 0.9);
}

function summer(stage) {
  const blades = scatter(110, (pick) => ({
    x: pick(1),
    height: 34 + pick(2) * 92,
    lean: (pick(3) - 0.5) * 40,
    phase: pick(4) * TURN,
  }));
  const dandelions = scatter(6, (pick, index) => ({
    x: (index + 0.15 + pick(1) * 0.7) / 6,
    height: 105 + pick(2) * 80,
    phase: pick(3) * TURN,
  }));
  const floaters = floating(34);
  return (time) => {
    const { context, width, height, dark } = stage;
    if (dark) glow(stage, width * 0.5, height, max(width, height) * 0.5, '96,150,96', 0.16);
    else glow(stage, width * 0.12, height * 0.08, max(width, height) * 0.5, '255,226,140', 0.5);
    meadow(stage, blades, time);
    if (dark) {
      for (const item of floaters) firefly(stage, item, time);
      return;
    }
    for (const flower of dandelions)
      dandelion(stage, flower.x * width, flower.height, sin(time * 0.8 + flower.phase) * 8);
    context.strokeStyle = '#7f9a8c';
    context.fillStyle = '#6d8074';
    drift(
      stage,
      floaters,
      time,
      { side: 18, sideDepth: 10, fall: -8, fallDepth: -4, sway: 16 },
      ({ depth, phase }, x, y) => {
        context.globalAlpha = 0.59 + depth * 0.36;
        placed(stage, x, y, 0.35 + sin(time * 0.6 + phase) * 0.25, () =>
          dandelionSeed(stage, 12 + depth * 5),
        );
      },
    );
    context.globalAlpha = 1;
  };
}

/* Music day */

const WAVES = [
  { rgb: '214,96,120', height: 46, length: 190, speed: 0.7 },
  { rgb: '226,160,60', height: 34, length: 130, speed: -0.9 },
  { rgb: '70,150,130', height: 58, length: 250, speed: 0.5 },
  { rgb: '90,130,200', height: 26, length: 95, speed: 1.1 },
];

function music(stage) {
  return (time) => {
    const { context, width, height, dark } = stage;
    const middle = height * 0.74;
    context.lineCap = 'round';
    // Rings leave both lower corners, like the sound of two speakers.
    for (const x of [0, width]) {
      for (let ring = 0; ring < 6; ring += 1) {
        const age = wrap(time / 9 + ring / 6, 1);
        context.strokeStyle = `rgba(${dark ? '180,214,197' : '47,122,92'},${0.34 * (1 - age) * clamp(age * 8)})`;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, height, 40 + age * min(width, height) * 0.75, 0, TURN);
        context.stroke();
      }
    }
    for (const [index, wave] of WAVES.entries()) {
      const swell = 0.65 + 0.35 * sin(time * 0.6 + index * 1.7);
      for (let echo = 0; echo < 3; echo += 1) {
        context.strokeStyle = `rgba(${wave.rgb},${(dark ? 0.6 : 0.55) - echo * 0.18})`;
        context.lineWidth = 2.4 - echo * 0.6;
        context.beginPath();
        for (let x = 0; x <= width + 8; x += 8) {
          const envelope = sin(clamp(x / width) * Math.PI) * swell;
          context.lineTo(
            x,
            middle +
              envelope * wave.height * sin((x / wave.length) * 3 + time * wave.speed * 2 - echo * 0.35),
          );
        }
        context.stroke();
      }
    }
  };
}

/* Solar eclipse of 2 August 2027 */

const PREVIEW_SECONDS = 20;
// Closest distance between both centers, in solar radii. It hides 51 % of the Sun, as in Paris.
const CLOSEST = 0.79;
const MOON_PATH = 1.95;

function eclipse(stage) {
  const stars = starfield(stage, 46);
  return (time) => {
    const { context, width, height, dark } = stage;
    const phone = isPhone(stage);
    const radius = phone ? width * 0.2 : min(width * 0.085, height * 0.17);
    const x = width * (phone ? 0.4 : 0.17);
    const y = height * (phone ? 0.24 : 0.33);
    // Real progress on the day. The preview shows the two hours in a few seconds.
    const progress = stage.eclipse ?? clamp(wrap(time, PREVIEW_SECONDS) / (PREVIEW_SECONDS - 2));
    const along = (1 - 2 * progress) * MOON_PATH;
    const moonX = x + (along * 0.92 + CLOSEST * 0.39) * radius;
    const moonY = y + (-along * 0.39 + CLOSEST * 0.92) * radius;
    const cover = clamp(1 - abs(1 - 2 * progress) * 1.05);

    glow(
      stage,
      x,
      y,
      radius * (5 - cover),
      dark ? '244,186,84' : '250,196,92',
      (dark ? 0.3 : 0.55) * (1 - cover * 0.4),
    );
    context.lineWidth = 1.4;
    for (let ring = 1; ring < 5; ring += 1) {
      context.strokeStyle = `rgba(${dark ? '244,196,110' : '196,138,40'},${0.3 - 0.055 * ring})`;
      context.beginPath();
      context.arc(x, y, radius * (1.25 + ring * 0.42) + sin(time * 0.6 - ring) * 4, 0, TURN);
      context.stroke();
    }
    const surface = context.createRadialGradient(x, y, 0, x, y, radius);
    surface.addColorStop(0, dark ? '#ffdf9a' : '#ffd98a');
    surface.addColorStop(1, dark ? '#efa740' : '#f0a83c');
    context.fillStyle = surface;
    disc(stage, x, y, radius);
    context.save();
    context.beginPath();
    context.arc(x, y, radius + 1, 0, TURN);
    context.clip();
    context.fillStyle = dark ? '#1a241c' : '#54695f';
    disc(stage, moonX, moonY, radius);
    context.restore();
    if (dark) stars(time, 0.2 + 0.8 * cover);
  };
}

/* Perseids */

const METEORS = 5;
const METEOR_PERIOD = 6.5;
const METEOR_SECONDS = 1.3;

function perseids(stage) {
  const stars = starfield(stage, 110);
  return (time) => {
    const { context, width, height, dark } = stage;
    const rgb = dark ? '236,244,240' : '58,98,122';
    glow(
      stage,
      width * 0.8,
      0,
      max(width, height) * 0.6,
      dark ? '90,130,150' : '150,186,206',
      dark ? 0.16 : 0.4,
    );
    stars(time);
    hill(stage, { base: 34, relief: 18, length: 240, phase: 2 }, dark ? '#15231c' : '#d3dfd8');
    context.lineWidth = 2;
    context.lineCap = 'round';
    for (let meteor = 0; meteor < METEORS; meteor += 1) {
      const cycles = time / METEOR_PERIOD + meteor / METEORS;
      const age = ((cycles - floor(cycles)) * METEOR_PERIOD) / METEOR_SECONDS;
      if (age >= 1) continue;
      const seed = meteor * 23 + floor(cycles) * 11;
      // They all seem to come from the same point, above the right side.
      const angle = Math.PI * (isPhone(stage) ? 0.52 + random(seed) * 0.13 : 0.62 + random(seed) * 0.3);
      const distance = max(width, height) * (0.15 + random(seed + 1) * 0.4 + age * 0.28);
      const x = width * 0.85 + cos(angle) * distance;
      const y = -height * 0.1 + sin(angle) * distance;
      const length = 130 * sin(age * Math.PI);
      const tailX = x - cos(angle) * length;
      const tailY = y - sin(angle) * length;
      const trail = context.createLinearGradient(x, y, tailX, tailY);
      trail.addColorStop(0, `rgba(${rgb},${0.9 * sin(age * Math.PI)})`);
      trail.addColorStop(1, `rgba(${rgb},0)`);
      context.strokeStyle = trail;
      context.beginPath();
      context.moveTo(tailX, tailY);
      context.lineTo(x, y);
      context.stroke();
    }
  };
}

/* Autumn */

function leaf({ context }, size) {
  context.beginPath();
  context.moveTo(0, -size);
  context.bezierCurveTo(size * 0.85, -size * 0.45, size * 0.7, size * 0.55, 0, size);
  context.bezierCurveTo(-size * 0.7, size * 0.55, -size * 0.85, -size * 0.45, 0, -size);
  context.fill();
  context.beginPath();
  context.moveTo(0, -size * 0.75);
  context.lineTo(0, size * 1.4);
  for (const vein of [-0.3, 0.1, 0.5]) {
    context.moveTo(-size * 0.38, size * (vein - 0.28));
    context.lineTo(0, size * vein);
    context.lineTo(size * 0.38, size * (vein - 0.28));
  }
  context.stroke();
}

function autumn(stage) {
  const leaves = floating(38);
  const wind = { side: 9, sideDepth: 14, fall: 16, fallDepth: 20, sway: 46 };
  return (time) => {
    const { context, width, height, dark } = stage;
    const colors = dark
      ? ['#b5652f', '#c98a35', '#94452f', '#8a7a3a']
      : ['#d98246', '#e2ab4e', '#c0603f', '#b3a052'];
    glow(stage, width * 0.85, height * 0.1, max(width, height) * 0.5, '240,176,90', dark ? 0.1 : 0.3);
    hill(stage, { base: 48, relief: 18, length: 230, phase: 1.8 }, dark ? '#1b251c' : '#e0dfcd');
    hill(stage, { base: 22, relief: 12, length: 160, phase: 0.4 }, dark ? '#272a1d' : '#e9dcc0');
    context.lineWidth = 1;
    context.strokeStyle = dark ? 'rgba(20,28,22,.55)' : 'rgba(255,250,236,.75)';
    drift(stage, leaves, time, wind, ({ depth, phase }, x, y) => {
      context.globalAlpha = 0.55 + depth * 0.4;
      context.fillStyle = colors[floor(phase) % colors.length];
      placed(stage, x, y, phase + sin(time * 0.55 + phase) * 0.9, () => {
        context.scale(0.45 + 0.55 * abs(cos(time * 0.5 + phase)), 1);
        leaf(stage, 8 + depth * 8);
      });
    });
    context.globalAlpha = 1;
  };
}

/* Halloween */

// Pixel spider on a 16 by 16 grid, one SVG path per color.
const SPIDER_BANDS = [
  'M5 3h1v1h-1zM6 3h1v1h-1zM7 3h1v1h-1zM8 3h1v1h-1zM3 1h1v1h-1zM3 2h1v1h-1zM3 3h1v1h-1zM12 1h1v1h-1zM12 2h1v1h-1zM12 3h1v1h-1zM1 3h1v1h-1zM14 3h1v1h-1z',
  'M5 4h1v1h-1zM6 4h1v1h-1zM7 4h1v1h-1zM8 4h1v1h-1zM5 5h1v1h-1zM6 5h1v1h-1zM7 5h1v1h-1zM8 5h1v1h-1zM9 5h1v1h-1zM10 5h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM7 6h1v1h-1zM8 6h1v1h-1zM9 6h1v1h-1zM10 6h1v1h-1zM4 5h1v1h-1zM3 4h1v1h-1zM11 5h1v1h-1zM12 4h1v1h-1zM3 6h1v1h-1zM2 6h1v1h-1zM1 4h1v1h-1zM1 5h1v1h-1zM12 6h1v1h-1zM13 6h1v1h-1zM14 4h1v1h-1zM14 5h1v1h-1z',
  'M5 7h1v1h-1zM6 7h1v1h-1zM9 7h1v1h-1zM10 7h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM9 8h1v1h-1zM10 8h1v1h-1zM5 9h1v1h-1zM6 9h1v1h-1zM7 9h1v1h-1zM8 9h1v1h-1zM9 9h1v1h-1zM10 9h1v1h-1zM4 7h1v1h-1zM11 7h1v1h-1zM4 9h1v1h-1zM11 9h1v1h-1z',
  'M5 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM10 10h1v1h-1zM5 11h1v1h-1zM6 11h1v1h-1zM7 11h1v1h-1zM8 11h1v1h-1zM9 11h1v1h-1zM10 11h1v1h-1zM5 12h1v1h-1zM6 12h1v1h-1zM7 12h1v1h-1zM8 12h1v1h-1zM9 12h1v1h-1zM10 12h1v1h-1zM3 10h1v1h-1zM2 10h1v1h-1zM1 11h1v1h-1zM1 12h1v1h-1zM12 10h1v1h-1zM13 10h1v1h-1zM14 11h1v1h-1zM14 12h1v1h-1zM4 11h1v1h-1zM3 12h1v1h-1zM11 11h1v1h-1zM12 12h1v1h-1z',
  'M1 13h1v1h-1zM14 13h1v1h-1zM3 13h1v1h-1zM3 14h1v1h-1zM12 13h1v1h-1zM12 14h1v1h-1z',
];
const SPIDER_COLORS = ['#ffc600', '#ff9000', '#ff6100', '#ff3900', '#ff1800'];
const SPOKES = 13;
const WEB_TURNS = 8;
const WEB_SECONDS = { spokes: 5, spiral: 18, total: 30, fade: 2 };

function spiderPainter(stage) {
  const bands = SPIDER_BANDS.map((path) => new Path2D(path));
  return (x, y, scale, angle) =>
    placed(stage, x, y, angle, () => {
      const { context } = stage;
      context.scale(scale, scale);
      context.translate(-8, -8);
      bands.forEach((band, index) => {
        context.fillStyle = SPIDER_COLORS[index];
        context.fill(band);
      });
    });
}

const spokeAngle = (spoke) => (spoke / SPOKES) * TURN + (random((spoke % SPOKES) + 3) - 0.5) * 0.2;
const spokeLength = (spoke) => 0.86 + random((spoke % SPOKES) + 40) * 0.3;

/** Draws the web as far as it is built. @returns {number[]} position and angle of the spider that builds it. */
function web(stage, centerX, centerY, radius, seconds) {
  const { context } = stage;
  const spokes = clamp(seconds / WEB_SECONDS.spokes) * SPOKES;
  const steps = SPOKES * WEB_TURNS;
  const built = clamp((seconds - WEB_SECONDS.spokes) / WEB_SECONDS.spiral) * steps;
  const knot = (step) => {
    const distance = radius * (0.1 + (0.9 * step) / steps) * spokeLength(step);
    return [centerX + cos(spokeAngle(step)) * distance, centerY + sin(spokeAngle(step)) * distance];
  };
  let spider = [centerX, centerY, 0];
  context.beginPath();
  for (let spoke = 0; spoke < spokes; spoke += 1) {
    const part = min(1, spokes - spoke);
    const distance = radius * 1.12 * spokeLength(spoke) * part * part * (3 - 2 * part);
    const angle = spokeAngle(spoke);
    spider = [centerX + cos(angle) * distance, centerY + sin(angle) * distance, angle + Math.PI / 2];
    context.moveTo(centerX, centerY);
    context.lineTo(spider[0], spider[1]);
  }
  for (let step = 0; step < built; step += 1) {
    const part = min(1, built - step);
    const [fromX, fromY] = knot(step);
    const [nextX, nextY] = knot(step + 1);
    const x = fromX + (nextX - fromX) * part;
    const y = fromY + (nextY - fromY) * part;
    const middleX = (fromX + x) / 2;
    const middleY = (fromY + y) / 2;
    context.moveTo(fromX, fromY);
    context.quadraticCurveTo(
      middleX + (centerX - middleX) * 0.09,
      middleY + (centerY - middleY) * 0.09,
      x,
      y,
    );
    spider = [x, y, Math.atan2(nextY - fromY, nextX - fromX) + Math.PI / 2];
  }
  context.stroke();
  return spider;
}

function pumpkin(stage, x, y, size, light) {
  const { context } = stage;
  glow(stage, x, y, size * 3, '255,150,40', 0.24 * light);
  for (const side of [-1, 1, 0]) {
    context.fillStyle = side ? '#d9702a' : '#ec8636';
    context.beginPath();
    context.ellipse(x + side * size * 0.52, y, size * 0.66, size * 0.8, 0, 0, TURN);
    context.fill();
  }
  context.fillStyle = '#55744a';
  context.fillRect(x - 2, y - size * 1.08, 4, size * 0.36);
  context.fillStyle = `rgba(255,224,120,${0.65 + 0.35 * light})`;
  context.beginPath();
  for (const side of [-1, 1]) {
    context.moveTo(x + side * size * 0.4, y - size * 0.36);
    context.lineTo(x + side * size * 0.62, y - size * 0.04);
    context.lineTo(x + side * size * 0.2, y - size * 0.04);
  }
  context.moveTo(x - size * 0.62, y + size * 0.16);
  context.quadraticCurveTo(x, y + size * 0.76, x + size * 0.62, y + size * 0.16);
  context.quadraticCurveTo(x, y + size * 0.42, x - size * 0.62, y + size * 0.16);
  context.fill();
}

function halloween(stage) {
  const drawSpider = spiderPainter(stage);
  const pumpkins = scatter(4, (pick, index) => ({
    x: [0.07, 0.33, 0.7, 0.93][index],
    size: 13 + pick(1) * 13,
  }));
  const ground = { base: 30, relief: 16, length: 260, phase: 1 };
  return (time) => {
    const { context, width, height, dark } = stage;
    const phone = isPhone(stage);
    const seconds = wrap(time, WEB_SECONDS.total);
    glow(stage, width * 0.84, height * 0.86, max(width, height) * 0.34, '236,128,44', dark ? 0.2 : 0.24);
    context.globalAlpha = clamp((WEB_SECONDS.total - seconds) / WEB_SECONDS.fade);
    context.strokeStyle = dark ? 'rgba(200,222,211,.55)' : 'rgba(52,84,69,.55)';
    context.lineWidth = 1.1;
    context.lineCap = 'round';
    const [spiderX, spiderY, angle] = web(
      stage,
      width * (phone ? 0.42 : 0.2),
      height * (phone ? 0.27 : 0.45),
      min(width * (phone ? 0.36 : 0.17), height * 0.36),
      seconds,
    );
    drawSpider(spiderX, spiderY, 2, angle);
    context.globalAlpha = 1;
    if (!phone) {
      const x = width * 0.8;
      const y = height * (0.42 + sin(time * 0.45) * 0.09);
      const sway = sin(time * 0.7) * 6;
      context.beginPath();
      context.moveTo(x, 0);
      context.quadraticCurveTo(x, y * 0.6, x + sway, y);
      context.stroke();
      drawSpider(x + sway, y + 18, 3, Math.PI + sway * 0.012);
    }
    hill(stage, ground, dark ? '#15231c' : '#d3dfd8');
    pumpkins.forEach(({ x, size }, index) => {
      const light = 0.6 + 0.4 * sin(time * 2.2 + index * 2) * sin(time * 1.3 + index);
      pumpkin(stage, x * width, hillTop(stage, x * width, ground) - size * 0.5, size, light);
    });
  };
}

/* Diwali */

function oilLamp(stage, x, y, size, flicker) {
  const { context } = stage;
  glow(stage, x, y - size * 0.8, size * 4.2, '255,176,72', (stage.dark ? 0.34 : 0.42) * flicker);
  context.fillStyle = '#b4582f';
  context.beginPath();
  context.moveTo(x - size, y - size * 0.12);
  context.quadraticCurveTo(x - size * 0.7, y + size * 0.7, x, y + size * 0.7);
  context.quadraticCurveTo(x + size * 0.7, y + size * 0.7, x + size, y - size * 0.12);
  context.fill();
  context.fillStyle = '#d98a4a';
  context.beginPath();
  context.ellipse(x, y - size * 0.12, size, size * 0.24, 0, 0, TURN);
  context.fill();
  for (const [scale, color] of [
    [1, '#ff9f3a'],
    [0.55, '#ffe9a8'],
  ]) {
    const tall = size * 1.25 * scale * (0.86 + 0.14 * flicker);
    const lean = (flicker - 0.8) * size * 0.5;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y - size * 0.15);
    context.bezierCurveTo(
      x - size * 0.5 * scale,
      y - size * 0.4,
      x - size * 0.1 * scale,
      y - tall * 0.8,
      x + lean,
      y - size * 0.15 - tall,
    );
    context.bezierCurveTo(
      x + size * 0.2 * scale,
      y - tall * 0.8,
      x + size * 0.5 * scale,
      y - size * 0.4,
      x,
      y - size * 0.15,
    );
    context.fill();
  }
}

function diwali(stage) {
  const sparks = floating(30);
  return (time) => {
    const { context, width, height, dark } = stage;
    glow(stage, width * 0.5, height * 1.05, max(width, height) * 0.6, '240,150,60', dark ? 0.2 : 0.26);
    const lamps = isPhone(stage) ? 5 : 11;
    // Two rows, the far one smaller and higher.
    for (const [row, rowSize, bottom] of [
      [0, 11, 86],
      [1, 17, 34],
    ]) {
      const count = lamps + row;
      for (let lamp = 0; lamp < count; lamp += 1) {
        const id = row * 20 + lamp;
        const flicker = 0.8 + 0.12 * sin(time * 2.3 + id * 2.1) + 0.08 * sin(time * 3.7 + id);
        oilLamp(stage, ((lamp + 0.5) / count) * width, height - bottom, rowSize, flicker);
      }
    }
    drift(
      stage,
      sparks,
      time,
      { side: 2, sideDepth: 4, fall: -8, fallDepth: -12, sway: 20 },
      ({ depth, phase }, x, y) => {
        context.fillStyle = `rgba(${dark ? '255,206,120' : '206,130,40'},${(0.25 + depth * 0.4) * (0.6 + 0.4 * sin(time + phase))})`;
        disc(stage, x, y, 1 + depth * 1.6);
      },
    );
  };
}

/** `start` skips the empty first seconds. `still` is the moment shown when the device reduces motion. */
export const SCENES = {
  winter: { create: winter, start: 4 },
  spring: { create: spring, start: 3 },
  summer: { create: summer, start: 2.6 },
  autumn: { create: autumn, start: 3 },
  christmas: { create: christmas, start: 1 },
  'new-year': {
    create: (stage) => fireworks(stage, NEW_YEAR_COLORS),
    start: 3.2,
  },
  'bastille-day': {
    create: (stage) => fireworks(stage, FRENCH_COLORS),
    start: 3.2,
  },
  'lunar-new-year': { create: lunarNewYear, start: 2 },
  eid: { create: eid, start: 1 },
  holi: { create: holi, start: 4 },
  music: { create: music, start: 2 },
  eclipse: { create: eclipse, start: 5, still: 9 },
  perseids: { create: perseids, start: 0.5 },
  halloween: { create: halloween, start: 9, still: 24 },
  diwali: { create: diwali, start: 1 },
};
