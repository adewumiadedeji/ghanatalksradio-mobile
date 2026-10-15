/**
 * Thin wrappers around the three native social sign-in SDKs, each
 * reduced to "give me a token to forward to the portal" - the portal's
 * AuthController (login/google, login/apple, login/facebook) does the
 * real verification; this file never talks to Google/Apple/Facebook's
 * own servers for anything beyond obtaining that token.
 *
 * API shapes below were confirmed against each package's own installed
 * .d.ts files (not assumed from memory) since all three are at recent
 * major versions:
 *  - @react-native-google-signin/google-signin v16.1.5
 *  - @invertase/react-native-apple-authentication v2.5.1
 *  - react-native-fbsdk-next v13.4.3
 */
import { Platform } from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import appleAuth from '@invertase/react-native-apple-authentication';
import { AccessToken, LoginManager } from 'react-native-fbsdk-next';

/**
 * PLACEHOLDER - replace with the real OAuth 2.0 Web Client ID from
 * Google Cloud Console (APIs & Services -> Credentials -> OAuth client
 * ID, type "Web application") once it exists. This is NOT the
 * Android/iOS client ID - Google Sign-In on native apps needs the WEB
 * client id to get back an idToken the backend can verify, and it must
 * also be listed in the portal's GOOGLE_CLIENT_IDS env var.
 */
const GOOGLE_WEB_CLIENT_ID = '354924560496-n6rhq7rk25re89tjrijtp1elreasg063.apps.googleusercontent.com';

let googleConfigured = false;

function ensureGoogleConfigured(): void {
  if (googleConfigured) return;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  googleConfigured = true;
}

export class SocialSignInCancelledError extends Error {
  constructor(provider: string) {
    super(`${provider} sign-in was cancelled.`);
    this.name = 'SocialSignInCancelledError';
  }
}

/** Resolves to a Google idToken to forward to loginWithGoogleToken(). Throws SocialSignInCancelledError if the user dismisses the picker. */
export async function signInWithGoogle(): Promise<string> {
  ensureGoogleConfigured();

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();

    if (response.type === 'cancelled') {
      throw new SocialSignInCancelledError('Google');
    }

    const { idToken } = response.data;
    if (!idToken) {
      throw new Error('Google did not return a sign-in token.');
    }
    return idToken;
  } catch (err: any) {
    if (err?.code === statusCodes.SIGN_IN_CANCELLED) {
      throw new SocialSignInCancelledError('Google');
    }
    throw err;
  }
}

/** Apple Sign-In has no Android implementation in this package - gate any "Continue with Apple" button on this. */
export function isAppleSignInSupported(): boolean {
  return Platform.OS === 'ios' && appleAuth.isSupported;
}

/**
 * Resolves to the identityToken to forward to loginWithAppleToken(),
 * plus a display name - ONLY ever non-null on the user's very first
 * authorization with this app (Apple never resends it afterwards).
 * Callers are responsible for persisting that name locally if they
 * need it again later; the backend itself only stores whatever name
 * reaches it on that first call.
 */
export async function signInWithApple(): Promise<{ identityToken: string; name: string | null }> {
  if (!isAppleSignInSupported()) {
    throw new Error('Sign in with Apple is not supported on this device.');
  }

  let response;
  try {
    // appleAuth.Operation/.Scope (instance properties), NOT the package's
    // top-level AppleRequestOperation/AppleRequestScope named exports -
    // the installed v2.5.1's lib/index.d.ts declares those as if they were
    // real exports, but the actual compiled lib/index.js never defines or
    // exports them (a real version drift in the published package, not a
    // mistake here) - importing them resolves to undefined and crashes
    // with "Cannot read property 'LOGIN' of undefined". Confirmed by
    // reading lib/AppleAuthModule.js directly: Operation/Scope/Error are
    // plain object literals assigned as class fields on the appleAuth
    // instance, with the exact same numeric values the stale .d.ts enums
    // claim, so this path is the one that actually works at runtime.
    response = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.EMAIL, appleAuth.Scope.FULL_NAME],
    });
  } catch (err: any) {
    if (err?.code === appleAuth.Error.CANCELED) {
      throw new SocialSignInCancelledError('Apple');
    }
    throw err;
  }

  if (!response.identityToken) {
    throw new Error('Apple did not return a sign-in token.');
  }

  const name = response.fullName?.givenName
    ? [response.fullName.givenName, response.fullName.familyName].filter(Boolean).join(' ')
    : null;

  return { identityToken: response.identityToken, name };
}

/** Resolves to a Facebook access token to forward to loginWithFacebookToken(). */
export async function signInWithFacebook(): Promise<string> {
  const result = await LoginManager.logInWithPermissions(['public_profile', 'email']);

  if (result.isCancelled) {
    throw new SocialSignInCancelledError('Facebook');
  }

  const data = await AccessToken.getCurrentAccessToken();
  if (!data?.accessToken) {
    throw new Error('Facebook did not return a sign-in token.');
  }
  return data.accessToken;
}
