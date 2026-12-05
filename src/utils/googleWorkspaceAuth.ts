import { initializeApp, getApps } from 'firebase/app';
import type { FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
} from 'firebase/auth';
import type { Auth, User } from 'firebase/auth';

export const SCOPES = [
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

let cachedAuth: Auth | null = null;
let cachedAccessToken: string | null = null;
let isSigningIn = false;

async function getFirebaseAuth(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;

  const res = await fetch('/api/firebase-config');
  if (!res.ok) {
    throw new Error('Unable to load Google Workspace authentication configuration.');
  }
  const payload = (await res.json()) as {
    configured: boolean;
    config: FirebaseOptions | null;
  };

  if (!payload.configured || !payload.config) {
    throw new Error(
      'Google Workspace authentication is not configured yet. Complete setup in AI Studio first.'
    );
  }

  const app = !getApps().length ? initializeApp(payload.config) : getApps()[0];
  const auth = getAuth(app);
  cachedAuth = auth;
  return auth;
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
): (() => void) => {
  let unsubscribe: (() => void) | null = null;
  let cancelled = false;

  getFirebaseAuth()
    .then((auth) => {
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, (user: User | null) => {
        if (user) {
          if (cachedAccessToken) {
            if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
          } else if (!isSigningIn) {
            cachedAccessToken = null;
            if (onAuthFailure) onAuthFailure(user);
          }
        } else {
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure(null);
        }
      });
    })
    .catch(() => {
      if (!cancelled && onAuthFailure) {
        onAuthFailure(null);
      }
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  const auth = await getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Google Sign-In.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logoutWorkspace = async (): Promise<void> => {
  try {
    const auth = await getFirebaseAuth();
    await auth.signOut();
  } finally {
    cachedAccessToken = null;
  }
};
