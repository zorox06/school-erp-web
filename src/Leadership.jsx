import React, { useState, useEffect, useRef } from "react";
import { ChevronRight, Users, History, Siren } from "lucide-react";
import { rpc, readable } from "./backend";

export function Leadership({
  ctx,
  summary,
  leaves,
  edit,
  openLeave,
  schedule = [],
  openPage,
  assignCover,
}) {
  const [rows, setRows] = useState([]),
    [more, setMore] = useState(true),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [audit, setAudit] = useState(false);
  async function history() {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const batch = await rpc("erp_audit_page", {
        p_school: ctx.school_id,
        p_before: rows.at(-1)?.id ?? null,
        p_limit: 40,
      });
      setMore(batch.length === 40);
      setRows((previous) => [...previous, ...batch]);
    } catch (e) {
      setErr(readable(e));
    } finally {
      setBusy(false);
    }
  }
  function needsCover(row) {
    const assigned = row.data?.substitute_id || row.data?.teacher_id;
    return (
      !assigned || summary?.absent_teachers?.some((t) => t.id === assigned)
    );
  }
  function toggleHistory() {
    setAudit(!audit);
    if (!audit && !rows.length && more) history();
  }
  return (
    <section className="school-office">
      <div className="pulse-summary">
        <div className="pulse-hero">
          <b>Register coverage</b>
          <strong>
            {summary?.coverage_percent == null
              ? "—"
              : summary.coverage_percent + "%"}
          </strong>
          {summary?.coverage_percent != null && (
            <progress max="100" value={summary.coverage_percent} />
          )}
          <p>
            {summary?.recorded_students ?? "—"} of{" "}
            {summary?.total_students ?? "—"} students recorded
          </p>
        </div>
        <div>
          <h2>Needs attention</h2>
          <button className="office-row" onClick={() => openPage("attendance")}>
            <Users />
            <b>
              {summary?.unmarked_classes
                ? "Classes without a register"
                : "Student register"}
            </b>
            <span>
              {summary?.unmarked_classes?.length ??
                (summary?.recorded_students ?? "—") +
                  " / " +
                  (summary?.total_students ?? "—")}
            </span>
            <ChevronRight />
          </button>
          <button className="office-row" onClick={() => assignCover({})}>
            <Users />
            <b>Absent teachers</b>
            <span>{summary?.absent_teachers?.length ?? "—"}</span>
            <ChevronRight />
          </button>
          <button className="office-row" onClick={() => openPage("leaves")}>
            <History />
            <b>Leave approvals</b>
            <span>{summary ? (summary.pending_leave ?? 0) : "—"}</span>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="pulse-periods">
        <h2>Period coverage</h2>
        {schedule.length ? (
          schedule.map((r) => (
            <button
              className="record"
              key={r.id}
              disabled={!r.data?.class_id}
              onClick={() => assignCover(r)}
            >
              <time>
                {new Date(r.date).toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
              <b>{r.title}</b>
              <span
                className={"cover-state" + (needsCover(r) ? " needed" : "")}
              >
                {needsCover(r)
                  ? "Cover needed"
                  : r.data?.substitute_id
                    ? "Cover assigned"
                    : "Teacher assigned"}
              </span>
            </button>
          ))
        ) : (
          <p>No lessons scheduled today.</p>
        )}
      </div>
      <h2>Daily register</h2>
      {summary?.attendance_percent != null && (
        <p>{summary.attendance_percent}% attendance among recorded students</p>
      )}
      <button className="office-row" onClick={() => edit("staff_attendance")}>
        <Users />
        <b>Teacher attendance</b>
        <span>
          {summary?.staff_recorded ?? "—"} / {summary?.staff_total ?? "—"}
        </span>
        <ChevronRight />
      </button>
      {summary?.absent_teachers?.map((t) => (
        <p key={t.id ?? t.name}>
          {t.name || "Staff member"} · {t.status}
        </p>
      ))}
      <button
        className="office-row"
        aria-expanded={audit}
        aria-controls="office-history"
        onClick={toggleHistory}
      >
        <History />
        <b>Audit history</b>
        <ChevronRight />
      </button>
      {audit && (
        <section id="office-history" aria-label="Audit history">
          {rows.map((r) => (
            <div className="record" key={r.id}>
              <span>
                <b>{r.action}</b>
                <small>
                  {r.actor_name || "School account"} ·{" "}
                  {new Date(r.created_at || r.at).toLocaleString()}
                </small>
              </span>
            </div>
          ))}
          {!busy && !err && !rows.length && <p>No audit events yet.</p>}
          {err && <p role="alert">{err}</p>}
          {more && (
            <button disabled={busy} onClick={history}>
              {busy ? "Loading…" : err ? "Retry" : "Load more"}
            </button>
          )}
        </section>
      )}
      <button className="office-row" onClick={() => edit("emergency")}>
        <Siren />
        <b>Emergency broadcast</b>
        <ChevronRight />
      </button>
      <h2>Leave requests</h2>
      {summary?.pending_leave != null && <p>{summary.pending_leave} pending</p>}
      {leaves.length ? (
        leaves.map((row) => (
          <button
            className="record"
            key={row.id}
            onClick={() => openLeave(row)}
          >
            <span>
              <b>{row.student_name || "Leave request"}</b>
              <small>
                {row.starts_on} – {row.ends_on} · {row.status}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))
      ) : (
        <p>No leave requests</p>
      )}
    </section>
  );
}

export function CoverPicker({ ctx, work, initial, done }) {
  const slots = (work.timetable || [])
    .filter(
      (r) =>
        r.date &&
        r.data?.class_id &&
        new Date(r.date).toDateString() === new Date().toDateString(),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const [slotId, setSlot] = useState(initial || slots[0]?.id || "");
  const slot = slots.find((r) => r.id === slotId);
  const [staff, setStaff] = useState(null),
    [teacher, setTeacher] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const operation = useRef(null);
  useEffect(() => {
    const abort = new AbortController();
    rpc("erp_staff", { p_school: ctx.school_id }, abort.signal)
      .then((rows) => {
        if (!abort.signal.aborted) setStaff(rows);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(readable(e));
      });
    return () => abort.abort();
  }, [ctx.school_id]);
  const unavailable = new Set(
    (work.summary?.absent_teachers || []).map((t) => t.id),
  );
  const loads = new Map();
  const end = (r) =>
    r.data?.ends_at
      ? Date.parse(r.data.ends_at)
      : Date.parse(r.date) + 60000 * (Number(r.data?.duration_minutes) || 1);
  for (const lesson of slots) {
    const id = lesson.data.substitute_id || lesson.data.teacher_id;
    if (!id || !slot || lesson.id === slot.id) continue;
    loads.set(id, (loads.get(id) || 0) + 1);
    if (
      Date.parse(lesson.date) < end(slot) &&
      Date.parse(slot.date) < end(lesson)
    )
      unavailable.add(id);
  }
  const candidates = (staff || [])
    .filter((t) => !unavailable.has(t.id))
    .sort(
      (a, b) =>
        (loads.get(a.id) || 0) - (loads.get(b.id) || 0) ||
        (a.name || "").localeCompare(b.name || ""),
    );
  async function save(e) {
    e.preventDefault();
    if (busy || !slot || !candidates.some((t) => t.id === teacher)) return;
    if (
      !Array.isArray(work.summary?.unmarked_classes) &&
      Object.keys(slot.data).some(
        (key) => !["class_id", "substitute_id"].includes(key),
      )
    ) {
      setError(
        "Your school needs the period coverage update before changing this lesson.",
      );
      return;
    }
    const fingerprint = JSON.stringify([slot.id, teacher]);
    if (operation.current?.fingerprint !== fingerprint)
      operation.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await rpc("erp_action", {
        p_school: ctx.school_id,
        p_kind: "timetable_change",
        p_operation: operation.current.id,
        p_payload: {
          item_id: slot.id,
          class_id: slot.data.class_id,
          title: slot.title,
          description: slot.description || "",
          date: slot.date,
          substitute_id: teacher,
        },
      });
      done();
    } catch (e) {
      setError(readable(e));
      setBusy(false);
    }
  }
  if (!slots.length) return <p>No lessons available for cover today.</p>;
  return (
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <label>
          Period
          <select
            value={slotId}
            onChange={(e) => {
              setSlot(e.target.value);
              setTeacher("");
            }}
          >
            {slots.map((s) => (
              <option key={s.id} value={s.id}>
                {new Date(s.date).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · {s.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Available teacher
          <select
            required
            value={teacher}
            onChange={(e) => setTeacher(e.target.value)}
          >
            <option value="">
              {!staff
                ? "Loading staff…"
                : candidates.length
                  ? "Choose a teacher"
                  : "No available teachers"}
            </option>
            {candidates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || "Teacher"}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!teacher || busy}>
          {busy ? "Saving…" : "Assign cover"}
        </button>
      </fieldset>
    </form>
  );
}
