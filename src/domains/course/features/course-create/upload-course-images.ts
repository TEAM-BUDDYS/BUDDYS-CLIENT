import {
  type UploadImageVariables,
  validateImageFile,
} from '@/shared/api/image';

import type { CourseCreateValue } from './model';

interface UploadCourseImagesParams {
  value: CourseCreateValue;
  uploadImage: (variables: UploadImageVariables) => Promise<string>;
  uploadedImages: WeakMap<File, string>;
  signal: AbortSignal;
  onProgress?: (progress: { completed: number; total: number }) => void;
}

export const uploadCourseImages = async ({
  value,
  uploadImage,
  uploadedImages,
  signal,
  onProgress,
}: UploadCourseImagesParams): Promise<string[][]> => {
  signal.throwIfAborted();
  for (const day of value.days) {
    for (const image of day.images) {
      if (image.type === 'new' && !uploadedImages.has(image.file)) {
        validateImageFile(image.file);
      }
    }
  }

  const total = value.days.reduce((count, day) => count + day.images.length, 0);
  let completed = 0;
  onProgress?.({ completed, total });
  const pendingUploads = new Map<File, Promise<string>>();
  const dayImageUrls: string[][] = [];

  for (const day of value.days) {
    signal.throwIfAborted();
    const results = await Promise.allSettled(
      day.images.map(async (image) => {
        let imageUrl;
        if (image.type === 'existing') {
          imageUrl = image.imageUrl;
        } else {
          imageUrl = uploadedImages.get(image.file);
          if (imageUrl === undefined) {
            let upload = pendingUploads.get(image.file);
            if (!upload) {
              upload = uploadImage({
                file: image.file,
                imageDomain: 'COURSE',
                signal,
              }).then((url) => {
                signal.throwIfAborted();
                uploadedImages.set(image.file, url);
                return url;
              });
              pendingUploads.set(image.file, upload);
            }
            imageUrl = await upload;
          }
        }
        signal.throwIfAborted();
        completed += 1;
        onProgress?.({ completed, total });
        return imageUrl;
      }),
    );
    signal.throwIfAborted();
    const urls = results.map((result) => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    dayImageUrls.push(urls);
  }

  return dayImageUrls;
};
