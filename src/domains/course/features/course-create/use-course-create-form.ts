'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { Country } from '@/shared/api';
import { type DateRangeTypes, useToast } from '@/shared/components/ui';
import { getDateRangeDayCount } from '@/shared/components/ui/date-range-picker/date-utils';
import {
  formatDateToIsoDate,
  parseDate,
} from '@/shared/utils/format-date-range';

import {
  COURSE_CREATE_MAX_COMPANION_COUNT,
  COURSE_CREATE_MAX_DAY_IMAGE_COUNT,
  COURSE_CREATE_MAX_FLIGHT_COUNT,
  COURSE_CREATE_MIN_DAY_IMAGE_COUNT,
} from './constants';
import {
  clearCourseDraft,
  type CourseDraft,
  isCourseDraftExpired,
  readCourseDraft,
  readCourseDraftPhotos,
  writeCourseDraft,
  writeCourseDraftDayPhotos,
} from './course-create-draft';
import { createCourseImagePreview } from './itinerary/create-course-image-preview';
import type {
  CourseCreateBasicInfoValue,
  CourseCreateCityOption,
  CourseCreateCompanion,
  CourseCreateDayFormState,
  CourseCreateDetailFormState,
  CourseCreateFlightFormState,
  CourseCreateInitialValue,
  CourseCreateScreen,
  CourseCreateValue,
} from './model';

const INITIAL_DATE_RANGE: DateRangeTypes = {
  startDate: null,
  endDate: null,
};

const INITIAL_DETAIL_FORM: CourseCreateDetailFormState = {
  title: '',
  content: '',
  activityTagIds: [],
  interestTagIds: [],
  travelStyleTagIds: [],
};

const DRAFT_RESTORE_ERROR =
  '임시저장 내용을 불러오지 못했어요. 처음부터 다시 작성해 주세요.';

const isDetailComplete = (detail: CourseCreateDetailFormState) => {
  return Boolean(detail.title.trim() && detail.activityTagIds.length > 0);
};

const isItineraryComplete = (
  days: CourseCreateDayFormState[],
  durationDays: number | null,
) => {
  return (
    durationDays !== null &&
    days.length === durationDays &&
    days.every(
      (day) =>
        day.places.length > 0 &&
        day.images.length >= COURSE_CREATE_MIN_DAY_IMAGE_COUNT,
    )
  );
};

const getDateByDayIndex = (startDate: Date, dayIndex: number) => {
  const date = new Date(startDate);

  date.setDate(date.getDate() + dayIndex);

  return date;
};

interface CourseDraftOptions {
  userId: number;
  screen: CourseCreateScreen;
  onRestoreScreen: (screen: CourseCreateScreen) => void;
}

export const useCourseCreateForm = (
  initialValue?: CourseCreateInitialValue,
  initialCompanion?: CourseCreateCompanion,
  draftOptions?: CourseDraftOptions,
) => {
  const draftUserId = draftOptions?.userId;
  const draftScreen = draftOptions?.screen;
  const [selectedCountries, setSelectedCountries] = useState<Country[]>(
    initialValue?.countries ?? [],
  );
  const [selectedCities, setSelectedCities] = useState<
    CourseCreateCityOption[]
  >(initialValue?.cities ?? []);
  const [cityKeyword, setCityKeyword] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeTypes>(() =>
    initialValue?.dateRange
      ? {
          startDate: initialValue.dateRange.startDate,
          endDate: initialValue.dateRange.endDate,
        }
      : INITIAL_DATE_RANGE,
  );
  const [selectedDurationDays, setSelectedDurationDays] = useState<
    number | null
  >(initialValue?.dateRange ? null : (initialValue?.durationDays ?? null));
  const [detail, setDetail] = useState<CourseCreateDetailFormState>(
    initialValue?.detail ?? INITIAL_DETAIL_FORM,
  );
  const [days, setDays] = useState<CourseCreateDayFormState[]>(
    initialValue?.days ?? [],
  );
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const imageProcessingRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();
  const [selectedCompanions, setSelectedCompanions] = useState<
    CourseCreateCompanion[]
  >(
    () =>
      initialValue?.companions ?? (initialCompanion ? [initialCompanion] : []),
  );
  const [hasInitializedCompanion, setHasInitializedCompanion] = useState(
    initialCompanion !== undefined,
  );
  const previewUrlsRef = useRef(new Set<string>());
  const [isDraftLoading, setIsDraftLoading] = useState(
    draftUserId !== undefined,
  );
  const draftIdRef = useRef<string | null>(null);
  const lastEditedAtRef = useRef(0);
  const draftDayPhotosRef = useRef(new Map<number, File[]>());
  const durationDays = dateRange.startDate
    ? getDateRangeDayCount(
        dateRange.startDate,
        dateRange.endDate ?? dateRange.startDate,
      )
    : selectedDurationDays;

  const markDraftEdited = () => {
    if (draftUserId !== undefined) lastEditedAtRef.current = Date.now();
  };

  const saveDraft = () => {
    if (
      draftUserId === undefined ||
      !draftScreen ||
      isDraftLoading ||
      !lastEditedAtRef.current
    ) {
      return null;
    }

    try {
      const id =
        draftIdRef.current ??
        crypto.randomUUID?.() ??
        String(crypto.getRandomValues(new Uint32Array(4)));
      writeCourseDraft(draftUserId, {
        id,
        lastEditedAt: lastEditedAtRef.current,
        screen: draftScreen,
        countries: selectedCountries,
        cities: selectedCities,
        cityKeyword,
        startDate: dateRange.startDate
          ? formatDateToIsoDate(dateRange.startDate)
          : null,
        endDate: dateRange.endDate
          ? formatDateToIsoDate(dateRange.endDate)
          : null,
        durationDays: selectedDurationDays,
        detail,
        days: days.map(({ images, ...day }) => ({
          ...day,
          photoCount:
            draftDayPhotosRef.current.get(day.dayNumber)?.length ??
            images.length,
        })),
        companions: selectedCompanions,
      });
      draftIdRef.current = id;
      return id;
    } catch {
      return null;
    }
  };

  const persistDraft = useEffectEvent(saveDraft);

  useEffect(() => {
    persistDraft();
  }, [
    draftScreen,
    selectedCountries,
    selectedCities,
    cityKeyword,
    dateRange,
    selectedDurationDays,
    detail,
    days,
    selectedCompanions,
  ]);

  const discardDraft = (id: string) => {
    if (draftUserId === undefined) return;

    try {
      clearCourseDraft(draftUserId, id);
    } catch {}
  };

  const restoreDraft = async (draft: CourseDraft, signal: AbortSignal) => {
    if (isCourseDraftExpired(draft)) {
      throw new Error('Expired course draft');
    }

    const rows = draft.days.some(({ photoCount }) => photoCount !== 0)
      ? await readCourseDraftPhotos(draft.id)
      : [];
    const restoredDays: CourseCreateDayFormState[] = [];

    for (const { photoCount, ...day } of draft.days) {
      const files =
        rows.find((row) => row.dayNumber === day.dayNumber)?.files ?? [];
      if (photoCount !== undefined && files.length !== photoCount) {
        throw new Error('Missing course draft photos');
      }

      const images: CourseCreateDayFormState['images'] = [];
      for (const file of files) {
        if (signal.aborted) return;
        const previewUrl = await createCourseImagePreview(file, signal);
        if (signal.aborted) {
          URL.revokeObjectURL(previewUrl);
          return;
        }
        previewUrlsRef.current.add(previewUrl);
        images.push({ type: 'new', file, previewUrl });
      }
      restoredDays.push({ ...day, images });
    }

    if (signal.aborted) return;

    const restoredDateRange = {
      startDate: draft.startDate ? parseDate(draft.startDate) : null,
      endDate: draft.endDate ? parseDate(draft.endDate) : null,
    };
    draftIdRef.current = draft.id;
    lastEditedAtRef.current = draft.lastEditedAt;
    setSelectedCountries(draft.countries);
    setSelectedCities(draft.cities);
    setCityKeyword(draft.cityKeyword);
    setDateRange(restoredDateRange);
    setSelectedDurationDays(draft.durationDays);
    setDetail(draft.detail);
    setDays(restoredDays);
    setSelectedCompanions(draft.companions);
    setHasInitializedCompanion(true);
    draftOptions?.onRestoreScreen(
      draft.screen === 'companion' &&
        restoredDays.some(({ images }) => !images.length)
        ? 'itinerary'
        : draft.screen,
    );
  };

  const checkDraft = useEffectEvent(async (signal: AbortSignal) => {
    if (draftUserId === undefined || signal.aborted) return;

    let draft: CourseDraft | null = null;
    try {
      draft = readCourseDraft(draftUserId);
      if (draft) await restoreDraft(draft, signal);
    } catch {
      if (signal.aborted) return;
      if (draft) discardDraft(draft.id);
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
      showToast(DRAFT_RESTORE_ERROR, { variant: 'gray' });
    }
    if (!signal.aborted) setIsDraftLoading(false);
  });

  useEffect(() => {
    if (draftUserId === undefined) return;

    const controller = new AbortController();
    queueMicrotask(() => void checkDraft(controller.signal));
    return () => controller.abort();
  }, [draftUserId]);

  const finishDraft = () => {
    if (draftIdRef.current) discardDraft(draftIdRef.current);
    lastEditedAtRef.current = 0;
    draftIdRef.current = null;
  };

  const writeDayPhotos = async (dayNumber: number, files: File[]) => {
    draftDayPhotosRef.current.set(dayNumber, files);
    const id = saveDraft();
    if (draftUserId === undefined || !id) return;

    await writeCourseDraftDayPhotos(draftUserId, id, dayNumber, files).catch(
      () => undefined,
    );
  };

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;

    return () => {
      imageProcessingRef.current?.abort();
      previewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
      previewUrls.clear();
    };
  }, []);

  const cancelPendingImagePreviews = () => {
    if (draftUserId === undefined) imageProcessingRef.current?.abort();
  };

  if (initialCompanion && !hasInitializedCompanion) {
    setHasInitializedCompanion(true);
    setSelectedCompanions((companions) =>
      companions.length >= COURSE_CREATE_MAX_COMPANION_COUNT ||
      companions.some(({ userId }) => userId === initialCompanion.userId)
        ? companions
        : [...companions, initialCompanion],
    );
  }

  const handleCountrySelect = (country: Country) => {
    if (selectedCountries.some(({ id }) => id === country.id)) return;
    markDraftEdited();
    setSelectedCountries((prevCountries) =>
      prevCountries.some(({ id }) => id === country.id)
        ? prevCountries
        : [...prevCountries, country],
    );
  };

  const handleCountryRemove = (countryId: number) => {
    markDraftEdited();
    setSelectedCountries((prevCountries) =>
      prevCountries.filter(({ id }) => id !== countryId),
    );
    setSelectedCities((prevCities) =>
      prevCities.filter(
        (city) => city.countryId !== countryId && city.countryId !== null,
      ),
    );
  };

  const handleCitySelect = (city: CourseCreateCityOption) => {
    if (selectedCities.some(({ id }) => id === city.id)) return;
    markDraftEdited();
    setSelectedCities((prevCities) =>
      prevCities.some(({ id }) => id === city.id)
        ? prevCities
        : [...prevCities, city],
    );
  };

  const handleCityRemove = (cityId: number) => {
    markDraftEdited();
    setSelectedCities((prevCities) =>
      prevCities.filter(({ id }) => id !== cityId),
    );
  };

  const updateDetail = (nextDetail: Partial<CourseCreateDetailFormState>) => {
    markDraftEdited();
    setDetail((prevDetail) => ({ ...prevDetail, ...nextDetail }));
  };

  const clearDateRange = () => {
    if (dateRange.startDate || dateRange.endDate) markDraftEdited();
    setDateRange(INITIAL_DATE_RANGE);
  };

  const handleCityKeywordChange = (keyword: string) => {
    if (cityKeyword === keyword) return;
    markDraftEdited();
    setCityKeyword(keyword);
  };

  const handleDateRangeChange = (value: DateRangeTypes) => {
    if (
      value.startDate?.getTime() !== dateRange.startDate?.getTime() ||
      value.endDate?.getTime() !== dateRange.endDate?.getTime()
    )
      markDraftEdited();
    setDateRange(value);
    setSelectedDurationDays(null);
  };

  const handleDurationConfirm = (value: number) => {
    if (selectedDurationDays === value) return;
    markDraftEdited();
    setSelectedDurationDays(value);
  };

  const initializeDays = () => {
    if (durationDays === null) {
      return;
    }

    days.slice(durationDays).forEach((day) => {
      if (draftIdRef.current) void writeDayPhotos(day.dayNumber, []);
      day.images.forEach((image) => {
        if (image.type === 'new') {
          URL.revokeObjectURL(image.previewUrl);
          previewUrlsRef.current.delete(image.previewUrl);
        }
      });
    });

    setDays((prevDays) => {
      return Array.from({ length: durationDays }, (_, index) => {
        const dayNumber = index + 1;
        const prevDay = prevDays[index];
        const date = dateRange.startDate
          ? formatDateToIsoDate(getDateByDayIndex(dateRange.startDate, index))
          : undefined;

        if (prevDay) {
          return { ...prevDay, dayNumber, date };
        }

        return {
          dayNumber,
          date,
          places: [],
          images: [],
          memo: '',
          cost: null,
          flights: [],
        };
      });
    });
  };

  const setDayPlaces = (
    dayNumber: number,
    places: CourseCreateDayFormState['places'],
  ) => {
    const currentPlaces = days.find(
      (day) => day.dayNumber === dayNumber,
    )?.places;
    if (
      currentPlaces?.length !== places.length ||
      places.some(
        (place, index) => place.placeId !== currentPlaces[index]?.placeId,
      )
    )
      markDraftEdited();
    setDays((prevDays) =>
      prevDays.map((day) =>
        day.dayNumber === dayNumber ? { ...day, places } : day,
      ),
    );
  };

  const removeDayPlace = (dayNumber: number, placeId: string) => {
    markDraftEdited();
    setDays((prevDays) =>
      prevDays.map((day) =>
        day.dayNumber === dayNumber
          ? {
              ...day,
              places: day.places.filter((place) => place.placeId !== placeId),
            }
          : day,
      ),
    );
  };

  const addDayImages = async (dayNumber: number, files: File[]) => {
    if (imageProcessingRef.current) {
      return;
    }

    const currentDay = days.find((day) => day.dayNumber === dayNumber);

    if (!currentDay) {
      return;
    }

    const currentFiles =
      draftDayPhotosRef.current.get(dayNumber) ??
      currentDay.images.flatMap((image) =>
        image.type === 'new' ? [image.file] : [],
      );
    const remainingImageCount = Math.max(
      0,
      COURSE_CREATE_MAX_DAY_IMAGE_COUNT - currentDay.images.length,
    );
    const selectedFiles = files.slice(0, remainingImageCount);

    if (selectedFiles.length === 0) {
      return;
    }

    const controller = new AbortController();
    imageProcessingRef.current = controller;
    setIsProcessingImages(true);

    try {
      if (draftUserId !== undefined) {
        markDraftEdited();
        await writeDayPhotos(dayNumber, [...currentFiles, ...selectedFiles]);
      }

      for (const file of selectedFiles) {
        try {
          const previewUrl = await createCourseImagePreview(
            file,
            controller.signal,
          );
          if (controller.signal.aborted) {
            URL.revokeObjectURL(previewUrl);
            break;
          }

          previewUrlsRef.current.add(previewUrl);
          setDays((prevDays) =>
            prevDays.map((day) =>
              day.dayNumber === dayNumber
                ? {
                    ...day,
                    images: [...day.images, { type: 'new', file, previewUrl }],
                  }
                : day,
            ),
          );
        } catch {
          if (controller.signal.aborted) {
            break;
          }

          if (draftUserId !== undefined) {
            const storedFiles = [
              ...(draftDayPhotosRef.current.get(dayNumber) ?? []),
            ];
            const index = storedFiles.indexOf(file);
            if (index >= 0) storedFiles.splice(index, 1);
            if (draftIdRef.current) void writeDayPhotos(dayNumber, storedFiles);
          }

          showToast(
            `‘${file.name}’ 사진을 추가하지 못했어요. 다시 선택해 주세요.`,
            {
              variant: 'gray',
            },
          );
        }
      }
    } finally {
      imageProcessingRef.current = null;
      setIsProcessingImages(false);
    }
  };

  const removeDayImage = (dayNumber: number, previewUrl: string) => {
    const removedImage = days
      .find((day) => day.dayNumber === dayNumber)
      ?.images.find((image) => image.previewUrl === previewUrl);

    if (removedImage?.type === 'new') {
      if (draftUserId !== undefined) {
        markDraftEdited();
        const currentFiles =
          draftDayPhotosRef.current.get(dayNumber) ??
          days
            .find((day) => day.dayNumber === dayNumber)
            ?.images.flatMap((image) =>
              image.type === 'new' ? [image.file] : [],
            ) ??
          [];
        const nextFiles = [...currentFiles];
        const index = nextFiles.indexOf(removedImage.file);
        if (index >= 0) nextFiles.splice(index, 1);
        void writeDayPhotos(dayNumber, nextFiles);
      }
      URL.revokeObjectURL(previewUrl);
      previewUrlsRef.current.delete(previewUrl);
    }
    setDays((prevDays) =>
      prevDays.map((day) =>
        day.dayNumber === dayNumber
          ? {
              ...day,
              images: day.images.filter(
                (image) => image.previewUrl !== previewUrl,
              ),
            }
          : day,
      ),
    );
  };

  const updateDayMemoCost = (
    dayNumber: number,
    value: Pick<CourseCreateDayFormState, 'memo' | 'cost'>,
  ) => {
    const day = days.find((day) => day.dayNumber === dayNumber);
    if (day && (day.memo !== value.memo || day.cost !== value.cost))
      markDraftEdited();
    setDays((prevDays) =>
      prevDays.map((day) =>
        day.dayNumber === dayNumber ? { ...day, ...value } : day,
      ),
    );
  };

  const addDayFlight = (
    dayNumber: number,
    flight: CourseCreateFlightFormState,
  ) => {
    if (
      days.reduce((count, day) => count + day.flights.length, 0) <
      COURSE_CREATE_MAX_FLIGHT_COUNT
    ) {
      markDraftEdited();
    }
    setDays((prevDays) => {
      const flightCount = prevDays.reduce(
        (count, day) => count + day.flights.length,
        0,
      );

      if (flightCount >= COURSE_CREATE_MAX_FLIGHT_COUNT) {
        return prevDays;
      }

      return prevDays.map((day) =>
        day.dayNumber === dayNumber
          ? { ...day, flights: [...day.flights, flight] }
          : day,
      );
    });
  };

  const removeDayFlight = (dayNumber: number, flightIndex: number) => {
    markDraftEdited();
    setDays((prevDays) =>
      prevDays.map((day) =>
        day.dayNumber === dayNumber
          ? {
              ...day,
              flights: day.flights.filter(
                (_flight, index) => index !== flightIndex,
              ),
            }
          : day,
      ),
    );
  };

  const handleCompanionSelect = (companion: CourseCreateCompanion) => {
    if (
      selectedCompanions.length >= COURSE_CREATE_MAX_COMPANION_COUNT ||
      selectedCompanions.some(({ userId }) => userId === companion.userId)
    )
      return;
    markDraftEdited();
    setSelectedCompanions((prevCompanions) => {
      if (
        prevCompanions.length >= COURSE_CREATE_MAX_COMPANION_COUNT ||
        prevCompanions.some(({ userId }) => userId === companion.userId)
      ) {
        return prevCompanions;
      }

      return [...prevCompanions, companion];
    });
  };

  const handleCompanionRemove = (userId: number) => {
    markDraftEdited();
    setSelectedCompanions((prevCompanions) =>
      prevCompanions.filter((companion) => companion.userId !== userId),
    );
  };

  const canGoNext = (screen: CourseCreateScreen) => {
    if (isProcessingImages) {
      return false;
    }

    if (screen === 'country') {
      return selectedCountries.length > 0;
    }

    if (screen === 'city') {
      return selectedCities.length > 0;
    }

    if (screen === 'date') {
      return Boolean(dateRange.startDate);
    }

    if (screen === 'duration') {
      return selectedDurationDays !== null;
    }

    if (screen === 'itinerary') {
      return isItineraryComplete(days, durationDays);
    }

    if (screen === 'companion') {
      return true;
    }

    return durationDays !== null && isDetailComplete(detail);
  };

  const getBasicInfoValue = (): CourseCreateBasicInfoValue | null => {
    if (
      selectedCountries.length === 0 ||
      selectedCities.length === 0 ||
      durationDays === null ||
      !isDetailComplete(detail)
    ) {
      return null;
    }

    return {
      countries: selectedCountries,
      cities: selectedCities,
      durationDays,
      ...(dateRange.startDate
        ? {
            dateRange: {
              startDate: dateRange.startDate,
              endDate: dateRange.endDate ?? dateRange.startDate,
            },
          }
        : {}),
      detail: {
        ...detail,
        title: detail.title.trim(),
        content: detail.content.trim(),
      },
    };
  };

  const getCourseCreateValue = (): CourseCreateValue | null => {
    const basicInfoValue = getBasicInfoValue();

    if (
      imageProcessingRef.current ||
      !basicInfoValue ||
      !isItineraryComplete(days, basicInfoValue.durationDays)
    ) {
      return null;
    }

    return {
      ...basicInfoValue,
      days,
      companionUserIds: selectedCompanions.map(({ userId }) => userId),
    };
  };

  return {
    isDraftLoading,
    finishDraft,
    cityKeyword,
    handleCityKeywordChange,
    selectedCountries,
    selectedCities,
    dateRange,
    durationDays,
    detail,
    days,
    selectedCompanions,
    isProcessingImages,
    cancelPendingImagePreviews,
    handleCountrySelect,
    handleCountryRemove,
    handleCitySelect,
    handleCityRemove,
    handleDateRangeChange,
    handleDurationConfirm,
    clearDateRange,
    updateDetail,
    initializeDays,
    setDayPlaces,
    removeDayPlace,
    addDayImages,
    removeDayImage,
    updateDayMemoCost,
    addDayFlight,
    removeDayFlight,
    handleCompanionSelect,
    handleCompanionRemove,
    canGoNext,
    getCourseCreateValue,
  };
};
