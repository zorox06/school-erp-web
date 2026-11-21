import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Eye, EyeOff, Compass, LockKeyhole, Mail } from "lucide-react";
import Campus from "./Campus";
import Desk from "./Desk";
import { db, rpc, readable } from "./backend";
import { sampleContext } from "./demo";
import "./style.css";
export const Brand = () => (
  <div className="brand">
    <img src="/mark.svg" alt="" />
    schoolday
  </div>
);
function Welcome({ preview, recovery, finish }) {
  const [show, setShow] = useState(false),
    [mode, setMode] = useState(recovery ? "update" : "login"),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const f = new FormData(e.currentTarget);
    try {
      let r;
      if (mode === "reset")
        r = await db.auth.resetPasswordForEmail(f.get("email"), {
          redirectTo: location.origin + "/?recovery=1",
        });
      else if (mode === "update")
        r = await db.auth.updateUser({ password: f.get("password") });
      else
        r = await db.auth.signInWithPassword({
          email: f.get("email").trim(),
          password: f.get("password"),
        });
      if (r.error) throw r.error;
      if (mode === "reset") setMsg("Check your school email for a reset link.");
      if (mode === "update") finish();
    } catch {
      setMsg(
        mode === "login"
          ? "Unable to sign in. Check your email and password, then try again."
          : "Unable to complete the request. Try a fresh recovery link.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="entry">
      <div className="entryHead">
        <Brand />
        <span>School workspace</span>
      </div>
      <div className="entryGrid">
        <section className="cover">
          <div className="coverText">
            <div className="dateLine">
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </div>
            <h1>
              The school day
              <br />
              starts here.
            </h1>
            <p>Your lessons, notices and conversations in one place.</p>
          </div>
          <Campus />
        </section>
        <section className="signin">
          <span className="stamp">
            <LockKeyhole />
          </span>
          <h2>
            {mode === "login"
              ? "Welcome back"
              : mode === "reset"
                ? "Reset your password"
                : "Choose a password"}
          </h2>
          <p>
            {mode === "login"
              ? "Sign in with the account your school gave you."
              : mode === "reset"
                ? "Enter your school email to receive a reset link."
                : "Enter your new password to continue."}
          </p>
          <form onSubmit={submit}>
            {mode !== "update" && (
              <label>
                School email
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="you@school.edu"
                  required
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Password
                <div className="pass">
                  <input
                    type={show ? "text" : "password"}
                    name="password"
                    autoComplete={
                      mode === "update" ? "new-password" : "current-password"
                    }
                    required
                    minLength={mode === "update" ? 8 : 1}
                  />
                  <button
                    aria-label={show ? "Hide password" : "Show password"}
                    type="button"
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </label>
            )}
            {msg && <p role="status">{msg}</p>}
            <button className="primary full" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : mode === "reset"
                    ? "Send reset link"
                    : "Save password"}
            </button>
          </form>
          {mode !== "update" && (
            <button
              className="link"
              onClick={() => {
                setMode(mode === "login" ? "reset" : "login");
                setMsg("");
              }}
            >
              {mode === "login" ? "Forgot password?" : "Back to sign in"}
            </button>
          )}
          {mode === "login" && (
            <div className="preview">
              <Compass />
              <div>
                <strong>Explore Schoolday</strong>
                <small>Take a look with a sample timetable.</small>
              </div>
              <button onClick={preview}>Preview</button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
function Live({ user }) {
  const [state, setState] = useState({}),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({});
    rpc("mobile_context", {}, ctrl.signal)
      .then((ctx) => {
        if (!ctrl.signal.aborted) setState({ ctx });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setState({ error: readable(e) });
      });
    return () => ctrl.abort();
  }, [user, retry]);
  if (
    state.ctx?.school_id &&
    ["admin", "principal", "teacher", "student", "parent"].includes(
      state.ctx.role,
    )
  )
    return <Desk ctx={state.ctx} exit={() => logout()} />;
  return (
    <main className="gate">
      <Brand />
      <h1>
        {state.error
          ? "Workspace unavailable"
          : state.ctx
            ? "Waiting for school access"
            : "Opening your workspace…"}
      </h1>
      <p>
        {state.error ||
          (state.ctx
            ? "Ask the school office to link your account to a school and role."
            : "")}
      </p>
      <button onClick={() => setRetry((x) => x + 1)}>Check again</button>
      <button onClick={logout}>Sign out</button>
    </main>
  );
}
async function logout() {
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) alert("Sign-out could not finish. Please try again.");
}
function App() {
  const [user, setUser] = useState(undefined),
    [demo, setDemo] = useState(false),
    [recovery, setRecovery] = useState(false);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (
        event === "PASSWORD_RECOVERY" ||
        (session && new URLSearchParams(location.search).has("recovery"))
      )
        setRecovery(true);
      if (!session) setRecovery(false);
      setUser(session?.user.id || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (user === undefined)
    return (
      <main className="gate">
        <Brand />
        <p>Opening Schoolday…</p>
      </main>
    );
  if (recovery && user)
    return (
      <Welcome
        key="recovery"
        recovery
        finish={() => {
          history.replaceState({}, "", location.pathname);
          setRecovery(false);
        }}
      />
    );
  if (user) return <Live key={user} user={user} />;
  if (demo)
    return <Desk demo ctx={sampleContext} exit={() => setDemo(false)} />;
  return <Welcome preview={() => setDemo(true)} />;
}
createRoot(document.querySelector("#root")).render(<App />);
