// The page answers the cursor: the hero console turns toward it and accessory cards
// catch its light. The page is complete without this file.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Moves each value toward its target and reports whether any is still moving.
export function ease(values, targets, seconds, rate = 8) {
  const step = 1 - Math.exp(-seconds * rate);
  let moving = false;
  for (const key of Object.keys(targets)) {
    const gap = targets[key] - values[key];
    if (Math.abs(gap) < .001) values[key] = targets[key];
    else { values[key] += gap * step; moving = true; }
  }
  return moving;
}

// How far the console turns for a point on the page, from -1 to 1 each way.
export function lean(box, point, view) {
  return {
    x: clamp((point.x - box.left - box.width / 2) / (view.width * .5), -1, 1),
    y: clamp((point.y - box.top - box.height / 2) / (view.height * .6), -1, 1),
  };
}

function installHero() {
  const hero = document.querySelector('#pr-edition-shop');
  const image = document.querySelector('#pr-ed-image');
  if (!hero || !image) return;
  const now = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let visible = true;
  let tapTimer = 0;

  function tick(time) {
    frame = 0;
    const seconds = Math.min((time - (last || time - 16)) / 1000, .05);
    last = time;
    const moving = ease(now, target, seconds);
    // Transforms alone, so the browser never repaints the photo while it moves.
    image.style.transform = `perspective(1400px) translate3d(${now.x * 10}px, ${now.y * 8}px, 0) rotateX(${-now.y * 9}deg) rotateY(${now.x * 15}deg) rotate(5deg)`;
    if (moving) wake(); else last = 0;
  }
  function wake() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function release() {
    target.x = target.y = 0;
    wake();
  }
  function point(event) {
    if (!visible) return;
    clearTimeout(tapTimer);
    Object.assign(target, lean(image.parentElement.getBoundingClientRect(), { x: event.clientX, y: event.clientY },
      { width: innerWidth, height: innerHeight }));
    wake();
  }
  addEventListener('pointermove', event => { if (event.pointerType === 'mouse') point(event); }, { passive: true });
  image.addEventListener('pointerdown', point);
  addEventListener('pointerup', event => {
    // Hold the pose briefly so a tap is seen.
    if (event.pointerType !== 'mouse') tapTimer = setTimeout(release, 700);
  });
  addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') release();
  });
  document.addEventListener('visibilitychange', wake);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  }).observe(hero);
}

function installCards() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let lit = null;
  const clear = () => {
    lit?.classList.remove('pr-lit');
    for (const name of ['--tilt-x', '--tilt-y']) lit?.style.removeProperty(name);
    lit = null;
  };
  addEventListener('pointermove', event => {
    const card = event.target.closest?.('.pr-direct-card');
    if (card !== lit) clear();
    if (!card) return;
    lit = card;
    const box = card.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    card.classList.add('pr-lit');
    card.style.setProperty('--x', x + 'px');
    card.style.setProperty('--y', y + 'px');
    card.style.setProperty('--tilt-x', ((.5 - y / box.height) * 6).toFixed(2) + 'deg');
    card.style.setProperty('--tilt-y', ((x / box.width - .5) * 8).toFixed(2) + 'deg');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', clear);
}

if (typeof document !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  installHero();
  installCards();
}
