// The page answers the cursor: the hero consoles turn toward it, their controls
// react, and product cards catch its light. The page is complete without this file.

// Positions are pixels in the 1536 x 1024 hero photo.
const photo = { width: 1536, height: 1024, split: 790 };
const screen = { x: 201, y: 79, width: 494, height: 376 };
const controls = [
  { kind: 'stick', x: 262, y: 804, radius: 60 },
  { kind: 'stick', x: 632, y: 804, radius: 60 },
  { kind: 'button', x: 632, y: 547, radius: 34, glow: '#38a5ff' },
  { kind: 'button', x: 572, y: 610, radius: 34, glow: '#4dff2e' },
  { kind: 'button', x: 691, y: 610, radius: 34, glow: '#ff3b47' },
  { kind: 'button', x: 632, y: 672, radius: 34, glow: '#ffe11f' },
  { kind: 'button', x: 449, y: 670, radius: 27, glow: '#c99bff' },
  { kind: 'button', x: 396, y: 726, radius: 27, glow: '#c99bff' },
  { kind: 'button', x: 501, y: 726, radius: 27, glow: '#c99bff' },
];
const reach = 150;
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

export function controlState(control, point) {
  const x = point.x - control.x;
  const y = point.y - control.y;
  const distance = Math.hypot(x, y);
  if (control.kind === 'stick') {
    const lean = Math.min(1, distance / 260) * 15 / (distance || 1);
    return { x: x * lean, y: y * lean };
  }
  return { near: clamp(1 - (distance - control.radius) / reach, 0, 1) };
}

function part(className, box, source) {
  const element = document.createElement('span');
  element.className = className;
  const percent = (value, total) => value / total * 100 + '%';
  Object.assign(element.style, {
    left: percent(box.x, photo.width), top: percent(box.y, photo.height),
    width: percent(box.width, photo.width), height: percent(box.height, photo.height),
  });
  const art = document.createElement('i');
  Object.assign(art.style, {
    backgroundImage: `url("${source}")`,
    backgroundSize: `${percent(photo.width, box.width)} ${percent(photo.height, box.height)}`,
    backgroundPosition: `${percent(box.x, photo.width - box.width)} ${percent(box.y, photo.height - box.height)}`,
  });
  element.append(art);
  return element;
}

function installHero() {
  const hero = document.querySelector('main .hero');
  const visual = hero?.querySelector('.pr-hero-visual');
  const image = visual?.querySelector('.pr-hero-main');
  if (!image || visual.querySelector('.pr-rig')) return;

  const source = image.currentSrc || image.src;
  const rig = document.createElement('div');
  rig.className = 'pr-rig';
  const photoBox = document.createElement('div');
  photoBox.className = 'pr-rig-photo';
  photoBox.setAttribute('aria-hidden', 'true');
  const consoles = ['front', 'back'].map(side => {
    const element = document.createElement('div');
    element.className = `pr-rig-console pr-rig-${side}`;
    element.style.backgroundImage = `url("${source}")`;
    const light = document.createElement('div');
    light.className = 'pr-rig-light';
    light.style.maskImage = light.style.webkitMaskImage = `url("${source}")`;
    element.append(light);
    return { element, light };
  });
  const [front, back] = consoles;
  const display = part('pr-rig-screen', screen, source);
  front.light.before(display);
  const pieces = controls.map(control => {
    const size = control.radius * 2;
    const element = part(`pr-rig-${control.kind}`, {
      x: control.x - control.radius, y: control.y - control.radius, width: size, height: size,
    }, source);
    if (control.glow) element.style.setProperty('--glow', control.glow);
    front.light.before(element);
    return { control, element };
  });
  photoBox.append(back.element, front.element);
  image.before(rig);
  rig.append(image, photoBox);
  const dots = document.createElement('div');
  dots.className = 'pr-hero-dots';
  dots.setAttribute('aria-hidden', 'true');
  hero.append(dots);
  hero.classList.add('pr-hero-live');

  const now = { x: 0, y: 0, on: 0, px: photo.width / 2, py: photo.height / 2, hx: 0, hy: 0 };
  const target = { ...now };
  let frame = 0;
  let last = 0;
  let visible = true;
  let pressed = null;
  let tapTimer = 0;

  function draw() {
    const { x, y, on } = now;
    // The nearer console moves further, which gives the pair depth.
    front.element.style.transform = `translate(${x * 3}%, ${y * 2.4}%) perspective(900px) rotateX(${-y * 16}deg) rotateY(${x * 27}deg) scale(${1 + on * .025})`;
    back.element.style.transform = `translate(${x * -1.2}%, ${y * -.8}%) perspective(900px) rotateX(${-y * 12}deg) rotateY(${x * 21}deg) scale(${1 - on * .02})`;
    display.firstChild.style.transform = `translate(${-x * 3.5 * on}%, ${-y * 3.5 * on}%) scale(${1 + on * .08})`;
    for (const { light } of consoles) {
      light.style.setProperty('--x', now.px / photo.width * 100 + '%');
      light.style.setProperty('--y', now.py / photo.height * 100 + '%');
      light.style.opacity = on;
    }
    for (const piece of pieces) {
      const state = controlState(piece.control, { x: now.px, y: now.py });
      if (piece.control.kind === 'stick') {
        piece.element.style.transform = `translate(${state.x * on / 1.2}%, ${state.y * on / 1.2}%)`;
      } else {
        piece.element.style.setProperty('--near', (state.near * on).toFixed(3));
        piece.element.style.transform = pressed === piece ? 'scale(.86)' : '';
      }
    }
    dots.style.opacity = on * .6;
    dots.style.setProperty('--x', now.hx + 'px');
    dots.style.setProperty('--y', now.hy + 'px');
  }
  function tick(time) {
    frame = 0;
    const seconds = Math.min((time - (last || time - 16)) / 1000, .05);
    last = time;
    const moving = ease(now, target, seconds);
    draw();
    if (moving) wake(); else last = 0;
  }
  function wake() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function point(event) {
    if (!visible) return;
    clearTimeout(tapTimer);
    const area = visual.getBoundingClientRect();
    const box = { width: photoBox.offsetWidth, height: photoBox.offsetHeight };
    if (!box.width) return;
    const centre = {
      x: area.left + rig.offsetLeft + rig.offsetWidth / 2,
      y: area.top + rig.offsetTop + rig.offsetHeight / 2,
    };
    const dx = event.clientX - centre.x;
    const dy = event.clientY - centre.y;
    // The photo rests at -5 degrees. Undo that to find the point on it.
    const angle = 5 * Math.PI / 180;
    target.px = ((dx * Math.cos(angle) - dy * Math.sin(angle)) / box.width + .5) * photo.width;
    target.py = ((dx * Math.sin(angle) + dy * Math.cos(angle)) / box.height + .5) * photo.height;
    target.x = clamp(dx / (innerWidth * .45), -1, 1);
    target.y = clamp(dy / (innerHeight * .5), -1, 1);
    const frameBox = hero.getBoundingClientRect();
    target.hx = event.clientX - frameBox.left;
    target.hy = event.clientY - frameBox.top;
    if (now.on < .02) {
      for (const key of ['px', 'py', 'hx', 'hy']) now[key] = target[key];
    }
    target.on = 1;
    wake();
  }
  function release() {
    pressed = null;
    Object.assign(target, { x: 0, y: 0, on: 0 });
    wake();
  }

  addEventListener('pointermove', point, { passive: true });
  visual.addEventListener('pointerdown', event => {
    point(event);
    pressed = pieces.find(({ control }) => control.kind === 'button' &&
      Math.hypot(target.px - control.x, target.py - control.y) < control.radius * 1.3) || null;
  });
  addEventListener('pointerup', event => {
    if (event.pointerType === 'mouse') { pressed = null; wake(); return; }
    // Hold the pose briefly so a tap is seen.
    clearTimeout(tapTimer);
    tapTimer = setTimeout(release, 700);
  });
  addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') release();
  });
  document.addEventListener('visibilitychange', wake);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  }).observe(visual);
  draw();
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
    const card = event.target.closest?.('#products .product, .pr-direct-card, .pr-highlight, .pr-dual-explainer__grid figure');
    if (card !== lit) clear();
    if (!card) return;
    lit = card;
    const box = card.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    card.classList.add('pr-lit');
    card.style.setProperty('--x', x + 'px');
    card.style.setProperty('--y', y + 'px');
    card.style.setProperty('--tilt-x', ((.5 - y / box.height) * 10).toFixed(2) + 'deg');
    card.style.setProperty('--tilt-y', ((x / box.width - .5) * 16).toFixed(2) + 'deg');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', clear);
}

function install() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  installCards();
  const image = document.querySelector('.pr-hero-main');
  if (!image) return;
  // Swap in the layered photo only once it can be drawn, so nothing flashes.
  image.decode().then(installHero, () => {});
}

if (typeof document !== 'undefined') install();
