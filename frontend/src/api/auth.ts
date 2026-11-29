import { API_URL, jsonInit, request } from "./client";

export type AuthUser = { id: string; name: string; email: string; avatar: string | null };
type AuthResponse = { token: string; user: AuthUser };

async function authCall(path: string, body: object): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? `Request failed: ${res.status}`);
  return data;
}
export const login = (email: string, password: string) =>
  authCall("login", { email, password });
export const register = (name: string, email: string, password: string) =>
  authCall("register", { name, email, password });

const userFrom = async (res: Response) => (await res.json()).user as AuthUser;
export const fetchMe = async () => userFrom(await request("/api/auth/me"));

// avatar is a small data URL (see resizeImage in components/layout/Account.tsx)
export const updateAvatar = async (avatar: string) =>
  userFrom(await request("/api/auth/avatar", jsonInit("PUT", { avatar })));
export const removeAvatar = async () =>
  userFrom(await request("/api/auth/avatar", jsonInit("DELETE")));
