/** Brand + venue palettes. Brand colours come from DESIGN_SYSTEM.md. */
export const BRAND = {
  ink: '#14141A',
  red: '#B52B38',
  gold: '#E3B95C',
  cream: '#F3EBDD',
  steel: '#343B50',
} as const;

export const SKIN = ['#F1C9A5', '#E0AC83', '#C68B5E', '#A26B43', '#7A4A2B', '#5A3520'];
export const HAIR = ['#1E1712', '#3B2618', '#6B4423', '#A8743A', '#D9B26A', '#B8B2A6', '#7A2E1C'];
export const SHIRTS = ['#B52B38', '#E3B95C', '#F3EBDD', '#343B50', '#4E7FB8', '#3E8E5A', '#8C5CB0', '#D9783A', '#2A2A33', '#C9C1B2', '#6E3A2F', '#4FA6A0'];

export interface VenuePalette {
  bg: string[];
  wall: string;
  wallDark: string;
  accent: string;
  mat: string;
  matShade: string;
  apron: string;
  apronText: string;
  ropes: [string, string, string];
  post: string;
  pad: string;
  floor: string;
  light: string;
  crowdShade: number; // 0..1 how dark distant crowd is
}

export const VENUE_PALETTES: Record<'gym' | 'hall' | 'arena' | 'tv' | 'stadium', VenuePalette> = {
  gym: {
    bg: ['#1A1416', '#221A1B', '#2A1F1E'],
    wall: '#5A3027',
    wallDark: '#3E211C',
    accent: '#C9A15A',
    mat: '#CFC6B3',
    matShade: '#A99F8B',
    apron: '#4A4A52',
    apronText: '#BDB5A6',
    ropes: ['#D9D2C3', '#D9D2C3', '#D9D2C3'],
    post: '#6E6E76',
    pad: '#7A7468',
    floor: '#2C2422',
    light: '#F7D58A',
    crowdShade: 0.45,
  },
  hall: {
    bg: ['#1B1A22', '#24222C', '#2C2933'],
    wall: '#6B4A2E',
    wallDark: '#4E3520',
    accent: '#3F6FA8',
    mat: '#E6DFCF',
    matShade: '#BDB49F',
    apron: '#2F4E86',
    apronText: '#F3EBDD',
    ropes: ['#F3EBDD', '#B52B38', '#F3EBDD'],
    post: '#9DA3AE',
    pad: '#2F4E86',
    floor: '#3A2A1F',
    light: '#EAF2F2',
    crowdShade: 0.4,
  },
  arena: {
    bg: ['#0E1018', '#131622', '#191D2B'],
    wall: '#2A3042',
    wallDark: '#1C2030',
    accent: '#B52B38',
    mat: '#EDE6D6',
    matShade: '#C4BBA6',
    apron: '#18181F',
    apronText: '#E3B95C',
    ropes: ['#B52B38', '#B52B38', '#B52B38'],
    post: '#C9CDD6',
    pad: '#B52B38',
    floor: '#10121A',
    light: '#F4F1E6',
    crowdShade: 0.55,
  },
  tv: {
    bg: ['#07070C', '#0B0B13', '#10101B'],
    wall: '#191B2A',
    wallDark: '#0F1019',
    accent: '#E3B95C',
    mat: '#F1ECDF',
    matShade: '#C8C0AD',
    apron: '#14141A',
    apronText: '#F3EBDD',
    ropes: ['#B52B38', '#F3EBDD', '#3F6FA8'],
    post: '#D8DCE4',
    pad: '#14141A',
    floor: '#08080D',
    light: '#FFF4DA',
    crowdShade: 0.6,
  },
  stadium: {
    bg: ['#050713', '#08102A', '#0D1838', '#142247'],
    wall: '#141A2E',
    wallDark: '#0B0F1E',
    accent: '#E3B95C',
    mat: '#F6F0E2',
    matShade: '#CBC2AE',
    apron: '#14141A',
    apronText: '#E3B95C',
    ropes: ['#E3B95C', '#F3EBDD', '#E3B95C'],
    post: '#E3B95C',
    pad: '#B52B38',
    floor: '#06070E',
    light: '#FFF6E0',
    crowdShade: 0.65,
  },
};
