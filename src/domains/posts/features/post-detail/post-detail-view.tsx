import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { StartChatButton } from '@/domains/chat/features/start-chat/start-chat-button';
import { PostDetailComments } from '@/domains/posts/features/post-detail/post-detail-comments';
import type { PostDetail } from '@/domains/posts/model/post-detail';
import { PostDetailConditionSection } from '@/domains/posts/sections/post-detail-condition-section';
import { PostDetailContentSection } from '@/domains/posts/sections/post-detail-content-section';
import { MoreIcon } from '@/shared/components/icons';
import { Header } from '@/shared/components/layout';
import { Modal, PostMenuBottomSheet } from '@/shared/components/ui';
import { ROUTES } from '@/shared/config';
import { useContentShare } from '@/shared/hooks/use-content-share';
import { useIsShareEntry } from '@/shared/hooks/use-share-entry';

import { usePostDelete } from './use-post-delete';

interface PostDetailViewProps {
  post: PostDetail;
}

export const PostDetailView = ({ post }: PostDetailViewProps) => {
  const router = useRouter();
  const [isMenuBottomSheetOpen, setIsMenuBottomSheetOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const { deletePost, isPending: isDeleting } = usePostDelete(post.postId);
  const { shareContent } = useContentShare();
  const isShareEntry = useIsShareEntry();

  const handleDeleteModalClose = () => {
    if (isDeleting) {
      return;
    }

    setIsDeleteModalOpen(false);
  };

  return (
    <div className="min-h-dvh bg-white">
      <div className="sticky top-0 z-20 bg-white">
        <Header
          hasBackButton
          backFallbackHref={isShareEntry ? ROUTES.PARTNER : undefined}
          right={
            <button
              aria-label="게시물 메뉴"
              className="flex size-11 items-center justify-center text-gray-800"
              type="button"
              onClick={() => setIsMenuBottomSheetOpen(true)}
            >
              <MoreIcon className="size-6" />
            </button>
          }
        />
      </div>

      <main className="flex flex-col gap-10 px-4 pt-4 pb-35">
        <PostDetailContentSection post={post} />

        <div className="border-t border-gray-100 pt-4">
          <PostDetailConditionSection post={post} />
        </div>

        <div className="border-t border-gray-100 pt-4">
          <PostDetailComments
            postId={post.postId}
            viewCount={post.viewCount}
            commentCount={post.commentCount}
          />
        </div>
      </main>

      {!post.isMine && (
        <div className="pointer-events-none fixed bottom-28.5 left-1/2 z-20 flex w-full max-w-107.5 -translate-x-1/2 justify-end px-4">
          <StartChatButton
            participantUserId={post.author.userId}
            postId={post.postId}
          />
        </div>
      )}

      <PostMenuBottomSheet
        open={isMenuBottomSheetOpen}
        isMine={post.isMine}
        onClose={() => setIsMenuBottomSheetOpen(false)}
        onAction={(action) => {
          if (action === 'share') {
            void shareContent({
              title: post.title,
              url: ROUTES.POST.DETAIL(post.postId),
              markAsShareEntry: true,
            });
            return;
          }

          if (action === 'edit') {
            router.push(ROUTES.POST.EDIT(post.postId));
            return;
          }

          setIsDeleteModalOpen(true);
        }}
      />

      <Modal
        open={isDeleteModalOpen}
        title="게시글을 삭제할까요?"
        description="삭제한 게시글은 복구할 수 없어요."
        cancelLabel="취소"
        confirmLabel={isDeleting ? '삭제 중...' : '삭제하기'}
        onClose={handleDeleteModalClose}
        onConfirm={deletePost}
      />
    </div>
  );
};
