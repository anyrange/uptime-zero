// Signing in and out (src/api/auth/http.ts). The cookie is HttpOnly, so the browser only learns
// whether it is signed in by calling `session` (`sessionAtom`).

export type SignInResult = "ok" | "invalid" | "rate-limited" | "failed";

export async function signIn(password: string): Promise<SignInResult> {
  // The form awaits this in its submit handler, so a network error resolves to "failed" too.
  const response = await fetch("/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  }).catch(() => undefined);
  if (response === undefined) {
    return "failed";
  }
  if (response.ok) {
    return "ok";
  }
  if (response.status === 401) {
    return "invalid";
  }
  if (response.status === 429) {
    return "rate-limited";
  }
  return "failed";
}

export async function signOut(): Promise<void> {
  await fetch("/auth/logout", { method: "POST" });
}
