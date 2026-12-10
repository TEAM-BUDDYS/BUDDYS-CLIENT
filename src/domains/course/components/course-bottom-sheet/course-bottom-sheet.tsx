import { type Ref, useMemo } from 'react';

import type { Place } from '@/domains/course/api/type';
import {
  CourseTab,
  type CourseTabValue,
} from '@/domains/course/components/course-tab/course-tab';
import type { NearbyCourseItem } from '@/domains/course/model/course-place';
import { BottomSheet, HorizontalCardSkeleton } from '@/shared/components/ui';

import { BookmarkedPlaceContent } from './bookmarked-place-content';
import { NearbyCourseContent } from './nearby-course-content';
import { RecommendedCourseContent } from './recommended-course-content/recommended-course-content';

const DEFAULT_SNAP_POINT = 0.59;
const EXPANDED_SNAP_POINT = 0.78;

export type CourseBottomSheetPosition = 'collapsed' | 'default' | 'expanded';

interface CourseBottomSheetProps {
  open: boolean;
  collapsedHeight: number;
  contentRef?: Ref<HTMLDivElement>;
  position: CourseBottomSheetPosition;
  tab: CourseTabValue;
  bookmarkedItems: readonly NearbyCourseItem[];
  hasBookmarkError?: boolean;
  hasBookmarkNextPage?: boolean;
  hasNearbyError?: boolean;
  hasNearbyNextPage?: boolean;
  hasLocationError?: boolean;
  isBookmarkMode: boolean;
  isBookmarkFetchNextPageError?: boolean;
  isBookmarkFetchingNextPage?: boolean;
  isBookmarkLoading?: boolean;
  isNearbyLoading?: boolean;
  isNearbySearchMode?: boolean;
  isNearbyFetchNextPageError?: boolean;
  isNearbyFetchingNextPage?: boolean;
  isPlaceSelectionLoading?: boolean;
  nearbyItems: readonly NearbyCourseItem[];
  pendingBookmarkPlaceIds?: ReadonlySet<string>;
  onClose: () => void;
  onPositionChange: (position: CourseBottomSheetPosition) => void;
  onTabChange: (tab: CourseTabValue) => void;
  onBookmarkChange: (placeId: string, nextBookmarked: boolean) => void;
  onPlaceSelect: (place: Place) => void;
  onBookmarkLoadMore?: () => void;
  onBookmarkRetry?: () => void;
  onExploreClick: () => void;
  onNearbyRetry?: () => void;
  onNearbyLoadMore?: () => void;
  onSuggestedMoreClick: () => void;
}

export const CourseBottomSheet = ({
  open,
  collapsedHeight,
  contentRef,
  position,
  tab,
  bookmarkedItems,
  hasBookmarkError = false,
  hasBookmarkNextPage = false,
  hasNearbyError = false,
  hasNearbyNextPage = false,
  hasLocationError = false,
  isBookmarkMode,
  isBookmarkFetchNextPageError = false,
  isBookmarkFetchingNextPage = false,
  isBookmarkLoading = false,
  isNearbyLoading = false,
  isNearbySearchMode = false,
  isNearbyFetchNextPageError = false,
  isNearbyFetchingNextPage = false,
  isPlaceSelectionLoading = false,
  nearbyItems,
  pendingBookmarkPlaceIds,
  onClose,
  onPositionChange,
  onTabChange,
  onBookmarkChange,
  onPlaceSelect,
  onBookmarkLoadMore,
  onBookmarkRetry,
  onExploreClick,
  onNearbyRetry,
  onNearbyLoadMore,
  onSuggestedMoreClick,
}: CourseBottomSheetProps) => {
  const collapsedSnapPoint = `${collapsedHeight}px`;
  const snapPoints = useMemo(
    () => [collapsedSnapPoint, DEFAULT_SNAP_POINT, EXPANDED_SNAP_POINT],
    [collapsedSnapPoint],
  );
  const handleSnapPointChange = (snapPoint: number | string | null) => {
    if (snapPoint === collapsedSnapPoint) {
      onPositionChange('collapsed');
      return;
    }

    if (snapPoint === EXPANDED_SNAP_POINT) {
      onPositionChange('expanded');
      return;
    }

    onPositionChange('default');
  };

  const activeSnapPoint = {
    collapsed: collapsedSnapPoint,
    default: DEFAULT_SNAP_POINT,
    expanded: EXPANDED_SNAP_POINT,
  }[position];

  return (
    <BottomSheet
      contentRef={contentRef}
      activeSnapPoint={activeSnapPoint}
      open={open}
      ariaLabel="코스 탐색"
      className="z-10 flex h-dvh max-h-none flex-col"
      dismissible={false}
      modal={false}
      repositionInputs={false}
      snapPoints={snapPoints}
      onClose={onClose}
      onSnapPointChange={handleSnapPointChange}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {!isBookmarkMode ? (
          <div className="shrink-0 px-4 pb-4">
            <CourseTab value={tab} onChange={onTabChange} />
          </div>
        ) : null}

        <div
          key={tab}
          className="min-h-0 flex-1 scrollbar-none overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-100 [&::-webkit-scrollbar]:hidden"
        >
          {isPlaceSelectionLoading ? (
            <div
              role="status"
              aria-label="장소 정보를 불러오는 중"
              className="border-b border-gray-50 pb-6"
            >
              <HorizontalCardSkeleton />
            </div>
          ) : isBookmarkMode ? (
            <BookmarkedPlaceContent
              hasError={hasBookmarkError}
              hasNextPage={hasBookmarkNextPage}
              isFetchNextPageError={isBookmarkFetchNextPageError}
              isFetchingNextPage={isBookmarkFetchingNextPage}
              isLoading={isBookmarkLoading}
              items={bookmarkedItems}
              pendingBookmarkPlaceIds={pendingBookmarkPlaceIds}
              onBookmarkChange={onBookmarkChange}
              onPlaceSelect={onPlaceSelect}
              onLoadMore={onBookmarkLoadMore}
              onRetry={onBookmarkRetry}
            />
          ) : tab === 'nearby' ? (
            <NearbyCourseContent
              hasError={hasNearbyError}
              hasLocationError={hasLocationError}
              hasNextPage={hasNearbyNextPage}
              isFetchNextPageError={isNearbyFetchNextPageError}
              isFetchingNextPage={isNearbyFetchingNextPage}
              isLoading={isNearbyLoading}
              isSearchMode={isNearbySearchMode}
              items={nearbyItems}
              pendingBookmarkPlaceIds={pendingBookmarkPlaceIds}
              onBookmarkChange={onBookmarkChange}
              onPlaceSelect={onPlaceSelect}
              onLoadMore={onNearbyLoadMore}
              onRetry={onNearbyRetry}
            />
          ) : (
            <RecommendedCourseContent
              onExploreClick={onExploreClick}
              onSuggestedMoreClick={onSuggestedMoreClick}
            />
          )}
        </div>
      </div>
    </BottomSheet>
  );
};
