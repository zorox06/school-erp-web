import { closed, statementAmount, outstandingFees } from "./fees.js";
import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Users,
  KeyRound,
  NotebookPen,
  LibraryBig,
  CalendarDays,
  Megaphone,
  MessagesSquare,
  ClipboardCheck,
  GraduationCap,
  CalendarClock,
  ReceiptText,
  LogOut,
  RotateCw,
  Search,
  Plus,
  ChevronRight,
  BookOpen,
  School,
  Menu,
  X,
  Check,
  Files as FilesIcon,
} from "lucide-react";
import { Brand } from "./Brand";
import { workspace, rpc, readable } from "./backend";
import { sample } from "./demo";
import { Modal, Editor, Files } from "./Actions";
import { SchoolDirectory } from "./SchoolDirectory";
import SchoolAccess from "./SchoolAccess";
import Campus from "./Campus";
import { Leadership } from "./Leadership";
const pages = {
  directory: ["Classes & students", Users],
  access: ["Member access", KeyRound],
  overview: ["Overview", LayoutDashboard],
  leadership: ["School overview", School],
  timetable: ["Timetable", CalendarDays],
  homework: ["Homework", NotebookPen],
  worksheets: ["Worksheets", LibraryBig],
  submissions: ["Submissions", FilesIcon],
  assessments: ["Assessments", GraduationCap],
  grades: ["Marks", BookOpen],
  attendance: ["Attendance", ClipboardCheck],
  notices: ["Noticeboard", Megaphone],
  conversations: ["Messages", MessagesSquare],
  leaves: ["Leave requests", CalendarClock],
  invoices: ["Fees", ReceiptText],
};
const forms = {
  emergency: "Publish emergency notice",
  staff_attendance: "Record teacher attendance",
  homework: "Publish homework",
  worksheet: "Publish worksheet",
  assessment: "Create assessment",
  notice: "Publish notice",
  message: "Send message",
  leave: "Request leave",
  leave_decision: "Review request",
  feedback: "Review submission",
  submission: "Submit completed work",
  grade: "Record mark",
  attendance: "Mark attendance",
  timetable_change: "Schedule lesson",
};
const date = (v) =>
  v && !Number.isNaN(Date.parse(v))
    ? new Date(v).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        ...(String(v).includes("T")
          ? { hour: "numeric", minute: "2-digit" }
          : {}),
      })
    : "";
const label = (r) =>
  r.title ||
  r.contact_name ||
  r.student_name ||
  r.name ||
  r.reason ||
  r.subject ||
  r.status ||
  "School record";
const meta = (r) =>
  [
    r.subject,
    r.description,
    r.status,
    r.score != null ? r.score + " / " + r.max_score : null,
    date(
      r.due_at || r.exam_at || r.date || r.published_at || r.starts_on || r.day,
    ),
  ]
    .filter(Boolean)
    .join(" · ");
export default function Desk(props) {
  const [child, setChild] = useState(
    ["parent", "student"].includes(props.ctx.role)
      ? props.ctx.children?.[0]?.id || null
      : null,
  );
  return (
    <Board
      key={child || "staff"}
      child={child}
      setChild={setChild}
      {...props}
    />
  );
}
function Board({
  ctx: initialContext,
  child,
  setChild,
  demo = false,
  exit,
  switchSchool,
  reloadContext,
}) {
  const [page, setPage] = useState("overview"),
    [nav, setNav] = useState(false),
    [work, setWork] = useState(demo ? sample : null),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [item, setItem] = useState(null),
    [editor, setEditor] = useState(null),
    [note, setNote] = useState("");
  const ctx = work?.context || initialContext;
  const staff = ["teacher", "principal", "admin"].includes(ctx.role),
    last = useRef(0);
  const renew = () => setRefresh((v) => v + 1);
  useEffect(() => {
    if (demo) return;
    const ctrl = new AbortController();
    setBusy(true);
    setError("");
    (async () => {
      const fresh = await rpc(
        "erp_school_context",
        { p_school: initialContext.school_id },
        ctrl.signal,
      );
      if (
        fresh.school_id !== initialContext.school_id ||
        fresh.role !== initialContext.role ||
        fresh.platform_owner !== initialContext.platform_owner
      )
        throw { code: "42501" };
      if (ctrl.signal.aborted) return;
      if (
        ["parent", "student"].includes(fresh.role) &&
        !fresh.children.some((c) => c.id === child)
      ) {
        const nextChild = fresh.children[0]?.id || null;
        if (nextChild !== child) {
          setChild(nextChild);
          return;
        }
      }
      const next = await workspace(fresh, child, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setWork({ ...next, context: fresh });
        last.current = Date.now();
      }
    })()
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          setWork(null);
          setItem(null);
          setEditor(null);
          setError(readable(e));
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [initialContext, child, demo, refresh, setChild]);
  useEffect(() => {
    if (demo) return;
    function sync() {
      if (!document.hidden && Date.now() - last.current > 10000) renew();
    }
    window.addEventListener("focus", sync);
    const t = setInterval(sync, 60000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", sync);
    };
  }, [demo]);
  function go(p) {
    setPage(p);
    setSearch("");
    setNav(false);
    setItem(null);
    setEditor(null);
    setNote("");
  }
  const action = staff
    ? {
        homework: "homework",
        worksheets: "worksheet",
        assessments: "assessment",
        notices: "notice",
        attendance: "attendance",
        timetable: "timetable_change",
        conversations: "message",
      }[page]
    : {
        conversations: "message",
        leaves: ctx.role === "parent" && child ? "leave" : null,
      }[page];
  const open = (p, r) => {
    setPage(p);
    setItem(r);
    setSearch("");
  };
  const today = (work?.timetable || [])
    .filter(
      (r) => new Date(r.date).toDateString() === new Date().toDateString(),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  function saved() {
    setEditor(null);
    setItem(null);
    setNote("Saved to your school workspace.");
    renew();
  }
  const rows = work?.[page] || [];
  const button = (p) => {
    const [name, Icon] = pages[p];
    return (
      <button
        key={p}
        className={page === p ? "active" : ""}
        aria-current={page === p ? "page" : undefined}
        onClick={() => go(p)}
      >
        <Icon size={19} />
        {name}
      </button>
    );
  };
  return (
    <div className="shell">
      <a className="skip" href="#workspace">
        Skip to content
      </a>
      <aside className={nav ? "open" : ""}>
        <Brand />
        <button
          className="mobile icon"
          aria-label="Close navigation"
          onClick={() => setNav(false)}
        >
          <X />
        </button>
        <nav aria-label="Workspace">
          {Object.keys(pages)
            .filter((p) => p !== "access" || (!demo && ctx.platform_owner))
            .filter((p) => p !== "directory" || (!demo && staff))
            .filter(
              (p) =>
                p !== "leadership" || ["principal", "admin"].includes(ctx.role),
            )
            .filter(
              (p) =>
                p !== "invoices" || ["parent", "student"].includes(ctx.role),
            )
            .map(button)}
        </nav>
        <button className="exit" onClick={exit}>
          <LogOut size={18} />
          {demo ? "Exit preview" : "Sign out"}
        </button>
      </aside>
      <main id="workspace">
        <div className="top">
          <button
            className="mobile icon"
            aria-label="Open navigation"
            onClick={() => setNav(!nav)}
          >
            <Menu />
          </button>
          <School size={19} />
          <strong>{ctx.school_name || "School workspace"}</strong>
          {ctx.school_code && <small>{ctx.school_code}</small>}
          {switchSchool && (
            <button onClick={switchSchool}>Switch school</button>
          )}
          {demo && (
            <>
              <span className="pill">Teacher preview</span>
              <a className="portal-link" href="/?admin=1">
                Platform admin
              </a>
            </>
          )}
          <span className="grow" />
          {work && !staff && ctx.children?.length > 0 && (
            <select
              aria-label="Selected student"
              value={child || ""}
              onChange={(e) => setChild(e.target.value)}
            >
              {ctx.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          <span className="avatar" title={ctx.display_name || ctx.role}>
            {(ctx.display_name || ctx.role).slice(0, 1).toUpperCase()}
          </span>
        </div>
        <article>
          <header className="pagehead">
            <div>
              <small>
                {["student", "parent"].includes(ctx.role)
                  ? "Family"
                  : ctx.role.charAt(0).toUpperCase() + ctx.role.slice(1)}{" "}
                workspace
              </small>
              <h1>{page === "overview" ? "Day planner" : pages[page][0]}</h1>
            </div>
            {!demo && (
              <button onClick={renew} disabled={busy}>
                <RotateCw size={16} />
                {busy ? "Updating…" : "Refresh"}
              </button>
            )}
          </header>
          {work && !staff && !child && (
            <p className="banner">
              Your family account is active. Ask your school administrator to
              link your child to see their records.
            </p>
          )}
          {note && (
            <p role="status" className="banner">
              {note}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {!work && !error && <p role="status">Loading your school records…</p>}
          {work &&
            (page === "directory" ? (
              <SchoolDirectory
                key={
                  ctx.role === "teacher"
                    ? JSON.stringify(ctx.classes)
                    : ctx.school_id
                }
                refresh={refresh}
                ctx={ctx}
                onRefresh={reloadContext}
              />
            ) : page === "access" ? (
              <SchoolAccess refreshVersion={refresh} ctx={ctx} />
            ) : page === "overview" ? (
              <>
                <section className="dayHero">
                  <div>
                    <small>
                      {new Date().toLocaleDateString(undefined, {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      })}
                    </small>
                    <h2>
                      {ctx.display_name
                        ? "Hello, " + ctx.display_name.split(" ")[0] + "."
                        : "Your school day."}
                    </h2>
                    <p>
                      {today.length
                        ? today.length +
                          " scheduled " +
                          (today.length === 1 ? "lesson" : "lessons") +
                          " today."
                        : "Your timetable is clear today."}
                    </p>
                    <button onClick={() => go("timetable")}>
                      <CalendarDays size={17} />
                      Open timetable
                    </button>
                  </div>
                  <Campus />
                </section>
                {work.summary && (
                  <div className="banner">
                    Attendance coverage {work.summary.coverage_percent ?? "—"}%
                    · {work.summary.pending_leave ?? 0} pending leave requests
                  </div>
                )}
                <div className="columns">
                  <section>
                    <h2>Today’s timetable</h2>
                    {today.length ? (
                      today.map((r) => (
                        <button
                          className="lesson"
                          key={r.id}
                          onClick={() => open("timetable", r)}
                        >
                          <time>
                            {new Date(r.date).toLocaleTimeString(undefined, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </time>
                          <div>
                            <b>{r.title}</b>
                            <small>{r.description}</small>
                          </div>
                          <ChevronRight />
                        </button>
                      ))
                    ) : (
                      <Empty />
                    )}
                  </section>
                  <section>
                    <h2>Noticeboard</h2>
                    {(work.notices || []).slice(0, 3).map((r) => (
                      <button
                        className="notice"
                        key={r.id}
                        onClick={() => open("notices", r)}
                      >
                        <small>
                          {r.important ? "Important notice" : "School notice"}
                        </small>
                        <b>{r.title}</b>
                        <small>{date(r.published_at)}</small>
                      </button>
                    ))}
                    {!work.notices?.length && <Empty />}
                  </section>
                </div>
              </>
            ) : page === "leadership" ? (
              <Leadership ctx={ctx} summary={work.summary} edit={setEditor} />
            ) : (
              <>
                {page === "invoices" && (
                  <p className="banner">
                    Outstanding balance ·{" "}
                    {outstandingFees(rows).split("\n").join(" / ")}
                  </p>
                )}
                <div className="tools">
                  <label className="search">
                    <Search size={17} />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      aria-label="Filter records"
                      placeholder={"Filter " + pages[page][0].toLowerCase()}
                    />
                  </label>
                  {action && !demo && (
                    <button
                      className="primary"
                      onClick={() => setEditor(action)}
                    >
                      <Plus size={16} />
                      {forms[action]}
                    </button>
                  )}
                </div>
                {page === "attendance" ? (
                  <Register
                    key={refresh}
                    ctx={ctx}
                    child={child}
                    demo={demo}
                    search={search}
                    revision={refresh}
                  />
                ) : (
                  <RecordList
                    key={page + refresh}
                    {...{ rows, ctx, child, page, search, demo }}
                    open={setItem}
                  />
                )}
              </>
            ))}
        </article>
      </main>
      {editor && (
        <Modal title={forms[editor]} close={() => setEditor(null)}>
          <Editor
            kind={editor}
            ctx={ctx}
            item={item}
            child={child}
            work={work}
            cancel={() => setEditor(null)}
            done={saved}
          />
        </Modal>
      )}
      {item && !editor && (
        <Modal title={label(item)} close={() => setItem(null)}>
          <Detail
            {...{ ctx, page, item, work, demo, staff, child }}
            edit={setEditor}
            saved={saved}
          />
        </Modal>
      )}
    </div>
  );
}
function Empty() {
  return (
    <div className="empty">
      <BookOpen size={24} />
      <p>No records to show.</p>
    </div>
  );
}
function RecordList({ ctx, child, rows, page, search, demo, open }) {
  const [extra, setExtra] = useState([]),
    [ended, setEnded] = useState(false),
    [loading, setLoading] = useState(false),
    [err, setErr] = useState("");
  const list = [...rows, ...extra],
    filtered = list.filter((r) =>
      (label(r) + " " + meta(r)).toLowerCase().includes(search.toLowerCase()),
    );
  const limits = {
    notices: 30,
    homework: 30,
    worksheets: 30,
    conversations: 100,
  };
  async function more() {
    setLoading(true);
    setErr("");
    try {
      const r = list.at(-1);
      const args = {
        p_school: ctx.school_id,
        p_child: child,
        p_after:
          page === "notices"
            ? [r.important ? 1 : 0, r.published_at, r.id].join("|")
            : [r.created_at, r.id].join("|"),
        p_limit: limits[page],
      };
      const fn =
        page === "notices"
          ? "erp_notices"
          : page === "conversations"
            ? "erp_conversations_page"
            : "erp_learning_page";
      if (fn === "erp_learning_page")
        args.p_kind = page === "worksheets" ? "worksheet" : "homework";
      const batch = await rpc(fn, args);
      setExtra([...extra, ...batch]);
      setEnded(batch.length < limits[page]);
    } catch (e) {
      setErr(readable(e));
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      {filtered.length ? (
        filtered.map((r) => (
          <button className="record" key={r.id} onClick={() => open(r)}>
            <span>
              <b>{label(r)}</b>
              <small>{meta(r) || pages[page][0]}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))
      ) : (
        <Empty />
      )}
      {!demo && !ended && list.length >= limits[page] && (
        <button disabled={loading} onClick={more}>
          Load more
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
function Register({ ctx, child, demo, search, revision }) {
  const [rows, setRows] = useState([]),
    [cursor, setCursor] = useState(null),
    [more, setMore] = useState(false),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (demo) return;
    let active = true;
    setBusy(true);
    setErr("");
    rpc("erp_attendance_delta", { p_school: ctx.school_id, p_cursor: cursor })
      .then((r) => {
        if (active) {
          setRows((old) => (cursor ? [...old, ...r.records] : r.records));
          setMore(r.has_more ? r.cursor : false);
        }
      })
      .catch((e) => {
        if (active) setErr(readable(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [cursor, revision, ctx, demo]);
  const visible = rows.filter(
    (r) =>
      (["parent", "student"].includes(ctx.role)
        ? r.student_id === child
        : true) &&
      (r.status + " " + r.day + " " + r.student_id).includes(search),
  );
  return (
    <>
      {visible.map((r) => (
        <div className="record" key={r.student_id + r.day}>
          <span>
            <b>
              {r.status} · {r.day}
            </b>
            <small>
              {ctx.children?.find((c) => c.id === r.student_id)?.title ||
                "Student " + r.student_id.slice(0, 8)}
            </small>
          </span>
        </div>
      ))}
      {busy ? <p>Loading register…</p> : !visible.length && !err && <Empty />}
      {more && (
        <button disabled={busy} onClick={() => setCursor(more)}>
          Load more attendance
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
function Detail({ ctx, page, item, demo, staff, child, edit, saved }) {
  const [err, setErr] = useState(""),
    [msgs, setMsgs] = useState([]),
    [busy, setBusy] = useState(false),
    [more, setMore] = useState(false);
  useEffect(() => {
    let active = true;
    if (page === "conversations" && !demo) {
      rpc("erp_messages_page", {
        p_school: ctx.school_id,
        p_conversation: item.id,
      })
        .then((r) => {
          if (active) {
            setMsgs(r);
            setMore(r.length === 40);
            rpc("erp_read_conversation", {
              p_school: ctx.school_id,
              p_conversation: item.id,
            }).catch(() => {});
          }
        })
        .catch((e) => {
          if (active) setErr(readable(e));
        });
    }
    return () => {
      active = false;
    };
  }, [ctx, item, page, demo]);
  async function older() {
    setBusy(true);
    try {
      const r = msgs.at(-1);
      const next = await rpc("erp_messages_page", {
        p_school: ctx.school_id,
        p_conversation: item.id,
        p_after: r.created_at + "|" + r.id,
      });
      setMsgs([...msgs, ...next]);
      setMore(next.length === 40);
    } catch (e) {
      setErr(readable(e));
    } finally {
      setBusy(false);
    }
  }
  async function ack() {
    setBusy(true);
    try {
      await rpc("erp_notice_receipt", {
        p_school: ctx.school_id,
        p_notice: item.id,
        p_acknowledge: true,
      });
      saved();
    } catch (e) {
      setErr(readable(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="detail">
      <p>{meta(item)}</p>
      <p>{item.body || item.reason}</p>
      {item.ends_on && <p>Through {item.ends_on}</p>}
      {item.max_score != null && <p>Maximum score {item.max_score}</p>}
      {item.submission && (
        <p>
          Submitted {date(item.submission.submitted_at)} ·{" "}
          {item.submission.feedback || "Awaiting review"}
        </p>
      )}
      {item.feedback && <p>{item.feedback}</p>}
      {page === "invoices" && (
        <>
          <p>Amount {statementAmount(item) ?? "Amount unavailable"}</p>
          {!closed(item) && (
            <p>
              Outstanding {statementAmount(item, true) ?? "Balance unavailable"}
            </p>
          )}
        </>
      )}
      {!demo && (
        <>
          <Files
            ctx={ctx}
            ids={[
              ...(item.asset_ids || []),
              ...(item.submission?.asset_ids || []),
            ]}
          />
          {page === "notices" &&
            (item.acknowledged ? (
              <p>Acknowledged</p>
            ) : (
              <button className="primary" disabled={busy} onClick={ack}>
                <Check size={16} />
                Acknowledge notice
              </button>
            ))}
          {page === "conversations" && (
            <>
              {more && (
                <button disabled={busy} onClick={older}>
                  Older messages
                </button>
              )}
              {[...msgs].reverse().map((m) => (
                <blockquote key={m.id}>
                  {m.body}
                  <small>{date(m.created_at)}</small>
                </blockquote>
              ))}
              <button onClick={() => edit("message")}>Reply</button>
            </>
          )}
          {staff && page === "assessments" && (
            <button onClick={() => edit("grade")}>Record mark</button>
          )}
          {staff && page === "submissions" && (
            <button onClick={() => edit("feedback")}>Review submission</button>
          )}
          {staff && page === "leaves" && item.status === "pending" && (
            <button onClick={() => edit("leave_decision")}>
              Review request
            </button>
          )}
          {!staff && child && ["homework", "worksheets"].includes(page) && (
            <button onClick={() => edit("submission")}>
              Submit completed work
            </button>
          )}
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
