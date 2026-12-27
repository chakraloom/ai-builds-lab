// High-craft 3D-sculpted miniature SVG chess pieces — Gilded Ivory (w) vs Royal Obsidian (b)
// Layered specular highlights, volumetric bevel shading, ambient pedestal occlusion, and metallic rims.

const WHITE_DEFS = `
  <defs>
    <radialGradient id="wi-ped" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="rgba(0,0,0,0.55)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
    <linearGradient id="wi-body" x1="15%" y1="0%" x2="88%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="32%" stop-color="#f7ecd2"/>
      <stop offset="68%" stop-color="#d8be8a"/>
      <stop offset="100%" stop-color="#9e7c44"/>
    </linearGradient>
    <linearGradient id="wi-spec" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.85)"/>
      <stop offset="55%" stop-color="rgba(255,255,255,0.12)"/>
      <stop offset="100%" stop-color="rgba(90,62,22,0.35)"/>
    </linearGradient>
    <linearGradient id="wi-gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff8d6"/>
      <stop offset="40%" stop-color="#f6c945"/>
      <stop offset="100%" stop-color="#9f6806"/>
    </linearGradient>
  </defs>`;

const BLACK_DEFS = `
  <defs>
    <radialGradient id="bk-ped" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="rgba(0,0,0,0.7)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
    </radialGradient>
    <linearGradient id="bk-body" x1="15%" y1="0%" x2="88%" y2="100%">
      <stop offset="0%" stop-color="#69758d"/>
      <stop offset="28%" stop-color="#31394b"/>
      <stop offset="64%" stop-color="#181c27"/>
      <stop offset="100%" stop-color="#090b10"/>
    </linearGradient>
    <linearGradient id="bk-spec" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="rgba(255,235,170,0.38)"/>
      <stop offset="50%" stop-color="rgba(255,255,255,0.06)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.6)"/>
    </linearGradient>
    <linearGradient id="bk-gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="45%" stop-color="#e0a824"/>
      <stop offset="100%" stop-color="#7c5206"/>
    </linearGradient>
  </defs>`;

function palette(color) {
  return color === 'w'
    ? {
        defs: WHITE_DEFS,
        ped: 'url(#wi-ped)',
        fill: 'url(#wi-body)',
        spec: 'url(#wi-spec)',
        stroke: '#513917',
        trim: 'url(#wi-gold)',
        eye: '#dc2626',
        glint: 'rgba(255,255,255,0.78)',
      }
    : {
        defs: BLACK_DEFS,
        ped: 'url(#bk-ped)',
        fill: 'url(#bk-body)',
        spec: 'url(#bk-spec)',
        stroke: '#dfb034',
        trim: 'url(#bk-gold)',
        eye: '#38bdf8',
        glint: 'rgba(253,230,138,0.52)',
      };
}

export function getPieceSvg(type, color) {
  const p = palette(color);
  const baseShadow = `<ellipse cx="50" cy="91" rx="34" ry="7.5" fill="${p.ped}"/>`;
  switch (type) {
    case 'p':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <ellipse cx="50" cy="86" rx="28" ry="6.5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4"/>
        <path d="M29 82c4-14 9-22 11-35h20c2 13 7 21 11 35z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M35 80c3-12 7-20 9-32h5c-2 12-5 20-7 32z" fill="${p.spec}" opacity="0.7"/>
        <ellipse cx="50" cy="45" rx="16" ry="5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.2"/>
        <circle cx="50" cy="29" r="15" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8"/>
        <path d="M39 24a12 12 0 0 1 13-8" stroke="${p.glint}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
        <circle cx="44" cy="22" r="2.6" fill="#fff" opacity="0.75"/>
      </svg>`;

    case 'r':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <path d="M18 81h64l2 8H16z" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M25 81l5-44h40l5 44z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M31 79l4-40h10l-3 40z" fill="${p.spec}" opacity="0.65"/>
        <path d="M21 37V17h12v9h10v-9h14v9h10v-9h12v20l-9 6H30z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M24 34h52" stroke="${p.trim}" stroke-width="4"/>
        <rect x="43" y="47" width="14" height="20" rx="7" fill="#0f172a" stroke="${p.trim}" stroke-width="2.2"/>
        <line x1="27" y1="71" x2="73" y2="71" stroke="${p.trim}" stroke-width="4.5"/>
        <circle cx="50" cy="54" r="2.4" fill="${p.eye}" opacity="0.85"/>
      </svg>`;

    case 'n':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <path d="M18 81h64l2 8H16z" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M27 81c1-16 8-22 10-33-6 2-12 6-18 4-7-2-6-12 1-17l13-9c1-8 3-14 8-18l6 7c5-3 12-3 18 1 12 8 16 26 14 42-1 9-3 16-5 23z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M33 78c1-12 6-19 9-29l8-2c-4 10-8 19-9 31z" fill="${p.spec}" opacity="0.65"/>
        <path d="M51 17c10 7 17 22 15 41" stroke="${p.trim}" stroke-width="5" stroke-linecap="round" fill="none"/>
        <path d="M46 21c6 6 11 16 11 29" stroke="${p.glint}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        <path d="M37 54l25-6" stroke="${p.trim}" stroke-width="4" stroke-linecap="round"/>
        <path d="M22 45c5 0 9-2 13-5" stroke="${p.stroke}" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <ellipse cx="38" cy="29" rx="3.4" ry="2.2" fill="${p.eye}"/>
        <circle cx="37.2" cy="28.3" r="0.9" fill="#fff"/>
      </svg>`;

    case 'b':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <ellipse cx="50" cy="86" rx="29" ry="6.5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4"/>
        <path d="M28 82c4-14 9-23 11-34h22c2 11 7 20 11 34z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M35 80c3-12 7-20 9-30h6c-2 10-5 19-7 30z" fill="${p.spec}" opacity="0.65"/>
        <ellipse cx="50" cy="46" rx="17" ry="4.8" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.2"/>
        <path d="M50 16c14 10 18 22 12 31H38c-6-9-2-21 12-31z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="50" cy="12" r="5.5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.2"/>
        <path d="M44 29l12 9" stroke="${p.stroke}" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M50 24v16" stroke="${p.trim}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="50" cy="33" r="2.2" fill="${p.eye}"/>
      </svg>`;

    case 'q':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <path d="M18 81h64l2 8H16z" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M26 81l5-28h38l5 28z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M27 53L13 26l21 15 16-26 16 26 21-15-14 27z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M31 79l4-24h10l-3 24z" fill="${p.spec}" opacity="0.65"/>
        <circle cx="13" cy="22" r="5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2"/>
        <circle cx="50" cy="12" r="6" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2"/>
        <circle cx="87" cy="22" r="5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2"/>
        <rect x="27" y="51" width="46" height="7" rx="3.5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2"/>
        <polygon points="50,62 55,69 50,76 45,69" fill="${p.eye}" stroke="#fff" stroke-width="1"/>
      </svg>`;

    case 'k':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${p.defs}
        ${baseShadow}
        <path d="M17 81h66l2 8H15z" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M25 81l4-26h42l4 26z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M28 55c-13-12-10-30 6-30 8 0 13 6 16 12 3-6 8-12 16-12 16 0 19 18 6 30z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M31 79l4-23h10l-3 23z" fill="${p.spec}" opacity="0.65"/>
        <path d="M46 7h8v10h11v7H54v12h-8V24H35v-7h11z" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2.1" stroke-linejoin="round"/>
        <rect x="26" y="53" width="48" height="7" rx="3.5" fill="${p.trim}" stroke="${p.stroke}" stroke-width="2"/>
        <polygon points="50,62 55,69 50,76 45,69" fill="${p.eye}" stroke="#fff" stroke-width="1"/>
      </svg>`;

    default:
      return '';
  }
}

export const PIECE_NAMES = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export const PIECE_SYMBOLS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
