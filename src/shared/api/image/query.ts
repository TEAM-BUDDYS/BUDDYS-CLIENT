import { mutationOptions } from '@tanstack/react-query';
import { isHTTPError, isKyError, isNetworkError, isTimeoutError } from 'ky';

import { apiClient } from '../api-client';
import { END_POINT } from '../end-point';
import type {
  CreatePresignedUrlRequest,
  CreatePresignedUrlResponse,
  UploadImageVariables,
} from './type';

const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const COURSE_IMAGE_UPLOAD_TIMEOUT_MS = 120_000;

const DEFAULT_IMAGE_UPLOAD_ERROR_MESSAGE = '이미지 업로드에 실패하였습니다.';

const getImageUploadErrorMessage = (error: unknown) => {
  if (isNetworkError(error)) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  if (isTimeoutError(error)) {
    return '요청 시간이 초과되었습니다. 다시 시도해 주세요.';
  }
  if (isHTTPError(error)) {
    if (error.response.status >= 500) {
      return '서버에 일시적인 문제가 발생했습니다.';
    }
    const response = error.data as
      | {
          message?: string;
        }
      | undefined;

    return response?.message || DEFAULT_IMAGE_UPLOAD_ERROR_MESSAGE;
  }

  return DEFAULT_IMAGE_UPLOAD_ERROR_MESSAGE;
};

const isSupportedImageType = (
  type: string,
): type is CreatePresignedUrlRequest['contentType'] => {
  return SUPPORTED_IMAGE_TYPES.some((supportedType) => supportedType === type);
};

export const validateImageFile = (file: File) => {
  if (!isSupportedImageType(file.type)) {
    throw new Error('지원하지 않는 이미지 형식입니다.');
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error('이미지 크기는 10MB 이하여야 합니다.');
  }

  return file.type;
};

const createPresignedUrl = async (
  body: CreatePresignedUrlRequest,
  signal: AbortSignal,
) => {
  try {
    const response = await apiClient
      .post(END_POINT.IMAGE.PRESIGNED_URL, {
        json: body,
        signal,
      })
      .json<CreatePresignedUrlResponse>();

    if (!response.success) {
      throw new Error(response.message || DEFAULT_IMAGE_UPLOAD_ERROR_MESSAGE);
    }

    const uploadUrl = response.data?.uploadUrl;
    const fields = response.data?.fields;
    const imageUrl = response.data?.imageUrl;

    if (!uploadUrl || !fields || !imageUrl) {
      throw new Error('이미지 업로드 URL 응답 형식이 올바르지 않습니다.');
    }

    return { fields, imageUrl, uploadUrl };
  } catch (error) {
    if (!isKyError(error)) {
      throw error;
    }

    throw new Error(getImageUploadErrorMessage(error));
  }
};

const uploadImageToStorage = async (
  uploadUrl: string,
  fields: Record<string, string>,
  file: File,
  signal: AbortSignal,
) => {
  let response: Response;
  const formData = new FormData();

  Object.entries(fields).forEach(([key, value]) => {
    formData.append(key, value);
  });
  formData.append('file', file);

  try {
    response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
      signal,
    });
  } catch {
    throw new Error('네트워크 연결을 확인한 뒤 다시 시도해 주세요.');
  }

  if (!response.ok) {
    throw new Error('이미지를 업로드하지 못했습니다.');
  }
};

const waitForRequest = <T>(request: Promise<T>, signal: AbortSignal) =>
  new Promise<T>((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener('abort', abort);
      reject(signal.reason);
    };

    signal.addEventListener('abort', abort, { once: true });
    request.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', abort);
    });
    if (signal.aborted) abort();
  });

export const uploadImage = async ({
  file,
  imageDomain,
  signal,
}: UploadImageVariables): Promise<string> => {
  const contentType = validateImageFile(file);
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();

  const timeout =
    imageDomain === 'COURSE'
      ? setTimeout(() => {
          controller.abort(
            new Error('사진 업로드 시간이 초과되었어요. 다시 시도해 주세요.'),
          );
        }, COURSE_IMAGE_UPLOAD_TIMEOUT_MS)
      : undefined;

  try {
    controller.signal.throwIfAborted();
    const presigned = await waitForRequest(
      createPresignedUrl(
        { imageDomain, contentType, fileSize: file.size },
        controller.signal,
      ),
      controller.signal,
    );
    controller.signal.throwIfAborted();

    await uploadImageToStorage(
      presigned.uploadUrl,
      presigned.fields,
      file,
      controller.signal,
    );
    controller.signal.throwIfAborted();
    return presigned.imageUrl;
  } catch (error) {
    if (controller.signal.aborted) {
      throw controller.signal.reason;
    }
    throw error;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
};

export const IMAGE_MUTATION_OPTIONS = {
  UPLOAD: () =>
    mutationOptions({
      mutationFn: uploadImage,
    }),
};
