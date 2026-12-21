(() => {
  const bar = document.getElementById('pr-announcements');
  if (!bar || !window.ResizeObserver) return;
  const track = bar.querySelector('.pr-announcement-track');
  const original = track.firstElementChild;
  const sequence = document.createElement('div');
  sequence.className = 'pr-announcement-sequence';
  sequence.append(...original.children);
  original.append(sequence);

  const speed = 45;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let repetitions = 0;

  function duplicate(node) {
    const copy = node.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    for (const link of copy.querySelectorAll('a')) link.tabIndex = -1;
    return copy;
  }

  function update() {
    const sequenceWidth = sequence.getBoundingClientRect().width;
    if (!sequenceWidth || !bar.clientWidth) return;
    const required = Math.ceil(bar.clientWidth / sequenceWidth);
    if (required === repetitions && sequenceWidth === width) return;

    const animation = track.getAnimations()[0];
    const phase = ((animation?.currentTime ?? 0) * speed / 1000) % (width || sequenceWidth);
    while (original.children.length > required) original.lastElementChild.remove();
    while (original.children.length < required) original.append(duplicate(sequence));
    track.children[1]?.remove();
    track.append(duplicate(original));
    repetitions = required;
    width = sequenceWidth;

    track.style.setProperty('--pr-marquee-duration', sequenceWidth * required / speed + 's');
    bar.dataset.marqueeReady = '';
    const updated = track.getAnimations()[0];
    if (updated) updated.currentTime = phase / speed * 1000;
  }

  bar.addEventListener('mousedown', event => {
    if (event.button === 0 && event.target.closest('[aria-hidden="true"] a')) event.preventDefault();
  });

  // A keyboard user can tab to an original link while its moving copy is visible.
  // Reveal that original when necessary and leave the track paused at the new position.
  bar.addEventListener('focusin', event => {
    const link = event.target;
    if (reducedMotion.matches || !sequence.contains(link) || !link.matches(':focus-visible')) return;
    requestAnimationFrame(() => {
      if (document.activeElement !== link) return;
      bar.scrollLeft = 0;
      const animation = track.getAnimations()[0];
      if (!animation) return;
      const frame = bar.getBoundingClientRect();
      const box = link.getBoundingClientRect();
      const offset = (box.left < frame.left || box.width > frame.width ? box.left - frame.left :
        box.right > frame.right ? box.right - frame.right : 0);
      if (offset) animation.currentTime = Math.max(0, animation.currentTime + offset / speed * 1000);
    });
  });
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) bar.scrollLeft = 0;
  });

  const observer = new ResizeObserver(update);
  observer.observe(bar);
  observer.observe(sequence);
  update();
})();
