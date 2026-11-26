import React, { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { rpc, readable } from "./backend";

export function FamilyBrief({ day, work, ctx, child, open, go }) {
  const [attendance, setAttendance] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    if (!child) return;
    const abort = new AbortController();
    (async () => {
      let cursor = null;
      const records = [];
      do {
        const page = await rpc(
          "erp_attendance_delta",
          { p_school: ctx.school_id, p_cursor: cursor },
          abort.signal,
        );
        records.push(
          ...(page.records || []).filter((r) => r.student_id === child),
        );
        cursor = page.has_more && page.cursor !== cursor ? page.cursor : null;
      } while (cursor && !abort.signal.aborted);
      if (!abort.signal.aborted) {
        setAttendance(records);
        setError("");
      }
    })().catch((e) => {
      if (!abort.signal.aborted) setError(readable(e));
    });
    return () => abort.abort();
  }, [work, ctx.school_id, child]);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()),
    tomorrow = new Date(start);
  tomorrow.setDate(start.getDate() + 1);
  const records = [];
  function add(section, row, time, label, action) {
    records.push({
      key: section + row.id + label,
      time,
      label,
      title: row.title || label,
      action,
    });
  }
  for (const row of attendance.filter(
    (r) => r.day === start.toLocaleDateString("sv-SE"),
  ))
    add("attendance", row, start, "Attendance · " + row.status, () =>
      go("attendance"),
    );
  for (const row of work.timetable || []) {
    const when = new Date(row.date);
    if (when.toDateString() === start.toDateString())
      add(
        "lesson",
        row,
        when,
        when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        () => open("timetable", row),
      );
  }
  for (const row of work.homework || []) {
    const due = new Date(row.due_at);
    if (
      !row.submission &&
      [start.toDateString(), tomorrow.toDateString()].includes(
        due.toDateString(),
      )
    )
      add(
        "hw",
        row,
        due,
        due.toDateString() === tomorrow.toDateString()
          ? "Due tomorrow"
          : "Due today",
        () => open("homework", row),
      );
  }
  for (const row of work.notices || []) {
    if (row.important && !row.acknowledged)
      add(
        "notice",
        row,
        new Date(row.published_at),
        "Acknowledgement required",
        () => open("notices", row),
      );
  }
  for (const row of work.assessments || []) {
    const exam = new Date(row.exam_at);
    if (exam >= start)
      add(
        "exam",
        row,
        exam,
        "Exam · " +
          exam.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          }),
        () => open("assessments", row),
      );
  }
  records.sort((a, b) => a.time - b.time);
  return (
    <section className="daybook-agenda" key={day.toDateString()}>
      <h2>Morning brief</h2>
      {records.slice(0, 16).map((r) => (
        <button className="record" key={r.key} onClick={r.action}>
          <span>
            <b>{r.title}</b>
            {r.title !== r.label && <small>{r.label}</small>}
          </span>
          <ChevronRight />
        </button>
      ))}
      {!records.length && <p>No updates for this day.</p>}
      {error && <p role="status">Attendance unavailable. {error}</p>}
    </section>
  );
}
