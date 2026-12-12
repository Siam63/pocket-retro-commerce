import { colours, editions, imageURL, isConsolePhotoPending, isIllustrativeConsoleImage, localConsoleImage, localConsoleSources, prefersLocalConsoleImage } from './catalogue.js?v=round-prices-1';

export function showProductPhoto(photo, { edition, colour, image, sizes, empty }) {
  const fallback = localConsoleImage(edition, colour);
  // This variant's product photo was replaced without changing its filenames.
  // Version only these URLs so browsers and CDNs fetch the new white-button images.
  const pureWhiteVersion = edition === 'dual' && colour === 'pure-white' ? 'all-white-buttons-20261212' : '';
  const label = [editions[edition]?.name, colours[colour]?.[0]].filter(Boolean).join(' · ');
  const url = imageURL(image);
  const safeURL = prefersLocalConsoleImage(edition, colour) ? fallback : edition ? (url === fallback || url.startsWith('https://cdn.shopify.com/') ? url : '') : url;
  const preferred = isConsolePhotoPending(edition, colour) ? '' : safeURL || fallback;
  if (empty) {
    empty.style.setProperty('--photo-swatch', colours[colour]?.[1] || '#b8cde8');
    empty.querySelector('[data-photo-colour]').textContent = colours[colour]?.[0] || '';
  }

  function display(src, responsive = true) {
    const illustrative = isIllustrativeConsoleImage(edition, colour, src);
    if (empty) empty.hidden = Boolean(src);
    photo.hidden = !src;
    photo.alt = label && src ? label + (illustrative ? ' · illustrative colour reference' : ' · R36S exterior') : '';
    const sources = responsive ? localConsoleSources(src) : '';
    const refresh = pureWhiteVersion && src === fallback;
    const imageSources = refresh ? sources.replaceAll('.webp ', '.webp?v=' + pureWhiteVersion + ' ') : sources;
    const imageSrc = refresh ? src + '?v=' + pureWhiteVersion : src;
    if (imageSources) {
      photo.sizes = sizes;
      if (photo.getAttribute('srcset') !== imageSources) photo.srcset = imageSources;
    } else {
      photo.removeAttribute('srcset');
      photo.removeAttribute('sizes');
    }
    if (src && photo.getAttribute('src') !== imageSrc) photo.src = imageSrc;
    if (!src) photo.removeAttribute('src');
    photo.onerror = src ? () => {
      if (fallback && src !== fallback) display(fallback);
      else if (sources) display(src, false);
      else display('');
    } : null;
  }

  display(preferred);
}
