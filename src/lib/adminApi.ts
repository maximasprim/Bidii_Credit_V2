import { ApiError } from "./api";
import { queryClient } from "./queryClient";

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? "https://bidii-server.onrender.com";
export const ADMIN_TOKEN_KEY = "bidii_admin_token";

/**
 * Decodes the (unsigned, client-side-only) payload of the current JWT to
 * read its subject - the logged-in admin's user ID. This is display-only
 * ("is this row me?" in the Users table); the backend independently
 * verifies the token's signature on every request, so nothing security-
 * relevant depends on this decode being trustworthy.
 */
export function getCurrentAdminId(): string | null {
  const token = getAdminToken();
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return decoded.sub ?? null;
  } catch {
    return null;
  }
}

/**
 * Same decode as getCurrentAdminId, but for the `role` claim - used to
 * decide whether to show admin/loan-officer-only UI (e.g. the internal
 * fee breakdown on the public Loan Calculator). Display-only: every
 * endpoint that actually returns privileged data re-checks the role
 * server-side against the DB, never trusting this decode on its own.
 */
export function getCurrentAdminRole(): string | null {
  const token = getAdminToken();
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return decoded.role ?? null;
  } catch {
    return null;
  }
}

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

const CLOCK_SKEW_KEY = "bidii_admin_clock_skew";

/**
 * How far this computer's clock is ahead of (+) or behind (-) the server's, learned when a token arrives (the token says when the server
 * issued it). The session timing must follow the server's clock, or a computer whose clock is a minute fast would be signed out with no warning.
 */
function rememberClockSkew(token: string) {
  try {
    const iat = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).iat;
    if (typeof iat === "number") localStorage.setItem(CLOCK_SKEW_KEY, String(Date.now() - iat * 1000));
  } catch {
    /* an older token without `iat`: no correction */
  }
}

export function setAdminToken(token: string) {
  queryClient.clear(); // never carry one admin's cached data into the next session
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  rememberClockSkew(token);
}

/** Swaps in a renewed token for the SAME person, so unlike setAdminToken it keeps the cached data. */
export function replaceAdminToken(token: string) {
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  rememberClockSkew(token);
}

/** Seconds-since-epoch claims of the current token (`iat` issued, `exp` expires), or null. Display/timing only: the server checks the signature. */
export function getTokenTimes(): { issuedAt: number | null; expiresAt: number | null; skewMs: number } | null {
  const token = getAdminToken();
  if (!token) return null;
  try {
    const decoded = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const skew = Number(localStorage.getItem(CLOCK_SKEW_KEY));
    return {
      issuedAt: typeof decoded.iat === "number" ? decoded.iat : null,
      expiresAt: typeof decoded.exp === "number" ? decoded.exp : null,
      skewMs: Number.isFinite(skew) ? skew : 0,
    };
  } catch {
    return null;
  }
}

export function clearAdminToken() {
  queryClient.clear();
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(CLOCK_SKEW_KEY);
}

/** Dispatched whenever a request comes back 401, so the auth context can react from anywhere. */
const SESSION_EXPIRED_EVENT = "bidii-admin-session-expired";

function extractErrorMessage(data: { message?: string; detail?: string } | null): string {
  return data?.message ?? data?.detail ?? "Something went wrong. Please try again.";
}

async function handleResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);

  if (response.status === 401) {
    clearAdminToken();
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }

  if (!response.ok) {
    throw new ApiError(extractErrorMessage(data), response.status, data?.errors);
  }

  return data as T;
}

export function onAdminSessionExpired(callback: () => void) {
  window.addEventListener(SESSION_EXPIRED_EVENT, callback);
  return () => window.removeEventListener(SESSION_EXPIRED_EVENT, callback);
}

function authHeaders(): HeadersInit {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function adminGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { headers: authHeaders() });
  return handleResponse<T>(response);
}

export async function adminPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(response);
}

export async function adminPatch<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(response);
}

export async function adminPut<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(response);
}

/** For multipart uploads (e.g. a news article image) - no Content-Type header, the browser sets the boundary itself. */
export async function adminPostForm<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  return handleResponse<T>(response);
}

export async function adminDelete<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return handleResponse<T>(response);
}

/** For downloading a CV - needs the auth header, so a plain <a href> won't work. */
export async function adminDownloadFile(path: string, filename: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, { headers: authHeaders() });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(extractErrorMessage(data), response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Login itself doesn't need a token yet, so it's a plain unauthenticated POST. */
export async function adminLogin(username: string, password: string): Promise<{ access_token: string; role: string }> {
  const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return handleResponse(response);
}

/** Trades the current (still valid) token for a fresh one. Called only while the person is active. */
export const refreshAdminSession = () => adminPost<{ access_token: string; role: string }>("/api/admin/refresh", {});

/** Asks the server to email a password-reset link. Always resolves with the same neutral message. */
export async function adminForgotPassword(identifier: string): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/admin/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier }),
  });
  return handleResponse(response);
}

/** Sets a new password using the one-time token from the emailed link. */
export async function adminResetPassword(token: string, newPassword: string): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/api/admin/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  return handleResponse(response);
}