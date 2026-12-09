// Central place for talking to the StreamX backend.
// Set VITE_API_URL in a .env file to point at another server.

export const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

const TOKEN_KEY = "streamx_token";
const USER_KEY = "streamx_user";


export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}


export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}


export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}


export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}


export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}


// Reads the JWT expiry without verifying the signature
// (the server verifies). Used to avoid showing protected
// pages with a token we already know has expired.

export function isLoggedIn() {

  const token = getToken();

  if (!token) return false;

  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
    );

    if (payload.exp && payload.exp * 1000 < Date.now()) {
      clearSession();
      return false;
    }

    return true;
  } catch {
    clearSession();
    return false;
  }

}


export async function apiFetch(path, { method = "GET", body, auth = false, signal, keepalive } = {}) {

  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      keepalive,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError("Unable to connect to the StreamX server.", 0);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {

    if (auth && response.status === 401) {
      clearSession();
    }

    throw new ApiError(
      data.message || `Request failed (${response.status})`,
      response.status
    );

  }

  return data;

}


// Absolute URL for files served by the backend (e.g. thumbnails).
export function assetUrl(path) {
  if (!path) return null;
  return /^https?:/.test(path) ? path : `${API_URL}${path}`;
}


// Uploads a JPEG frame as the stream's thumbnail (owner only).
export async function uploadThumbnail(streamId, blob) {
  const response = await fetch(`${API_URL}/api/streams/${streamId}/thumbnail`, {
    method: "POST",
    headers: {
      "Content-Type": "image/jpeg",
      Authorization: `Bearer ${getToken()}`,
    },
    body: blob,
  });
  if (!response.ok) throw new ApiError("Thumbnail upload failed", response.status);
}
