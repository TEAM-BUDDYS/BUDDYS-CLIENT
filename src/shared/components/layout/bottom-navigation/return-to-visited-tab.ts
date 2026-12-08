import { ROUTES } from '@/shared/config';

interface NavigationEntry {
  index: number;
  key: string;
  sameDocument: boolean;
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

const getEntriesFromHome = () => {
  const { navigation } = window as Window & { navigation?: NavigationApi };
  const currentEntry = navigation?.currentEntry;

  if (!navigation || !currentEntry) {
    return null;
  }

  const previousEntries = navigation
    .entries()
    .filter((entry) => entry.index < currentEntry.index);
  const homeIndex = previousEntries.findIndex((entry) =>
    hasPathname(entry, ROUTES.HOME),
  );

  if (homeIndex === -1) {
    return null;
  }

  return { navigation, entries: previousEntries.slice(homeIndex) };
};

const traverseToEntry = (navigation: NavigationApi, key: string) => {
  const { committed, finished = Promise.resolve() } =
    navigation.traverseTo(key);
  committed?.catch(() => undefined);

  return finished;
};

export const returnToVisitedTab = (href: string) => {
  const history = getEntriesFromHome();
  const visitedEntry = history?.entries.find((entry) =>
    hasPathname(entry, href),
  );

  if (!history || !visitedEntry) {
    return false;
  }

  traverseToEntry(history.navigation, visitedEntry.key).catch(() => undefined);

  return true;
};

export const returnToTabRoot = () => {
  const history = getEntriesFromHome();
  const tabRootEntry = history?.entries[1];

  if (!history || !tabRootEntry || !tabRootEntry.sameDocument) {
    return null;
  }

  return traverseToEntry(history.navigation, tabRootEntry.key);
};
