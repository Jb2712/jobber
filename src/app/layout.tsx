import type { Metadata, Viewport } from 'next';
import './globals.css';
import { barlow, inter, silkscreen } from '@/lib/fonts';
import { Header, Footer } from '@/components/site/Chrome';
import { AttributionCapture } from '@/components/site/AttributionCapture';
import { BRAND } from '@/game/config';

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: { default: `${BRAND.name}: daily pro wrestling trivia`, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
  openGraph: { siteName: BRAND.name, type: 'website' },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
  robots: BRAND.indexable ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#14141A', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${barlow.variable} ${inter.variable} ${silkscreen.variable}`}>
      <body>
        <AttributionCapture />
        <Header />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
