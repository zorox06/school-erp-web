import React, { useEffect, useState } from "react";
import { rpc, readable } from "./backend";
export function Leadership({ ctx, summary, edit }) {
  const [rows, setRows] = useState([]),
    [more, setMore] = useState(true),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  async function history() {
    setBusy(true);
    setErr("");
    try {
      const batch = await rpc("erp_audit_page", {
        p_school: ctx.school_id,
        p_before: rows.at(-1)?.id || null,
        p_limit: 40,
      });
      setMore(batch.length === 40);
      setRows([...rows, ...batch]);
    } catch (e) {
      setErr(readable(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    history();
  }, [ctx.school_id]);
  return (
    <section>
      <h2>Daily register</h2>
      <p className="banner">
        Students recorded {summary?.recorded_students ?? 0} of{" "}
        {summary?.total_students ?? 0}. Staff recorded{" "}
        {summary?.staff_recorded ?? 0} of {summary?.staff_total ?? 0}.
      </p>
      {summary?.absent_teachers?.map((t) => (
        <p key={t.id}>
          {t.name || "Staff member"} · {t.status}
        </p>
      ))}
      <div className="tools">
        <button onClick={() => edit("staff_attendance")}>
          Record teacher attendance
        </button>
        <button onClick={() => edit("emergency")}>
          Create emergency notice
        </button>
      </div>
      <h2>Audit history</h2>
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
      {more && (
        <button disabled={busy} onClick={history}>
          {busy ? "Loading…" : "Load audit events"}
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </section>
  );
}
