export const NS = 'http://www.w3.org/2000/svg';

// One palette for the whole app. It lives here rather than in each renderer because build.js concatenates every
// module into a single scope, so a top-level `const C1` in three files would collide and fail the build.
export const COLORS = {
  quantum:   '#2b6cb0',   // the quantized curves and the level bars' outline
  bar:       '#90cdf4',   // the level bars
  rung:      '#a0aec0',   // the ladder's level lines
  classical: '#4a5568',   // the classical lines
  now:       '#c05621',   // the current kT: marker on the plots, dashed line on the ladder
  student:   '#2f855a',   // the student's own points (squares)
  ink:       '#111827'    // text and outlines
};

export function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const k in attrs) {
    const v = attrs[k];
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// Text with a background-coloured halo so labels stay readable where they cross lines.
export function text(parent, x, y, str, opts = {}) {
  const node = el('text', {
    x, y,
    'font-size': opts.size || 16,
    'font-family': 'system-ui, -apple-system, sans-serif',
    'font-style': opts.italic ? 'italic' : null,
    fill: opts.fill || COLORS.ink,
    'text-anchor': opts.anchor || 'start',
    'font-weight': opts.weight || 400,
    'paint-order': 'stroke',
    stroke: '#ffffff',
    'stroke-width': opts.halo === false ? 0 : 3.5,
    'stroke-linejoin': 'round'
  }, parent);
  node.textContent = str;
  return node;
}
