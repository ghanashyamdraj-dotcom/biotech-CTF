/**
 * Configurable USN / student identifier validation rules.
 * Adjust pattern and hint here without rewriting the registration form.
 * Do not assume an institution-specific format until confirmed.
 */
export const USN_CONFIG = {
  pattern: /^[A-Za-z0-9-]{4,20}$/,
  minLength: 4,
  maxLength: 20,
  message: 'Enter a valid USN (4–20 letters, digits, or hyphens).',
};

/**
 * Configurable registration availability.
 * Set VITE_REGISTRATION_OPEN=false in your environment to display REGISTRATION CLOSED
 * and disable submissions without editing UI components.
 */
export function getRegistrationStatus() {
  const raw = import.meta.env.VITE_REGISTRATION_OPEN;
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'false') {
    return { isOpen: false, label: 'REGISTRATION CLOSED' };
  }
  return { isOpen: true, label: 'REGISTRATION OPEN' };
}

/**
 * Returns the configured registration API endpoint, if defined.
 */
export function getRegistrationApiUrl() {
  const url = import.meta.env.VITE_REGISTRATION_API_URL;
  return typeof url === 'string' ? url.trim() : '';
}

/**
 * Submits a four-member team registration payload to the official backend.
 *
 * Payload format:
 * {
 *   "teamName": "Team Name",
 *   "members": [
 *     { "name": "Member 1", "usn": "USN1" },
 *     { "name": "Member 2", "usn": "USN2" },
 *     { "name": "Member 3", "usn": "USN3" },
 *     { "name": "Member 4", "usn": "USN4" }
 *   ]
 * }
 *
 * When VITE_REGISTRATION_API_URL is not configured, returns an explicit
 * unavailable status instead of fabricating a successful submission.
 */
export async function submitRegistration(payload) {
  // TODO: Connect the official registration backend via VITE_REGISTRATION_API_URL.
  const endpoint = getRegistrationApiUrl();

  if (!endpoint) {
    return {
      ok: false,
      status: 'unavailable',
      message:
        'Registration service is currently unavailable. The submission endpoint has not been configured yet.',
    };
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      ok: false,
      status: 'error',
      message:
        'Unable to reach the registration server. Please check your network connection and try again.',
    };
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;

  try {
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = text ? { message: text } : null;
    }
  } catch {
    data = null;
  }

  if (!response.ok) {
    const serverMessage =
      (data && typeof data === 'object' && (data.message || data.error)) ||
      `Registration request failed with status ${response.status}.`;
    return {
      ok: false,
      status: 'error',
      httpStatus: response.status,
      data,
      message: String(serverMessage),
    };
  }

  const successMessage =
    (data && typeof data === 'object' && data.message) ||
    'Team registration received by the server.';

  return {
    ok: true,
    status: 'success',
    httpStatus: response.status,
    data,
    message: String(successMessage),
  };
}
