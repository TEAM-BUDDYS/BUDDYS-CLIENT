'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isHTTPError, isNetworkError, isTimeoutError } from 'ky';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { COURSE_MUTATION_OPTIONS } from '@/domains/course/api/course';
import type { CourseErrorResponse } from '@/domains/course/api/type';
import { COURSE_QUERY_KEY, USER_QUERY_KEY } from '@/shared/api';
import { useImageUpload, validateImageFile } from '@/shared/api/image';
import { useToast } from '@/shared/components/ui';
import { ROUTES } from '@/shared/config';

import { COURSE_CREATE_MAX_TITLE_LENGTH } from './constants';
import {
  convertCourseCreateValueToRequest,
  convertCourseUpdateValueToRequest,
} from './course-create-payload';
import type { CourseCreateInitialValue, CourseCreateValue } from './model';

const getCourseSubmitErrorMessage = (error: unknown, isEditMode: boolean) => {
  const defaultMessage = `코스를 ${isEditMode ? '수정' : '등록'}하지 못했습니다.`;

  if (isTimeoutError(error)) {
    return '요청 시간이 초과되었습니다. 다시 시도해 주세요.';
  }

  if (isNetworkError(error)) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }

  if (isHTTPError(error)) {
    if (error.response.status >= 500) {
      return '서버에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.';
    }

    const response = error.data as CourseErrorResponse | undefined;

    if (isEditMode && response?.code === 'COURSE-E003') {
      return '탈퇴했거나 존재하지 않는 사용자는 동행으로 추가할 수 없어요.';
    }

    if (isEditMode && response?.code === 'COURSE-E008') {
      return '코스 작성자는 동행으로 추가할 수 없어요.';
    }

    return response?.message || defaultMessage;
  }

  return error instanceof Error ? error.message : defaultMessage;
};

export const useCourseSubmit = (
  currentUserId: number | null,
  initialCourse?: Pick<
    CourseCreateInitialValue,
    'courseId' | 'companions' | 'detail'
  >,
  onCreateSuccess?: () => void,
) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { uploadImage } = useImageUpload();
  const createCourseMutation = useMutation(COURSE_MUTATION_OPTIONS.CREATE());
  const updateCourseMutation = useMutation(COURSE_MUTATION_OPTIONS.UPDATE());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(
    null,
  );

  const clearSubmitError = () => {
    setSubmitErrorMessage(null);
  };

  const uploadDayImages = async (value: CourseCreateValue) => {
    value.days
      .flatMap(({ images }) =>
        images.flatMap((image) => (image.type === 'new' ? [image.file] : [])),
      )
      .forEach(validateImageFile);

    const dayImageUrls: string[][] = [];

    for (const day of value.days) {
      const uploadResults = await Promise.allSettled(
        day.images.map((image) =>
          image.type === 'existing'
            ? image.imageUrl
            : uploadImage({ file: image.file, imageDomain: 'COURSE' }),
        ),
      );
      const failedUploadResult = uploadResults.find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      );

      if (failedUploadResult) {
        throw failedUploadResult.reason;
      }

      dayImageUrls.push(
        uploadResults.flatMap((result) =>
          result.status === 'fulfilled' ? [result.value] : [],
        ),
      );
    }

    return dayImageUrls;
  };

  const submitCourse = async (value: CourseCreateValue) => {
    const title = value.detail.title.trim();
    if (
      title.length > COURSE_CREATE_MAX_TITLE_LENGTH &&
      title !== initialCourse?.detail.title.trim()
    ) {
      setSubmitErrorMessage(
        `제목은 ${COURSE_CREATE_MAX_TITLE_LENGTH}자 이하로 입력해 주세요.`,
      );
      return;
    }

    setIsSubmitting(true);
    clearSubmitError();

    try {
      const dayImageUrls = await uploadDayImages(value);

      if (initialCourse) {
        const { courseId, companions } = initialCourse;
        const payload = convertCourseUpdateValueToRequest(
          value,
          dayImageUrls,
          companions,
        );
        const updatedCourseId = await updateCourseMutation.mutateAsync({
          courseId,
          body: payload,
        });

        await queryClient.invalidateQueries({
          queryKey: COURSE_QUERY_KEY.DETAIL(updatedCourseId),
        });
        void queryClient.invalidateQueries({
          queryKey: COURSE_QUERY_KEY.BOOKMARKS_ALL(),
          refetchType: 'none',
        });
        void queryClient.invalidateQueries({
          queryKey: USER_QUERY_KEY.ME_COURSES_ALL(),
          refetchType: 'none',
        });
        const affectedUserIds = new Set([
          ...companions.map(({ userId }) => userId),
          ...(payload.companionUserIds ?? []),
        ]);
        if (currentUserId !== null) {
          affectedUserIds.add(currentUserId);
        }

        affectedUserIds.forEach((userId) => {
          void queryClient.invalidateQueries({
            queryKey: USER_QUERY_KEY.COURSES_ALL(userId),
            refetchType: 'none',
          });
        });
        showToast('코스가 수정되었어요', {
          bottomOffsetClassName: 'bottom-26.5',
        });
        router.replace(ROUTES.COURSE.DETAIL(updatedCourseId));
        return;
      }

      const payload = convertCourseCreateValueToRequest(value, dayImageUrls);
      const createdCourseId = await createCourseMutation.mutateAsync(payload);
      onCreateSuccess?.();

      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: COURSE_QUERY_KEY.LISTS_ALL(),
          refetchType: 'none',
        }),
        queryClient.invalidateQueries({
          queryKey: COURSE_QUERY_KEY.INFINITE_LISTS_ALL(),
          refetchType: 'none',
        }),
        queryClient.invalidateQueries({
          queryKey: USER_QUERY_KEY.ME_COURSES_ALL(),
          refetchType: 'none',
        }),
      ]);
      router.replace(ROUTES.COURSE.DETAIL(createdCourseId));
    } catch (error) {
      setSubmitErrorMessage(
        getCourseSubmitErrorMessage(error, Boolean(initialCourse)),
      );
      setIsSubmitting(false);
    }
  };

  return {
    clearSubmitError,
    isSubmitting,
    submitCourse,
    submitErrorMessage,
  };
};
