import React, { useEffect, useState } from "react";
import { rpc } from "./backend";
import { Modal } from "./Actions";
import { outstandingFees } from "./fees";
import { Form, Input, reason } from "./SchoolForm";
export function SchoolDirectory({ ctx, onRefresh, refresh }) {
  const [classId, setClassId] = useState(""),
    [search, setSearch] = useState(""),
    [students, setStudents] = useState([]),
    [detail, setDetail] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [after, setCursor] = useState(null),
    [more, setHasMore] = useState(false),
    [rev, setRevision] = useState(0);
  useEffect(() => {
    setCursor(null);
    setRevision((x) => x + 1);
  }, [refresh]);
  const selectedClass = ctx.classes.find((c) => c.id === classId);
  const leader = ["admin", "principal"].includes(ctx.role);
  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);
    setError("");
    const timer = setTimeout(
      () =>
        rpc(
          "erp_student_directory",
          {
            p_school: ctx.school_id,
            p_class: classId || null,
            p_search: search,
            p_after: after,
          },
          ctrl.signal,
        )
          .then((rows) => {
            if (!ctrl.signal.aborted) {
              setStudents((prev) => (after ? [...prev, ...rows] : rows));
              setHasMore(rows.length === 100);
            }
          })
          .catch((e) => {
            if (!ctrl.signal.aborted) {
              setError(reason(e));
              setStudents([]);
              setDetail(null);
            }
          })
          .finally(() => {
            if (!ctrl.signal.aborted) setBusy(false);
          }),
      100,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [ctx.school_id, classId, search, after, rev]);
  return (
    <>
      <div className="tools">
        <label>
          Class
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setCursor(null);
              setStudents([]);
            }}
          >
            <option value="">All accessible classes</option>
            {ctx.classes.map((c) => (
              <option value={c.id} key={c.id}>
                {c.title}
                {c.homeroom ? " · Class teacher" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Find student
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCursor(null);
              setStudents([]);
            }}
            placeholder="Name or roll number"
          />
        </label>
      </div>
      {selectedClass && (
        <section>
          <h2>{selectedClass.title}</h2>
          {selectedClass.description && <p>{selectedClass.description}</p>}
          {(leader || selectedClass.homeroom) && (
            <p>
              {selectedClass.teachers?.length
                ? selectedClass.teachers
                    .map(
                      (t) =>
                        (t.name || "Teacher") +
                        (t.homeroom ? " (class teacher)" : ""),
                    )
                    .join(", ")
                : "No teachers assigned."}
            </p>
          )}
        </section>
      )}
      {leader && (
        <details>
          <summary>Manage class register</summary>
          <Form
            title="Create class"
            button="Add class"
            action={(f) =>
              rpc("erp_add_roster_record", {
                p_school: ctx.school_id,
                p_name: f.name,
              })
            }
            after={onRefresh}
          >
            <Input label="Class name" name="name" maxLength={160} />
          </Form>
          <Form
            title="Enrol student"
            button="Add student"
            disabled={!ctx.classes.length}
            action={(f) =>
              rpc("erp_add_roster_record", {
                p_school: ctx.school_id,
                p_name: f.name,
                p_class: f.class_id,
                p_roll: f.roll,
              })
            }
            after={() => {
              setCursor(null);
              setRevision((x) => x + 1);
              onRefresh?.();
            }}
          >
            <Input label="Student name" name="name" maxLength={160} />
            <label>
              Student class
              <select name="class_id" required>
                {ctx.classes.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Roll number (optional)"
              name="roll"
              required={false}
            />
          </Form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {students.map((s) => (
        <button className="record" key={s.id} onClick={() => setDetail(s.id)}>
          <span>
            <b>{s.name}</b>
            <small>{s.roll || "Student record"}</small>
          </span>
          View details
        </button>
      ))}
      {busy && <p role="status">Loading register…</p>}
      {!busy && !students.length && !error && (
        <p>No students match this register.</p>
      )}
      {more && (
        <button
          disabled={busy || !students.length}
          onClick={() => setCursor(students.at(-1).id)}
        >
          More students
        </button>
      )}
      {detail && (
        <StudentDetail ctx={ctx} id={detail} close={() => setDetail(null)} />
      )}
    </>
  );
}
function StudentDetail({ ctx, id, close }) {
  const [data, setData] = useState(null),
    [err, setError] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    rpc(
      "erp_student_details",
      { p_school: ctx.school_id, p_student: id },
      ctrl.signal,
    )
      .then((x) => {
        if (!ctrl.signal.aborted) setData(x);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(reason(e));
      });
    return () => ctrl.abort();
  }, [id, ctx.school_id]);
  return (
    <Modal title={data?.name || "Student details"} close={close}>
      {err && <p role="alert">{err}</p>}
      {data ? (
        <section className="detail">
          <p>
            {data.classes.join(", ")} · Roll {data.roll || "unassigned"}
          </p>
          {data.full_access && (
            <>
              <h3>Family contacts</h3>
              {data.guardians.length ? (
                data.guardians.map((g) => (
                  <p key={g.email}>
                    {g.name} {g.email}
                  </p>
                ))
              ) : (
                <p>No guardian linked.</p>
              )}
              <h3>Academic record</h3>
              {data.grades.map((g, i) => (
                <p key={i}>
                  {g.subject} · {g.title}: {g.score}/{g.maximum}
                </p>
              ))}
              <h3>Attendance</h3>
              <p>{data.attendance} recorded entries · latest 30 shown</p>
              {data.attendance_history.map((a) => (
                <p key={a.day}>
                  {a.day} · {a.status}
                  {a.reason ? " · " + a.reason : ""}
                </p>
              ))}
              <h3>Recent leave requests</h3>
              {data.leaves.length ? (
                data.leaves.map((l) => (
                  <p key={l.id}>
                    {l.starts_on} to {l.ends_on} · {l.status}
                  </p>
                ))
              ) : (
                <p>No leave requests.</p>
              )}
              <h3>Fee statements</h3>
              <p>{outstandingFees(data.fees)}</p>
              {data.fees.map((f) => (
                <p key={f.id}>
                  {f.title} · {f.status}
                </p>
              ))}
            </>
          )}
        </section>
      ) : (
        !err && <p>Loading student…</p>
      )}
    </Modal>
  );
}
