// Chooses the background scene for a date. No access to the page: everything here is computed from its arguments.

/** Every scene, in the order of the year, with the name shown in the settings. */
export const SCENE_NAMES = {
  winter: 'Hiver',
  'new-year': 'Nouvel An',
  'lunar-new-year': 'Nouvel An lunaire',
  spring: 'Printemps',
  eid: 'Aïd el-Fitr',
  holi: 'Holi',
  summer: 'Été',
  music: 'Fête de la musique',
  'bastille-day': '14 Juillet',
  eclipse: 'Éclipse de Soleil',
  perseids: 'Perséides',
  autumn: 'Automne',
  halloween: 'Halloween',
  diwali: 'Diwali',
  christmas: 'Noël',
};

const SEASONS = [
  'winter',
  'winter',
  'spring',
  'spring',
  'spring',
  'summer',
  'summer',
  'summer',
  'autumn',
  'autumn',
  'autumn',
  'winter',
];

/** When each season shows, as displayed in the settings. Follows SEASONS. */
export const SEASON_PERIODS = {
  winter: 'déc. à févr.',
  spring: 'mars à mai',
  summer: 'juin à août',
  autumn: 'sept. à nov.',
};

// Months are written as people read them: 1 is January.
const FIXED_EVENTS = [
  { scene: 'music', month: 6, day: 21, days: 1 },
  { scene: 'bastille-day', month: 7, day: 14, days: 1 },
  { scene: 'perseids', month: 8, day: 11, days: 3 },
  { scene: 'halloween', month: 10, day: 25, days: 7 },
  { scene: 'christmas', month: 12, day: 18, days: 9 },
  { scene: 'new-year', month: 12, day: 31, days: 2 },
];

// Checked by hand, because Intl is wrong for the Chinese calendar in 2027 and 2030.
// Eid follows the sighting of the moon: the real day can differ by one.
const MOVABLE_EVENTS = [
  {
    scene: 'lunar-new-year',
    days: 3,
    dates: {
      2027: [2, 6],
      2028: [1, 26],
      2029: [2, 13],
      2030: [2, 3],
      2031: [1, 23],
    },
  },
  {
    scene: 'eid',
    days: 2,
    dates: {
      2027: [3, 9],
      2028: [2, 26],
      2029: [2, 14],
      2030: [2, 4],
      2031: [1, 24],
    },
  },
  {
    scene: 'holi',
    days: 1,
    dates: {
      2027: [3, 22],
      2028: [3, 11],
      2029: [3, 1],
      2030: [3, 20],
      2031: [3, 9],
    },
  },
  {
    scene: 'diwali',
    days: 1,
    dates: {
      2027: [10, 29],
      2028: [10, 17],
      2029: [11, 5],
      2030: [10, 26],
      2031: [11, 14],
    },
  },
];

/** Last year for which every movable event has a date. */
export const LAST_KNOWN_YEAR = Math.min(
  ...MOVABLE_EVENTS.map(({ dates }) => Math.max(...Object.keys(dates))),
);

// Partial eclipse seen from Paris, 10:00 to 12:05. An absolute time, unlike the holidays.
const ECLIPSE_START = Date.UTC(2027, 7, 2, 8, 0);
const ECLIPSE_END = Date.UTC(2027, 7, 2, 10, 5);

/** @returns {number|null} how far the eclipse is, from 0 to 1, or null outside of it. */
export function eclipseProgress(date) {
  const time = date.getTime();
  if (time < ECLIPSE_START || time >= ECLIPSE_END) return null;
  return (time - ECLIPSE_START) / (ECLIPSE_END - ECLIPSE_START);
}

function eventsStartingIn(year) {
  const movable = MOVABLE_EVENTS.filter(({ dates }) => dates[year]).map(({ scene, days, dates }) => ({
    scene,
    days,
    month: dates[year][0],
    day: dates[year][1],
  }));
  return [...FIXED_EVENTS, ...movable].map(({ scene, days, month, day }) => ({
    scene,
    days,
    start: new Date(year, month - 1, day),
    end: new Date(year, month - 1, day + days),
  }));
}

const DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
});

function periodOf({ start, days }) {
  if (days === 1) return DAY.format(start);
  const last = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days - 1);
  const first = last.getMonth() === start.getMonth() ? start.getDate() : DAY.format(start);
  return `${first} au ${DAY.format(last)}`;
}

/** @returns {object} the current or next dates of every event scene, or an empty text when none is known. */
export function eventPeriods(now) {
  const scenes = [...FIXED_EVENTS, ...MOVABLE_EVENTS].map(({ scene }) => scene);
  const periods = Object.fromEntries([...scenes, 'eclipse'].map((scene) => [scene, '']));
  const year = now.getFullYear();
  const next = [year - 1, year, year + 1].flatMap(eventsStartingIn).filter(({ end }) => end > now);
  for (const event of next) periods[event.scene] ||= periodOf(event);
  if (now.getTime() < ECLIPSE_END) periods.eclipse = DAY.format(ECLIPSE_START);
  return periods;
}

function currentEvent(date) {
  if (eclipseProgress(date) !== null) return 'eclipse';
  // New Year starts in the previous year.
  const year = date.getFullYear();
  const current = [...eventsStartingIn(year - 1), ...eventsStartingIn(year)].filter(
    ({ start, end }) => date >= start && date < end,
  );
  // The shortest event wins: Diwali interrupts Halloween, which then resumes.
  current.sort((a, b) => a.days - b.days || a.start - b.start);
  return current[0]?.scene;
}

/** @returns {string} the scene of `date`, in the time zone of the device. A date without a known event gives the season. */
export function sceneFor(date, { events }) {
  return (events && currentEvent(date)) || SEASONS[date.getMonth()];
}
