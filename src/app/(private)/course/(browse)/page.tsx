'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Place } from '@/domains/course/api/type';
import { CourseBottomSheet } from '@/domains/course/components/course-bottom-sheet/course-bottom-sheet';
import { CourseMap } from '@/domains/course/components/course-map/course-map';
import { MapFloatingControls } from '@/domains/course/components/map-floating-controls/map-floating-controls';
import { useCourseBrowse } from '@/domains/course/features/course-browse/course-browse-provider';
import { useBookmarkedPlaceMarkers } from '@/domains/course/features/course-browse/use-bookmarked-place-markers';
import { useBookmarkedPlaces } from '@/domains/course/features/course-browse/use-bookmarked-places';
import { useCollapsedSheetHeight } from '@/domains/course/features/course-browse/use-collapsed-sheet-height';
import { useNearbyPlaces } from '@/domains/course/features/course-browse/use-nearby-places';
import { usePlaceBookmark } from '@/domains/course/features/course-browse/use-place-bookmark';
import { useCoursePlaceSelection } from '@/domains/course/hook/use-course-place-selection';
import type {
  CourseMapBounds,
  CourseMapCenter,
} from '@/domains/course/model/course-map';
import {
  type CourseMapCategory,
  getNearbyCourseItems,
  mergeCoursePlaces,
} from '@/domains/course/model/course-place';
import type { GoogleMapPoi } from '@/domains/course/model/google-place';
import { cn } from '@/lib/cn';
import {
  AccommodationIcon,
  CafeIcon,
  FoodIcon,
  SightseeingIcon,
} from '@/shared/components/icons';
import { Header } from '@/shared/components/layout';
import { ChipButton, Searchbar, useToast } from '@/shared/components/ui';
import { ROUTES } from '@/shared/config';

const MAP_CATEGORY_ITEMS = [
  { key: 'sightseeing', label: '관광', icon: SightseeingIcon },
  { key: 'food', label: '음식', icon: FoodIcon },
  { key: 'cafe', label: '카페', icon: CafeIcon },
  { key: 'accommodation', label: '숙소', icon: AccommodationIcon },
] as const;

export default function CoursePage() {
  const router = useRouter();
  const { height: collapsedSheetHeight, measurementRef } =
    useCollapsedSheetHeight();
  const { showToast } = useToast();
  const bottomSheetRef = useRef<HTMLDivElement>(null);
  const [mapBounds, setMapBounds] = useState<CourseMapBounds | null>(null);
  const mapCenterRef = useRef<CourseMapCenter | null>(null);
  const [nearbyQueryCenter, setNearbyQueryCenter] =
    useState<CourseMapCenter | null>(null);
  const [cameraRequestId, setCameraRequestId] = useState(0);
  const [locationCameraTarget, setLocationCameraTarget] =
    useState<CourseMapCenter | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const locationRequestPendingRef = useRef(false);
  const [bookmarkMarkerDataUpdatedAtAtClick, setBookmarkMarkerDataUpdatedAt] =
    useState<number | null>(null);
  const {
    bottomSheetPosition,
    bottomSheetTab,
    currentLocation,
    currentLocationStatus,
    isBookmarkMode,
    isCurrentLocationVisible,
    refetchCurrentLocation,
    searchKeyword,
    selectedCategory,
    setBottomSheetPosition,
    setBottomSheetTab,
    setIsBookmarkMode,
    setIsCurrentLocationVisible,
    setSearchKeyword,
    setSelectedCategory,
  } = useCourseBrowse();
  const {
    hasError: hasNearbyError,
    hasNextPage: hasNearbyNextPage,
    isFetchNextPageError: isNearbyFetchNextPageError,
    isFetchingNextPage: isNearbyFetchingNextPage,
    isLoading: isNearbyLoading,
    isSearchMode,
    loadMore: loadMoreNearbyPlaces,
    places: nearbyPlaces,
    refetch: refetchNearbyPlaces,
  } = useNearbyPlaces({
    enabled: bottomSheetTab === 'nearby' && !isBookmarkMode,
    currentLocation,
    searchKeyword,
    selectedCategory,
    nearbyCenter: nearbyQueryCenter ?? currentLocation,
  });
  const bookmarkedMarkers = useBookmarkedPlaceMarkers({ bounds: mapBounds });
  const {
    clearSelectedPlace,
    selectedPlace,
    selectedPlaceId,
    selectGooglePlace,
    selectNearbyPlace,
    selectPlace,
    updateSelectedPlaceBookmark,
  } = useCoursePlaceSelection({
    nearbyPlaces,
    bookmarkedPlaces: bookmarkedMarkers.places,
  });
  const nearbyItems = useMemo(
    () => getNearbyCourseItems(nearbyPlaces, selectedPlace),
    [nearbyPlaces, selectedPlace],
  );
  const { pendingPlaceIds: pendingBookmarkPlaceIds, updateBookmark } =
    usePlaceBookmark({
      onBookmarkChange: updateSelectedPlaceBookmark,
    });
  const bookmarkedList = useBookmarkedPlaces({ enabled: isBookmarkMode });
  const mapPlaces = useMemo(
    () =>
      mergeCoursePlaces(
        isBookmarkMode ? [] : nearbyPlaces,
        isBookmarkMode ? bookmarkedMarkers.places : [],
        selectedPlace ? [selectedPlace] : [],
      ),
    [bookmarkedMarkers.places, isBookmarkMode, nearbyPlaces, selectedPlace],
  );

  const handleMapBoundsChange = useCallback((bounds: CourseMapBounds) => {
    setMapBounds((currentBounds) => {
      if (
        currentBounds?.swLat === bounds.swLat &&
        currentBounds.swLng === bounds.swLng &&
        currentBounds.neLat === bounds.neLat &&
        currentBounds.neLng === bounds.neLng
      ) {
        return currentBounds;
      }

      return bounds;
    });
  }, []);

  const handleMapCenterChange = useCallback((center: CourseMapCenter) => {
    mapCenterRef.current = center;
  }, []);

  useEffect(() => {
    if (currentLocationStatus !== 'idle') return;

    void refetchCurrentLocation();
  }, [currentLocationStatus, refetchCurrentLocation]);

  const isCurrentLocationLoading =
    currentLocationStatus === 'idle' || currentLocationStatus === 'loading';
  const hasLocationError = currentLocationStatus === 'error';
  const isWaitingForBookmarkMarkers =
    bookmarkMarkerDataUpdatedAtAtClick !== null &&
    bookmarkedMarkers.isLoading &&
    bookmarkedMarkers.dataUpdatedAt === bookmarkMarkerDataUpdatedAtAtClick;

  const handleCategoryChange = (category: CourseMapCategory) => {
    const center = mapCenterRef.current ?? currentLocation;
    if (!center) {
      showToast('지도 위치를 확인한 뒤 다시 시도해 주세요', {
        variant: 'gray',
      });
      return;
    }

    clearSelectedPlace();
    setSearchKeyword('');
    setNearbyQueryCenter(center);
    setIsBookmarkMode(false);
    setLocationCameraTarget(null);
    setBottomSheetTab('nearby');
    setBookmarkMarkerDataUpdatedAt(null);
    setSelectedCategory((currentCategory) =>
      currentCategory === category ? undefined : category,
    );
  };

  const handleSearchKeywordChange = (keyword: string) => {
    clearSelectedPlace();
    setNearbyQueryCenter(null);
    setIsBookmarkMode(false);
    setBottomSheetTab('nearby');
    if (
      keyword.trim() &&
      (!searchKeyword.trim() || isBookmarkMode || bottomSheetTab !== 'nearby')
    ) {
      setBottomSheetPosition('default');
    }
    setSearchKeyword(keyword);
  };

  const handleLocationClick = async () => {
    if (
      currentLocationStatus === 'loading' ||
      locationRequestPendingRef.current
    ) {
      return;
    }

    locationRequestPendingRef.current = true;
    setIsLocating(true);

    try {
      const location = await refetchCurrentLocation();

      if (!location) {
        showToast('위치 권한을 확인하거나 다시 시도해 주세요', {
          variant: 'gray',
        });
        return;
      }

      clearSelectedPlace();
      setNearbyQueryCenter(null);
      setIsCurrentLocationVisible(true);
      setLocationCameraTarget(location);
      setBottomSheetPosition((position) =>
        position === 'expanded' ? 'default' : position,
      );
      setCameraRequestId((requestId) => requestId + 1);
    } finally {
      locationRequestPendingRef.current = false;
      setIsLocating(false);
    }
  };

  const handleBookmarkModeClick = () => {
    const nextBookmarkMode = !isBookmarkMode;

    setIsBookmarkMode(nextBookmarkMode);

    if (nextBookmarkMode) {
      setLocationCameraTarget(null);
      setBottomSheetPosition('default');
    }
  };

  const openSelectedPlace = (preserveBookmarkMode = false) => {
    setLocationCameraTarget(null);

    if (!preserveBookmarkMode) {
      setIsBookmarkMode(false);
      setBottomSheetTab('nearby');
    }
    setBottomSheetPosition('default');
  };

  const handlePlaceSelect = (placeId: string) => {
    const place = selectNearbyPlace(placeId);

    if (place) openSelectedPlace(isBookmarkMode && place.bookmarked);
  };

  const handleCardPlaceSelect = (place: Place) => {
    if (place.latitude == null || place.longitude == null) {
      showToast('이 장소의 위치 정보가 없어요', { variant: 'gray' });
      return;
    }

    const selected = selectPlace(place);
    openSelectedPlace(isBookmarkMode && selected.bookmarked);
    setCameraRequestId((requestId) => requestId + 1);
  };

  const handlePoiSelect = async (poi: GoogleMapPoi) => {
    setBookmarkMarkerDataUpdatedAt(
      bookmarkedMarkers.isLoading ? bookmarkedMarkers.dataUpdatedAt : null,
    );
    setLocationCameraTarget(null);
    setBottomSheetPosition('default');

    try {
      const place = await selectGooglePlace(poi);

      if (place) openSelectedPlace(isBookmarkMode && place.bookmarked);
    } catch {
      setBookmarkMarkerDataUpdatedAt(null);
      showToast('장소 정보를 불러오지 못했어요', { variant: 'gray' });
    }
  };

  const handleBookmarkChange = async (
    placeId: string,
    nextBookmarked: boolean,
  ) => {
    try {
      await updateBookmark({ placeId, nextBookmarked });
    } catch {
      showToast(
        nextBookmarked
          ? '장소를 저장하지 못했어요'
          : '장소 저장을 취소하지 못했어요',
        { variant: 'gray' },
      );
    }
  };

  const handleNearbyRetry = () => {
    if (!isSearchMode && !nearbyQueryCenter && hasLocationError) {
      void refetchCurrentLocation();
      return;
    }

    void refetchNearbyPlaces();
  };

  const handleBookmarkRetry = () => {
    if (bookmarkedList.hasError) {
      void bookmarkedList.refetch();
    }

    if (bookmarkedMarkers.hasError) {
      void bookmarkedMarkers.refetch();
    }
  };

  return (
    <>
      <div
        ref={measurementRef}
        aria-hidden="true"
        className="pointer-events-none invisible fixed h-[calc(var(--bottom-navigation-height)+20px)] w-0"
      />
      <main className="fixed inset-0 mx-auto w-full max-w-107.5 min-w-93.75 pb-[var(--bottom-navigation-height)]">
        <Header
          className="absolute top-0 left-0 z-10 bg-transparent"
          hasBackButton
          content={
            <Searchbar
              aria-label="장소 검색"
              containerClassName="bg-white"
              searchIconClassName="text-gray-200"
              size="small"
              value={searchKeyword}
              onChange={handleSearchKeywordChange}
              onFocus={() => setSelectedCategory(undefined)}
              onKeyDown={(event) => {
                if (
                  event.key !== 'Enter' ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229
                ) {
                  return;
                }

                event.preventDefault();
                event.currentTarget.blur();
              }}
            />
          }
        />

        <div className="absolute top-15 left-0 z-10 flex w-full gap-2 px-5">
          {MAP_CATEGORY_ITEMS.map(({ key, label, icon: Icon }) => (
            <ChipButton
              key={key}
              active={selectedCategory === key}
              className="text-caption-m-12 h-8.5 w-16.75 gap-1 border-0 px-3 py-2 shadow-[0_2px_4px_0_rgba(0,0,0,0.12)]"
              variant="fillMedium"
              onClick={() => handleCategoryChange(key)}
            >
              <Icon className="size-4.5" />
              {label}
            </ChipButton>
          ))}
        </div>

        <CourseMap
          bottomSheetRef={bottomSheetRef}
          cameraRequestId={cameraRequestId}
          key={currentLocation ? 'current-location' : 'fallback-location'}
          bottomOverlayRatio={
            bottomSheetPosition === 'expanded'
              ? 0.78
              : bottomSheetPosition === 'default'
                ? 0.59
                : undefined
          }
          bottomOverlayHeight={
            bottomSheetPosition === 'collapsed' ? collapsedSheetHeight : 0
          }
          cameraTarget={locationCameraTarget}
          currentLocation={currentLocation}
          places={mapPlaces}
          preserveCamera={bottomSheetPosition === 'expanded'}
          selectedPlace={selectedPlace}
          selectedPlaceId={selectedPlaceId}
          showCurrentLocation={isCurrentLocationVisible}
          onBoundsChange={handleMapBoundsChange}
          onCenterChange={handleMapCenterChange}
          onPlaceSelect={handlePlaceSelect}
          onPoiSelect={(poi) => void handlePoiSelect(poi)}
        />

        <div
          className={cn(
            'absolute right-4 z-10',
            bottomSheetPosition === 'default'
              ? 'bottom-[calc(59dvh+16px)]'
              : 'top-15',
          )}
        >
          <MapFloatingControls
            isBookmarkMode={isBookmarkMode}
            isLocationLoading={isLocating}
            onBookmarkClick={handleBookmarkModeClick}
            onLocationClick={handleLocationClick}
          />
        </div>

        <CourseBottomSheet
          collapsedHeight={collapsedSheetHeight}
          contentRef={bottomSheetRef}
          open
          position={bottomSheetPosition}
          tab={bottomSheetTab}
          bookmarkedItems={bookmarkedList.items}
          hasBookmarkError={
            bookmarkedList.hasError || bookmarkedMarkers.hasError
          }
          hasBookmarkNextPage={bookmarkedList.hasNextPage}
          hasNearbyError={hasNearbyError}
          hasNearbyNextPage={hasNearbyNextPage}
          hasLocationError={
            !isSearchMode && !nearbyQueryCenter && hasLocationError
          }
          isBookmarkMode={isBookmarkMode}
          isBookmarkFetchNextPageError={bookmarkedList.isFetchNextPageError}
          isBookmarkFetchingNextPage={bookmarkedList.isFetchingNextPage}
          isBookmarkLoading={bookmarkedList.isLoading}
          isNearbyLoading={
            (!isSearchMode && !nearbyQueryCenter && isCurrentLocationLoading) ||
            isNearbyLoading
          }
          isNearbySearchMode={isSearchMode}
          isNearbyFetchNextPageError={isNearbyFetchNextPageError}
          isNearbyFetchingNextPage={isNearbyFetchingNextPage}
          isPlaceSelectionLoading={isWaitingForBookmarkMarkers}
          nearbyItems={nearbyItems}
          pendingBookmarkPlaceIds={pendingBookmarkPlaceIds}
          onPlaceSelect={handleCardPlaceSelect}
          onClose={() => setBottomSheetPosition('collapsed')}
          onPositionChange={setBottomSheetPosition}
          onTabChange={setBottomSheetTab}
          onBookmarkChange={(placeId, nextBookmarked) =>
            void handleBookmarkChange(placeId, nextBookmarked)
          }
          onBookmarkLoadMore={bookmarkedList.loadMore}
          onBookmarkRetry={handleBookmarkRetry}
          onExploreClick={() => router.push(ROUTES.COURSE.CUSTOMIZED_EXPLORE)}
          onNearbyRetry={handleNearbyRetry}
          onNearbyLoadMore={loadMoreNearbyPlaces}
          onSuggestedMoreClick={() =>
            router.push(ROUTES.COURSE.SUGGEST_EXPLORE)
          }
        />
      </main>
    </>
  );
}
