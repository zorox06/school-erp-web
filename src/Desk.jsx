import { closed, statementAmount, outstandingFees } from "./fees.js";
import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Users,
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
  ChevronsUpDown,
  ArrowUpRight,
  X,
  Check,
  Files as FilesIcon,
} from "lucide-react";
import { Attendance } from "./Attendance";
import { Brand } from "./Brand";
import { workspace, rpc, readable } from "./backend";
import { Modal, Editor, Files } from "./Actions";
import { SchoolDirectory } from "./SchoolDirectory";
import { DaybookCover } from "./DaybookCover";
import { FamilyBrief } from "./FamilyBrief";
import { Leadership, CoverPicker } from "./Leadership";
const pages = {
  overview: ["Daybook", LayoutDashboard],
  leadership: ["School office", School],
  directory: ["Classes & students", Users],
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
function destinations(role) {
  if (["principal", "admin"].includes(role))
    return [
      ["Pulse", LayoutDashboard, ["leadership"]],
      [
        "Campus",
        School,
        [
          "directory",
          "timetable",
          "homework",
          "worksheets",
          "assessments",
          "grades",
          "submissions",
        ],
      ],
      ["Comms", MessagesSquare, ["notices", "conversations"]],
      ["People", Users, ["attendance", "leaves"]],
    ];
  if (role === "teacher")
    return [
      ["Today", CalendarDays, ["overview", "timetable", "notices"]],
      [
        "Classes",
        Users,
        [
          "directory",
          "attendance",
          "homework",
          "worksheets",
          "submissions",
          "leaves",
        ],
      ],
      ["Inbox", MessagesSquare, ["conversations"]],
      ["Marks", GraduationCap, ["assessments", "grades"]],
    ];
  return [
    ["Today", CalendarDays, ["overview", "timetable"]],
    [
      "Learning",
      BookOpen,
      ["homework", "worksheets", "assessments", "grades", "submissions"],
    ],
    [
      "School",
      School,
      [
        "notices",
        "attendance",
        "leaves",
        ...(role === "parent" ? ["invoices"] : []),
      ],
    ],
    ["Inbox", MessagesSquare, ["conversations"]],
  ];
}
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
  exit,
  switchSchool,
  reloadContext,
}) {
  const [page, setPage] = useState(destinations(initialContext.role)[0][2][0]),
    [dirty, updateDirty] = useState(false),
    [finder, setFinder] = useState(false),
    [nav, setNav] = useState(false),
    [work, setWork] = useState(null),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [item, setItem] = useState(null),
    [editor, setEditor] = useState(null),
    [cover, setCover] = useState(null),
    [note, setNote] = useState("");
  const ctx = work?.context || initialContext;
  const staff = ["teacher", "principal", "admin"].includes(ctx.role),
    last = useRef(0);
  const groups = destinations(ctx.role);
  const current = groups.find((g) => g[2].includes(page)) || groups[0];
  const [wide, setWide] = useState(
    () => matchMedia("(min-width:950px)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(min-width:950px)");
    const resize = () => setWide(m.matches);
    m.addEventListener("change", resize);
    return () => m.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    if (!wide) {
      const active = document.querySelector(
        ".workspace-sections [aria-current]",
      );
      if (active)
        active.parentElement.scrollLeft =
          active.offsetLeft - active.parentElement.offsetLeft - 12;
    }
  }, [wide, page]);
  const split =
    wide &&
    ["notices", "conversations", "assessments", "grades"].includes(page);
  const shortcuts = ["principal", "admin"].includes(ctx.role)
    ? [
        ["Emergency broadcast", "emergency"],
        ["Assign substitute", "cover"],
        ["Approve leave", null, "leaves"],
      ]
    : staff
      ? [
          ["Take attendance", null, "attendance"],
          ["Assign homework", "homework"],
          ["Attach worksheet", "worksheet"],
        ]
      : ctx.role === "parent"
        ? [
            ["Apply for leave", "leave"],
            ["Message teacher", "message"],
            ["Switch child", null, "child"],
          ]
        : [
            ["Submit homework", null, "homework"],
            ["View exam countdown", null, "assessments"],
          ];
  const renew = () => setRefresh((v) => v + 1);
  useEffect(() => {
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
          if (e.transient) {
            setError(
              "Refresh interrupted. Your last view is still here. Please retry.",
            );
          } else {
            setWork(null);
            updateDirty(false);
            setItem(null);
            setEditor(null);
            setCover(null);
            setNav(false);
            setError(readable(e));
          }
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [initialContext, child, refresh, setChild]);
  useEffect(() => {
    function sync() {
      if (!document.hidden && Date.now() - last.current > 10000) renew();
    }
    window.addEventListener("focus", sync);
    const t = setInterval(sync, 60000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", sync);
    };
  }, []);
  useEffect(() => {
    function warn(e) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    function searchKey(e) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setFinder(true);
      }
    }
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", searchKey);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("keydown", searchKey);
    };
  }, [dirty]);
  function canLeave() {
    if (dirty && !window.confirm("Discard unsaved attendance changes?"))
      return false;
    updateDirty(false);
    return true;
  }
  function go(p) {
    setFinder(false);
    setNav(false);
    if (p !== page && !canLeave()) return;
    window.scrollTo(0, 0);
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
  const now = new Date();
  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - ((now.getDay() + 6) % 7),
  );
  const week = Array.from(
    { length: 7 },
    (_, i) =>
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
  const [chosenDay, setChosenDay] = useState(null);
  const day = week.find((d) => d.getTime() === chosenDay) || now;
  const dailyLessons = (work?.timetable || [])
    .filter(
      (r) => r.date && new Date(r.date).toDateString() === day.toDateString(),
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
  const sections = current[2].length > 1 && (
    <nav className="workspace-sections" aria-label={current[0] + " sections"}>
      {current[2].map(button)}
    </nav>
  );
  const name = ctx.display_name || ctx.role;
  const role = ctx.role.charAt(0).toUpperCase() + ctx.role.slice(1);
  const photo = (
    <span className="avatar" title={ctx.display_name || ctx.role}>
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()}
    </span>
  );
  const school = (
    <button
      className="school-choice"
      aria-label="Switch school"
      disabled={!switchSchool}
      onClick={() => {
        if (canLeave()) switchSchool();
      }}
    >
      <School size={18} />
      <span>
        <strong>{ctx.school_name || "School workspace"}</strong>
        <small>{ctx.school_code}</small>
      </span>
      <ChevronsUpDown size={16} />
    </button>
  );
  return (
    <div className="shell school-desk">
      {finder && (
        <PageFinder groups={groups} close={() => setFinder(false)} go={go} />
      )}

      {nav && work && (
        <Modal title="Quick actions" close={() => setNav(false)}>
          {shortcuts.map(([title, kind, destination]) => (
            <button
              key={title}
              className="office-row"
              onClick={() => {
                setNav(false);
                if (kind === "cover") setCover({});
                else if (kind) {
                  setItem(null);
                  setEditor(kind);
                } else if (destination === "child") {
                  document
                    .querySelector('[aria-label="Selected student"]')
                    ?.focus();
                } else go(destination);
              }}
            >
              {title}
            </button>
          ))}
          {ctx.platform_owner && <a href="/?admin=1">Platform admin</a>}
          {!wide && school}
          <button
            onClick={() => {
              if (canLeave()) exit();
            }}
          >
            Sign out
          </button>
        </Modal>
      )}
      <a className="skip" href="#workspace">
        Skip to content
      </a>
      <aside>
        {wide && (
          <>
            <div className="rail-brand">
              <Brand />
              <small>{role} portal</small>
            </div>
            {school}
            <div className="rail-label">Workspace</div>
          </>
        )}
        <nav aria-label="Workspace">
          {groups.map(([name, Icon, sections]) => (
            <button
              key={name}
              aria-current={current[0] === name ? "page" : undefined}
              className={current[0] === name ? "active" : ""}
              onClick={() => go(sections[0])}
            >
              <Icon size={19} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        {wide && (
          <>
            {sections && <div className="rail-label">{current[0]}</div>}
            {sections}
            <div className="profile">
              {photo}
              <span>
                <b>{name}</b>
                <small>{role}</small>
              </span>
              <button
                className="icon"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => {
                  if (canLeave()) exit();
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
          </>
        )}
      </aside>
      <main id="workspace">
        <div className="top">
          {!wide && <Brand />}
          <button
            className="page-finder"
            aria-label="Search pages"
            onClick={() => setFinder(true)}
          >
            <Search size={17} />
            {wide && (
              <>
                Search pages…<kbd>Ctrl K</kbd>
              </>
            )}
          </button>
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
          <button
            className="quick"
            aria-label="Quick actions"
            disabled={!work}
            onClick={() => setNav(true)}
          >
            <Plus size={18} />
            {wide && "Quick actions"}
          </button>
          <button
            className="round"
            aria-label="Refresh"
            title="Refresh"
            onClick={renew}
            disabled={busy}
          >
            <RotateCw size={17} />
          </button>
          {!wide && photo}
        </div>
        <article>
          <header className="pagehead">
            <h1>
              {current[2].length === 1
                ? current[0]
                : page === "overview"
                  ? "Today"
                  : pages[page][0]}
            </h1>
            {wide ? (
              page === "overview" ? null : (
                <span className="today-label">
                  <CalendarDays size={16} />
                  {now.toLocaleDateString(undefined, {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )
            ) : (
              school
            )}
          </header>
          {!wide && sections}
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
              <div className="panel directory">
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
              </div>
            ) : page === "attendance" ? (
              <Attendance
                {...{ ctx, child, staff, dirty, updateDirty }}
                revision={refresh}
                onSaved={renew}
              />
            ) : page === "overview" ? (
              <>
                <DaybookCover
                  week={week}
                  day={day}
                  select={(d) => setChosenDay(d.getTime())}
                />
                {!staff ? (
                  <FamilyBrief
                    key={child}
                    {...{ day, work, ctx, child, open, go }}
                  />
                ) : (
                  <div className="columns daybook-sections">
                    <section
                      key={day.toDateString()}
                      className="daybook-agenda"
                    >
                      <h2>
                        {day.toDateString() === now.toDateString()
                          ? "Today"
                          : day.toLocaleDateString(undefined, {
                              weekday: "long",
                            })}
                        ’s timetable
                      </h2>
                      {dailyLessons.length ? (
                        dailyLessons.map((r) => (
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
                        <p>No lessons scheduled.</p>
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
                      {!work.notices?.length && <p>No school notices yet.</p>}
                    </section>
                  </div>
                )}
              </>
            ) : page === "leadership" ? (
              <Leadership
                key={ctx.school_id}
                ctx={ctx}
                summary={work.summary}
                schedule={dailyLessons}
                assignCover={setCover}
                openPage={go}
                leaves={work.leaves ?? []}
                edit={setEditor}
                openLeave={(row) => open("leaves", row)}
              />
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
                  {action && (
                    <button
                      className="primary"
                      onClick={() => {
                        setItem(null);
                        setEditor(action);
                      }}
                    >
                      <Plus size={16} />
                      {forms[action]}
                    </button>
                  )}
                </div>
                <div className={split ? "workspace-panes" : ""}>
                  <div className="panel records">
                    <RecordList
                      key={page + refresh}
                      {...{ rows, ctx, child, page, search }}
                      selected={item?.id}
                      open={setItem}
                    />
                  </div>
                  {split && (
                    <section className="workspace-detail panel">
                      {item ? (
                        <>
                          <h2>{label(item)}</h2>
                          <Detail
                            key={item.id}
                            {...{ ctx, page, item, work, staff, child }}
                            edit={setEditor}
                            saved={saved}
                          />
                        </>
                      ) : (
                        <p>Select a record to see details.</p>
                      )}
                    </section>
                  )}
                </div>
              </>
            ))}
        </article>
      </main>
      {cover && work && (
        <Modal title="Assign substitute" close={() => setCover(null)}>
          <CoverPicker
            ctx={ctx}
            work={work}
            initial={cover.id}
            done={() => {
              setCover(null);
              saved();
            }}
          />
        </Modal>
      )}
      {editor && work && (
        <Modal title={forms[editor]} close={() => setEditor(null)}>
          <Editor
            key={editor}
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
      {item && work && !editor && !split && (
        <Modal title={label(item)} close={() => setItem(null)}>
          <Detail
            {...{ ctx, page, item, work, staff, child }}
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
function RecordList({ ctx, child, rows, page, search, open, selected }) {
  const [extra, setExtra] = useState([]),
    [ended, setEnded] = useState(false),
    [loading, setLoading] = useState(false),
    [err, setErr] = useState("");
  const PageIcon = pages[page][1];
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
          <button
            className="record"
            aria-pressed={selected === r.id}
            key={r.id}
            onClick={() => open(r)}
          >
            <span className="item-icon">
              <PageIcon size={18} />
            </span>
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
      {!ended && list.length >= limits[page] && (
        <button disabled={loading} onClick={more}>
          Load more
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
function PageFinder({ groups, go, close }) {
  const [query, set] = useState("");
  const matches = groups
    .flatMap(([name, Icon, keys]) =>
      keys.map((key) => ({
        name,
        key,
        title: pages[key][0],
        Icon: pages[key][1],
      })),
    )
    .filter((r) =>
      (r.name + " " + r.title)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  return (
    <Modal title="Search pages" close={close}>
      <label className="search">
        <Search size={18} />
        <input
          aria-label="Page name"
          autoFocus
          ref={(node) => {
            if (node && !node.value) node.focus();
          }}
          placeholder="Find a page"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) go(matches[0].key);
          }}
        />
      </label>
      {matches.map(({ name, key, title, Icon }) => (
        <button key={key} className="record" onClick={() => go(key)}>
          <Icon size={17} />
          <span>{title}</span>
          <small>{name}</small>
          <ArrowUpRight size={16} />
        </button>
      ))}
      {!matches.length && <p className="empty">No matching pages.</p>}
    </Modal>
  );
}
function Detail({ ctx, page, item, staff, child, edit, saved }) {
  const [err, setErr] = useState(""),
    [msgs, setMsgs] = useState([]),
    [busy, setBusy] = useState(false),
    [more, setMore] = useState(false);
  useEffect(() => {
    let active = true;
    if (page === "conversations") {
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
  }, [ctx, item, page]);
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
      <Files
        ctx={ctx}
        ids={[...(item.asset_ids || []), ...(item.submission?.asset_ids || [])]}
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
        <button onClick={() => edit("leave_decision")}>Review request</button>
      )}
      {!staff && child && ["homework", "worksheets"].includes(page) && (
        <button onClick={() => edit("submission")}>
          Submit completed work
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
