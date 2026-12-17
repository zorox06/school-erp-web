import React, { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Eye, EyeOff } from "lucide-react";
import { SchoolPortal } from "./SchoolPortal";
import Campus from "./Campus";
import { db } from "./backend";
import "./style.css";
import "./daybook.css";
import { Brand } from "./Brand";
const PlatformConsole = lazy(() => import("./PlatformConsole"));
function Welcome({ recovery, finish, selectCode, admin = false }) {
  const [show, setShow] = useState(false),
    [mode, setMode] = useState(recovery ? "update" : "login"),
    [msg, setMsg] = useState(""),
    [confirmationEmail, setConfirmationEmail] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setConfirmationEmail("");
    const f = new FormData(e.currentTarget);
    try {
      let r;
      if (mode === "reset")
        r = await db.auth.resetPasswordForEmail(f.get("email"), {
          redirectTo: location.origin + "/?recovery=1",
        });
      else if (mode === "update")
        r = await db.auth.updateUser({ password: f.get("password") });
      else if (mode === "register") {
        r = await db.auth.signUp({
          email: f.get("email").trim(),
          password: f.get("password"),
          options: { emailRedirectTo: location.origin },
        });
        if (!r.error)
          setMsg(
            "Check your email to confirm your account, then sign in and activate your school invitation.",
          );
      } else {
        selectCode?.(
          String(f.get("school_code") || "")
            .trim()
            .toUpperCase(),
        );
        r = await db.auth.signInWithPassword({
          email: f.get("email").trim(),
          password: f.get("password"),
        });
      }
      if (r.error) throw r.error;
      if (mode === "reset") setMsg("Check your school email for a reset link.");
      if (mode === "update") finish();
    } catch (error) {
      if (mode === "login" && error?.code === "email_not_confirmed") {
        setConfirmationEmail(f.get("email").trim());
        setMsg(
          "Confirm your email using the link in your inbox, then sign in again.",
        );
        return;
      }
      setMsg(
        mode === "login"
          ? "Unable to sign in. Check your email and password, then try again."
          : "Unable to complete the request. Try a fresh recovery link.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function resendConfirmation() {
    setBusy(true);
    setMsg("");
    try {
      const { error } = await db.auth.resend({
        type: "signup",
        email: confirmationEmail,
        options: { emailRedirectTo: location.origin },
      });
      if (error) throw error;
      setConfirmationEmail("");
      setMsg("Confirmation email sent. Check your inbox and spam folder.");
    } catch (error) {
      setMsg(
        error?.status === 429
          ? "Please wait before requesting another confirmation email."
          : "Could not resend the confirmation email. Try the original link or try again later.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className={admin || mode !== "login" ? "entry entry-focused" : "entry"}
    >
      <div className="entryHead">
        <Brand />
        {!recovery && (
          <a className="portal-link" href={admin ? "/" : "/?admin=1"}>
            {admin ? "School sign-in" : "Platform admin"}
          </a>
        )}
      </div>
      <div className="entryGrid">
        {!admin && mode === "login" && (
          <section className="cover">
            <div className="coverText">
              <h2>The school day starts here.</h2>
              <p>Your lessons, notices and conversations in one place.</p>
            </div>
            <Campus />
          </section>
        )}
        <section className="signin" aria-labelledby="signin-title">
          <div className="signinIntro">
            <h1 id="signin-title">
              {mode === "login"
                ? admin
                  ? "Platform admin sign-in"
                  : "Welcome back"
                : mode === "reset"
                  ? "Reset your password"
                  : mode === "register"
                    ? "Create your account"
                    : "Choose a password"}
            </h1>
            <p>
              {mode === "login"
                ? admin
                  ? "Use your platform owner email and password to manage schools and member access."
                  : "Sign in with the account your school gave you."
                : mode === "reset"
                  ? "Enter your school email to receive a reset link."
                  : mode === "register"
                    ? "Use the email on your school invitation."
                    : "Enter your new password to continue."}
            </p>
          </div>
          <div className="signinBody">
            <form onSubmit={submit}>
              {mode === "login" && !admin && (
                <label>
                  School ID (optional)
                  <input
                    name="school_code"
                    placeholder="SCH-100001"
                    autoCapitalize="characters"
                  />
                </label>
              )}
              {mode !== "update" && (
                <label>
                  {admin ? "Owner email" : "School email"}
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    placeholder="you@school.edu"
                    onChange={() => {
                      if (confirmationEmail) {
                        setConfirmationEmail("");
                        setMsg("");
                      }
                    }}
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
                        ["register", "update"].includes(mode)
                          ? "new-password"
                          : "current-password"
                      }
                      required
                      minLength={["register", "update"].includes(mode) ? 8 : 1}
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
                      : mode === "register"
                        ? "Create account"
                        : "Save password"}
              </button>
            </form>
            <div className="signinLinks">
              {mode === "login" && confirmationEmail && (
                <button
                  className="link"
                  onClick={resendConfirmation}
                  disabled={busy}
                >
                  Resend confirmation email
                </button>
              )}
              {mode !== "update" && (
                <button
                  className="link"
                  onClick={() => {
                    setMode(mode === "login" ? "reset" : "login");
                    setConfirmationEmail("");
                    setMsg("");
                  }}
                >
                  {mode === "login" ? "Forgot password?" : "Back to sign in"}
                </button>
              )}
              {mode === "login" && !admin && (
                <button
                  className="link"
                  onClick={() => {
                    setMsg("");
                    setMode("register");
                  }}
                >
                  First time? Create an account
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
async function logout() {
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) alert("Sign-out could not finish. Please try again.");
}
function App() {
  const admin = new URLSearchParams(location.search).get("admin") === "1";
  const [code, setCode] = useState("");
  const [user, setUser] = useState(undefined),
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
  if (user)
    return admin ? (
      <Suspense
        fallback={
          <main className="gate">
            <Brand />
            <p role="status">Opening Platform Admin…</p>
          </main>
        }
      >
        <PlatformConsole key={user} exit={logout} />
      </Suspense>
    ) : (
      <SchoolPortal key={user} loginCode={code} exit={logout} />
    );
  return <Welcome admin={admin} selectCode={setCode} />;
}
createRoot(document.querySelector("#root")).render(<App />);
