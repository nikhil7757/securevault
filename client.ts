import type { Settings } from "./settings";
export async function request(
  route: string,
  body?: unknown,
): Promise<{ email: string | null; settings: Settings | null }> {
  const response = await fetch("/api/" + route, {
    method: body ? (route === "settings" ? "PUT" : "POST") : "GET",
    headers: { "Content-Type": "application/json", "X-SecureVault": "1" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(data?.error || "Account service unavailable.");
  return data;
}
