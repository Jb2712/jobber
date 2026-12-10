import type { MetadataRoute } from 'next';
import { BRAND } from '@/game/config';
const PREVIEW_BOTS = ['facebookexternalhit', 'Facebot', 'WhatsApp', 'Twitterbot', 'Slackbot-LinkExpanding', 'Slackbot', 'Discordbot', 'TelegramBot', 'LinkedInBot'];

export default function robots(): MetadataRoute.Robots {
  // Chat apps fetch a challenge link's title and image to draw its preview. They may read challenge pages
  // and preview images even while search engines are kept out (those pages also carry noindex).
  const previews = { userAgent: PREVIEW_BOTS, allow: ['/$', '/c/', '/opengraph-image'], disallow: '/' };
  if (!BRAND.indexable) return { rules: [previews, { userAgent: '*', disallow: '/' }] };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/play'] }, sitemap: `${BRAND.url}/sitemap.xml` };
}
