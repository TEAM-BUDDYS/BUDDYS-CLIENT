import { ROUTES } from '@/shared/config';

interface NavigationEntry {
  index: number;
  key: string;
  url: string | null;
}

interface NavigationTraverseResult {
  committed?: Promise<unknown>;
  finished?: Promise<unknown>;
}

interface NavigationApi {
  currentEntry: NavigationEntry | null;
  entries: () => NavigationEntry[];
  traverseTo: (key: string) => NavigationTraverseResult;
}

const hasPathname = (entry: NavigationEntry, pathname: string) =>
  entry.url !== null && new URL(entry.url).pathname === pathname;

export const returnToVisitedTab = (href: string) => {
  const { navigation } = window as Window & { navigation?: NavigationApi };
  const currentEntry = navigation?.currentEntry;

  if (!navigation || !currentEntry) {
    return false;
  }

  const previousEntries = navigation
    .entries()
    .filter((entry) => entry.index < currentEntry.index);
  const homeIndex = previousEntries.findIndex((entry) =>
    hasPathname(entry, ROUTES.HOME),
  );

  if (homeIndex === -1) {
    return false;
  }

  const visitedEntry = previousEntries
    .slice(homeIndex)
    .find((entry) => hasPathname(entry, href));

  if (!visitedEntry) {
    return false;
  }

  const { committed, finished } = navigation.traverseTo(visitedEntry.key);
  committed?.catch(() => undefined);
  finished?.catch(() => undefined);

  return true;
};
