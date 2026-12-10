import { ImageResponse } from 'next/og';
import { monogramSvg } from '@/art/lettering';

/** Home-screen icon (iOS adds the rounded corners): the header's "J" monogram, full bleed. */
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(monogramSvg()).toString('base64')}`;
  return new ImageResponse(<img src={src} width={size.width} height={size.height} alt="" />, size);
}
