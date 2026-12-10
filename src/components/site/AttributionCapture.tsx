'use client';
import { useEffect } from 'react';
import { captureAttribution } from '@/lib/attribution';

/** Notes campaign tags and the referring site on the first page view of a tab (see lib/attribution). */
export function AttributionCapture() {
  useEffect(() => captureAttribution(), []);
  return null;
}
