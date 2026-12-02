import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { PLACE_QUERY_OPTIONS } from '@/domains/course/api/query';
import type { CourseMapBounds } from '@/domains/course/model/course-map';
import { convertBookmarkedPlaceToPlace } from '@/domains/course/model/course-place';

interface UseBookmarkedPlaceMarkersParams {
  bounds: CourseMapBounds | null;
  refreshOnResume?: boolean;
}

export const useBookmarkedPlaceMarkers = ({
  bounds,
  refreshOnResume = true,
}: UseBookmarkedPlaceMarkersParams) => {
  const query = useQuery({
    ...PLACE_QUERY_OPTIONS.BOOKMARK_MARKERS(bounds),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: refreshOnResume,
    refetchOnReconnect: refreshOnResume,
  });
  const places = useMemo(
    () => query.data?.places.map(convertBookmarkedPlaceToPlace) ?? [],
    [query.data?.places],
  );

  return {
    hasError: bounds !== null && query.isError,
    isLoading:
      bounds !== null &&
      (query.isPending || query.isFetching || query.isPlaceholderData),
    places,
    refetch: query.refetch,
  };
};
