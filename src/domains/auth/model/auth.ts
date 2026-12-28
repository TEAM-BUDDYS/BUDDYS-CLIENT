export interface AuthSession {
  userId: number;
  accessToken: string;
  onboardingCompleted: boolean;
  isNewUser: boolean;
}

export type AuthStatusTypes =
  | 'initializing'
  | 'authenticated'
  | 'unauthenticated';
