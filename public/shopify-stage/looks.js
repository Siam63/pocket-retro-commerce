import { colours, editions } from '../catalogue.js?v=free-shipping-1';

// Each console colour dresses the page: shell is the swatch, field the background,
// hue the family its dark text and shadows come from.
const looks = {
  blue: ['#1546e0', '#4cc3ff', 200, 668],
  purple: ['#7c3fc4', '#bb9bff', 259, 625],
  black: ['#3a3d44', '#c9d2e2', 218, 638],
  white: ['#eceef0', '#6fa4ff', 218, 670],
  green: ['#2fc93a', '#d3ff5c', 76, 638],
  red: ['#e2262b', '#ff9a7d', 13, 612],
  'lake-blue': ['#0f7f99', '#55ead8', 173, 631],
  yellow: ['#f7c50c', '#fff08a', 52, 645],
  pink: ['#e05fa5', '#ffb0dc', 327, 625],
  orange: ['#f07c12', '#ffc35c', 38, 646],
  'pure-white': ['#ffffff', '#9aa8ff', 232, 610],
  'transparent-red': ['#a81c2c', '#ff8f9f', 351, 644],
};

// Raise this, and the matching ?v= values in index.html, when a photo changes.
export const photoVersion = 3;
export const lookOrder = Object.keys(looks);
export const shellColour = colour => looks[colour][0];

export function dress(element, colour) {
  const [, field, hue] = looks[colour];
  element.style.setProperty('--f', field);
  element.style.setProperty('--ink', `hsl(${hue} 62% 10%)`);
  element.style.setProperty('--sh', `${hue} 70% 18%`);
}

// Cut-outs of the front of each console, 1100 pixels tall.
export function shellPhoto(colour) {
  const width = looks[colour][3];
  const file = '/images/shell/' + colour;
  const version = '?v=' + photoVersion;
  return {
    src: file + '-1100.webp' + version, width, height: 1100,
    srcset: `${file}-560.webp${version} ${Math.round(width * 560 / 1100)}w, ${file}-1100.webp${version} ${width}w`,
    alt: editions.dual.name + ' in ' + colours[colour][0],
  };
}

export function glassPhoto(colour) {
  return { src: `/images/shell/${colour}-glass.webp?v=${photoVersion}`,
    alt: colours[colour][0] + ' console with a tempered glass screen protector' };
}

// Keeps attributes that already match, so a refresh never reloads a photo.
export function showPhoto(image, photo) {
  for (const [name, value] of Object.entries(photo))
    if (image.getAttribute(name) !== String(value)) image.setAttribute(name, value);
}
