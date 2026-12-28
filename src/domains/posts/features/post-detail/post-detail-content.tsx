'use client';

import { useSuspenseQuery } from '@tanstack/react-query';

import { POST_QUERY_OPTIONS } from '@/domains/posts/api/query';
import { PostDetailView } from '@/domains/posts/features/post-detail/post-detail-view';
import { useAnalyticsPageEvent } from '@/shared/analytics/use-analytics-page-event';

interface PostDetailContentProps {
  postId: number;
}

export const PostDetailContent = ({ postId }: PostDetailContentProps) => {
  const { data: post } = useSuspenseQuery(POST_QUERY_OPTIONS.DETAIL(postId));

  useAnalyticsPageEvent([
    'partner_post_viewed',
    {
      post_id: String(postId),
      is_own_post: post.isMine,
    },
  ]);

  return <PostDetailView post={post} />;
};
