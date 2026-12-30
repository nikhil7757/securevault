import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  createHash,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { generate, keys } from "../settings.js";
import { analyze } from "../strength.js";
import { query } from "../store.js";

const app = express();
export default app;
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(helmet(), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const options = z
  .strictObject({
    length: z.number().int().min(8).max(64),
    Uppercase: z.boolean(),
    Lowercase: z.boolean(),
    Numbers: z.boolean(),
    Symbols: z.boolean(),
  })
  .refine((s) => keys.some((k) => s[k]));
const auth = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(15).max(128),
});
const limit = (limit: number) =>
  rateLimit({
    windowMs: 60000,
    limit,
    message: { error: "Too many attempts. Try again in a minute." },
  });
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 ** 2 },
      (e, key) => (e ? reject(e) : resolve(key)),
    ),
  );
}
const secure =
  Boolean(process.env.VERCEL) || process.env.SECURE_COOKIE === "true";
const cookie = secure ? "__Host-sv" : "sv";
const attrs = {
  httpOnly: true,
  secure,
  sameSite: "strict" as const,
  path: "/",
};
const ttl = 8 * 3600000;
app.use(
  "/api",
  limit(100),
  (req, res, next) => {
    if (
      req.method !== "GET" &&
      (!req.is("application/json") ||
        req.get("X-SecureVault") !== "1" ||
        req.get("sec-fetch-site") === "cross-site")
    )
      return res.status(403).json({ error: "Request denied." });
    next();
  },
  express.json({ limit: "4kb" }),
);
app.post("/api/analyze", (req, res) =>
  res.json(
    analyze(
      z.strictObject({ password: z.string().min(1).max(128) }).parse(req.body)
        .password,
    ),
  ),
);
app.post("/api/generate", (req, res) =>
  res.json({ password: generate(options.parse(req.body), randomInt) }),
);
app.use("/api", (req, res, next) => {
  const raw = req.headers.cookie
    ?.split(/; */)
    .find((c) => c.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  res.locals.sid = digest(raw ?? "");
  next();
});
app.post(["/api/register", "/api/login"], limit(8), async (req, res) => {
  const { email, password } = auth.parse(req.body);
  const registering = req.path === "/api/register";
  const user = await query("SELECT salt, verifier FROM users WHERE email=$1", [
    email,
  ]);
  const salt = user?.salt ?? randomBytes(16).toString("hex");
  const verifier = await derive(password, salt);
  if (registering) {
    const row = await query(
      "INSERT INTO users(email,salt,verifier) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING email",
      [email, salt, verifier.toString("hex")],
    );
    if (!row)
      return res
        .status(409)
        .json({ error: "Could not create account. Try signing in." });
  } else if (
    !user ||
    !timingSafeEqual(verifier, Buffer.from(user.verifier, "hex"))
  )
    return res.status(401).json({ error: "Incorrect email or password." });
  const token = randomBytes(32).toString("hex");
  await query("DELETE FROM sessions WHERE expires <= $1 OR id=$2", [
    Date.now(),
    res.locals.sid,
  ]);
  await query("INSERT INTO sessions(id,email,expires) VALUES($1,$2,$3)", [
    digest(token),
    email,
    Date.now() + ttl,
  ]);
  res.cookie(cookie, token, { ...attrs, maxAge: ttl }).json({ email });
});
app.post("/api/logout", async (_req, res) => {
  await query("DELETE FROM sessions WHERE id=$1", [res.locals.sid]);
  res.clearCookie(cookie, attrs).json({ ok: true });
});
app.get("/api/session", async (_req, res) => {
  const row = await query(
    "SELECT s.email,p.settings FROM sessions s LEFT JOIN security_preferences p ON p.email=s.email WHERE s.id=$1 AND s.expires>$2",
    [res.locals.sid, Date.now()],
  );
  res.json({
    email: row?.email ?? null,
    settings: row?.settings ? options.parse(JSON.parse(row.settings)) : null,
  });
});
app.put("/api/settings", async (req, res) => {
  const settings = options.parse(req.body);
  const row = await query(
    "INSERT INTO security_preferences(email,settings) SELECT email,$1 FROM sessions WHERE id=$2 AND expires>$3 ON CONFLICT(email) DO UPDATE SET settings=excluded.settings RETURNING email",
    [JSON.stringify(settings), res.locals.sid, Date.now()],
  );
  if (!row)
    return res.status(401).json({ error: "Sign in again to save settings." });
  res.json({ settings });
});
app.use(express.static("dist"));
const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
  void _next;
  const bad =
    err instanceof z.ZodError ||
    err instanceof SyntaxError ||
    err.status === 413;
  res
    .status(bad ? 400 : 503)
    .json({
      error: bad
        ? "Invalid input. Check your details."
        : "Service unavailable. Please try again.",
    });
};
app.use(errors);
