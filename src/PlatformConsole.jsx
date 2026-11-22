import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { Brand } from "./Brand";
import { backendOrigin, rpc, readable } from "./backend";
import { Form, Input } from "./SchoolForm";
import { SchoolDirectory } from "./SchoolDirectory";
import SchoolAccess from "./SchoolAccess";
import "./platform.css";

const sections = [
  ["overview", "Overview", LayoutDashboard],
  ["schools", "Schools", Building2],
  ["issues", "Issues", AlertCircle],
  ["system", "System", Activity],
];

const roles = {
  principal: "Principals",
  teacher: "Teachers",
  parent: "Family accounts",
  student: "Student accounts",
  admin: "School admins",
};

const actions = {
  "school.create": "School registered",
  "access.invite": "Invitation created",
  "access.accept": "Invitation accepted",
  "access.grant": "Access restored",
  "access.revoke": "Access revoked",
  "access.cancel": "Invitation cancelled",
};

const number = new Intl.NumberFormat();
const timestamp = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function schoolIssues(school) {
  return [
    !school.principals && "No active principal",
    school.unassigned_teachers > 0 &&
      `${number.format(school.unassigned_teachers)} teachers without a class`,
    school.unlinked_families > 0 &&
      `${number.format(school.unlinked_families)} family accounts without a child`,
    school.expired_invites > 0 &&
      `${number.format(school.expired_invites)} expired invitations`,
    school.retrying_notifications > 0 &&
      `${number.format(school.retrying_notifications)} notifications retrying`,
    school.exhausted_notifications > 0 &&
      `${number.format(school.exhausted_notifications)} notifications out of retries`,
    school.overdue_notifications > 0 &&
      `${number.format(school.overdue_notifications)} notifications waiting over 15 min`,
  ].filter(Boolean);
}

export default function PlatformConsole({ exit }) {
  const [section, setSection] = useState("overview");
  const [selection, setSelection] = useState(null);
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const refresh = () => setRevision((v) => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError(null);
    const start = performance.now();
    rpc("erp_platform_overview", {}, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setSnapshot({ data, latency: Math.round(performance.now() - start) });
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setSnapshot(null);
          setError(err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [revision]);

  function navigate(page) {
    setSelection(null);
    setSection(page);
  }

  function openSchool(id) {
    setSelection(id);
    setSection("schools");
  }

  if (error?.code === "42501") {
    return (
      <main className="school-portal">
        <header className="entryHead">
          <Brand />
          <button onClick={exit}>Sign out</button>
        </header>
        <section className="portal-intro">
          <h1>Platform owner access required</h1>
          <p>
            Sign out to use your owner account, or open your school workspace.
          </p>
          <a className="portal-link" href="/">
            Open school workspace
          </a>
        </section>
      </main>
    );
  }

  const data = snapshot?.data;
  const issues = data?.schools
    .map((school) => ({ school, reasons: schoolIssues(school) }))
    .filter(({ reasons }) => reasons.length);
  const title = selection
    ? data?.schools.find((school) => school.id === selection)?.name ||
      "School setup"
    : sections.find(([id]) => id === section)[1];

  return (
    <div className="platform-console">
      <header className="ops-header">
        <Brand />
        <span>Platform Admin</span>
        <button onClick={exit}>
          <LogOut size={16} /> Sign out
        </button>
      </header>
      <nav aria-label="Platform operations" className="ops-nav">
        {sections.map(([id, label, Icon]) => (
          <button
            key={id}
            aria-current={id === section ? "page" : undefined}
            onClick={() => navigate(id)}
          >
            <Icon size={17} aria-hidden="true" /> {label}
            {id === "issues" && issues?.length > 0 && (
              <span className="ops-badge" aria-hidden="true">
                {issues.length}
              </span>
            )}
          </button>
        ))}
      </nav>
      <main className="ops-main">
        {selection && (
          <button className="ops-back" onClick={() => navigate("schools")}>
            <ArrowLeft size={16} /> All schools
          </button>
        )}
        <div className="ops-title">
          <h1>{title}</h1>
          <button onClick={refresh} disabled={busy}>
            <RefreshCw size={16} /> {busy ? "Updating…" : "Refresh"}
          </button>
        </div>
        {error && (
          <p className="ops-state" role="alert">
            Could not load platform data. {readable(error)}
          </p>
        )}
        {!data && !error && (
          <p className="ops-state" role="status">
            Loading platform data…
          </p>
        )}
        {data && (
          <>
            {section === "overview" && (
              <Overview data={data} issues={issues} navigate={navigate} />
            )}
            {section === "schools" &&
              (selection ? (
                <SchoolSetup
                  key={selection}
                  schoolId={selection}
                  revision={revision}
                  refresh={refresh}
                />
              ) : (
                <Schools
                  schools={data.schools}
                  open={openSchool}
                  created={(school) => {
                    openSchool(school.id);
                    refresh();
                  }}
                />
              ))}
            {section === "issues" && (
              <Issues issues={issues} data={data} open={openSchool} />
            )}
            {section === "system" && (
              <System data={data} latency={snapshot.latency} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Overview({ data, issues, navigate }) {
  return (
    <>
      <dl className="ops-totals">
        <div>
          <dt>Schools</dt>
          <dd>{number.format(data.schools.length)}</dd>
        </div>
        <div>
          <dt>Sign-in accounts</dt>
          <dd>{number.format(data.accounts.total)}</dd>
        </div>
        <div>
          <dt>Active school users</dt>
          <dd>{number.format(data.active_members)}</dd>
        </div>
        <div>
          <dt>Student records</dt>
          <dd>{number.format(data.students)}</dd>
        </div>
      </dl>
      <div className="ops-columns">
        <section className="ops-panel">
          <div className="ops-panel-head">
            <h2>Account breakdown</h2>
          </div>
          <dl className="ops-rows">
            {Object.entries(roles).map(([role, label]) => (
              <div key={role}>
                <dt>{label}</dt>
                <dd>{number.format(data.roles[role] ?? 0)}</dd>
              </div>
            ))}
            <div>
              <dt>Platform owners</dt>
              <dd>{number.format(data.owner_accounts)}</dd>
            </div>
            <div>
              <dt>Accounts signed in over the last 24 hours</dt>
              <dd>{number.format(data.accounts.signed_in_24h)}</dd>
            </div>
            <div>
              <dt>Open invitations</dt>
              <dd>{number.format(data.pending_invites)}</dd>
            </div>
          </dl>
          <p className="ops-note">
            An active school user can have different roles across schools.
          </p>
        </section>
        <section className="ops-panel">
          <div className="ops-panel-head">
            <h2>Needs attention</h2>
            <button onClick={() => navigate("issues")}>View issues</button>
          </div>
          <dl className="ops-rows">
            <div>
              <dt>Schools with issues</dt>
              <dd>{number.format(issues.length)}</dd>
            </div>
            <div>
              <dt>Unverified accounts</dt>
              <dd>{number.format(data.accounts.unverified)}</dd>
            </div>
            <div>
              <dt>Notifications out of retries</dt>
              <dd>{number.format(data.notifications.exhausted)}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="ops-panel">
        <div className="ops-panel-head">
          <h2>Recent access changes</h2>
        </div>
        {data.recent_activity.length ? (
          <div className="ops-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Action</th>
                  <th scope="col">School</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_activity.map((item) => (
                  <tr key={item.id}>
                    <td>{actions[item.action]}</td>
                    <td>{item.name || item.code}</td>
                    <td>
                      <time dateTime={item.at}>
                        {timestamp.format(new Date(item.at))}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ops-state">
            School registrations and access changes will appear here.
          </p>
        )}
      </section>
    </>
  );
}

function Schools({ schools, open, created }) {
  const [search, setSearch] = useState("");
  const [register, setRegister] = useState(false);
  const matches = schools.filter((s) =>
    `${s.name ?? ""} ${s.code}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="ops-panel">
      <div className="ops-panel-head">
        <label className="ops-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Find school by name or ID"
            placeholder="Find school by name or ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="primary"
          onClick={() => setRegister(!register)}
          aria-expanded={register}
        >
          <Plus size={16} /> Register a school
        </button>
      </div>
      {register && (
        <Form
          button="Create school"
          action={(f) => rpc("erp_create_school", { p_name: f.name })}
          after={created}
        >
          <Input label="School name" name="name" maxLength={160} />
        </Form>
      )}
      {matches.length ? (
        <div className="ops-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">School</th>
                <th scope="col">Active users</th>
                <th scope="col">Students</th>
                <th scope="col">Invites</th>
                <th scope="col">Issues</th>
                <th scope="col">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {matches.map((s) => (
                <tr key={s.id}>
                  <th scope="row">
                    {s.name || "Unnamed school"}
                    <small>{s.code}</small>
                  </th>
                  <td>{s.active_users}</td>
                  <td>{s.students}</td>
                  <td>{s.pending_invites}</td>
                  <td>{schoolIssues(s).length}</td>
                  <td>
                    <button
                      onClick={() => open(s.id)}
                      aria-label={`Manage ${s.name || s.code}`}
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ops-state">
          {search
            ? "No schools match your search."
            : "Register a school to start inviting members."}
        </p>
      )}
    </section>
  );
}

function SchoolSetup({ schoolId, revision, refresh }) {
  const [ctx, setContext] = useState(null);
  const [view, setView] = useState("access");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    rpc("erp_platform_school", { p_school: schoolId }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setContext(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setContext(null);
          setError(readable(err));
        }
      });
    return () => controller.abort();
  }, [schoolId, revision]);
  if (error)
    return (
      <p role="alert" className="ops-state">
        {error}
      </p>
    );
  if (!ctx)
    return (
      <p role="status" className="ops-state">
        Loading school setup…
      </p>
    );
  return (
    <section className="ops-panel ops-setup">
      <nav aria-label="School setup" className="ops-subnav">
        <button
          aria-current={view === "access" ? "page" : undefined}
          onClick={() => setView("access")}
        >
          Member access
        </button>
        <button
          aria-current={view === "register" ? "page" : undefined}
          onClick={() => setView("register")}
        >
          Classes &amp; students
        </button>
      </nav>
      {view === "access" ? (
        <SchoolAccess ctx={ctx} refreshVersion={revision} onChanged={refresh} />
      ) : (
        <SchoolDirectory ctx={ctx} onRefresh={refresh} refresh={revision} />
      )}
    </section>
  );
}

function Issues({ issues, data, open }) {
  return (
    <>
      {data.accounts.unverified > 0 && (
        <p className="ops-state">
          {number.format(data.accounts.unverified)} sign-in accounts still need
          to verify their email.
        </p>
      )}
      <section className="ops-panel">
        <div className="ops-panel-head">
          <h2>Affected schools</h2>
        </div>
        {issues.length ? (
          <div className="ops-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">School</th>
                  <th scope="col">Detected issues</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {issues.map(({ school, reasons }) => (
                  <tr key={school.id}>
                    <th scope="row">
                      {school.name || "Unnamed school"}
                      <small>{school.code}</small>
                    </th>
                    <td>
                      <ul className="ops-issue-list">
                        {reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      <button
                        onClick={() => open(school.id)}
                        aria-label={`Manage ${school.name || school.code}`}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ops-state">
            No school onboarding or notification issues detected.
          </p>
        )}
      </section>
    </>
  );
}

function System({ data, latency }) {
  return (
    <div className="ops-columns">
      <section className="ops-panel">
        <div className="ops-panel-head">
          <h2>API connection</h2>
        </div>
        <dl className="ops-rows">
          <div>
            <dt>Database read</dt>
            <dd className="ops-ok">Responding</dd>
          </div>
          <div>
            <dt>Browser round trip</dt>
            <dd>{latency} ms</dd>
          </div>
          <div>
            <dt>Last successful check</dt>
            <dd>
              <time dateTime={data.checked_at}>
                {timestamp.format(new Date(data.checked_at))}
              </time>
            </dd>
          </div>
          <div>
            <dt>Backend</dt>
            <dd className="ops-host">{backendOrigin}</dd>
          </div>
        </dl>
        <p className="ops-note">Refresh to check the connection again.</p>
      </section>
      <section className="ops-panel">
        <div className="ops-panel-head">
          <h2>Push notification queue</h2>
        </div>
        <dl className="ops-rows">
          <div>
            <dt>Registered device tokens</dt>
            <dd>{number.format(data.registered_devices)}</dd>
          </div>
          <div>
            <dt>Outstanding</dt>
            <dd>{number.format(data.notifications.outstanding)}</dd>
          </div>
          <div>
            <dt>Overdue for processing</dt>
            <dd>{number.format(data.notifications.overdue)}</dd>
          </div>
          <div>
            <dt>Retrying delivery</dt>
            <dd>{number.format(data.notifications.retrying)}</dd>
          </div>
          <div>
            <dt>Out of retries</dt>
            <dd>{number.format(data.notifications.exhausted)}</dd>
          </div>
        </dl>
        <p className="ops-note">
          Queue state from the database. Delivery depends on the push
          dispatcher.
        </p>
      </section>
    </div>
  );
}
