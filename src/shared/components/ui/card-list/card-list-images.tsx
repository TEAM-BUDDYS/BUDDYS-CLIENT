'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { CommonImage } from '@/shared/components/ui/common-image/common-image';
import { Skeleton } from '@/shared/components/ui/skeleton/skeleton';

import { CardListThumbnail } from './card-list-thumbnail';

const IMAGE_DRAG_THRESHOLD = 8;

interface CardListImagesProps {
  title: string;
  images: readonly string[];
  href?: string;
  showImageSkeleton?: boolean;
}

export const CardListImages = ({
  title,
  images,
  href,
  showImageSkeleton = false,
}: CardListImagesProps) => {
  const imageListRef = useRef<HTMLDivElement>(null);
  const [loadedImageSources, setLoadedImageSources] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    const imageList = imageListRef.current;

    if (!imageList) return;

    // Only attach image sources near the horizontal viewport of a nearby row.
    const imageObserver = new IntersectionObserver(
      (entries) => {
        const sources = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => {
            imageObserver.unobserve(entry.target);
            return entry.target.getAttribute('data-image-src');
          })
          .filter((src): src is string => src !== null);

        if (sources.length === 0) return;

        setLoadedImageSources((previous) => {
          const next = new Set([...previous, ...sources]);
          return next.size === previous.size ? previous : next;
        });
      },
      { root: imageList, rootMargin: '0px 108px' },
    );
    const listObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;

        Array.from(imageList.children).forEach((image) => {
          imageObserver.observe(image);
        });
        listObserver.disconnect();
      },
      { rootMargin: '160px 0px' },
    );

    listObserver.observe(imageList);

    return () => {
      listObserver.disconnect();
      imageObserver.disconnect();
    };
  }, [images]);

  const imageGestureRef = useRef<{
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  const cancelImageClick = () => {
    if (imageGestureRef.current) imageGestureRef.current.moved = true;
  };

  return (
    <div
      ref={imageListRef}
      role="group"
      aria-label={`${title} 이미지 목록`}
      tabIndex={0}
      onPointerDownCapture={(event) => {
        imageGestureRef.current = {
          x: event.clientX,
          y: event.clientY,
          moved: false,
        };
      }}
      onPointerMoveCapture={(event) => {
        const gesture = imageGestureRef.current;
        if (!gesture) return;

        if (
          Math.abs(event.clientX - gesture.x) > IMAGE_DRAG_THRESHOLD ||
          Math.abs(event.clientY - gesture.y) > IMAGE_DRAG_THRESHOLD
        ) {
          gesture.moved = true;
        }
      }}
      onPointerCancelCapture={cancelImageClick}
      onScroll={cancelImageClick}
      onClickCapture={(event) => {
        if (event.detail !== 0 && imageGestureRef.current?.moved) {
          event.preventDefault();
        }
      }}
      className="focus-visible:outline-mint-300 flex w-full scrollbar-none items-center gap-2 overflow-x-auto overscroll-x-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-scrollbar]:hidden"
    >
      {images.map((src, index) => {
        const image = (
          <div
            key={src}
            data-image-src={src}
            className="size-25 shrink-0 overflow-hidden rounded-xl bg-gray-50"
          >
            {loadedImageSources.has(src) ? (
              showImageSkeleton ? (
                <CardListThumbnail
                  src={src}
                  alt={`${title} 이미지 ${index + 1}`}
                />
              ) : (
                <CommonImage
                  src={src}
                  alt={`${title} 이미지 ${index + 1}`}
                  width={100}
                  height={100}
                  radius="rounded-xl"
                  className="size-25"
                  draggable={false}
                />
              )
            ) : (
              <div
                role="img"
                aria-label={`${title} 이미지 ${index + 1}`}
                className="size-full"
              >
                {showImageSkeleton && (
                  <Skeleton className="size-full rounded-xl" />
                )}
              </div>
            )}
          </div>
        );

        return href ? (
          <Link
            key={src}
            data-image-src={src}
            href={href}
            draggable={false}
            className="focus-visible:outline-mint-300 shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {image}
          </Link>
        ) : (
          image
        );
      })}
    </div>
  );
};
