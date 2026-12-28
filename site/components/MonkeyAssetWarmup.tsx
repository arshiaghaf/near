'use client';

import { useEffect } from 'react';
import {
  shouldSkipMonkeyAssetWarmup,
  startMonkeyAssetWarmup,
  type StartMonkeyAssetWarmupOptions,
} from '@/lib/monkey-asset-warmup';

export function MonkeyAssetWarmup({
  artworkSources,
}: Pick<StartMonkeyAssetWarmupOptions, 'artworkSources'>) {
  useEffect(() => {
    if (shouldSkipMonkeyAssetWarmup()) return;

    const session = startMonkeyAssetWarmup({ artworkSources });
    return () => session.dispose();
  }, [artworkSources]);

  return null;
}
