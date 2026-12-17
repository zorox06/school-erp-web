import React, { useEffect, useState } from "react";
import { rpc, readable } from "./backend";
import { Form, Input } from "./SchoolForm";
import { Modal } from "./Actions";

function Assignment({ ctx, member, data, done }) {
  const teacher = member.role === "teacher";
  const [search, setSearch] = useState(""),
    [students, setStudents] = useState([]),
    [target, setTarget] = useState(""),
    [resolved, setResolved] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (teacher) return;
    const abort = new AbortController();
    const timer = setTimeout(
      () =>
        rpc(
          "erp_student_directory",
          { p_school: ctx.school_id, p_search: search },
          abort.signal,
        )
          .then((r) => {
            if (!abort.signal.aborted) {
              setStudents(r);
              setResolved(search);
              setError("");
            }
          })
          .catch((e) => {
            if (!abort.signal.aborted) setError(readable(e));
          }),
      150,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [ctx.school_id, search, teacher]);
  const links = teacher ? data.teachers : data.guardians;
  const options = teacher ? ctx.classes : students;
  const validTarget =
    options.some((x) => x.id === target) &&
    (teacher || (resolved === search && !error));
  return (
    <>
      <h3>{member.name || member.email}</h3>
      {!teacher && (
        <label>
          Find student by name or roll number
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setStudents([]);
              setTarget("");
              setResolved(null);
              setError("");
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <Form
        button="Save assignment"
        submitDisabled={!validTarget}
        action={(f) => {
          if (!validTarget || f.target !== target)
            throw Error("Choose a current assignment.");
          return rpc("erp_set_assignment", {
            p_school: ctx.school_id,
            p_member: member.id,
            p_target: f.target,
            p_kind: f.kind,
          });
        }}
        after={done}
      >
        <label>
          {teacher ? "Class" : "Student"}
          <select
            name="target"
            required
            value={validTarget ? target : ""}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="" disabled>
              {teacher ? "Choose a class" : "Choose a student"}
            </option>
            {options.map((x) => {
              const link = links.find(
                (l) =>
                  l.user_id === member.user_id &&
                  (l.class_id || l.student_id) === x.id,
              );
              return (
                <option key={x.id} value={x.id}>
                  {x.name || x.title}
                  {x.roll ? " · " + x.roll : ""}
                  {link
                    ? link.homeroom
                      ? " · Class teacher"
                      : " · Linked"
                    : ""}
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Assignment
          <select name="kind">
            {(teacher
              ? [
                  ["teaching", "Teaching access"],
                  ["homeroom", "Class teacher (full class details)"],
                  ["remove_teacher", "Remove class access"],
                ]
              : [
                  ["guardian", "Link this child"],
                  ["remove_guardian", "Unlink this child"],
                ]
            ).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </Form>
    </>
  );
}
export default function SchoolAccess({ ctx, refreshVersion, onChanged }) {
  const [data, setData] = useState(null),
    [rev, setRevision] = useState(0),
    [result, setResult] = useState(null),
    [err, setError] = useState(""),
    [member, setMember] = useState(null),
    [change, setChange] = useState(null),
    [search, setSearch] = useState("");
  const refresh = () => {
    setMember(null);
    setChange(null);
    setRevision((x) => x + 1);
    onChanged?.();
  };
  useEffect(() => {
    const ctrl = new AbortController();
    setError("");
    rpc("erp_school_access", { p_school: ctx.school_id }, ctrl.signal)
      .then((v) => {
        if (!ctrl.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          setData(null);
          setResult(null);
          setChange(null);
          setMember(null);
          setError(readable(e));
        }
      });
    return () => ctrl.abort();
  }, [ctx.school_id, rev, refreshVersion]);
  return (
    <section>
      {err && <p role="alert">{err}</p>}
      <p className="banner">
        School ID <strong>{ctx.school_code}</strong>
      </p>
      <Form
        title="Invite a school member"
        button="Create invitation"
        action={async (f) => ({
          email: f.email,
          key: await rpc("erp_issue_enrollment", {
            p_school: ctx.school_id,
            p_email: f.email,
            p_role: f.role,
          }),
        })}
        after={(v) => {
          setResult(v);
          refresh();
        }}
      >
        <Input label="Member email" name="email" type="email" />
        <label>
          Workspace
          <select name="role">
            <option value="principal">Principal</option>
            <option value="teacher">Teacher</option>
            <option value="parent">Family (parent and student)</option>
          </select>
        </label>
      </Form>
      {result && (
        <Modal title="Invitation ready" close={() => setResult(null)}>
          <p>
            Give {result.email} the school ID and activation key privately. They
            use their own verified email and password. The key expires in seven
            days.
          </p>
          <label>
            School ID
            <input readOnly value={ctx.school_code} />
          </label>
          <label>
            Activation key
            <input
              readOnly
              value={result.key}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button onClick={() => setResult(null)}>Done</button>
        </Modal>
      )}
      {data && (
        <>
          <h2>Pending invitations</h2>
          {data.invites.map((i) => (
            <div className="record" key={i.id}>
              <span>
                <b>{i.email}</b>
                <small>
                  {i.role} · Expires{" "}
                  {new Date(i.expires_at).toLocaleDateString()}
                </small>
              </span>
              <button
                onClick={() =>
                  setChange({ id: i.id, action: "cancel", label: i.email })
                }
              >
                Cancel invitation
              </button>
            </div>
          ))}
          {!data.invites.length && <p>No pending invitations.</p>}
          <h2>School members</h2>
          <label>
            Find member
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or email"
            />
          </label>
          {data.members
            .filter((m) =>
              [m.name, m.email]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((m) => (
              <div className="record access-row" key={m.id}>
                <span>
                  <b>{m.name || m.email}</b>
                  <small>
                    {m.email} · {m.role} · {m.active ? "Active" : "Revoked"}
                  </small>
                </span>
                <div>
                  {m.active && ["parent", "teacher"].includes(m.role) && (
                    <button onClick={() => setMember(m)}>
                      {m.role === "teacher"
                        ? "Assign classes"
                        : "Link children"}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setChange({
                        id: m.id,
                        action: m.active ? "revoke" : "grant",
                        label: m.email,
                      })
                    }
                  >
                    {m.active ? "Revoke access" : "Restore access"}
                  </button>
                </div>
              </div>
            ))}
          {!data.members.length && (
            <p>Members appear after they activate an invitation.</p>
          )}
          {member && (
            <Modal title="School assignment" close={() => setMember(null)}>
              <Assignment
                ctx={ctx}
                member={member}
                data={data}
                done={refresh}
              />
            </Modal>
          )}
          {change && (
            <Modal title="Confirm access change" close={() => setChange(null)}>
              <p>
                {change.label} · {ctx.school_name}
              </p>
              <Form
                button={
                  {
                    grant: "Restore access",
                    revoke: "Revoke access",
                    cancel: "Cancel invitation",
                  }[change.action]
                }
                action={() =>
                  rpc("erp_set_access", {
                    p_school: ctx.school_id,
                    p_id: change.id,
                    p_action: change.action,
                  })
                }
                after={refresh}
              />
            </Modal>
          )}
        </>
      )}
    </section>
  );
}
