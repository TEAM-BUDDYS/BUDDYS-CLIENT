'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactElement, SVGProps } from 'react';
import { useRef, useState } from 'react';

import { cn } from '@/lib/cn';
import {
  CourseIcon,
  HomeIcon,
  LocationIcon,
  MessageIcon,
  MyIcon,
} from '@/shared/components/icons';
import { ComingSoonModal } from '@/shared/components/ui/modal/coming-soon-modal/coming-soon-modal';
import { ROUTES } from '@/shared/config';

import { returnToTabRoot, returnToVisitedTab } from './return-to-visited-tab';

interface BottomNavigationProps {
  className?: string;
}

interface BottomNavigationItem {
  key: string;
  href?: string;
  icon: (props: SVGProps<SVGSVGElement>) => ReactElement;
  label: string;
}

const BOTTOM_NAVIGATION_ITEMS: BottomNavigationItem[] = [
  {
    key: 'home',
    href: ROUTES.HOME,
    icon: HomeIcon,
    label: '홈',
  },
  {
    key: 'companion',
    href: ROUTES.PARTNER,
    icon: LocationIcon,
    label: '동행',
  },
  {
    key: 'course',
    href: ROUTES.COURSE.ROOT,
    icon: CourseIcon,
    label: '코스',
  },
  {
    key: 'chat',
    href: ROUTES.CHAT.ROOT,
    icon: MessageIcon,
    label: '채팅',
  },
  {
    key: 'profile',
    href: ROUTES.PROFILE.ROOT,
    icon: MyIcon,
    label: '프로필',
  },
];

export const BottomNavigation = ({ className }: BottomNavigationProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const [isComingSoonOpen, setIsComingSoonOpen] = useState(false);
  const latestTabHrefRef = useRef<string | null>(null);

  const handleComingSoonOpen = () => setIsComingSoonOpen(true);
  const handleComingSoonClose = () => setIsComingSoonOpen(false);

  const handleTabNavigate = (href: string) => {
    latestTabHrefRef.current = href;

    if (returnToVisitedTab(href)) {
      return;
    }

    const isCurrentHome = window.location.pathname === ROUTES.HOME;

    if (isCurrentHome && href !== ROUTES.HOME) {
      router.push(href);
      return;
    }

    const tabRootReturn = returnToTabRoot();

    if (tabRootReturn) {
      tabRootReturn
        .then(() => {
          if (latestTabHrefRef.current === href) {
            router.replace(href);
          }
        })
        .catch(() => undefined);
      return;
    }

    router.replace(href);
  };

  return (
    <>
      <nav
        data-bottom-navigation
        aria-label="하단 네비게이션"
        className={cn(
          'h-(--bottom-navigation-height) w-full shrink-0 rounded-t-2xl bg-white pb-[var(--bottom-navigation-safe-area)] shadow-[inset_0_1px_0_var(--color-gray-50)]',
          className,
        )}
      >
        <ul className="flex h-full w-full">
          {BOTTOM_NAVIGATION_ITEMS.map(({ key, href, icon: Icon, label }) => {
            const isActive =
              href === pathname ||
              (href !== ROUTES.HOME && pathname.startsWith(`${href}/`));
            const itemClassName = cn(
              'focus-visible:outline-mint-300 flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2',
              isActive ? 'text-gray-800' : 'text-gray-200',
            );

            return (
              <li key={key} className="h-full min-w-0 flex-1">
                {href ? (
                  <Link
                    href={href}
                    aria-current={isActive ? 'page' : undefined}
                    className={itemClassName}
                    onNavigate={(event) => {
                      event.preventDefault();
                      handleTabNavigate(href);
                    }}
                  >
                    <Icon className="size-6" />
                    <span className="text-caption-m-10">{label}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={itemClassName}
                    onClick={handleComingSoonOpen}
                  >
                    <Icon className="size-6" />
                    <span className="text-caption-m-10">{label}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <ComingSoonModal
        open={isComingSoonOpen}
        onClose={handleComingSoonClose}
      />
    </>
  );
};
