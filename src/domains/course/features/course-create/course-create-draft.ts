import { COURSE_CREATE_PROGRESS_STEP_BY_SCREEN } from './constants';
import type { CourseCreateInitialValue, CourseCreateScreen } from './model';

const DRAFT_TTL_MS = 20 * 60 * 1000;
const PHOTO_STORE = 'days';

export interface CourseDraft {
  id: string;
  lastEditedAt: number;
  screen: CourseCreateScreen;
  countries: CourseCreateInitialValue['countries'];
  cities: CourseCreateInitialValue['cities'];
  cityKeyword: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number | null;
  detail: CourseCreateInitialValue['detail'];
  days: (Omit<CourseCreateInitialValue['days'][number], 'images'> & {
    photoCount?: number;
  })[];
  companions: CourseCreateInitialValue['companions'];
}

interface CourseDraftDayPhotos {
  draftId: string;
  dayNumber: number;
  files: File[];
}

const getKey = (userId: number) => `buddys:course-create:v2:${userId}`;

export const isCourseDraftExpired = (draft: CourseDraft) =>
  Date.now() - draft.lastEditedAt >= DRAFT_TTL_MS;

export const readCourseDraft = (userId: number) => {
  const value = localStorage.getItem(getKey(userId));
  if (!value) return null;

  const draft = JSON.parse(value) as CourseDraft | null;
  if (
    !draft ||
    typeof draft.id !== 'string' ||
    !Number.isFinite(draft.lastEditedAt) ||
    !Object.hasOwn(COURSE_CREATE_PROGRESS_STEP_BY_SCREEN, draft.screen) ||
    !Array.isArray(draft.countries) ||
    !Array.isArray(draft.cities) ||
    typeof draft.cityKeyword !== 'string' ||
    !draft.detail ||
    !Array.isArray(draft.days) ||
    !Array.isArray(draft.companions)
  ) {
    throw new Error('Invalid course draft');
  }
  return draft;
};

export const writeCourseDraft = (userId: number, draft: CourseDraft) => {
  localStorage.setItem(getKey(userId), JSON.stringify(draft));
};

let databasePromise: Promise<IDBDatabase> | undefined;

const openPhotos = () => {
  databasePromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('buddys-course-draft-v2', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(PHOTO_STORE, {
        keyPath: ['draftId', 'dayNumber'],
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    databasePromise = undefined;
    throw error;
  });

  return databasePromise;
};

const withPhotoStore = async <T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => { readonly result: T } | undefined,
) => {
  const database = await openPhotos();

  return new Promise<T | undefined>((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, mode);
    const request = run(transaction.objectStore(PHOTO_STORE));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
  });
};

const getDayRange = (draftId: string) =>
  IDBKeyRange.bound([draftId, 0], [draftId, Number.MAX_SAFE_INTEGER]);

export const readCourseDraftPhotos = async (draftId: string) =>
  (await withPhotoStore<CourseDraftDayPhotos[]>('readonly', (store) =>
    store.getAll(getDayRange(draftId)),
  )) ?? [];

export const writeCourseDraftDayPhotos = (
  userId: number,
  draftId: string,
  dayNumber: number,
  files: File[],
) =>
  withPhotoStore<unknown>('readwrite', (store) => {
    if (readCourseDraft(userId)?.id !== draftId) return;
    return files.length
      ? store.put({ draftId, dayNumber, files })
      : store.delete([draftId, dayNumber]);
  });

export const clearCourseDraft = (userId: number, draftId: string) => {
  try {
    if (readCourseDraft(userId)?.id === draftId) {
      localStorage.removeItem(getKey(userId));
    }
  } finally {
    void withPhotoStore('readwrite', (store) =>
      store.delete(getDayRange(draftId)),
    ).catch(() => undefined);
  }
};
