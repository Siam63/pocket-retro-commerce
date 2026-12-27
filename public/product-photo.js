import { colours, editions, imageURL, isConsolePhotoPending, isIllustrativeConsoleImage, localConsoleImage, localConsoleSources, prefersLocalConsoleImage } from './catalogue.js?v=hardware-first-1';

// Shopify's CDN resizes on request, so never download its full-size originals.
export function shopifyImageSources(url) {
  if (!url?.startsWith('https://cdn.shopify.com/')) return '';
  return [480, 960].map(width => {
    const sized = new URL(url);
    sized.searchParams.set('width', width);
    return sized.href + ' ' + width + 'w';
  }).join(', ');
}

export function showProductPhoto(photo, { edition, colour, image, sizes, empty }) {
  const fallback = localConsoleImage(edition, colour);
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
    const sources = responsive ? localConsoleSources(src) || shopifyImageSources(src) : '';
    if (sources) {
      photo.sizes = sizes;
      if (photo.getAttribute('srcset') !== sources) photo.srcset = sources;
    } else {
      photo.removeAttribute('srcset');
      photo.removeAttribute('sizes');
    }
    if (src && photo.getAttribute('src') !== src) photo.src = src;
    if (!src) photo.removeAttribute('src');
    photo.onerror = src ? () => {
      if (fallback && src !== fallback) display(fallback);
      else if (sources) display(src, false);
      else display('');
    } : null;
  }

  display(preferred);
}
