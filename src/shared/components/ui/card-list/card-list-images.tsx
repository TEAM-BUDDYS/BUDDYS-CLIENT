'use client';

import Link from 'next/link';
import { useRef } from 'react';

import { CommonImage } from '@/shared/components/ui/common-image/common-image';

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
        const image = showImageSkeleton ? (
          <CardListThumbnail
            key={src}
            src={src}
            alt={`${title} 이미지 ${index + 1}`}
          />
        ) : (
          <CommonImage
            key={src}
            src={src}
            alt={`${title} 이미지 ${index + 1}`}
            width={100}
            height={100}
            radius="rounded-xl"
            className="size-25"
            draggable={false}
          />
        );

        return href ? (
          <Link
            key={src}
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
