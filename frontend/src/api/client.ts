export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

const TOKEN_KEY = "authToken";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

// Lets the app drop back to the login page when the server says the token is no longer valid
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

// Every request goes through here so it carries the login token
export async function request(path: string, init: RequestInit = {}) {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...init.headers },
    });
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
  if (res.status === 401) onUnauthorized();
  if (!res.ok) {
    // The backend explains what went wrong in { message }
    const data = await res.json().catch(() => null);
    throw new Error(data?.message ?? `Request failed (${res.status}).`);
  }
  return res;
}

export async function get<T>(path: string): Promise<T> {
  return (await request(path)).json();
}

export async function send(path: string, method: string) {
  return (await request(path, { method })).json();
}

export const jsonInit = (method: string, body?: object): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body && JSON.stringify(body),
});
