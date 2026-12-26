// Card zones as plain outlines, measured in millimetres on a 610 x 356 mm mat.
// Positions follow each game's own play area. No game logos, fonts or artwork are used.
export const MAT = { width: 610, height: 356 };
const card = (x, y, label, width = 63, height = 88) => ({ x, y, width, height, label });
const row = (count, start, step, y, label, ...size) => Array.from({ length: count }, (_, i) => card(start + i * step, y, label, ...size));

const ygo = [59, 86], yx = i => 24 + i * 83.8;
export const layouts = {
  yugioh: { name: 'Yu-Gi-Oh!', zones: [
    card(yx(2), 24, 'Extra monster', ...ygo), card(yx(4), 24, 'Extra monster', ...ygo),
    card(yx(0), 135, 'Field', ...ygo), ...row(5, yx(1), 83.8, 135, 'Monster', ...ygo), card(yx(6), 135, 'Graveyard', ...ygo),
    card(yx(0), 246, 'Extra deck', ...ygo), ...row(5, yx(1), 83.8, 246, 'Spell and trap', ...ygo), card(yx(6), 246, 'Deck', ...ygo),
  ] },
  pokemon: { name: 'Pokémon', zones: [
    ...[0, 1, 2].flatMap(r => row(2, 20, 69, 26 + r * 108, 'Prize')),
    card(212, 60, 'Stadium'), card(312, 60, 'Active'), ...row(5, 174, 69, 242, 'Bench'),
    card(527, 134, 'Deck'), card(527, 242, 'Discard'),
  ] },
  onepiece: { name: 'One Piece', zones: [
    ...row(5, 107.5, 83, 22, 'Character'),
    card(30, 134, 'Life'), card(273.5, 134, 'Leader'), card(356.5, 134, 'Stage'), card(517, 134, 'Deck'),
    card(30, 246, 'DON!! deck'), card(110, 246, 'Cost area', 390), card(517, 246, 'Trash'),
  ] },
  grid: { name: 'Plain grid', zones: [...row(7, 24, 83.17, 82, ''), ...row(7, 24, 83.17, 214, '')] },
};
export const layoutName = id => layouts[id]?.name || 'None';

export function drawLayout(c, width, height, id) {
  const layout = layouts[id]; if (!layout) return;
  const s = width / MAT.width, sy = height / MAT.height, line = 1.1 * s;
  c.save(); c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `600 ${7 * s}px Onest, Arial, sans-serif`;
  for (const z of layout.zones) {
    const box = [z.x * s, z.y * sy, z.width * s, z.height * sy];
    c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = line * 2.2; c.strokeRect(...box);
    c.strokeStyle = '#fff'; c.lineWidth = line; c.strokeRect(...box);
    if (!z.label) continue;
    const words = z.label.length > 9 && z.width < 100 ? z.label.split(/ (?=[^ ]+$)/) : [z.label];
    words.forEach((word, i) => {
      const x = box[0] + box[2] / 2, y = box[1] + box[3] / 2 + (i - (words.length - 1) / 2) * 9 * s;
      c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 2 * s; c.strokeText(word, x, y);
      c.fillStyle = '#fff'; c.fillText(word, x, y);
    });
  }
  c.restore();
}
