import Link from 'next/link';
import { Monogram } from '@/components/brand/Wordmark';
import { BRAND } from '@/game/config';
import { SoundToggle } from './SoundToggle';

const NAV = [
  { href: '/', label: "Today's Show" },
  { href: '/tape-library', label: 'Tape Library' },
  { href: '/how-to-play', label: 'How to Play' },
];

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-black bg-ink/95 backdrop-blur-none">
      <a href="#main" className="sr-only-focusable absolute top-2 left-2 z-50 bg-gold px-3 py-2 font-bold text-ink">
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3">
        <Link href="/" className="flex items-center gap-2" aria-label={`${BRAND.name} home`}>
          <Monogram className="size-9" />
          <span className="poster text-2xl tracking-wide">{BRAND.name}</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center">
          {NAV.slice(1).map((n) => (
            <Link key={n.href} href={n.href} className="hidden px-3 py-2 font-display text-base font-bold uppercase tracking-wider text-cream-dim hover:text-cream sm:block">
              {n.label}
            </Link>
          ))}
          <Link href="/tape-library" className="px-2 py-2 font-display text-sm font-bold uppercase tracking-wider text-cream-dim sm:hidden">
            Tapes
          </Link>
          <Link href="/how-to-play" className="grid size-11 place-items-center text-cream-dim sm:hidden" aria-label="How to play">
            ?
          </Link>
          <SoundToggle />
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t-2 border-black bg-ink-2">
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted">
        <p className="poster mb-2 text-xl text-cream">{BRAND.slogan}</p>
        <p className="mb-4 max-w-[70ch]">{BRAND.disclaimer}</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {[
            ['/how-to-play', 'How to Play'],
            ['/about', 'About'],
            ['/corrections', 'Corrections'],
            ['/privacy', 'Privacy'],
            ['/terms', 'Terms'],
          ].map(([h, l]) => (
            <Link key={h} href={h} className="text-cream-dim underline hover:text-cream">
              {l}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
