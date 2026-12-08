import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getGooglePlaceDetails } from '@/domains/course/api/google-place';
import type { Place } from '@/domains/course/api/type';
import {
  convertGooglePlaceToPlace,
  type GoogleMapPoi,
} from '@/domains/course/model/google-place';

interface UseCoursePlaceSelectionParams {
  nearbyPlaces: readonly Place[];
  bookmarkedPlaces?: readonly Place[];
}

export const useCoursePlaceSelection = ({
  nearbyPlaces,
  bookmarkedPlaces = [],
}: UseCoursePlaceSelectionParams) => {
  const [selectedPlace, setSelectedPlace] = useState<Place>();
  const selectionRequestIdRef = useRef(0);

  useEffect(
    () => () => {
      selectionRequestIdRef.current += 1;
    },
    [],
  );

  const clearSelectedPlace = useCallback(() => {
    selectionRequestIdRef.current += 1;
    setSelectedPlace(undefined);
  }, []);

  const selectPlace = useCallback(
    (place: Place) => {
      selectionRequestIdRef.current += 1;
      const bookmarkedPlace = bookmarkedPlaces.find(
        (item) => item.placeId === place.placeId,
      );
      const resolvedPlace = {
        ...place,
        bookmarked: place.bookmarked || Boolean(bookmarkedPlace),
      };

      setSelectedPlace(resolvedPlace);
      return resolvedPlace;
    },
    [bookmarkedPlaces],
  );

  const findKnownPlace = useCallback(
    (placeId: string) => {
      return (
        nearbyPlaces.find((item) => item.placeId === placeId) ??
        bookmarkedPlaces.find((item) => item.placeId === placeId) ??
        (selectedPlace?.placeId === placeId ? selectedPlace : undefined)
      );
    },
    [bookmarkedPlaces, nearbyPlaces, selectedPlace],
  );

  const selectKnownPlace = useCallback(
    (placeId: string) => {
      const place = findKnownPlace(placeId);
      return place ? selectPlace(place) : undefined;
    },
    [findKnownPlace, selectPlace],
  );

  const selectGooglePlace = useCallback(
    async (poi: GoogleMapPoi) => {
      const knownPlace = findKnownPlace(poi.placeId);
      if (
        knownPlace?.name?.trim() &&
        knownPlace.latitude != null &&
        knownPlace.longitude != null
      ) {
        return selectPlace(knownPlace);
      }

      const requestId = selectionRequestIdRef.current + 1;
      selectionRequestIdRef.current = requestId;
      let googlePlace;

      try {
        googlePlace = await getGooglePlaceDetails(poi.placeId);
      } catch (error) {
        if (selectionRequestIdRef.current !== requestId) return undefined;

        throw error;
      }

      const knownBookmarkedPlace = bookmarkedPlaces.find(
        (place) => place.placeId === poi.placeId,
      );
      const place = {
        ...convertGooglePlaceToPlace(googlePlace, poi),
        bookmarked: Boolean(knownBookmarkedPlace),
      };

      if (selectionRequestIdRef.current !== requestId) return undefined;

      setSelectedPlace(place);
      return place;
    },
    [bookmarkedPlaces, findKnownPlace, selectPlace],
  );

  const updateSelectedPlaceBookmark = useCallback(
    (placeId: string, bookmarked: boolean) => {
      setSelectedPlace((currentPlace) =>
        currentPlace?.placeId === placeId
          ? { ...currentPlace, bookmarked }
          : currentPlace,
      );
    },
    [],
  );

  const resolvedSelectedPlace = useMemo(() => {
    if (
      !selectedPlace ||
      selectedPlace.bookmarked ||
      !bookmarkedPlaces.some((place) => place.placeId === selectedPlace.placeId)
    ) {
      return selectedPlace;
    }

    return { ...selectedPlace, bookmarked: true };
  }, [bookmarkedPlaces, selectedPlace]);

  return {
    clearSelectedPlace,
    selectedPlace: resolvedSelectedPlace,
    selectedPlaceId: resolvedSelectedPlace?.placeId,
    selectGooglePlace,
    selectKnownPlace,
    selectPlace,
    updateSelectedPlaceBookmark,
  };
};
