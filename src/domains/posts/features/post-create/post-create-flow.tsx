'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuthSession } from '@/domains/auth/features/auth-session/auth-session-provider';
import type { PostDetail } from '@/domains/posts/model/post-detail';
import { cn } from '@/lib/cn';
import { useCitySearch } from '@/shared/api';
import { validateImageFile } from '@/shared/api/image';
import { Header } from '@/shared/components/layout';
import {
  AsyncLoadingState,
  Button,
  type DateRangeTypes,
  ProgressBar,
  useToast,
} from '@/shared/components/ui';

import { STEP_CONTENTS, TOTAL_STEP } from './constants';
import type {
  PostCreateImage,
  PostCreateQuestionStep,
  PostCreateStep,
} from './model';
import { PostCreateCityStep } from './post-create-city-step';
import { PostCreateCountryStep } from './post-create-country-step';
import { PostCreateDateStep } from './post-create-date-step';
import { PostCreateDetailStep } from './post-create-detail-step';
import {
  clearPostDraft,
  type PostDraft,
  type PostDraftFields,
  readPostDraft,
  readPostDraftFiles,
  savePostDraft,
  savePostDraftFiles,
} from './post-create-draft';
import { PostCreateQuestionHeader } from './post-create-question-header';
import { usePostCreateForm } from './use-post-create-form';
import { usePostSubmit } from './use-post-submit';

const PREVIOUS_STEP_BY_STEP = {
  1: 1,
  2: 1,
  3: 2,
  4: 3,
} satisfies Record<PostCreateStep, PostCreateStep>;

const NEXT_STEP_BY_STEP = {
  1: 2,
  2: 3,
  3: 4,
  4: 4,
} satisfies Record<PostCreateStep, PostCreateStep>;

const DRAFT_RESTORE_ERROR =
  '임시저장 내용을 불러오지 못했어요. 처음부터 다시 작성해 주세요.';

const isQuestionStep = (
  step: PostCreateStep,
): step is PostCreateQuestionStep => {
  return step !== TOTAL_STEP;
};

interface PostCreateFlowProps {
  initialPost?: PostDetail;
}

interface RestoredPostDraft {
  draft: PostDraft;
  images: PostCreateImage[];
}

const PostDraftEntry = ({ userId }: { userId: number }) => {
  const [restored, setRestored] = useState<RestoredPostDraft | null>();
  const { showToast } = useToast();

  useEffect(() => {
    const urls = new Set<string>();
    let active = true;

    const restore = async () => {
      if (!active) return;

      let draft: PostDraft | null = null;
      try {
        draft = readPostDraft(userId);
        if (!draft) {
          setRestored(null);
          return;
        }

        const files =
          draft.photoCount === 0 ? [] : await readPostDraftFiles(draft.id);
        if (!active) return;
        if (
          draft.photoCount !== undefined &&
          files.length !== draft.photoCount
        ) {
          throw new Error('Missing post draft photos');
        }

        const images = files.map((file) => {
          const previewUrl = URL.createObjectURL(file);
          urls.add(previewUrl);
          return { type: 'new' as const, file, previewUrl };
        });
        setRestored({ draft, images });
      } catch {
        if (!active) return;
        if (draft) clearPostDraft(userId, draft.id);
        urls.forEach((url) => URL.revokeObjectURL(url));
        urls.clear();
        setRestored(null);
        showToast(DRAFT_RESTORE_ERROR, { variant: 'gray' });
      }
    };

    void Promise.resolve().then(restore);
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [showToast, userId]);

  if (restored === undefined) {
    return <AsyncLoadingState title="작성 내용을 확인하고 있어요" />;
  }

  return (
    <PostCreateForm
      draft={restored?.draft}
      draftImages={restored?.images}
      userId={userId}
    />
  );
};

export const PostCreateFlow = ({ initialPost }: PostCreateFlowProps) => {
  const { userId } = useAuthSession();
  return !initialPost && userId !== null ? (
    <PostDraftEntry key={userId} userId={userId} />
  ) : (
    <PostCreateForm initialPost={initialPost} />
  );
};

const PostCreateForm = ({
  initialPost,
  userId,
  draft,
  draftImages,
}: PostCreateFlowProps & {
  userId?: number;
  draft?: PostDraft;
  draftImages?: PostCreateImage[];
}) => {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<PostCreateStep>(
    draft?.step ?? 1,
  );
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const savedDraft = useRef(draft);
  const stopSaving = useRef(false);
  const postCreateForm = usePostCreateForm(
    initialPost,
    draft?.fields,
    draftImages,
    userId === undefined ? undefined : savePhotos,
  );
  const {
    countryKeyword,
    selectedCountry,
    city,
    selectedCity,
    dateRange,
    detail,
  } = postCreateForm;
  const draftFields = useMemo(
    () => ({
      countryKeyword,
      selectedCountry,
      city,
      selectedCity,
      dateRange,
      detail,
    }),
    [countryKeyword, selectedCountry, city, selectedCity, dateRange, detail],
  );
  const lastFields = useRef(JSON.stringify(draftFields));

  const persistDraft = useCallback(
    (
      fields: PostDraftFields,
      step: PostCreateStep,
      edited: boolean,
      photoCount?: number,
    ) => {
      if (userId === undefined || stopSaving.current) return;

      const previous = savedDraft.current;
      if (!previous && !edited) return;

      const next: PostDraft = {
        id:
          previous?.id ??
          crypto.randomUUID?.() ??
          `${Date.now()}-${Math.random()}`,
        editedAt: edited ? Date.now() : (previous?.editedAt ?? Date.now()),
        step,
        photoCount: photoCount ?? (previous ? previous.photoCount : 0),
        fields,
      };
      if (!savePostDraft(userId, next)) return;
      savedDraft.current = next;
      return next.id;
    },
    [userId],
  );

  useEffect(() => {
    if (userId === undefined) return;
    const serialized = JSON.stringify(draftFields);
    const edited = serialized !== lastFields.current;
    lastFields.current = serialized;
    if (
      edited ||
      (savedDraft.current && savedDraft.current.step !== currentStep)
    ) {
      persistDraft(draftFields, currentStep, edited);
    }
  }, [currentStep, draftFields, persistDraft, userId]);

  function savePhotos(files: File[]) {
    if (userId === undefined) return;

    const validFiles = files.filter((file) => {
      try {
        validateImageFile(file);
        return true;
      } catch {
        return false;
      }
    });
    const id = persistDraft(draftFields, currentStep, true, validFiles.length);
    if (id)
      void savePostDraftFiles(userId, id, validFiles).catch(() => undefined);
  }

  const { clearSubmitError, isSubmitting, submitErrorMessage, submitPost } =
    usePostSubmit(initialPost, () => {
      stopSaving.current = true;
      const current = savedDraft.current;
      if (userId !== undefined && current) {
        savedDraft.current = undefined;
        clearPostDraft(userId, current.id);
      }
    });
  const citySearch = useCitySearch({
    countryId: postCreateForm.selectedCountry?.id,
    keyword: postCreateForm.city,
    selectedCity: postCreateForm.selectedCity,
  });

  const canGoNext = postCreateForm.canGoNext(currentStep);
  const isSubmitStep = currentStep === TOTAL_STEP;
  const isEditMode = initialPost !== undefined;
  const submitActionLabel = isEditMode ? '수정' : '작성';

  const handleBackClick = () => {
    if (isSubmitting) {
      return;
    }

    clearSubmitError();

    if (currentStep === 1) {
      router.back();
      return;
    }

    setCurrentStep(PREVIOUS_STEP_BY_STEP[currentStep]);
  };

  const handleSubmitPost = () => {
    const payload = postCreateForm.getPostFormPayload();

    if (!payload) {
      return;
    }

    void submitPost(payload, postCreateForm.images);
  };

  const handleNextClick = () => {
    if (!canGoNext || isSubmitting) {
      return;
    }

    if (currentStep === TOTAL_STEP) {
      handleSubmitPost();
      return;
    }

    setCurrentStep(NEXT_STEP_BY_STEP[currentStep]);
  };

  const handleCitySkipClick = () => {
    postCreateForm.clearCity();
    setCurrentStep(NEXT_STEP_BY_STEP[2]);
  };

  const handleDateClick = () => {
    setIsDatePickerOpen(true);
  };

  const handleDateConfirm = (value: DateRangeTypes) => {
    postCreateForm.setDateRange(value);
    setIsDatePickerOpen(false);
  };

  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <div className="sticky top-0 z-10 bg-white">
        <Header
          content={
            <span className="text-title-b-18 text-gray-800">
              {`동행 글 ${submitActionLabel}하기`}
            </span>
          }
          contentAlign="center"
          hasBackButton
          onBackClick={handleBackClick}
        />
        <div className="px-4">
          <ProgressBar currentStep={currentStep} totalStep={TOTAL_STEP} />
        </div>
      </div>

      <section className="flex flex-1 flex-col px-4 pt-10">
        <div className="flex flex-col gap-6">
          {isQuestionStep(currentStep) && (
            <PostCreateQuestionHeader
              title={STEP_CONTENTS[currentStep].title}
              description={STEP_CONTENTS[currentStep].description}
            />
          )}

          {currentStep === 1 && (
            <PostCreateCountryStep
              keyword={postCreateForm.countryKeyword}
              selectedCountry={postCreateForm.selectedCountry}
              onKeywordChange={postCreateForm.handleCountryKeywordChange}
              onSelect={postCreateForm.handleCountrySelect}
            />
          )}

          {currentStep === 2 && (
            <PostCreateCityStep
              city={postCreateForm.city}
              selectedCity={postCreateForm.selectedCity}
              cityResults={citySearch.cities}
              isCitySearchError={citySearch.isError}
              onCityChange={postCreateForm.handleCityChange}
              onCitySelect={postCreateForm.handleCitySelect}
            />
          )}

          {currentStep === 3 && (
            <PostCreateDateStep
              dateRange={postCreateForm.dateRange}
              isDatePickerOpen={isDatePickerOpen}
              onDateClick={handleDateClick}
              onDatePickerClose={() => setIsDatePickerOpen(false)}
              onDateConfirm={handleDateConfirm}
            />
          )}

          {currentStep === 4 && (
            <PostCreateDetailStep
              value={postCreateForm.detail}
              images={postCreateForm.images}
              isSubmitting={isSubmitting}
              onChange={postCreateForm.updateDetail}
              onImagesAdd={postCreateForm.addImages}
              onImageRemove={postCreateForm.removeImage}
            />
          )}
        </div>
      </section>

      <div
        className={cn(
          'flex flex-col gap-4 px-4 pb-8.5',
          currentStep === 4 && 'pt-10',
        )}
      >
        {isSubmitStep && submitErrorMessage && (
          <p className="text-caption-r-12 text-error text-center" role="alert">
            {submitErrorMessage}
          </p>
        )}
        <Button
          aria-busy={isSubmitting}
          disabled={!canGoNext || isSubmitting}
          onClick={handleNextClick}
        >
          {isSubmitStep
            ? isSubmitting
              ? `${submitActionLabel} 중...`
              : `${submitActionLabel}하기`
            : '다음'}
        </Button>
        {currentStep === 2 && (
          <button
            className="text-body-r-14 text-gray-500"
            type="button"
            onClick={handleCitySkipClick}
          >
            건너뛰기
          </button>
        )}
      </div>
    </main>
  );
};
