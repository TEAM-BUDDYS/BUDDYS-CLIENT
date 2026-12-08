'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useAuthSession } from '@/domains/auth/features/auth-session/auth-session-provider';
import { cn } from '@/lib/cn';
import { USER_QUERY_OPTIONS } from '@/shared/api';
import { Header } from '@/shared/components/layout';
import {
  AsyncLoadingState,
  Button,
  type DateRangeTypes,
  EmptyState,
  ProgressBar,
} from '@/shared/components/ui';

import { CourseCreateCompanionStep } from './companion/course-create-companion-step';
import {
  COURSE_CREATE_PROGRESS_STEP_BY_SCREEN,
  COURSE_CREATE_QUESTION_CONTENT,
  COURSE_CREATE_TOTAL_STEP,
} from './constants';
import { CourseCreateCityStep } from './course-create-city-step';
import { CourseCreateCountryStep } from './course-create-country-step';
import { CourseCreateDateStep } from './course-create-date-step';
import { CourseCreateDetailStep } from './course-create-detail-step';
import { CourseCreateDurationStep } from './course-create-duration-step';
import { CourseCreateQuestionHeader } from './course-create-question-header';
import { CourseCreateFlightForm } from './flight/course-create-flight-form';
import { CourseCreateItineraryStep } from './itinerary/course-create-itinerary-step';
import type { CourseCreateInitialValue, CourseCreateScreen } from './model';
import { useCourseCreateForm } from './use-course-create-form';
import { useCourseSubmit } from './use-course-submit';

interface CourseCreateFlowProps {
  initialCourse?: CourseCreateInitialValue;
  companionUserId?: number;
}

export const CourseCreateFlow = ({
  initialCourse,
  companionUserId,
}: CourseCreateFlowProps) => {
  const router = useRouter();
  const { userId } = useAuthSession();
  const [currentScreen, setCurrentScreen] =
    useState<CourseCreateScreen>('country');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [flightDayNumber, setFlightDayNumber] = useState<number | null>(null);
  const { data: companionProfile } = useQuery({
    ...USER_QUERY_OPTIONS.PROFILE(companionUserId ?? 0),
    enabled: companionUserId !== undefined,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    throwOnError: false,
  });
  const initialCompanion =
    companionUserId !== undefined &&
    companionProfile &&
    !companionProfile.isWithdrawn
      ? {
          userId: companionUserId,
          nickname: companionProfile.nickname,
          profileImageUrl: companionProfile.imageUrl ?? null,
        }
      : undefined;
  const isEditMode = initialCourse !== undefined;
  const courseCreateForm = useCourseCreateForm(
    initialCourse,
    initialCompanion,
    !isEditMode && userId !== null
      ? { userId, screen: currentScreen, onRestoreScreen: setCurrentScreen }
      : undefined,
  );
  const {
    clearSubmitError,
    isSubmitting,
    submissionProgress,
    submitCourse,
    submitErrorMessage,
  } = useCourseSubmit(userId, initialCourse, courseCreateForm.finishDraft);

  if (courseCreateForm.isDraftLoading) {
    return <AsyncLoadingState title="임시저장한 코스를 확인하고 있어요" />;
  }

  if (submissionProgress) {
    const isSaving = submissionProgress.phase === 'saving';

    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-white px-4 py-10">
        <div role="status" aria-live="polite" aria-atomic="true">
          <EmptyState
            title={
              isSaving ? '코스를 저장하고 있어요' : '사진을 업로드하고 있어요'
            }
            description={
              isSaving
                ? '잠시만 기다려 주세요.'
                : `${submissionProgress.completed} / ${submissionProgress.total}장 완료`
            }
          />
        </div>
        <span
          aria-hidden="true"
          className="border-t-mint-300 size-6 animate-spin rounded-full border-2 border-gray-100 motion-reduce:animate-none"
        />
      </main>
    );
  }

  if (flightDayNumber !== null) {
    return (
      <CourseCreateFlightForm
        onBack={() => setFlightDayNumber(null)}
        onConfirm={(flight) => {
          courseCreateForm.addDayFlight(flightDayNumber, flight);
          setFlightDayNumber(null);
        }}
      />
    );
  }

  const currentProgressStep =
    COURSE_CREATE_PROGRESS_STEP_BY_SCREEN[currentScreen];
  const canGoNext = courseCreateForm.canGoNext(currentScreen);
  const isSubmitScreen = currentScreen === 'companion';
  const isQuestionScreen =
    currentScreen !== 'detail' && currentScreen !== 'itinerary';

  const handleBackClick = () => {
    if (isSubmitting) {
      return;
    }

    courseCreateForm.cancelPendingImagePreviews();
    clearSubmitError();

    if (currentScreen === 'country') {
      router.back();
      return;
    }

    if (currentScreen === 'city') {
      if (isEditMode) courseCreateForm.handleCityKeywordChange('');
      setCurrentScreen('country');
      return;
    }

    if (currentScreen === 'date') {
      setCurrentScreen('city');
      return;
    }

    if (currentScreen === 'itinerary') {
      setCurrentScreen('detail');
      return;
    }

    if (currentScreen === 'companion') {
      setCurrentScreen('itinerary');
      return;
    }

    setCurrentScreen(
      currentScreen === 'detail' && !courseCreateForm.dateRange.startDate
        ? 'duration'
        : 'date',
    );
  };

  const handleNextClick = () => {
    if (!canGoNext || isSubmitting) {
      return;
    }

    if (isSubmitScreen) {
      const value = courseCreateForm.getCourseCreateValue();

      if (value) {
        void submitCourse(value);
      }
      return;
    }

    if (currentScreen === 'country') {
      setCurrentScreen('city');
      return;
    }

    if (currentScreen === 'city') {
      if (isEditMode) courseCreateForm.handleCityKeywordChange('');
      setCurrentScreen('date');
      return;
    }

    if (currentScreen === 'date' || currentScreen === 'duration') {
      setCurrentScreen('detail');
      return;
    }

    if (currentScreen === 'detail') {
      courseCreateForm.initializeDays();
      setCurrentScreen('itinerary');
      return;
    }

    if (currentScreen === 'itinerary') {
      setCurrentScreen('companion');
    }
  };

  const handleDateConfirm = (value: DateRangeTypes) => {
    courseCreateForm.handleDateRangeChange(value);
    setIsDatePickerOpen(false);
  };

  const handleDateSkipClick = () => {
    courseCreateForm.clearDateRange();
    setCurrentScreen('duration');
  };

  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <div className="sticky top-0 z-20 bg-white">
        <Header
          content={
            <span className="text-title-b-18 text-gray-800">
              {isEditMode ? '코스 수정하기' : '코스 작성하기'}
            </span>
          }
          contentAlign="center"
          hasBackButton
          onBackClick={handleBackClick}
        />
        <div className="px-4">
          <ProgressBar
            currentStep={currentProgressStep}
            totalStep={COURSE_CREATE_TOTAL_STEP}
          />
        </div>
      </div>

      <section
        className={cn(
          'flex flex-1 flex-col px-4',
          currentScreen === 'detail' || currentScreen === 'itinerary'
            ? 'pt-8'
            : 'pt-10',
        )}
      >
        <div
          className={cn(
            'flex flex-col',
            currentScreen === 'duration' || currentScreen === 'companion'
              ? 'gap-10'
              : 'gap-6',
          )}
        >
          {isQuestionScreen && (
            <CourseCreateQuestionHeader
              title={
                isEditMode && currentScreen === 'companion'
                  ? '코스를 함께한 동행을 수정해보세요'
                  : COURSE_CREATE_QUESTION_CONTENT[currentScreen].title
              }
              description={
                COURSE_CREATE_QUESTION_CONTENT[currentScreen].description
              }
            />
          )}

          {currentScreen === 'country' && (
            <CourseCreateCountryStep
              hasUnassignedCities={courseCreateForm.selectedCities.some(
                ({ countryId }) => countryId === null,
              )}
              selectedCountries={courseCreateForm.selectedCountries}
              onCountrySelect={courseCreateForm.handleCountrySelect}
              onCountryRemove={courseCreateForm.handleCountryRemove}
            />
          )}

          {currentScreen === 'city' && (
            <CourseCreateCityStep
              countries={courseCreateForm.selectedCountries}
              selectedCities={courseCreateForm.selectedCities}
              keyword={courseCreateForm.cityKeyword}
              onKeywordChange={courseCreateForm.handleCityKeywordChange}
              onCitySelect={courseCreateForm.handleCitySelect}
              onCityRemove={courseCreateForm.handleCityRemove}
            />
          )}

          {currentScreen === 'date' && (
            <CourseCreateDateStep
              dateRange={courseCreateForm.dateRange}
              isDatePickerOpen={isDatePickerOpen}
              onDateClick={() => setIsDatePickerOpen(true)}
              onDatePickerClose={() => setIsDatePickerOpen(false)}
              onDateConfirm={handleDateConfirm}
            />
          )}

          {currentScreen === 'duration' && (
            <CourseCreateDurationStep
              durationDays={courseCreateForm.durationDays}
              onConfirm={courseCreateForm.handleDurationConfirm}
            />
          )}

          {currentScreen === 'detail' && (
            <CourseCreateDetailStep
              value={courseCreateForm.detail}
              onChange={courseCreateForm.updateDetail}
            />
          )}

          {currentScreen === 'itinerary' && (
            <CourseCreateItineraryStep
              title={courseCreateForm.detail.title}
              cities={courseCreateForm.selectedCities}
              days={courseCreateForm.days}
              initialPlaces={initialCourse?.days.flatMap(
                ({ places }) => places,
              )}
              isDisabled={isSubmitting}
              isProcessingImages={courseCreateForm.isProcessingImages}
              onDayPlacesChange={courseCreateForm.setDayPlaces}
              onDayPlaceRemove={courseCreateForm.removeDayPlace}
              onDayImagesAdd={courseCreateForm.addDayImages}
              onDayImageRemove={courseCreateForm.removeDayImage}
              onDayMemoCostChange={courseCreateForm.updateDayMemoCost}
              onFlightDaySelect={setFlightDayNumber}
              onFlightRemove={courseCreateForm.removeDayFlight}
            />
          )}

          {currentScreen === 'companion' && (
            <CourseCreateCompanionStep
              excludedUserId={isEditMode ? userId : null}
              isSubmitting={isSubmitting}
              selectedCompanions={courseCreateForm.selectedCompanions}
              onCompanionSelect={courseCreateForm.handleCompanionSelect}
              onCompanionRemove={courseCreateForm.handleCompanionRemove}
            />
          )}
        </div>
      </section>

      <div className="sticky bottom-0 z-30 mt-auto flex flex-col gap-4 bg-white px-4 pt-6 pb-8.5">
        {isSubmitScreen && submitErrorMessage && (
          <p className="text-caption-r-12 text-error text-center" role="alert">
            {submitErrorMessage}
          </p>
        )}
        <Button
          aria-busy={isSubmitting || courseCreateForm.isProcessingImages}
          disabled={!canGoNext || isSubmitting}
          onClick={handleNextClick}
        >
          {isSubmitScreen ? (isEditMode ? '수정하기' : '등록하기') : '다음'}
        </Button>
        {currentScreen === 'date' && (
          <button
            className="text-body-r-14 text-gray-500"
            type="button"
            onClick={handleDateSkipClick}
          >
            건너뛰기
          </button>
        )}
      </div>
    </main>
  );
};
