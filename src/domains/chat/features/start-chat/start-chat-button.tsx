'use client';

import * as Sentry from '@sentry/nextjs';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { useAuthSession } from '@/domains/auth/features/auth-session/auth-session-provider';
import { trackAnalyticsEvent } from '@/shared/analytics/amplitude';
import { ChatIcon } from '@/shared/components/icons';
import { IconButton, useToast } from '@/shared/components/ui';

import { createChatRoom } from '../../api/query';
import type { CreateChatRoomRequest } from '../../api/type';

interface StartChatButtonProps {
  participantUserId: number;
  postId: number;
}

export const StartChatButton = ({
  participantUserId,
  postId,
}: StartChatButtonProps) => {
  const router = useRouter();
  const { showToast } = useToast();

  const { captureSessionGuard } = useAuthSession();
  const createChatRoomMutation = useMutation({
    mutationFn: (variables: {
      body: CreateChatRoomRequest;
      postId: number;
      isCurrentSession: () => boolean;
    }) => createChatRoom(variables.body),
    onSuccess: (response, variables) => {
      if (
        response.success === false ||
        !response.data?.chatRoomId ||
        response.data.isNewRoom !== true ||
        !variables.isCurrentSession()
      )
        return;

      trackAnalyticsEvent('chat_started', {
        post_id: String(variables.postId),
      });
    },
  });

  const handleChatClick = () => {
    createChatRoomMutation.mutate(
      {
        body: { participantUserId },
        postId,
        isCurrentSession: captureSessionGuard(),
      },
      {
        onSuccess: (response, variables) => {
          if (!variables.isCurrentSession()) return;
          const chatRoomId = response.data?.chatRoomId;

          if (response.success === false || !chatRoomId) {
            const error = new Error('채팅방 생성 응답이 올바르지 않습니다.');

            Sentry.captureException(error);

            showToast('채팅방을 시작하지 못했어요. 다시 시도해 주세요.', {
              variant: 'gray',
            });

            return;
          }

          router.push(`/chat/${chatRoomId}`);
        },
        onError: (error, variables) => {
          if (!variables.isCurrentSession()) return;
          Sentry.captureException(error);

          showToast('채팅방을 시작하지 못했어요. 다시 시도해 주세요.', {
            variant: 'gray',
          });
        },
      },
    );
  };

  return (
    <IconButton
      className="text-body-sb-14 pointer-events-auto px-4 py-[13.5px]"
      disabled={createChatRoomMutation.isPending}
      icon={<ChatIcon />}
      iconClassName="size-5"
      variant="primary"
      onClick={handleChatClick}
    >
      {createChatRoomMutation.isPending ? '연결 중...' : '채팅하기'}
    </IconButton>
  );
};
