const BASE = import.meta.env.VITE_API_URL ?? "/api";
const TOKEN_KEY = "qiro.token";
const USER_KEY = "qiro.user";

const getStoredValue = (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key);
const getToken = () => getStoredValue(TOKEN_KEY);
const setSession = (token, user, remember = true) => {
  let storage = remember ? localStorage : sessionStorage;
  let otherStorage = remember ? sessionStorage : localStorage;

  if (!token) {
    if (localStorage.getItem(TOKEN_KEY)) {
      storage = localStorage;
      otherStorage = sessionStorage;
    } else if (sessionStorage.getItem(TOKEN_KEY)) {
      storage = sessionStorage;
      otherStorage = localStorage;
    }
  }

  if (token) {
    storage.setItem(TOKEN_KEY, token);
    otherStorage.removeItem(TOKEN_KEY);
    otherStorage.removeItem(USER_KEY);
  }
  if (user) storage.setItem(USER_KEY, JSON.stringify(user));
};
const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
};
const getStoredUser = () => {
  try {
    const raw = getStoredValue(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401) clearSession();
    const err = new Error(payload?.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return payload;
}

const api = {
  get: (path) => request(path),
  post: (path, body, opts) => request(path, { method: "POST", body, ...opts }),
  put: (path, body) => request(path, { method: "PUT", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  del: (path) => request(path, { method: "DELETE" })
};

export { api, getToken, setSession, clearSession, getStoredUser, BASE };
