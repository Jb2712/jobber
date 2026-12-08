import type { MetadataRoute } from 'next';
import { BRAND } from '@/game/config';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/tape-library', '/how-to-play', '/about', '/corrections', '/privacy', '/terms'].map((p) => ({ url: `${BRAND.url}${p}`, changeFrequency: p ? 'weekly' : 'daily' }));
}
