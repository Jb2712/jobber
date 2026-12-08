import localFont from 'next/font/local';

export const barlow = localFont({
  src: [
    { path: '../app/fonts/barlow-condensed-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../app/fonts/barlow-condensed-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: '../app/fonts/barlow-condensed-latin-800-normal.woff2', weight: '800', style: 'normal' },
    { path: '../app/fonts/barlow-condensed-latin-800-italic.woff2', weight: '800', style: 'italic' },
  ],
  variable: '--font-barlow',
  display: 'swap',
  fallback: ['Arial Narrow', 'sans-serif'],
});

export const inter = localFont({
  src: '../app/fonts/inter-latin-wght-normal.woff2',
  variable: '--font-inter',
  weight: '100 900',
  display: 'swap',
});

export const silkscreen = localFont({
  src: '../app/fonts/silkscreen-latin-400-normal.woff2',
  variable: '--font-silkscreen',
  weight: '400',
  display: 'swap',
  preload: false,
});
