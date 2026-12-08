/**
 * Pixel icon library. Every icon is a palette-indexed string map rendered as crisp
 * SVG rects (see components/ui/PixelIcon.tsx) or onto a canvas (static exports).
 * Shapes are designed so tiers never rely on colour alone.
 *
 * Palette keys: k ink, c cream, r red, g gold, G dark gold, s steel, w white,
 * b blue, e green, o orange, n brown, m mid grey, d dark grey, l light grey.
 */
export const ICON_COLORS: Record<string, string> = {
  k: '#14141A',
  c: '#F3EBDD',
  r: '#B52B38',
  R: '#7E1C27',
  g: '#E3B95C',
  G: '#A8822F',
  s: '#343B50',
  S: '#5A6584',
  w: '#FFFFFF',
  b: '#5C86B8',
  e: '#4FA36B',
  o: '#E08A3C',
  n: '#7A4A2B',
  N: '#4E2E1A',
  m: '#8C8476',
  d: '#4A4F60',
  l: '#C9C1B2',
  p: '#F1C9A5',
  x: 'currentColor',
};

export type IconMap = string[];

/* ---------- tier icons (9×9, monochrome "x" = currentColor) ---------- */
export const TIER_ICONS: Record<string, IconMap> = {
  x: ['x.......x', '.x.....x.', '..x...x..', '...x.x...', '....x....', '...x.x...', '..x...x..', '.x.....x.', 'x.......x'],
  // Signal-meter bars: 'o' pixels are the unfilled bars, drawn faintly.
  bar1: ['.........', '.......oo', '.......oo', '....oo.oo', '....oo.oo', '.xx.oo.oo', '.xx.oo.oo', '.xx.oo.oo', '.xx.oo.oo'],
  bar2: ['.........', '.......oo', '.......oo', '....xx.oo', '....xx.oo', '.xx.xx.oo', '.xx.xx.oo', '.xx.xx.oo', '.xx.xx.oo'],
  bar3: ['.........', '.......xx', '.......xx', '....xx.xx', '....xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx', '.xx.xx.xx'],
  star: ['....x....', '....x....', '...xxx...', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '..xx.xx..', '.xx...xx.', '.x.....x.'],
  belt: ['.........', '..xxxxx..', '.xx...xx.', 'xx.xxx.xx', 'xx.x.x.xx', 'xx.xxx.xx', '.xx...xx.', '..xxxxx..', '.........'],
  crown: ['.........', 'x...x...x', 'xx.xxx.xx', 'xxxxxxxxx', 'xxxxxxxxx', 'xx.xxx.xx', 'xxxxxxxxx', '.........', 'xxxxxxxxx'],
};

/* ---------- UI icons (11×11, monochrome) ---------- */
export const UI_ICONS: Record<string, IconMap> = {
  soundOn: ['....x......', '...xx...x..', '..xxx....x.', 'xxxxx..x..x', 'xxxxx...x.x', 'xxxxx...x.x', 'xxxxx...x.x', 'xxxxx..x..x', '..xxx....x.', '...xx...x..', '....x......'],
  soundOff: ['....x......', '...xx......', '..xxx......', 'xxxxx......', 'xxxxx.x...x', 'xxxxx..x.x.', 'xxxxx...x..', 'xxxxx..x.x.', '..xxx.x...x', '...xx......', '....x......'],
  gear: ['....xxx....', '.x..x.x..x.', '..xxxxxxx..', '..xx...xx..', 'xxx.....xxx', 'x.x.....x.x', 'xxx.....xxx', '..xx...xx..', '..xxxxxxx..', '.x..x.x..x.', '....xxx....'],
  chart: ['...........', '........xx.', '........xx.', '.....xx.xx.', '.....xx.xx.', '..xx.xx.xx.', '..xx.xx.xx.', '..xx.xx.xx.', '..xx.xx.xx.', '...........', 'xxxxxxxxxxx'],
  share: ['.....x.....', '....xxx....', '...x.x.x...', '.....x.....', '.....x.....', '.....x.....', 'xx...x...xx', 'x.........x', 'x.........x', 'x.........x', 'xxxxxxxxxxx'],
  copy: ['..xxxxxxxx.', '..x......x.', 'xxxxxxx..x.', 'x.....x..x.', 'x.....x..x.', 'x.....x..x.', 'x.....xxxx.', 'x.....x....', 'x.....x....', 'xxxxxxx....', '...........'],
  download: ['.....x.....', '.....x.....', '.....x.....', '.....x.....', '..x..x..x..', '...x.x.x...', '....xxx....', '.....x.....', 'x.........x', 'x.........x', 'xxxxxxxxxxx'],
  clock: ['...xxxxx...', '..x..x..x..', '.x...x...x.', 'x....x....x', 'x....x....x', 'x....xxx..x', 'x.........x', 'x.........x', '.x.......x.', '..x.....x..', '...xxxxx...'],
  arrowRight: ['...........', '......x....', '......xx...', '......xxx..', 'xxxxxxxxxx.', 'xxxxxxxxxxx', 'xxxxxxxxxx.', '......xxx..', '......xx...', '......x....', '...........'],
  arrowLeft: ['...........', '....x......', '...xx......', '..xxx......', '.xxxxxxxxxx', 'xxxxxxxxxxx', '.xxxxxxxxxx', '..xxx......', '...xx......', '....x......', '...........'],
  skip: ['...........', 'x....x.....', 'xx...xx....', 'xxx..xxx...', 'xxxx.xxxx..', 'xxxxxxxxxx.', 'xxxx.xxxx..', 'xxx..xxx...', 'xx...xx....', 'x....x.....', '...........'],
  trophy: ['xxxxxxxxxxx', 'x.xxxxxxx.x', 'x.xxxxxxx.x', '.xxxxxxxxx.', '..xxxxxxx..', '...xxxxx...', '....xxx....', '.....x.....', '....xxx....', '...xxxxx...', '..xxxxxxx..'],
  tape: ['xxxxxxxxxxx', 'x.........x', 'x.xxxxxxx.x', 'x.x.x.x.x.x', 'x.xxxxxxx.x', 'x.........x', 'x..xxxxx..x', 'x.x.....x.x', 'xxxxxxxxxxx', '...........', '...........'],
  users: ['...........', '..xx...xx..', '.xxxx.xxxx.', '.xxxx.xxxx.', '..xx...xx..', '...........', 'xxxxx.xxxxx', 'xxxxx.xxxxx', 'xxxxx.xxxxx', 'xxxxx.xxxxx', '...........'],
  calendar: ['..x.....x..', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'x.........x', 'x.xx.xx.x.x', 'x.........x', 'x.xx.xx.x.x', 'x.........x', 'x.xx.xx...x', 'x.........x', 'xxxxxxxxxxx'],
  info: ['...xxxxx...', '.xx.....xx.', '.x...x...x.', 'x.........x', 'x....x....x', 'x....x....x', 'x....x....x', 'x....x....x', '.x.......x.', '.xx.....xx.', '...xxxxx...'],
  close: ['...........', '.x.......x.', '..x.....x..', '...x...x...', '....x.x....', '.....x.....', '....x.x....', '...x...x...', '..x.....x..', '.x.......x.', '...........'],
  check: ['...........', '...........', '.........x.', '........xx.', '.......xx..', 'x.....xx...', 'xx...xx....', '.xx.xx.....', '..xxx......', '...x.......', '...........'],
  menu: ['...........', '...........', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '...........', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '...........', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '...........'],
  lock: ['...xxxxx...', '..x.....x..', '..x.....x..', '..x.....x..', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxx.xxxxx', 'xxxxx.xxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '...........'],
  flag: ['x..........', 'xxxxxx.xxx.', 'xxxxxxxxxx.', 'xxxxxxxxxx.', 'xxxxxxxxxx.', 'x....xxxxx.', 'x..........', 'x..........', 'x..........', 'x..........', 'x..........'],
  play: ['...........', '.xx........', '.xxxx......', '.xxxxxx....', '.xxxxxxxx..', '.xxxxxxxxxx', '.xxxxxxxx..', '.xxxxxx....', '.xxxx......', '.xx........', '...........'],
  link: ['...........', '......xxxx.', '.....x....x', '.....x...x.', '....x.x.x..', '...x.x.x...', '..x.x.x....', '.x...x.....', 'x....x.....', '.xxxx......', '...........'],
  crown: ['...........', 'x....x....x', 'xx..xxx..xx', 'xxx.xxx.xxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '...........', 'xxxxxxxxxxx', '...........'],
  mic: ['....xxx....', '...xxxxx...', '...xxxxx...', '...xxxxx...', '...xxxxx...', '.x.xxxxx.x.', '.x..xxx..x.', '..x.....x..', '...xxxxx...', '.....x.....', '...xxxxx...'],
  bolt: ['......xxx..', '.....xxx...', '....xxx....', '...xxx.....', '..xxxxxxx..', '.....xxx...', '....xxx....', '...xxx.....', '..xx.......', '.x.........', '...........'],
  user: ['...xxxxx...', '..xxxxxxx..', '..xxxxxxx..', '..xxxxxxx..', '...xxxxx...', '...........', '.xxxxxxxxx.', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx'],
  shield: ['xxxxxxxxxxx', 'x.........x', 'x.xxxxxxx.x', 'x.x.....x.x', 'x.x.....x.x', 'x.x.....x.x', '.x.x...x.x.', '.x..x.x..x.', '..x..x..x..', '...x...x...', '....xxx....'],
  pencil: ['........xx.', '.......x..x', '......x...x', '.....x...x.', '....x...x..', '...x...x...', '..x...x....', '.x...x.....', 'x...x......', 'xx.x.......', 'xxx........'],
  plus: ['...........', '.....x.....', '.....x.....', '.....x.....', '.....x.....', 'xxxxxxxxxxx', '.....x.....', '.....x.....', '.....x.....', '.....x.....', '...........'],
  question: ['...xxxxx...', '..xx...xx..', '..xx...xx..', '.......xx..', '......xx...', '.....xx....', '.....xx....', '...........', '.....xx....', '.....xx....', '...........'],
};

/* ---------- achievement badges (16×16, full colour) ---------- */
export const BADGES: Record<string, IconMap> = {
  boots: [
    '................',
    '....kkkk........',
    '...krrrrk.......',
    '...krcrrk.......',
    '...krrrrk.......',
    '...krcrrk.kkkk..',
    '...krrrrkkrrrrk.',
    '...krcrrkkrcrrk.',
    '...krrrrkkrrrrk.',
    '...krrrrrkrcrrk.',
    '...krrrrrrrrrrk.',
    '..kkrrrrrrrrrrk.',
    '..kcccccrrrrrrk.',
    '..kkkkkkcccccck.',
    '.......kkkkkkkk.',
    '................',
  ],
  rookie: [
    '................',
    '.....kkkkkk.....',
    '....kggggggk....',
    '...kggGGGGggk...',
    '...kgGcccc Gk...'.replace(' ', 'G'),
    '...kgGcrrcGgk...',
    '...kgGcrrcGgk...',
    '...kgGccrcGgk...',
    '...kggGcrcGgk...',
    '....kgGGGGgk....',
    '.....kggggk.....',
    '......kkkk......',
    '.....krrrrk.....',
    '....krrkkrrk....',
    '....krk..krk....',
    '....kk....kk....',
  ],
  streak: [
    '................',
    '.......kk.......',
    '......krrk......',
    '.....krrrk......',
    '.....krrrrk.....',
    '....krrorrk.....',
    '...krrooorrk....',
    '...kroogoork....',
    '..krrogggorrk...',
    '..kroggcggork...',
    '..kroggcggork...',
    '..krogcccgork...',
    '...krogggork....',
    '....krrrrrk.....',
    '.....kkkkk......',
    '................',
  ],
  star: [
    '.......kk.......',
    '......kggk......',
    '......kggk......',
    '.....kggggk.....',
    'kkkkkkggggkkkkkk',
    'kgggggggggggcggk',
    '.kggggggggggggk.',
    '..kggggggggggk..',
    '...kgggGGgggk...',
    '...kggGkkGggk...',
    '..kggGk..kGggk..',
    '..kgGk....kGgk..',
    '.kggk......kggk.',
    '.kgk........kgk.',
    '.kk..........kk.',
    '................',
  ],
  belt: [
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkggggggkk...',
    'kkkgggGGGGgggkkk',
    'nnkggGcccrGggknn',
    'NnkgGcrcccrGgknN',
    'nnkgGccrcccGgknn',
    'NnkgGcccrccGgknN',
    'nnkggGrcccGggknn',
    'kkkgggGGGGgggkkk',
    '...kkggggggkk...',
    '.....kkkkkk.....',
    '................',
    '................',
    '................',
  ],
  perfect: [
    '................',
    '.kk....kk....kk.',
    '.kgk..kggk..kgk.',
    '.kggk.kggk.kggk.',
    '.kgggkggggkgggk.',
    '.kggggggggggggk.',
    '.kggrgggggggrgk.',
    '.kgrrrgggggrrrk.',
    '.kggrggcrggrggk.',
    '.kggggcrrcggggk.',
    '.kgggggcrgggggk.',
    '.kGGGGGGGGGGGGk.',
    '.kkkkkkkkkkkkkk.',
    '..kggggggggggk..',
    '..kkkkkkkkkkkk..',
    '................',
  ],
  book: [
    '................',
    '................',
    '..kkkkkk.kkkkkk.',
    '.kcccccckccccck.',
    '.kcllllckcllllck'.slice(0, 16),
    '.kcccccckccccck.',
    '.kcllllckcllllk.',
    '.kcccccckccccck.',
    '.kcllllckcllllk.',
    '.kcccccckccccck.',
    '.kcllllckcllllk.',
    '.kcccccckccccck.',
    '.krrrrrrkrrrrrk.',
    '..kkkkkkkkkkkkk.',
    '........k.......',
    '................',
  ],
  gem: [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kcrrcrrcrk...',
    '..kcrrcrrrcrrk..',
    '.kkkkkkkkkkkkkk.',
    '.krrRrrRRrrRrrk.',
    '..krrRrRRrRrrk..',
    '...krrRRRRrrk...',
    '....krrRRrrk....',
    '.....krRRrk.....',
    '......krrk......',
    '.......kk.......',
    '................',
    '................',
    '................',
  ],
  iron: [
    '................',
    '.....kkkkkk.....',
    '...kkSSSSSSkk...',
    '..kSSllllllSSk..',
    '..kSlSSSSSSlSk..',
    '.kSlSkkkkkkSlSk.',
    '.kSlSkccccSSlSk.',
    '.kSlSkcrrSkSlSk.'.replace('SkS', 'cSk').slice(0, 16),
    '.kSlSkccccSSlSk.',
    '.kSlSSkkkkSSlSk.',
    '..kSlSSSSSSlSk..',
    '..kSSllllllSSk..',
    '...kkSSSSSSkk...',
    '.....kkkkkk.....',
    '................',
    '................',
  ],
  sweep: [
    '................',
    '..kkkkkkkkkkkk..',
    '..kcccccccccck..',
    '..kceckcccccck..',
    '..kceeccccccck..',
    '..kcceckcccck...'.padEnd(16, '.'),
    '..kccccccccccck.'.slice(0, 16),
    '..kceckcccccck..',
    '..kceeccccccck..',
    '..kcceckcccck...'.padEnd(16, '.'),
    '..kcccccccccck..',
    '..kceckcccccck..',
    '..kceeccccccck..',
    '..kcccccccccck..',
    '..kkkkkkkkkkkk..',
    '................',
  ],
  tape: [
    '................',
    '................',
    '.kkkkkkkkkkkkkk.',
    '.kssssssssssssk.',
    '.ksccccccccccsk.',
    '.ksckkkcckkkcsk.',
    '.kskcckckcckksk.'.slice(0, 16),
    '.ksckkkcckkkcsk.',
    '.ksccccccccccsk.',
    '.kssssssssssssk.',
    '.kssskkkkkkssssk'.slice(0, 16),
    '.ksskSSSSSSkssk.',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
    '................',
  ],
  dark: [
    '................',
    '....kkkkkkkk....',
    '...kssssssssk...',
    '..kssSSSSSSssk..',
    '.kssSkkkkkkSssk.',
    '.ksSkkkkkkkkSsk.',
    '.ksSkkcckcckSsk.'.replace('kcckcck', 'kcckcck'),
    '.ksSkkkkkkkkSsk.',
    '.ksSkkkrrkkkSsk.',
    '.ksSkkkkkkkkSsk.',
    '.kssSkkkkkkSssk.',
    '..kssSSSSSSssk..',
    '...kssssssssk...',
    '....kkkkkkkk....',
    '................',
    '................',
  ],
  tag: [
    '................',
    '..kkk......kkk..',
    '.kpppk....kpppk.',
    '.kpppk....kpppk.',
    '.kpppkk..kkpppk.',
    '..kkpppkkpppkk..',
    '....kpppppk.....'.padEnd(16, '.'),
    '.....kpppk......'.padEnd(16, '.'),
    '....kpppppk.....',
    '...krrkkkkrrk...',
    '..krrrk..krrrk..',
    '..krrrk..krrrk..',
    '..kbbbk..kbbbk..',
    '..kbbbk..kbbbk..',
    '..kkkkk..kkkkk..',
    '................',
  ],
  opener: [
    '................',
    '.......kk.......',
    '......kgck......',
    '......kgck......',
    '.....kkggkk.....',
    '....krrrrrrk....',
    '...krrrrrrrrk...',
    '...krrcccrrrk...',
    '...krrcccrrrk...',
    '...krrrrrrrrk...',
    '...krrrrrrrrk...',
    '....krrrrrrk....',
    '.....kkkkkk.....',
    '......kssk......',
    '.....kssssk.....',
    '................',
  ],
};

/* ---------- championship belts (32×14), recoloured per rank ---------- */
export const BELT_MAP: IconMap = [
  '..........kkkkkkkkkkkk..........',
  '.......kkkPPPPPPPPPPPPkkk.......',
  'kkkkkkkPPPpppppppppppPPPkkkkkkkk',
  'SSSSSkPPpppQQQQQQQQQQpppPPkSSSSS',
  'sssskPPppQQccccccccccQQppPPksss.'.padEnd(32, 's'),
  'ssskPPppQQcccrrrrrrcccQQppPPksss',
  'ssskPPpQQcccrr....rrcccQQpPPksss'.replace(/\./g, 'r'),
  'ssskPPpQQcccrrrrrrrrcccQQpPPksss',
  'ssskPPppQQcccrrrrrrcccQQppPPksss',
  'sssskPPppQQccccccccccQQppPPkssss',
  'SSSSSkPPpppQQQQQQQQQQpppPPkSSSSS',
  'kkkkkkkPPPpppppppppppPPPkkkkkkkk',
  '.......kkkPPPPPPPPPPPPkkk.......',
  '..........kkkkkkkkkkkk..........',
];

export interface BeltPalette {
  /** plate base */ p: string;
  /** plate dark */ P: string;
  /** inner ring */ Q: string;
  /** centre field */ c: string;
  /** jewel / centre mark */ r: string;
  /** strap */ s: string;
  /** strap dark */ S: string;
}

export const BELT_PALETTES: Record<string, BeltPalette> = {
  // rank belts, from the bottom of the card to the top
  botch: { p: '#6E7180', P: '#4A4F60', Q: '#8C8F9C', c: '#C9C1B2', r: '#4A4F60', s: '#2A2A33', S: '#1A1A21' },
  jobber: { p: '#A39A8A', P: '#6F675B', Q: '#C9C1B2', c: '#E6DFCF', r: '#8C8476', s: '#3B2A1F', S: '#2A1E16' },
  undercard: { p: '#9DA6B5', P: '#5F6878', Q: '#C9CFDA', c: '#F3EBDD', r: '#5C86B8', s: '#2A3550', S: '#1C2438' },
  midcarder: { p: '#B9BFC8', P: '#6E7684', Q: '#DDE1E7', c: '#F3EBDD', r: '#4FA36B', s: '#1F3A2A', S: '#15291E' },
  'main-eventer': { p: '#D7A955', P: '#8E6A2A', Q: '#F0D08A', c: '#F3EBDD', r: '#E08A3C', s: '#14141A', S: '#000000' },
  'world-champion': { p: '#E3B95C', P: '#A8822F', Q: '#F6D88A', c: '#F3EBDD', r: '#B52B38', s: '#14141A', S: '#000000' },
  'hall-of-famer': { p: '#E3B95C', P: '#A8822F', Q: '#FFF1C4', c: '#B52B38', r: '#F3EBDD', s: '#7E1C27', S: '#4E1018' },
};

/** Collapse a string map into horizontal runs per colour (fewer SVG nodes). */
export function runs(map: IconMap, colorFor: (ch: string) => string | undefined): { x: number; y: number; w: number; color: string }[] {
  const out: { x: number; y: number; w: number; color: string }[] = [];
  map.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const color = ch === '.' || ch === ' ' ? undefined : colorFor(ch);
      if (!color) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      out.push({ x, y, w, color });
      x += w;
    }
  });
  return out;
}

export function beltColor(pal: BeltPalette) {
  return (ch: string) => (ch === 'k' ? '#14141A' : (pal as unknown as Record<string, string>)[ch]);
}
