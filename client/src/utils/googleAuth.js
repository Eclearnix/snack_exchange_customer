const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiLoadPromise = null;

/**
 * Lazily load Google Identity Services client library once.
 */
export const loadGoogleIdentityScript = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in the browser.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Failed to load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
};

/**
 * Open Google account chooser popup and return an OAuth2 access token.
 */
export const requestGoogleAccessToken = async () => {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    throw new Error(
      'Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID in your client/Vercel environment variables.'
    );
  }

  await loadGoogleIdentityScript();

  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Sign-In library failed to initialize.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (response) => {
        settled = true;
        if (response?.error) {
          reject(new Error(response.error_description || 'Google Sign-In was cancelled or failed.'));
          return;
        }
        if (!response?.access_token) {
          reject(new Error('Google did not return an access token.'));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('Google Sign-In popup was closed before completing login.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('Popup was blocked by your browser. Please allow popups and try again.'));
        } else {
          reject(new Error('Google Sign-In could not be started.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });
};
