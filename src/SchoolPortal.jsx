import React, { useEffect, useState } from "react";
import { School, KeyRound, Search } from "lucide-react";
import { rpc } from "./backend";
import { Brand } from "./Brand";
import Desk from "./Desk";

import { Form, Input, reason } from "./SchoolForm";
function Join({ after, code = "" }) {
  return (
    <Form
      title="Activate your school invitation"
      button="Activate access"
      action={(f) =>
        rpc("erp_accept_enrollment", {
          p_code: f.code,
          p_token: f.token,
          p_name: f.name,
        })
      }
      after={after}
    >
      <Input label="School ID" name="code" defaultValue={code} />
      <Input label="Activation key" name="token" autoComplete="off" />
      <Input label="Your name" name="name" maxLength={160} />
    </Form>
  );
}
export function SchoolPortal({ exit, loginCode = "", admin = false }) {
  const [directory, setDirectory] = useState(null),
    [selection, setSelection] = useState(null),
    [ctx, setContext] = useState(null),
    [error, setError] = useState(""),
    [rev, setRevision] = useState(0),
    [picker, setPicker] = useState(false),
    [filter, setFilter] = useState(loginCode),
    [joining, setJoining] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    setError("");
    rpc("erp_web_entry", {}, abort.signal)
      .then((data) => {
        if (abort.signal.aborted) return;
        setDirectory(data);
        if (!picker && !admin) {
          const match = loginCode
            ? data.schools.find((s) => s.code === loginCode)
            : !data.owner && data.schools.length === 1
              ? data.schools[0]
              : null;
          if (match) setSelection(match.id);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setDirectory(null);
          setSelection(null);
          setContext(null);
          setError(reason(e));
        }
      });
    return () => abort.abort();
  }, [rev, picker, loginCode, admin]);
  useEffect(() => {
    if (!selection) {
      setContext(null);
      return;
    }
    const abort = new AbortController();
    setError("");
    rpc("erp_school_context", { p_school: selection }, abort.signal)
      .then((r) => {
        if (!abort.signal.aborted) setContext(r);
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setContext(null);
          setError(reason(e));
        }
      });
    return () => abort.abort();
  }, [selection, rev]);
  function back() {
    setSelection(null);
    setContext(null);
    setPicker(true);
    setFilter("");
    setRevision((x) => x + 1);
  }
  if (admin && directory && !directory.owner)
    return (
      <main className="school-portal">
        <header className="entryHead">
          <Brand />
          <button onClick={exit}>Sign out</button>
        </header>
        <section className="portal-intro">
          <h1>Platform owner access required</h1>
          <p>
            This account has no platform owner access. Sign out to use your
            owner account, or open your school workspace.
          </p>
          <a className="portal-link" href="/">
            Open school workspace
          </a>
        </section>
      </main>
    );
  if (ctx && ctx.school_id === selection)
    return (
      <Desk
        key={ctx.school_id + "/" + ctx.role}
        ctx={ctx}
        exit={exit}
        switchSchool={back}
        reloadContext={() => setRevision((x) => x + 1)}
      />
    );
  const visible = (directory?.schools || []).filter((s) =>
    ((s.name || "") + " " + s.code)
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <main className="school-portal">
      <header className="entryHead">
        <Brand />
        <button onClick={exit}>Sign out</button>
      </header>
      <section className="portal-intro">
        <School />
        <h1>
          {directory?.owner
            ? "School administration"
            : !directory
              ? "Opening your workspace…"
              : directory.schools.length
                ? "Your schools"
                : "Waiting for school access"}
        </h1>
        <p>
          {directory?.owner
            ? "Open a school to manage its students, classes and account access."
            : "Select your school or activate an invitation from your administrator."}
        </p>
      </section>
      {error && (
        <p role="alert">
          {error} <button onClick={back}>Check again</button>
        </p>
      )}
      {directory && (
        <>
          <label className="search">
            <Search size={17} />
            <input
              aria-label="Find school by name or ID"
              placeholder="Find school by name or ID"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          {visible.map((s) => (
            <button
              className="record"
              key={s.id}
              onClick={() => {
                setError("");
                setSelection(s.id);
              }}
            >
              <span>
                <b>{s.name || "School"}</b>
                <small>{s.code}</small>
              </span>
              Open school
            </button>
          ))}
          {filter && !visible.length && (
            <p>No accessible school matches this ID.</p>
          )}
          {directory.owner && (
            <Form
              title="Register a school"
              button="Create school"
              action={(f) => rpc("erp_create_school", { p_name: f.name })}
              after={(s) => {
                setFilter("");
                setPicker(true);
                setRevision((x) => x + 1);
                setSelection(s.id);
              }}
            >
              <Input name="name" label="School name" maxLength={160} />
            </Form>
          )}
          <button onClick={() => setJoining(!joining)}>
            <KeyRound size={16} /> Use an invitation
          </button>
          {joining && (
            <Join
              code={loginCode}
              after={(id) => {
                setPicker(true);
                setSelection(id);
                setRevision((x) => x + 1);
                setJoining(false);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
