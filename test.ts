import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults, groups, keys } from "./settings.ts";
import app from "./api/[action].ts";
import { query } from "./store.ts";
import { randomUUID } from "node:crypto";

test("API enforces per-account settings, expiry and revocation", async (t) => {
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  delete process.env.VERCEL;
  process.env.TEST_DB = "1";
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const addr = server.address();
  assert(addr && typeof addr !== "string");
  const call = (route: string, body?: object, cookie = "") =>
    fetch("http://127.0.0.1:" + addr.port + "/api/" + route, {
      method: body ? (route === "settings" ? "PUT" : "POST") : "GET",
      headers: {
        cookie,
        "content-type": "application/json",
        "X-SecureVault": "1",
      },
      body: JSON.stringify(body),
    });
  const secret = randomUUID();
  const a = { email: "a@example.org", password: secret };
  const b = { ...a, email: "b@example.org" };
  const cookie = (r: Response) => {
    assert.equal(r.status, 200);
    const header = r.headers.get("set-cookie")!;
    assert.match(header, /HttpOnly/);
    return header.split(";")[0];
  };
  assert.equal((await call("settings", defaults)).status, 401);
  const one = cookie(await call("register", a));
  assert.equal(
    (await call("settings", { ...defaults, password: secret }, one)).status,
    400,
  );
  assert.equal((await call("settings", defaults, one)).status, 200);
  const two = cookie(await call("register", b));
  assert.equal(
    (await (await call("session", undefined, two)).json()).settings,
    null,
  );
  assert.equal((await call("logout", {}, one)).status, 200);
  assert.equal((await call("settings", defaults, one)).status, 401);
  assert.equal(
    (await call("login", { ...a, password: randomUUID() })).status,
    401,
  );
  const next = cookie(await call("login", a));
  assert.deepEqual(
    (await (await call("session", undefined, next)).json()).settings,
    defaults,
  );
  assert(
    !JSON.stringify(
      await query("SELECT * FROM users WHERE email=$1", [a.email]),
    ).includes(secret),
  );
  await query("UPDATE sessions SET expires=$1", [0]);
  assert.equal((await call("settings", defaults, next)).status, 401);
  assert.equal(
    (await call("generate", { ...defaults, length: 7 })).status,
    400,
  );
  const generated = (await (await call("generate", defaults)).json())
    .password as string;
  assert.equal(generated.length, defaults.length);
  for (const k of keys)
    assert([...generated].some((c) => groups[k].includes(c)));
  const weak = await (await call("analyze", { password: "password" })).json();
  assert.equal(weak.score, 0);
  assert(weak.tips.length);
});
