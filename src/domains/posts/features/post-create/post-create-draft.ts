import type { City } from '@/shared/api';
import type { DateRangeTypes } from '@/shared/components/ui';
import {
  formatDateToIsoDate,
  parseDate,
} from '@/shared/utils/format-date-range';

import type {
  LocationOption,
  PostCreateDetailFormState,
  PostCreateStep,
} from './model';

const TTL_MS = 20 * 60 * 1_000;

export interface PostDraftFields {
  countryKeyword: string;
  selectedCountry: LocationOption | null;
  city: string;
  selectedCity: City | null;
  dateRange: DateRangeTypes;
  detail: PostCreateDetailFormState;
}

export interface PostDraft {
  id: string;
  editedAt: number;
  step: PostCreateStep;
  photoCount?: number;
  fields: PostDraftFields;
}

interface StoredDraft extends Omit<PostDraft, 'fields'> {
  fields: Omit<PostDraftFields, 'dateRange'> & {
    dateRange: { startDate: string | null; endDate: string | null };
  };
}

const draftKey = (userId: number) => `buddys:post-draft:v1:${userId}`;

const readStoredDraft = (userId: number) => {
  const json = localStorage.getItem(draftKey(userId));
  return json === null ? null : (JSON.parse(json) as StoredDraft);
};

export const readPostDraft = (userId: number): PostDraft | null => {
  const draft = readStoredDraft(userId);
  if (!draft) return null;

  if (
    typeof draft.id !== 'string' ||
    !Number.isFinite(draft.editedAt) ||
    ![1, 2, 3, 4].includes(draft.step) ||
    !draft.fields?.detail
  ) {
    throw new Error('Invalid post draft');
  }

  if (Date.now() - draft.editedAt >= TTL_MS) {
    clearPostDraft(userId, draft.id);
    throw new Error('Expired post draft');
  }

  const { startDate, endDate } = draft.fields.dateRange;
  return {
    ...draft,
    fields: {
      ...draft.fields,
      dateRange: {
        startDate: startDate ? parseDate(startDate) : null,
        endDate: endDate ? parseDate(endDate) : null,
      },
    },
  };
};

export const savePostDraft = (userId: number, draft: PostDraft) => {
  try {
    const { startDate, endDate } = draft.fields.dateRange;
    localStorage.setItem(
      draftKey(userId),
      JSON.stringify({
        ...draft,
        fields: {
          ...draft.fields,
          dateRange: {
            startDate: startDate ? formatDateToIsoDate(startDate) : null,
            endDate: endDate ? formatDateToIsoDate(endDate) : null,
          },
        },
      } satisfies StoredDraft),
    );
    return true;
  } catch {
    return false;
  }
};

const withDraftFiles = async <T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => { readonly result: T } | undefined,
): Promise<T | undefined> => {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('buddys-post-draft', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = database.transaction('photos', mode);
      const request = run(transaction.objectStore('photos'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
};

export const readPostDraftFiles = async (id: string) =>
  (await withDraftFiles<File[]>('readonly', (store) => store.get(id))) ?? [];

export const savePostDraftFiles = (userId: number, id: string, files: File[]) =>
  withDraftFiles<unknown>('readwrite', (store) => {
    if (readStoredDraft(userId)?.id !== id) return undefined;
    return files.length ? store.put(files, id) : store.delete(id);
  });

export const clearPostDraft = (userId: number, id: string) => {
  try {
    if (readStoredDraft(userId)?.id === id)
      localStorage.removeItem(draftKey(userId));
  } catch {
    // Removing draft backups must not affect the form or submission.
  }

  void withDraftFiles('readwrite', (store) => store.delete(id)).catch(
    () => undefined,
  );
};
