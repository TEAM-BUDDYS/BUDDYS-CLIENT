import * as amplitude from '@amplitude/analytics-browser';

export interface AnalyticsEventProperties {
  signup_completed: undefined;
  onboarding_completed: undefined;
  partner_post_create_started: undefined;
  partner_post_created: { post_id: string; country: string; city: string };
  recruit_status_changed: { post_id: string; status: 'open' | 'closed' };
  partner_post_viewed: { post_id: string; is_own_post: boolean };
  chat_started: { post_id: string };
  course_create_started: undefined;
  course_created: { course_id: string };
  course_post_viewed: { course_id: string; is_own_post: boolean };
  bookmark_toggled: { course_id: string; is_bookmarked: boolean };
}

export interface AnalyticsUserProperties {
  dispatch_status?: 'before' | 'during' | 'after' | 'unknown';
  dispatch_start?: string | null;
  dispatch_end?: string | null;
}

export type AnalyticsEventArguments = {
  [Name in keyof AnalyticsEventProperties]: AnalyticsEventProperties[Name] extends undefined
    ? [name: Name, properties?: undefined]
    : [name: Name, properties: AnalyticsEventProperties[Name]];
}[keyof AnalyticsEventProperties];

let client: ReturnType<typeof amplitude.createInstance> | null = null;

export const initializeAnalytics = () => {
  const apiKey = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY?.trim();

  if (typeof window === 'undefined' || !apiKey) {
    return null;
  }

  if (client) {
    return client;
  }

  try {
    client = amplitude.createInstance();
    void client
      .init(apiKey, {
        minIdLength: 1,
        autocapture: false,
        remoteConfig: { fetchRemoteConfig: false },
        ...(process.env.NEXT_PUBLIC_AMPLITUDE_SERVER_ZONE === 'EU' && {
          serverZone: 'EU',
        }),
      })
      .promise.catch(() => undefined);
    return client;
  } catch {
    client = null;
    return null;
  }
};

export const trackAnalyticsEvent = (
  ...[name, properties]: AnalyticsEventArguments
) => {
  try {
    void initializeAnalytics()
      ?.track(name, properties)
      .promise.catch(() => undefined);
  } catch {
    // Analytics failures must not interrupt the user's action.
  }
};

export const setAnalyticsUser = (userId: string) => {
  try {
    initializeAnalytics()?.setUserId(userId);
  } catch {
    // Authentication must work even when analytics is unavailable.
  }
};

export const resetAnalyticsUser = () => {
  try {
    initializeAnalytics()?.reset();
  } catch {
    // Session cleanup must work even when analytics is unavailable.
  }
};

export const identifyAnalyticsUser = (properties: AnalyticsUserProperties) => {
  try {
    const analytics = initializeAnalytics();
    if (!analytics) return;

    const identify = new amplitude.Identify();
    Object.entries(properties).forEach(([name, value]) => {
      if (value === null) identify.unset(name);
      else if (value !== undefined) identify.set(name, value);
    });
    void analytics.identify(identify).promise.catch(() => undefined);
  } catch {
    // Profile updates must work even when analytics is unavailable.
  }
};
