import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  History,
  Search,
  Users,
  X,
} from "lucide-react";
import { db, rpc, readable } from "./backend";

const statuses = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  leave: "On leave",
};
const reasons = { sick: "Sick", excused: "Excused", unexcused: "Unexcused" };
const isoDay = (date) => date.toLocaleDateString("sv-SE");
function move(day, offset) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + offset);
  return isoDay(d);
}
function Person({ student }) {
  const { name, roll } = student;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
  return (
    <div className="person">
      <span aria-hidden="true" className="monogram">
        {initials}
      </span>
      <span>
        <b>{name}</b>
        {roll && <small>Roll {roll}</small>}
      </span>
    </div>
  );
}
function Find({ value, onChange }) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label="Find student"
        placeholder="Search name or roll number"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Attendance({
  ctx,
  child,
  staff,
  revision,
  dirty,
  updateDirty,
  onSaved,
}) {
  const [history, showHistory] = useState(!staff);
  const [classId, choose] = useState(ctx.classes?.[0]?.id || "");
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [saving, setSaving] = useState(false);
  const today = isoDay(new Date());
  const active =
    ctx.classes?.find((c) => c.id === classId)?.id ||
    ctx.classes?.[0]?.id ||
    "";
  const locked = dirty || saving;
  return (
    <>
      {staff && (
        <div className="attendance-options">
          <div className="view-tabs">
            <button
              disabled={locked}
              aria-pressed={!history}
              onClick={() => showHistory(false)}
            >
              <ClipboardCheck size={17} />
              Class register
            </button>
            <button
              disabled={locked}
              aria-pressed={history}
              onClick={() => showHistory(true)}
            >
              <History size={17} />
              History
            </button>
          </div>
          {!history && (
            <div className="register-controls">
              <label className="control">
                <Users size={17} />
                <select
                  aria-label="Class"
                  value={active}
                  disabled={locked || !active}
                  onChange={(e) => choose(e.target.value)}
                >
                  {ctx.classes?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="date-step">
                <button
                  aria-label="Previous day"
                  disabled={locked || day <= move(today, -365)}
                  onClick={() => setDay(move(day, -1))}
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  aria-label="Register date"
                  type="date"
                  disabled={locked}
                  min={move(today, -365)}
                  max={today}
                  value={day}
                  onChange={(e) => {
                    if (e.target.value && e.target.validity.valid)
                      setDay(e.target.value);
                  }}
                />
                <button
                  aria-label="Next day"
                  disabled={locked || day >= today}
                  onClick={() => setDay(move(day, 1))}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {history ? (
        <HistoryList key={revision} ctx={ctx} child={child} staff={staff} />
      ) : !active ? (
        <p>No classes are assigned to this account.</p>
      ) : (
        <Roll
          key={active + day}
          school={ctx.school_id}
          {...{ day, revision, dirty, updateDirty, saving, setSaving, onSaved }}
          group={active}
        />
      )}
    </>
  );
}

// The register is one mark per pupil per day, even if a pupil belongs to several classes.
async function readClass(school, group, day, signal) {
  const students = [],
    records = {};
  let after = null;
  do {
    const batch = await rpc(
      "erp_roster",
      { p_school: school, p_class: group, p_after: after },
      signal,
    );
    students.push(...batch);
    after = batch.length === 100 ? batch.at(-1).id : null;
    if (batch.length) {
      const { data, error } = await db
        .from("erp_attendance")
        .select("student_id,status,reason,operation_id")
        .eq("school_id", school)
        .eq("day", day)
        .in(
          "student_id",
          batch.map((s) => s.id),
        )
        .abortSignal(signal);
      if (error) throw error;
      data.forEach((r) => (records[r.student_id] = r));
    }
  } while (after && !signal.aborted);
  students.sort(
    (a, b) =>
      (a.roll || "").localeCompare(b.roll || "", undefined, {
        numeric: true,
      }) || a.name.localeCompare(b.name),
  );
  return { students, records };
}
function Roll({
  school,
  group,
  day,
  revision,
  dirty,
  updateDirty,
  saving,
  setSaving,
  onSaved,
}) {
  const [base, setBase] = useState(null),
    [draft, edit] = useState({}),
    [query, find] = useState(""),
    [error, fail] = useState(""),
    [retry, reload] = useState(0),
    [notice, message] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (dirty) return;
    const ctrl = new AbortController();
    setLoading(true);
    readClass(school, group, day, ctrl.signal)
      .then((result) => {
        if (!ctrl.signal.aborted) {
          setBase(result);
          fail("");
        }
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          setBase(null);
          fail(readable(e));
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [school, group, day, revision, retry, dirty]);
  const { students = [], records = {} } = base || {};
  const get = (id) => draft[id] || records[id] || {};
  const pending = Object.values(draft);
  function change(ids, status, reason = null) {
    const next = { ...draft };
    for (const id of ids) {
      if (
        (records[id]?.status || "") === status &&
        (records[id]?.reason ?? null) === reason
      )
        delete next[id];
      else
        next[id] = {
          student_id: id,
          class_id: group,
          day,
          status,
          reason,
          client_time: new Date().toISOString(),
          operation_id: crypto.randomUUID(),
        };
    }
    edit(next);
    updateDirty(Object.keys(next).length > 0);
    fail("");
    message("");
  }
  function discard() {
    edit({});
    updateDirty(false);
    fail("");
    message("");
  }
  async function save() {
    if (!pending.length || saving) return;
    setSaving(true);
    fail("");
    try {
      const changes = [...pending];
      let conflicts = 0;
      for (let i = 0; i < changes.length; i += 500) {
        const batch = changes.slice(i, i + 500);
        const saved = await rpc("erp_sync_attendance", {
          p_school: school,
          p_changes: batch,
        });
        if (saved?.length !== batch.length) throw Error("Incomplete response");
        const confirmed = new Set(saved.map((r) => r.operation_id));
        conflicts += batch.filter(
          (op) => !confirmed.has(op.operation_id),
        ).length;
        edit((prev) => {
          const next = { ...prev };
          for (const r of batch) delete next[r.student_id];
          return next;
        });
      }
      updateDirty(false);
      message(
        conflicts
          ? "Another device saved newer marks. Review the refreshed register."
          : "Attendance saved.",
      );
      onSaved();
    } catch (e) {
      fail(
        e.code === "42501"
          ? readable(e)
          : "Some changes could not be confirmed. Retry saving or discard to reload the register.",
      );
    } finally {
      setSaving(false);
    }
  }
  const filtered = students.filter((s) =>
    (s.name + " " + (s.roll || ""))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const unmarked = students.filter((s) => !get(s.id).status);
  const counts = { present: 0, absent: 0, late: 0, leave: 0 };
  for (const s of students) if (get(s.id).status) counts[get(s.id).status]++;
  if (!base)
    return error ? (
      <p role="alert">
        {error} <button onClick={() => reload(retry + 1)}>Retry</button>
      </p>
    ) : (
      <p role="status">Loading register…</p>
    );
  if (!students.length)
    return <p className="empty">There are no students in this class.</p>;
  return (
    <section className="panel roll" aria-label="Attendance register">
      <div className="roll-head">
        <div>
          <h2>
            {students.length} {students.length === 1 ? "student" : "students"}
          </h2>
          <div className="counts">
            {Object.entries({ ...counts, unset: unmarked.length })
              .filter(([, n]) => n > 0)
              .map(([key, n]) => (
                <span key={key} className={key}>
                  {n} {statuses[key] || "Unmarked"}
                </span>
              ))}
          </div>
        </div>
        {unmarked.length > 0 && (
          <button
            disabled={loading || saving || !!query}
            onClick={() =>
              change(
                unmarked.map((s) => s.id),
                "present",
              )
            }
          >
            <CheckCheck size={17} />
            Mark remaining present
          </button>
        )}
      </div>
      <div className="roll-bar">
        <Find value={query} onChange={find} />
        <span>
          {filtered.length} of {students.length} shown
        </span>
      </div>
      <div className="roll-grid labels" aria-hidden="true">
        <span>Student</span>
        <span>Status</span>
        <span>Reason</span>
        <span>Present</span>
      </div>
      {filtered.map((s) => {
        const r = get(s.id),
          present = r.status === "present";
        return (
          <div
            key={s.id}
            className={"roll-grid pupil" + (draft[s.id] ? " changed" : "")}
            role="group"
            aria-label={s.name}
          >
            <Person student={s} />
            <select
              aria-label={"Status for " + s.name}
              className={"status-select " + (r.status || "unset")}
              disabled={loading || saving}
              value={r.status || ""}
              onChange={(e) => change([s.id], e.target.value)}
            >
              <option value="" disabled>
                Unmarked
              </option>
              {Object.entries(statuses).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {r.status && !present ? (
              <select
                className="reason"
                disabled={loading || saving}
                value={r.reason || ""}
                aria-label={"Reason for " + s.name}
                onChange={(e) =>
                  change([s.id], r.status, e.target.value || null)
                }
              >
                <option value="">No reason</option>
                {Object.entries(reasons).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            ) : (
              <span className="no-reason">—</span>
            )}
            <button
              role="switch"
              type="button"
              aria-label={"Present for " + s.name}
              aria-checked={present}
              disabled={loading || saving}
              className={"toggle " + (r.status || "unset")}
              title={present ? "Mark absent" : "Mark present"}
              onClick={() => change([s.id], present ? "absent" : "present")}
            >
              <span>
                {present ? (
                  <Check size={13} />
                ) : r.status === "absent" ? (
                  <X size={13} />
                ) : null}
              </span>
            </button>
          </div>
        );
      })}
      {!filtered.length && (
        <p className="empty">No students match this search.</p>
      )}
      <div className={dirty ? "roll-footer pending" : "roll-footer"}>
        {error ? (
          <span role="alert">{error}</span>
        ) : (
          <span aria-live="polite">
            {pending.length
              ? pending.length +
                " unsaved " +
                (pending.length === 1 ? "change" : "changes")
              : notice ||
                (loading
                  ? "Updating…"
                  : students.length -
                    unmarked.length +
                    " of " +
                    students.length +
                    " marked")}
          </span>
        )}
        {dirty && (
          <button disabled={saving} onClick={discard}>
            Discard
          </button>
        )}
        <button
          className="primary"
          onClick={save}
          disabled={!pending.length || saving || loading}
        >
          <Check size={16} />
          {saving ? "Saving…" : "Save attendance"}
        </button>
      </div>
    </section>
  );
}

function HistoryList({ ctx, child, staff }) {
  const [rows, setRows] = useState([]),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false),
    [busy, loading] = useState(true),
    [error, fail] = useState(""),
    [query, find] = useState("");
  useEffect(() => {
    if (!staff && !child) {
      loading(false);
      return;
    }
    const ctrl = new AbortController();
    loading(true);
    fail("");
    let req = db
      .from("erp_attendance")
      .select("student_id,day,status,reason,student:erp_students(name,roll)")
      .eq("school_id", ctx.school_id);
    if (!staff) req = req.eq("student_id", child);
    req
      .order("day", { ascending: false })
      .order("student_id")
      .range(page * 100, page * 100 + 100)
      .abortSignal(ctrl.signal)
      .then(({ data, error }) => {
        if (ctrl.signal.aborted) return;
        if (error) fail(readable(error));
        else {
          setRows((old) =>
            page ? [...old, ...data.slice(0, 100)] : data.slice(0, 100),
          );
          setMore(data.length > 100);
        }
        loading(false);
      });
    return () => ctrl.abort();
  }, [ctx.school_id, child, staff, page]);
  const list = rows.filter((r) =>
    [r.day, r.student?.name, r.student?.roll, statuses[r.status]]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <section className="panel history">
      <div className="roll-bar">
        <h2>Attendance history</h2>
        {staff && <Find value={query} onChange={find} />}
      </div>
      {list.map((r) => (
        <div className="past-mark" key={r.student_id + r.day}>
          {staff && (
            <Person student={r.student || { name: "Former student" }} />
          )}
          <time dateTime={r.day}>
            {new Date(r.day + "T12:00:00").toLocaleDateString(undefined, {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </time>
          <b className={r.status}>
            {statuses[r.status]}
            {r.reason ? " · " + reasons[r.reason] : ""}
          </b>
        </div>
      ))}
      {busy && <p role="status">Loading attendance…</p>}
      {error && <p role="alert">{error}</p>}
      {!busy && !error && !list.length && (
        <p className="empty">No attendance records to show.</p>
      )}
      {more && !busy && !error && (
        <button onClick={() => setPage(page + 1)}>Load more attendance</button>
      )}
    </section>
  );
}
