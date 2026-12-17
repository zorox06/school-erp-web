import React, { useEffect, useRef, useState } from "react";
import { rpc, upload, attachment, readable, publishNotice } from "./backend";
import { X, Download } from "lucide-react";
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="modal-title"
    >
      <header>
        <h2 id="modal-title">{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
const fields = (name, label, type = "text", options) => ({
  name,
  label,
  type,
  options,
});
export function Editor({ kind, ctx, child, item, work, done, cancel }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    token = useRef({}),
    [roster, setRoster] = useState([]),
    formRef = useRef(null),
    [classId, setClassId] = useState(
      kind === "grade" ? item.class_id : ctx.classes?.[0]?.id || "",
    ),
    [recipient, setRecipient] = useState(""),
    [gradeStudent, setGradeStudent] = useState(""),
    [gradeBase, setGradeBase] = useState(null);
  const contactKey = (c) => JSON.stringify([c.id, c.student_id]);
  const selectedContact = work.contacts?.find(
    (c) => contactKey(c) === recipient,
  );
  const school = ctx.school_id,
    classes = (ctx.classes || []).map((c) => [c.id, c.title]),
    contacts = (work.contacts || []).map((c) => [
      contactKey(c),
      (c.name || "School contact") + " · " + c.student_name,
    ]);
  useEffect(() => {
    if (!classId || !["grade", "attendance"].includes(kind)) return;
    const ctrl = new AbortController();
    setRoster([]);
    (async () => {
      let rows = [],
        after = null;
      do {
        const page = await rpc(
          "erp_roster",
          { p_school: school, p_class: classId, p_after: after },
          ctrl.signal,
        );
        rows.push(...page);
        after = page.length === 100 ? page.at(-1).id : null;
      } while (after && !ctrl.signal.aborted);
      if (kind === "grade" && !ctrl.signal.aborted) {
        // Read the full assessment once. A dashboard refresh must never advance this draft's versions.
        const baseline = new Map();
        let cursor = null;
        do {
          const grades = await rpc(
            "erp_grade_page",
            { p_school: school, p_assessment: item.id, p_after: cursor },
            ctrl.signal,
          );
          for (const grade of grades) baseline.set(grade.student_id, grade);
          cursor = grades.length === 100 ? grades.at(-1).student_id : null;
        } while (cursor && !ctrl.signal.aborted);
        if (ctrl.signal.aborted) return;
        setGradeBase(baseline);
        setGradeStudent(rows[0]?.id || "");
      }
      if (!ctrl.signal.aborted) setRoster(rows);
    })().catch((e) => {
      if (!ctrl.signal.aborted) setError(readable(e));
    });
    return () => ctrl.abort();
  }, [classId, kind, school, item?.id]);
  const title = fields("title", "Title"),
    body = fields("body", "Instructions", "textarea"),
    group = fields("class_id", "Class", "select", classes),
    file = fields(
      "file",
      kind === "submission" ? "Completed work" : "Attachment (optional)",
      "file",
    ),
    date = fields("date", "Lesson starts", "datetime-local"),
    student = fields(
      "student_id",
      "Student",
      "select",
      roster.map((s) => [s.id, s.name]),
    );
  const [staffList, setStaffList] = useState([]);
  useEffect(() => {
    if (
      kind === "staff_attendance" ||
      (kind === "timetable_change" && ["admin", "principal"].includes(ctx.role))
    )
      rpc("erp_staff", { p_school: school })
        .then(setStaffList)
        .catch((e) => setError(readable(e)));
  }, [kind, school, ctx.role]);
  const staffOptions = staffList.map((s) => [
    s.id,
    s.name || "Teacher " + s.id.slice(0, 8),
  ]);
  const spec = {
    emergency: [
      title,
      fields("body", "Emergency message", "textarea"),
      fields(
        "confirm",
        "I confirm this school-wide emergency broadcast",
        "confirm",
      ),
    ],
    staff_attendance: [
      fields("user_id", "Teacher", "select", staffOptions),
      fields("day", "Register date", "date"),
      fields("status", "Status", "select", [
        ["present", "Present"],
        ["absent", "Absent"],
        ["leave", "On leave"],
      ]),
    ],
    homework: [
      title,
      group,
      body,
      fields("due_at", "Due date", "datetime-local"),
      file,
    ],
    worksheet: [
      title,
      group,
      body,
      fields("due_at", "Due date", "datetime-local"),
      file,
    ],
    submission: [file, fields("body", "Notes (optional)", "textarea")],
    notice: [
      title,
      fields("body", "Notice", "textarea"),
      fields("important", "Important notice", "checkbox"),
    ],
    message: [
      ...(!item ? [fields("contact", "Recipient", "select", contacts)] : []),
      fields("body", "Message", "textarea"),
    ],
    leave: [
      fields("starts_on", "From", "date"),
      fields("ends_on", "Through", "date"),
      fields("reason", "Reason", "textarea"),
    ],
    leave_decision: [
      fields("status", "Decision", "select", [
        ["approved", "Approve"],
        ["denied", "Decline"],
      ]),
    ],
    feedback: [fields("feedback", "Feedback", "textarea")],
    assessment: [
      group,
      title,
      fields("subject", "Subject"),
      fields("max_score", "Maximum score", "number"),
      fields("exam_at", "Exam starts", "datetime-local"),
    ],
    grade: [student, fields("score", "Score", "number")],
    attendance: [
      group,
      student,
      fields("day", "Register date", "date"),
      fields("status", "Attendance", "select", [
        ["present", "Present"],
        ["absent", "Absent"],
        ["late", "Late"],
        ["leave", "On leave"],
      ]),
    ],
    timetable_change: [
      group,
      title,
      date,
      fields("description", "Lesson details (optional)", "textarea"),
      ...(["admin", "principal"].includes(ctx.role)
        ? [
            fields("substitute_id", "Substitute (optional)", "select", [
              ["", "No substitute"],
              ...staffOptions,
            ]),
          ]
        : []),
    ],
  };
  const grade = gradeBase?.get(gradeStudent);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (kind === "message" && !item && !selectedContact)
      return setError("Choose a current recipient before sending.");
    if (kind === "grade" && (!gradeBase || !gradeStudent))
      return setError("Choose a student after the marks load.");
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget),
      p = Object.fromEntries(f),
      selected = f.get("file");
    delete p.file;
    delete p.confirm;
    if (!p.substitute_id) delete p.substitute_id;
    const fingerprint =
      JSON.stringify([p, f.getAll("class_id")]) +
      [selected?.name, selected?.size, selected?.lastModified].join("-");
    if (token.current.fingerprint !== fingerprint)
      token.current = {
        fingerprint,
        id: crypto.randomUUID(),
        asset: crypto.randomUUID(),
        time: new Date().toISOString(),
      };
    const op = token.current;
    try {
      for (const k of ["due_at", "date", "exam_at"])
        if (p[k]) p[k] = new Date(p[k]).toISOString();
      if (kind === "homework" || kind === "worksheet") {
        p.class_ids = f.getAll("class_id");
        delete p.class_id;
      }
      if (kind === "submission")
        Object.assign(p, { student_id: child, homework_id: item.id });
      if (kind === "message") {
        if (item) p.conversation_id = item.id;
        else {
          const contact = selectedContact;
          p.contact_id = contact.id;
          p.student_id = contact.student_id;
          delete p.contact;
        }
      }
      if (kind === "grade") {
        p.assessment_id = item.id;
        p.expected_version = grade?.version ?? 0;
      }
      if (kind === "leave") p.student_id = child;
      if (kind === "leave_decision")
        Object.assign(p, { leave_id: item.id, expected_version: item.version });
      if (kind === "feedback") p.submission_id = item.id;
      if (selected?.size) {
        await upload(
          school,
          kind,
          p.homework_id || p.class_ids[0],
          selected,
          op.asset,
        );
        p.asset_ids = [op.asset];
      }
      let result;
      if (kind === "attendance") {
        const rows = await rpc("erp_sync_attendance", {
          p_school: school,
          p_changes: [{ ...p, operation_id: op.id, client_time: op.time }],
        });
        if (rows[0]?.operation_id !== op.id) throw Error("conflict");
      } else if (kind === "notice")
        await publishNotice(op, {
          p_school: school,
          p_title: p.title,
          p_body: p.body,
          p_important: !!p.important,
        });
      else
        result = await rpc(
          [
            "leave_decision",
            "timetable_change",
            "emergency",
            "staff_attendance",
          ].includes(kind)
            ? "erp_action"
            : "erp_write",
          { p_school: school, p_operation: op.id, p_kind: kind, p_payload: p },
        );
      if (result?.conflict) throw Error("conflict");
      done();
    } catch (e) {
      setError(
        e.message === "conflict"
          ? "A newer record was kept. Close this form and refresh before editing."
          : readable(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form ref={formRef} onSubmit={submit}>
      <fieldset disabled={busy}>
        {["homework", "worksheet"].includes(kind) &&
          work[kind === "worksheet" ? "worksheets" : "homework"]?.length >
            0 && (
            <label>
              Copy previous assignment
              <select
                defaultValue=""
                onChange={(e) => {
                  const row = work[
                    kind === "worksheet" ? "worksheets" : "homework"
                  ].find((r) => r.id === e.target.value);
                  if (row) {
                    formRef.current.elements.title.value = row.title || "";
                    formRef.current.elements.body.value =
                      row.body || row.description || "";
                  }
                }}
              >
                <option value="">Choose previous work</option>
                {work[kind === "worksheet" ? "worksheets" : "homework"].map(
                  (row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ),
                )}
              </select>
            </label>
          )}
        {spec[kind].map(({ name, label, type, options }) => (
          <label key={name}>
            {label}
            {type === "select" ? (
              <select
                name={name}
                value={
                  name === "contact"
                    ? selectedContact
                      ? recipient
                      : ""
                    : name === "student_id" && kind === "grade"
                      ? gradeStudent
                      : undefined
                }
                multiple={
                  name === "class_id" &&
                  ["homework", "worksheet"].includes(kind)
                }
                defaultValue={
                  name === "class_id" &&
                  ["homework", "worksheet"].includes(kind)
                    ? [classId]
                    : undefined
                }
                required={!label.includes("optional")}
                onChange={(e) => {
                  if (name === "class_id") setClassId(e.target.value);
                  if (name === "contact") setRecipient(e.target.value);
                  if (name === "student_id" && kind === "grade")
                    setGradeStudent(e.target.value);
                }}
              >
                {name === "contact" && (
                  <option value="" disabled>
                    Choose a recipient
                  </option>
                )}
                {options.map(([id, t]) => (
                  <option value={id} key={id}>
                    {t}
                  </option>
                ))}
              </select>
            ) : type === "textarea" ? (
              <textarea
                name={name}
                maxLength={kind === "leave" ? 2000 : 4000}
                required={!label.includes("optional")}
              />
            ) : (
              <input
                name={name}
                key={name === "score" ? gradeStudent : name}
                defaultValue={
                  name === "score" ? (grade?.score ?? "") : undefined
                }
                type={type === "confirm" ? "checkbox" : type}
                required={type !== "checkbox" && !label.includes("optional")}
                accept={
                  type === "file"
                    ? "image/png,image/jpeg,application/pdf"
                    : undefined
                }
                min={
                  type === "number"
                    ? name === "max_score"
                      ? 0.01
                      : 0
                    : undefined
                }
                max={name === "score" ? item.max_score : undefined}
                step={type === "number" ? "any" : undefined}
                maxLength={name === "subject" ? 80 : 140}
              />
            )}
          </label>
        ))}
      </fieldset>
      {kind === "message" &&
        !item &&
        !selectedContact &&
        (recipient || !contacts.length) && (
          <p role="alert">
            {contacts.length
              ? "The selected recipient is no longer available. Choose again."
              : "No school contacts are linked yet."}
          </p>
        )}
      {kind === "grade" && !gradeBase && !error && (
        <p role="status">Loading marks…</p>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={
            busy ||
            (kind === "grade" && !gradeStudent) ||
            (kind === "message" && !item && !selectedContact)
          }
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </footer>
    </form>
  );
}
export function Files({ ctx, ids = [] }) {
  const [error, setError] = useState("");
  return (
    <>
      {ids.map((id, i) => (
        <button
          key={id}
          onClick={() =>
            attachment(ctx.school_id, id).catch((e) => setError(readable(e)))
          }
        >
          <Download size={16} /> Download attachment {i + 1}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
