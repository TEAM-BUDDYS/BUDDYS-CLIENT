'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { identifyAnalyticsUser } from '@/shared/analytics/amplitude';
import { getDispatchProperties } from '@/shared/analytics/dispatch-properties';

import { PROFILE_QUERY_OPTIONS } from '../api/query';

export const ProfileAnalytics = () => {
  const { data, dataUpdatedAt, isFetchedAfterMount, isSuccess, refetch } =
    useQuery({
      ...PROFILE_QUERY_OPTIONS.ME(),
      enabled: Boolean(process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY?.trim()),
      staleTime: 0,
      refetchOnMount: 'always',
      refetchOnWindowFocus: true,
      throwOnError: false,
    });
  const lastIdentifiedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY?.trim()) return;

    const handleFocus = () => {
      void refetch();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [refetch]);

  useEffect(() => {
    if (!isSuccess || !isFetchedAfterMount || !data) return;
    // Omitted fields are not an explicit request to clear existing properties.
    if (
      data.exchangeStartDate === undefined ||
      data.exchangeEndDate === undefined
    )
      return;

    const properties = getDispatchProperties(
      data.exchangeStartDate,
      data.exchangeEndDate,
    );
    const key = JSON.stringify(properties);
    if (lastIdentifiedKeyRef.current === key) return;

    lastIdentifiedKeyRef.current = key;
    identifyAnalyticsUser(properties);
  }, [data, dataUpdatedAt, isFetchedAfterMount, isSuccess]);

  return null;
};
