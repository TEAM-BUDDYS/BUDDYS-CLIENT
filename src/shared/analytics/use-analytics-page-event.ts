'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { type AnalyticsEventArguments, trackAnalyticsEvent } from './amplitude';

export const useAnalyticsPageEvent = (
  event: AnalyticsEventArguments,
  enabled = true,
) => {
  const pathname = usePathname();
  const [name] = event;
  const lastTrackedKeyRef = useRef<string | null>(null);
  const eventRef = useRef(event);

  useEffect(() => {
    eventRef.current = event;
  }, [event]);

  useEffect(() => {
    if (!enabled) return;

    const key = `${pathname}:${name}`;
    if (lastTrackedKeyRef.current === key) return;

    lastTrackedKeyRef.current = key;
    trackAnalyticsEvent(...eventRef.current);
  }, [enabled, name, pathname]);
};
