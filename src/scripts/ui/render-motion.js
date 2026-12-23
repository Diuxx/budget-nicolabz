const EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';
const PANEL_ENTRANCE = { duration: 320, stagger: 45, maxStaggered: 5 };
const ENTRANCE_LENGTH = PANEL_ENTRANCE.duration + PANEL_ENTRANCE.stagger * PANEL_ENTRANCE.maxStaggered;
// Stays within the 14px page gutter so the slide never creates a horizontal scrollbar.
const SLIDE_DISTANCE = 12;
const PILL_GROUPS = ['.nz-top-nav', '.tabs', '.nz-segmented-control'];
const ACTIVE_ITEM = '[aria-current="page"], [aria-pressed="true"]';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const slideFrom = (direction) => ({ opacity: 0, transform: `translateX(${direction * SLIDE_DISTANCE}px)` });

function activePills() {
  const pills = new Map();
  for (const selector of PILL_GROUPS) {
    const active = document.querySelector(selector)?.querySelector(ACTIVE_ITEM);
    const box = active?.getBoundingClientRect();
    // Links moved to the "Plus" menu on small screens have no box to slide from.
    if (box?.width) pills.set(selector, { active, left: box.left, width: box.width });
  }
  return pills;
}

function progressRatio(track) {
  const box = track.getBoundingClientRect();
  return box.width ? (track.firstElementChild.getBoundingClientRect().right - box.left) / box.width : 0;
}

/**
 * Animates the difference between two renders. Each render replaces the markup, so the
 * displayed state is captured before it and the new elements start from there. Reading the
 * displayed state also lets a render that interrupts an animation continue it.
 */
export function createRenderMotion({ app, viewOrder, getView }) {
  let displayedView;
  let entrance = { startedAt: -Infinity, direction: 1 };
  const waiting = new Map();
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      waiting.get(target)?.forEach((animation) => animation.play());
      waiting.delete(target);
    }
  });

  function playWhenVisible(container, animations) {
    if (!animations.length) return;
    animations.forEach((animation) => animation.pause());
    waiting.set(container, animations);
    observer.observe(container);
  }

  function readDisplayedState() {
    const ring = app.querySelector('.ring');
    return {
      pills: activePills(),
      progress: [...app.querySelectorAll('.progress')].map(progressRatio),
      bars: [...app.querySelectorAll('.chart i')].map((bar) => bar.getBoundingClientRect().height),
      ring: ring && { slices: ring.style.getPropertyValue('--slices'), sweep: getComputedStyle(ring).getPropertyValue('--sweep') },
    };
  }

  function enterPanels() {
    const elapsed = performance.now() - entrance.startedAt;
    if (elapsed >= ENTRANCE_LENGTH) return;
    app.querySelectorAll('.hero, .panel').forEach((panel, index) => {
      panel.animate([slideFrom(entrance.direction), {}], {
        duration: PANEL_ENTRANCE.duration,
        delay: Math.min(index, PANEL_ENTRANCE.maxStaggered) * PANEL_ENTRANCE.stagger - elapsed,
        easing: EASE_OUT,
        fill: 'backwards',
      });
    });
  }

  function slidePills(before) {
    for (const [selector, { active, left, width }] of activePills()) {
      const previous = before.get(selector);
      if (!previous || Math.abs(previous.left - left) < 1) continue;
      active.animate(
        [{ transformOrigin: 'left', transform: `translateX(${previous.left - left}px) scaleX(${previous.width / width})` },
          { transformOrigin: 'left', transform: 'none' }],
        { duration: 300, easing: EASE_OUT, pseudoElement: '::before' },
      );
      if (selector !== '.nz-top-nav') enterRows(Math.sign(left - previous.left));
    }
  }

  function enterRows(direction) {
    app.querySelectorAll('.item, .empty, #rows > *').forEach((row, index) => {
      row.animate([slideFrom(direction), {}], {
        duration: 240,
        delay: Math.min(index, 8) * 18,
        easing: EASE_OUT,
        fill: 'backwards',
      });
    });
  }

  function fillProgress(before) {
    app.querySelectorAll('.progress').forEach((track, index) => {
      const from = before[index] ?? 0;
      const to = parseFloat(track.style.getPropertyValue('--value')) / 100;
      if (Math.abs(from - to) < 0.002) return;
      const animation = track.firstElementChild.animate(
        [{ transform: `translateX(${(from - 1) * 100}%)` }, {}],
        { duration: 700, easing: EASE_OUT },
      );
      playWhenVisible(track, [animation]);
    });
  }

  function growBars(before) {
    const chart = app.querySelector('.chart');
    if (!chart) return;
    const animations = [];
    chart.querySelectorAll('i').forEach((bar, index) => {
      const from = before[index] ?? 0;
      const to = parseFloat(bar.style.height);
      if (Math.abs(from - to) < 0.5) return;
      animations.push(bar.animate([{ transform: `scaleY(${from / to})` }, {}], {
        duration: 550,
        delay: index * 25,
        easing: EASE_OUT,
        fill: 'backwards',
      }));
    });
    playWhenVisible(chart, animations);
  }

  function sweepRing(before) {
    const ring = app.querySelector('.ring');
    if (!ring) return;
    const from = before?.slices === ring.style.getPropertyValue('--slices') ? before.sweep : '0deg';
    if (parseFloat(from) >= 360) return;
    playWhenVisible(ring, [ring.animate([{ '--sweep': from }, {}], { duration: 750, easing: EASE_OUT })]);
  }

  /** Call before replacing the markup; the returned function animates towards the new one. */
  function capture() {
    if (reducedMotion()) return () => { displayedView = getView(); };
    const before = readDisplayedState();
    return () => {
      const view = getView();
      const viewChanged = view !== displayedView;
      if (viewChanged && displayedView) {
        const direction = Math.sign(viewOrder.indexOf(view) - viewOrder.indexOf(displayedView));
        entrance = { startedAt: performance.now(), direction };
      }
      displayedView = view;
      observer.disconnect();
      waiting.clear();
      enterPanels();
      slidePills(viewChanged ? new Map([...before.pills].filter(([group]) => group === '.nz-top-nav')) : before.pills);
      fillProgress(viewChanged ? [] : before.progress);
      growBars(viewChanged ? [] : before.bars);
      sweepRing(viewChanged ? null : before.ring);
    };
  }

  return { capture };
}
