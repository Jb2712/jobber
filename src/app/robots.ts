import type { MetadataRoute } from 'next';
import { BRAND } from '@/game/config';
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/play'] }, sitemap: `${BRAND.url}/sitemap.xml` };
}
