import { ImageResponse } from 'next/og';
import { monogramSvg } from '@/art/lettering';

/** Browser-tab icons: the header's "J" monogram as SVG, plus a PNG for browsers without SVG favicons. */
export function generateImageMetadata() {
  return [
    { id: 'svg', contentType: 'image/svg+xml' },
    { id: 'png', contentType: 'image/png', size: { width: 48, height: 48 } },
  ];
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const svg = monogramSvg();
  if ((await id) === 'svg') return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
  return new ImageResponse(<img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} width={48} height={48} alt="" />, { width: 48, height: 48 });
}
