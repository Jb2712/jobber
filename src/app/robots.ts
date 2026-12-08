import type { MetadataRoute } from 'next';
import { BRAND } from '@/game/config';
export default function robots(): MetadataRoute.Robots {
  if (!BRAND.indexable) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/play'] }, sitemap: `${BRAND.url}/sitemap.xml` };
}
