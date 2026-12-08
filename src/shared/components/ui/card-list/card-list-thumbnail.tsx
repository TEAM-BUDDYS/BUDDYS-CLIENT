'use client';

import { useState } from 'react';

import { cn } from '@/lib/cn';
import { CommonImage } from '@/shared/components/ui/common-image/common-image';
import { Skeleton } from '@/shared/components/ui/skeleton/skeleton';

interface CardListThumbnailProps {
  src: string;
  alt: string;
}

export const CardListThumbnail = ({ src, alt }: CardListThumbnailProps) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );

  return (
    <div className="relative size-25 shrink-0 overflow-hidden rounded-xl bg-gray-50">
      {status === 'error' ? (
        <div
          role="img"
          aria-label={`${alt}를 불러오지 못했습니다`}
          className="text-caption-m-12 flex size-full items-center justify-center px-2 text-center text-gray-500"
        >
          이미지를 불러올 수 없어요
        </div>
      ) : (
        <>
          <CommonImage
            src={src}
            alt={alt}
            width={100}
            height={100}
            radius="rounded-xl"
            draggable={false}
            className={cn(
              'size-25 transition-opacity duration-300 ease-out motion-reduce:transition-none',
              status === 'loaded' ? 'opacity-100' : 'opacity-0',
            )}
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('error')}
          />
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none',
              status === 'loaded' ? 'opacity-0' : 'opacity-100',
            )}
          >
            <Skeleton
              className={cn(
                'size-full rounded-xl',
                status === 'loaded' && '[&::after]:animate-none',
              )}
            />
          </div>
        </>
      )}
    </div>
  );
};
