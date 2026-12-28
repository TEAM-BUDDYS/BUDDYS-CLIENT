'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isHTTPError, isNetworkError, isTimeoutError } from 'ky';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { COURSE_MUTATION_OPTIONS } from '@/domains/course/api/course';
import type { CourseErrorResponse } from '@/domains/course/api/type';
import { trackAnalyticsEvent } from '@/shared/analytics/amplitude';
import { COURSE_QUERY_KEY, USER_QUERY_KEY } from '@/shared/api';
import { uploadImage } from '@/shared/api/image';
import { useToast } from '@/shared/components/ui';
import { ROUTES } from '@/shared/config';

import { COURSE_CREATE_MAX_TITLE_LENGTH } from './constants';
import {
  convertCourseCreateValueToRequest,
  convertCourseUpdateValueToRequest,
} from './course-create-payload';
import type { CourseCreateInitialValue, CourseCreateValue } from './model';
import { uploadCourseImages } from './upload-course-images';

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
) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const createCourseMutation = useMutation({
    ...COURSE_MUTATION_OPTIONS.CREATE(),
    networkMode: 'always',
    retry: false,
  });
  const updateCourseMutation = useMutation({
    ...COURSE_MUTATION_OPTIONS.UPDATE(),
    networkMode: 'always',
    retry: false,
  });
  const [submissionProgress, setSubmissionProgress] = useState<{
    phase: 'uploading' | 'saving';
    completed: number;
    total: number;
  } | null>(null);
  const isSubmitting = submissionProgress !== null;
  const uploadedImagesRef = useRef(new WeakMap<File, string>());
  const submitControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => submitControllerRef.current?.abort(), []);
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(
    null,
  );

  const clearSubmitError = () => {
    setSubmitErrorMessage(null);
  };

  const submitCourse = async (value: CourseCreateValue) => {
    if (submitControllerRef.current) return;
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

    const controller = new AbortController();
    submitControllerRef.current = controller;
    const photoCount = value.days.reduce(
      (count, day) => count + day.images.length,
      0,
    );
    let isCreating = false;

    setSubmissionProgress({
      phase: 'uploading',
      completed: 0,
      total: photoCount,
    });
    clearSubmitError();

    try {
      const dayImageUrls = await uploadCourseImages({
        value,
        uploadImage,
        uploadedImages: uploadedImagesRef.current,
        signal: controller.signal,
        onProgress: ({ completed, total }) => {
          if (!controller.signal.aborted) {
            setSubmissionProgress({ phase: 'uploading', completed, total });
          }
        },
      });
      controller.signal.throwIfAborted();
      setSubmissionProgress({
        phase: 'saving',
        completed: photoCount,
        total: photoCount,
      });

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
        const detailInvalidation = queryClient.invalidateQueries({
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
        await detailInvalidation;
        controller.signal.throwIfAborted();
        showToast('코스가 수정되었어요', {
          bottomOffsetClassName: 'bottom-26.5',
        });
        router.replace(ROUTES.COURSE.DETAIL(updatedCourseId));
        return;
      }

      const payload = convertCourseCreateValueToRequest(value, dayImageUrls);
      isCreating = true;
      const createdCourseId = await createCourseMutation.mutateAsync(payload);
      trackAnalyticsEvent('course_created', {
        course_id: String(createdCourseId),
      });
      isCreating = false;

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
      controller.signal.throwIfAborted();
      router.replace(ROUTES.COURSE.DETAIL(createdCourseId));
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      const uncertainCreation =
        isCreating &&
        (isTimeoutError(error) ||
          isNetworkError(error) ||
          (isHTTPError(error) && error.response.status >= 500));
      setSubmitErrorMessage(
        uncertainCreation
          ? '저장 결과를 확인하지 못했어요. 내 코스에서 등록 여부를 확인한 후 다시 시도해 주세요.'
          : getCourseSubmitErrorMessage(error, Boolean(initialCourse)),
      );
      setSubmissionProgress(null);
      submitControllerRef.current = null;
    }
  };

  return {
    clearSubmitError,
    isSubmitting,
    submissionProgress,
    submitCourse,
    submitErrorMessage,
  };
};
