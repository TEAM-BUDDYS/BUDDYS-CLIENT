'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { POST_MUTATION_OPTIONS } from '@/domains/posts/api/query';
import { PostRecruitmentStatusBottomSheet } from '@/domains/posts/components/post-recruitment-status-bottom-sheet/post-recruitment-status-bottom-sheet';
import { PostRecruitmentStatusButton } from '@/domains/posts/components/post-recruitment-status-button/post-recruitment-status-button';
import { usePostBookmark } from '@/domains/posts/features/post-bookmark/use-post-bookmark';
import type { PostRecruitmentStatusTypes } from '@/domains/posts/model/post-recruitment-status';
import { trackAnalyticsEvent } from '@/shared/analytics/amplitude';
import { POST_QUERY_KEY, RECOMMENDATION_QUERY_KEY } from '@/shared/api';
import { defaultProfileImage } from '@/shared/assets/illustrations';
import { BookmarkButton, useToast } from '@/shared/components/ui';
import { CommonImage } from '@/shared/components/ui/common-image/common-image';
import { ROUTES } from '@/shared/config';

interface PostDetailProfileHeaderProps {
  postId: number;
  userId: number;
  nickname: string;
  profileDescription: string;
  profileImageUrl?: string;
  recruitmentStatus?: PostRecruitmentStatusTypes;
  isMine: boolean;
  isBookmarked: boolean;
}

export const PostDetailProfileHeader = ({
  postId,
  userId,
  nickname,
  profileDescription,
  profileImageUrl,
  recruitmentStatus = 'RECRUITING',
  isMine,
  isBookmarked,
}: PostDetailProfileHeaderProps) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const profileImageSrc = profileImageUrl || defaultProfileImage;
  const profileHref = isMine
    ? ROUTES.PROFILE.ROOT
    : ROUTES.PROFILE.DETAIL(userId);
  const [selectedRecruitmentStatus, setSelectedRecruitmentStatus] =
    useState(recruitmentStatus);
  const [isStatusBottomSheetOpen, setIsStatusBottomSheetOpen] = useState(false);
  const bookmark = usePostBookmark({ postId, isBookmarked });
  const updateStatusMutation = useMutation({
    ...POST_MUTATION_OPTIONS.UPDATE_STATUS(),
    onSuccess: ({ status }) => {
      if (
        selectedRecruitmentStatus === 'RECRUITING' &&
        status === 'COMPLETED'
      ) {
        trackAnalyticsEvent('recruit_status_changed', {
          post_id: String(postId),
          status: 'closed',
        });
      }
      setSelectedRecruitmentStatus(status);
      showToast('모집 상태가 변경되었어요', {
        bottomOffsetClassName: 'bottom-26.5',
      });

      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: POST_QUERY_KEY.DETAIL(postId),
        }),
        queryClient.invalidateQueries({
          queryKey: RECOMMENDATION_QUERY_KEY.POSTS_ALL(),
        }),
      ]);
    },
    onError: () => {
      showToast('모집 상태를 변경하지 못했어요. 다시 시도해 주세요.', {
        bottomOffsetClassName: 'bottom-26.5',
        variant: 'gray',
      });
    },
  });

  const handleStatusButtonClick = () => {
    setIsStatusBottomSheetOpen(true);
  };

  const handleStatusBottomSheetClose = () => {
    setIsStatusBottomSheetOpen(false);
  };

  const handleRecruitmentStatusSelect = (
    status: PostRecruitmentStatusTypes,
  ) => {
    if (
      status === selectedRecruitmentStatus ||
      updateStatusMutation.isPending
    ) {
      return;
    }

    updateStatusMutation.mutate({
      postId,
      body: { status },
    });
  };

  return (
    <header className="flex w-full items-center justify-between">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href={profileHref}
          aria-label={`${nickname} 프로필로 이동`}
          className="shrink-0 rounded-full"
        >
          <CommonImage
            src={profileImageSrc}
            alt=""
            width={44}
            height={44}
            sizes="44px"
            radius="rounded-full"
            className="size-11 border border-gray-100"
          />
        </Link>

        <div className="flex min-w-0 flex-col">
          <strong className="text-body-sb-16 truncate text-gray-800">
            {nickname}
          </strong>
          <span className="text-body-r-14 truncate text-gray-500">
            {profileDescription}
          </span>
        </div>
      </div>

      {isMine ? (
        <>
          <PostRecruitmentStatusButton
            aria-busy={updateStatusMutation.isPending}
            aria-expanded={isStatusBottomSheetOpen}
            aria-haspopup="dialog"
            className="shrink-0"
            disabled={updateStatusMutation.isPending}
            status={selectedRecruitmentStatus}
            onClick={handleStatusButtonClick}
          />
          <PostRecruitmentStatusBottomSheet
            open={isStatusBottomSheetOpen}
            value={selectedRecruitmentStatus}
            onClose={handleStatusBottomSheetClose}
            onSelect={handleRecruitmentStatusSelect}
          />
        </>
      ) : (
        <BookmarkButton
          isBookmarked={bookmark.isBookmarked}
          aria-busy={bookmark.isPending}
          className={
            bookmark.isBookmarked ? 'size-12' : 'size-12 text-gray-500'
          }
          disabled={bookmark.isPending}
          onClick={bookmark.toggleBookmark}
        />
      )}
    </header>
  );
};
