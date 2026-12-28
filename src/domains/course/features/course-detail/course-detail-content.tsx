'use client';

import { useSuspenseQuery } from '@tanstack/react-query';

import { COURSE_QUERY_OPTIONS } from '@/domains/course/api/course';
import { useAnalyticsPageEvent } from '@/shared/analytics/use-analytics-page-event';

import { CourseDetailView } from './course-detail-view';

interface CourseDetailContentProps {
  courseId: number;
}

export const CourseDetailContent = ({ courseId }: CourseDetailContentProps) => {
  const { data: course } = useSuspenseQuery(
    COURSE_QUERY_OPTIONS.DETAIL(courseId),
  );

  useAnalyticsPageEvent([
    'course_post_viewed',
    {
      course_id: String(courseId),
      is_own_post: course.isMine,
    },
  ]);

  return <CourseDetailView course={course} />;
};
