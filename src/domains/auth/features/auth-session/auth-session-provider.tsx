'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  resetAnalyticsUser,
  setAnalyticsUser,
  trackAnalyticsEvent,
} from '@/shared/analytics/amplitude';
import { setAccessToken, setAccessTokenRefreshHandler } from '@/shared/api';
import { ROUTES } from '@/shared/config';

import {
  loginWithGoogle,
  loginWithKakao,
  reissueAccessToken,
  requestLogout,
} from '../../api/query';
import type { GoogleLoginParams, KakaoLoginParams } from '../../api/type';
import type { AuthSession, AuthStatusTypes } from '../../model/auth';

interface MarkOnboardingCompletedOptions {
  showCompletion: boolean;
}

interface AuthSessionContextValue {
  status: AuthStatusTypes;
  userId: number | null;
  onboardingCompleted: boolean | null;
  isOnboardingCompletionVisible: boolean;
  authenticateWithKakao: (params: KakaoLoginParams) => Promise<AuthSession>;
  authenticateWithGoogle: (params: GoogleLoginParams) => Promise<AuthSession>;
  logout: () => Promise<void>;
  markOnboardingCompleted: (options: MarkOnboardingCompletedOptions) => void;
  finishOnboarding: () => void;
  finishWithdraw: () => void;
  captureSessionGuard: () => (responseUserId?: number) => boolean;
}

interface AuthSessionProviderProps {
  children: ReactNode;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export const AuthSessionProvider = ({ children }: AuthSessionProviderProps) => {
  const pathname = usePathname();
  const shouldSkipSessionBootstrap =
    pathname === ROUTES.AUTH.KAKAO_CALLBACK ||
    pathname === ROUTES.AUTH.GOOGLE_CALLBACK;
  const hasBootstrappedRef = useRef(false);
  const sessionIdentityRef = useRef<{ userId: number } | null>(null);
  const captureSessionGuard = useCallback(() => {
    const session = sessionIdentityRef.current;
    return (responseUserId?: number) =>
      session !== null &&
      sessionIdentityRef.current === session &&
      (responseUserId === undefined || responseUserId === session.userId);
  }, []);
  const [status, setStatus] = useState<AuthStatusTypes>('initializing');
  const [userId, setUserId] = useState<number | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState<
    boolean | null
  >(null);
  const [isOnboardingCompletionVisible, setIsOnboardingCompletionVisible] =
    useState(false);
  const queryClient = useQueryClient();

  const setAuthenticatedSession = useCallback(
    (loginResponse: AuthSession, isLogin = false) => {
      if (
        isLogin ||
        sessionIdentityRef.current?.userId !== loginResponse.userId
      ) {
        sessionIdentityRef.current = {
          userId: loginResponse.userId,
        };
      }
      setAccessToken(loginResponse.accessToken);
      setAnalyticsUser(String(loginResponse.userId));
      setUserId(loginResponse.userId);
      setOnboardingCompleted(loginResponse.onboardingCompleted);

      if (!loginResponse.onboardingCompleted) {
        setIsOnboardingCompletionVisible(false);
      }

      setStatus('authenticated');

      return loginResponse.accessToken;
    },
    [],
  );

  const clearSession = useCallback(() => {
    sessionIdentityRef.current = null;
    queryClient.clear();
    resetAnalyticsUser();

    setAccessToken(null);
    setUserId(null);
    setOnboardingCompleted(null);
    setIsOnboardingCompletionVisible(false);
    setStatus('unauthenticated');
  }, [queryClient]);

  const logout = useCallback(async () => {
    await requestLogout();
    clearSession();
  }, [clearSession]);

  const finishWithdraw = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const refreshSession = useCallback(async () => {
    try {
      const loginResponse = await reissueAccessToken();
      return setAuthenticatedSession(loginResponse);
    } catch (error) {
      clearSession();
      throw error;
    }
  }, [clearSession, setAuthenticatedSession]);

  const authenticateWithKakao = useCallback(
    async (params: KakaoLoginParams) => {
      try {
        const loginResponse = await loginWithKakao(params);
        setAuthenticatedSession(loginResponse, true);
        if (loginResponse.isNewUser === true) {
          trackAnalyticsEvent('signup_completed');
        }
        return loginResponse;
      } catch (error) {
        clearSession();
        throw error;
      }
    },
    [clearSession, setAuthenticatedSession],
  );

  const authenticateWithGoogle = useCallback(
    async (params: GoogleLoginParams) => {
      try {
        const loginResponse = await loginWithGoogle(params);
        setAuthenticatedSession(loginResponse, true);
        if (loginResponse.isNewUser === true) {
          trackAnalyticsEvent('signup_completed');
        }
        return loginResponse;
      } catch (error) {
        clearSession();
        throw error;
      }
    },
    [clearSession, setAuthenticatedSession],
  );

  const markOnboardingCompleted = useCallback(
    ({ showCompletion }: MarkOnboardingCompletedOptions) => {
      setOnboardingCompleted(true);
      setIsOnboardingCompletionVisible(
        (isVisible) => showCompletion || isVisible,
      );
    },
    [],
  );

  const finishOnboarding = useCallback(() => {
    setIsOnboardingCompletionVisible(false);
  }, []);

  useEffect(() => {
    setAccessTokenRefreshHandler(refreshSession);

    return () => {
      setAccessTokenRefreshHandler(null);
    };
  }, [refreshSession]);

  useEffect(() => {
    queueMicrotask(() => {
      if (hasBootstrappedRef.current) {
        return;
      }

      hasBootstrappedRef.current = true;

      if (shouldSkipSessionBootstrap) {
        clearSession();
        return;
      }

      refreshSession().catch(() => undefined);
    });
  }, [clearSession, refreshSession, shouldSkipSessionBootstrap]);

  const value = useMemo(
    () => ({
      status,
      userId,
      onboardingCompleted,
      isOnboardingCompletionVisible,
      authenticateWithKakao,
      authenticateWithGoogle,
      logout,
      markOnboardingCompleted,
      finishOnboarding,
      finishWithdraw,
      captureSessionGuard,
    }),
    [
      authenticateWithKakao,
      authenticateWithGoogle,
      captureSessionGuard,
      finishOnboarding,
      isOnboardingCompletionVisible,
      logout,
      markOnboardingCompleted,
      finishWithdraw,
      onboardingCompleted,
      status,
      userId,
    ],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
};

export const useAuthSession = () => {
  const context = useContext(AuthSessionContext);

  if (!context) {
    throw new Error('useAuthSession must be used within AuthSessionProvider');
  }

  return context;
};
