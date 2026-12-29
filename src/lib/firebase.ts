import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  reload,
  updateProfile,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Guarded Firebase App Check (reCAPTCHA v3) — active only when site key is configured
const appCheckSiteKey = (import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY || '6LdrnVMuAAAAAM97z5cRzLkUO18thq-CLhBrWyRh').trim();
export const isAppCheckConfigured = Boolean(appCheckSiteKey);
if (typeof window !== 'undefined' && appCheckSiteKey) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check initialization skipped:', err instanceof Error ? err.message : String(err));
  }
}

export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email.trim(), password);
export const signUpWithEmail = async (name: string, email: string, password: string) => {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    try {
      await updateProfile(credential.user, { displayName: name.trim() });
    } catch {
      // Non-fatal: profile-completion step collects the name as well
    }
  }
  // Automatically send verification email for new email/password accounts
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // Non-fatal: user can resend from the verification screen
  }
  return credential;
};
export const resendVerificationEmail = async (): Promise<void> => {
  if (!auth.currentUser) {
    throw new Error('কোনো লগইন করা অ্যাকাউন্ট পাওয়া যায়নি।');
  }
  await sendEmailVerification(auth.currentUser);
};
export const refreshAuthVerification = async (): Promise<boolean> => {
  const user = auth.currentUser;
  if (!user) return false;
  await reload(user);
  await user.getIdToken(true);
  return Boolean(auth.currentUser?.emailVerified);
};
export const resetPasswordByEmail = (email: string) =>
  sendPasswordResetEmail(auth, email.trim());
export const logOut = () => signOut(auth);

/**
 * Creates a Firebase Auth email/password account for a field worker using a secondary
 * Firebase App instance so the currently signed-in Candidate Admin stays logged in.
 */
export const createWorkerAuthAccount = async (
  name: string,
  email: string,
  tempPassword: string,
): Promise<string> => {
  const secondaryName = 'worker-creator';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), tempPassword);
    if (name.trim()) {
      try {
        await updateProfile(credential.user, { displayName: name.trim() });
      } catch {
        // Non-fatal
      }
    }
    const workerUid = credential.user.uid;
    return workerUid;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
