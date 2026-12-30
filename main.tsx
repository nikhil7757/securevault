import { useState, useEffect, useRef, useMemo, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ShieldCheck,
  ScanLine,
  Eye,
  EyeOff,
  Check,
  LockKeyhole,
  Copy,
  RefreshCw,
  Save,
  X,
  KeyRound,
  ArrowRight,
  LogOut,
  Info,
} from "lucide-react";
import {
  keys,
  defaults,
  generate,
  browserPick,
  type Settings,
} from "./settings";
import { analyze } from "./strength";
import { request } from "./client";
import "./style.css";

function Analyzer() {
  const [password, set] = useState("");
  const [show, reveal] = useState(false);
  const result = useMemo(
    () => (password ? analyze(password) : null),
    [password],
  );
  const score = result?.score ?? -1;
  const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];
  return (
    <section>
      <h2>
        <span>
          <ScanLine />
        </span>
        Strength analyzer
      </h2>
      <label htmlFor="pw">Password</label>
      <div className="field">
        <input
          id="pw"
          value={password}
          onChange={(e) => set(e.target.value)}
          type={show ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          maxLength={128}
          placeholder="Enter a password to check"
        />
        <button
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => reveal(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <div className="line strength">
        <span>Strength</span>
        <strong aria-live="polite">{labels[score] ?? "Not tested"}</strong>
      </div>
      <div className="meter">
        {labels.map((l, i) => (
          <i
            key={l}
            style={{
              background:
                i <= score
                  ? ["#cf3d46", "#e77739", "#cca608", "#5bb865", "#079667"][
                      score
                    ]
                  : undefined,
            }}
          />
        ))}
      </div>
      <h3>Security tips</h3>
      <ul>
        {(
          result?.tips ?? [
            "Use 16 or more characters.",
            "Avoid common words and predictable sequences.",
            "Use a different password for every account.",
          ]
        ).map((t) => (
          <li key={String(t)}>
            <Info />
            {t}
          </li>
        ))}
      </ul>
      <small>
        <LockKeyhole />
        Checked on this device. Never saved.
      </small>
    </section>
  );
}
function App() {
  const [settings, set] = useState(defaults);
  const [pwd, display] = useState(() => generate(defaults, browserPick));
  const [email, user] = useState<string | null>(null);
  const [busy, wait] = useState(true);
  const [signup, register] = useState(false);
  const [message, say] = useState("");
  const [error, warn] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  function change(s: Settings) {
    set(s);
    display(generate(s, browserPick));
    say("");
  }
  async function load() {
    const data = await request("session");
    user(data.email);
    if (data.settings) change(data.settings);
  }
  useEffect(() => {
    load()
      .catch(() => say("Accounts unavailable. Both tools work offline."))
      .finally(() => wait(false));
  }, []);
  function open(create = false) {
    register(create);
    warn("");
    modal.current?.showModal();
  }
  async function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    warn("");
    try {
      await request(
        signup ? "register" : "login",
        Object.fromEntries(new FormData(form)),
      );
      await load();
      form.reset();
      modal.current?.close();
      say("Signed in.");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function account(logout = false) {
    if (!email) return open(true);
    wait(true);
    try {
      if (logout) {
        await request("logout", {});
        user(null);
        change(defaults);
        say("Signed out.");
      } else {
        await request("settings", settings);
        say("Settings saved.");
      }
    } catch (e) {
      say((e as Error).message);
      if (!logout) await load().catch(() => {});
    } finally {
      wait(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(pwd);
      say("Password copied.");
    } catch {
      say("Select the password and copy it manually.");
    }
  }
  return (
    <>
      <header>
        <nav>
          <b>
            <ShieldCheck />
            SecureVault
          </b>
          <div>
            {email ? (
              <>
                <span className="email">{email}</span>
                <button disabled={busy} onClick={() => account(true)}>
                  <LogOut />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button disabled={busy} onClick={() => open()}>
                  Sign in
                </button>
                <button
                  className="dark"
                  disabled={busy}
                  onClick={() => open(true)}
                >
                  Create account
                  <ArrowRight />
                </button>
              </>
            )}
          </div>
        </nav>
      </header>
      <main>
        <div className="intro">
          <div>
            <h1>Password toolkit</h1>
            <p>Check your password strength or generate a new one.</p>
          </div>
          <img src="/vault.svg" alt="" />
        </div>
        <article>
          <Analyzer />
          <section>
            <h2>
              <span>
                <KeyRound />
              </span>
              Password generator
            </h2>
            <label>Generated password</label>
            <div className="field generated">
              <code>
                {[...pwd].map((c, i) => (
                  <span
                    key={i}
                    className={
                      /\d/.test(c) ? "num" : /[a-z]/i.test(c) ? "" : "sym"
                    }
                  >
                    {c}
                  </span>
                ))}
              </code>
              <button onClick={copy} aria-label="Copy password">
                <Copy />
              </button>
            </div>
            <div className="line">
              <label htmlFor="length">Length</label>
              <output>{settings.length}</output>
            </div>
            <input
              type="range"
              id="length"
              min={8}
              max={64}
              value={settings.length}
              onChange={(e) => change({ ...settings, length: +e.target.value })}
            />
            <div className="checks">
              {keys.map((k, i) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={settings[k]}
                    disabled={
                      settings[k] &&
                      keys.filter((k) => settings[k]).length === 1
                    }
                    onChange={() => change({ ...settings, [k]: !settings[k] })}
                  />
                  {k} <em>{["A–Z", "a–z", "0–9", "!@#"][i]}</em>
                </label>
              ))}
            </div>
            <button
              className="primary"
              onClick={() => {
                change(settings);
                say("New password generated.");
              }}
            >
              <RefreshCw />
              Generate password
            </button>
            <button className="save" disabled={busy} onClick={() => account()}>
              <Save />
              Save settings
            </button>
            <div role="status">{message}</div>
          </section>
        </article>
      </main>
      <dialog
        ref={modal}
        onClose={(e) => e.currentTarget.querySelector("form")?.reset()}
        aria-labelledby="title"
      >
        <form onSubmit={auth}>
          <button
            type="button"
            className="close"
            aria-label="Close"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
          <h2 id="title">{signup ? "Create account" : "Sign in"}</h2>
          <p>Save your generator settings across devices.</p>
          <label>
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              minLength={15}
              maxLength={128}
              required
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder="At least 15 characters"
            />
          </label>
          <p role="alert">{error}</p>
          <button className="primary" disabled={busy}>
            <Check />
            {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
          <button
            className="save"
            type="button"
            onClick={() => {
              warn("");
              register(!signup);
            }}
          >
            {signup ? "Already registered? Sign in" : "Create an account"}
          </button>
        </form>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
