import { createClient } from "@supabase/supabase-js";
import config from "./backend.public.json";
const url = import.meta.env.VITE_SUPABASE_URL || config.url;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || config.key;
export const backendOrigin = new URL(url).origin;
if (!key.startsWith("sb_publishable_") || new URL(url).protocol !== "https:")
  throw Error("Invalid public school configuration");
export const db = createClient(url, key, {
  auth: {
    storage: {
      getItem: (k) =>
        (k.endsWith("-code-verifier") ? localStorage : sessionStorage).getItem(
          k,
        ),
      setItem: (k, v) =>
        (k.endsWith("-code-verifier") ? localStorage : sessionStorage).setItem(
          k,
          v,
        ),
      removeItem: (k) =>
        (k.endsWith("-code-verifier")
          ? localStorage
          : sessionStorage
        ).removeItem(k),
    },
    flowType: "pkce",
  },
});
export async function rpc(name, params = {}, signal) {
  let query = db.rpc(name, params);
  if (signal) query = query.abortSignal(signal);
  const { data, error, status } = await query;
  if (error) throw requestError(error, status);
  return data;
}

// Older deployments may not yet have the operation-aware notice function.
// Only fall back when PostgREST confirms it never ran the requested function.
export async function publishNotice(op, args) {
  if (op.uncertain)
    throw Error(
      "Check the noticeboard before publishing again. Delivery could not be confirmed.",
    );
  try {
    return await rpc("erp_publish_notice", { ...args, p_operation: op.id });
  } catch (error) {
    if (error.code !== "PGRST202") throw error;
    try {
      return await rpc("erp_publish_notice", args);
    } catch (legacyError) {
      if (!legacyError.transient) throw legacyError;
      op.uncertain = true;
      throw Error(
        "Check the noticeboard before publishing again. Delivery could not be confirmed.",
      );
    }
  }
}

// The initial RPCs cap each collection at 100. Read additional data with the
// signed-in user's existing row policies, advancing by a stable primary key.
async function readPages(table, fields, scope, signal) {
  const rows = [];
  let after;
  for (;;) {
    let query = db
      .from(table)
      .select(fields)
      .match(scope)
      .order("id")
      .limit(100);
    if (after) query = query.gt("id", after);
    if (signal) query = query.abortSignal(signal);
    const { data, error, status } = await query;
    if (error) throw requestError(error, status);
    rows.push(...data);
    if (data.length < 100) return rows;
    after = data.at(-1).id;
  }
}

function requestError(error, status) {
  return Object.assign(error, {
    transient:
      error.code !== "42501" &&
      (status === 0 || status === 408 || status === 429 || status >= 500),
  });
}

async function completeLists(ctx, child, work, signal) {
  let invoices = ctx.invoices || [];
  let leaves = work.leaves || [];
  const school_id = ctx.school_id;
  if (child && invoices.length >= 100) {
    const records = await readPages(
      "school_content",
      "id,title,status,description,date,category,data,created_at",
      { school_id, kind: "invoice" },
      signal,
    );
    invoices = records
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(({ data, ...record }) => ({ ...data, ...record }));
  }
  if (
    leaves.length >= 100 &&
    (child || ["teacher", "admin", "principal"].includes(ctx.role))
  ) {
    const records = await readPages(
      "erp_leave_requests",
      "*,student:erp_students(name)",
      child ? { school_id, student_id: child } : { school_id },
      signal,
    );
    leaves = records
      .map(({ student, ...row }) => ({ ...row, student_name: student?.name }))
      .sort(
        (a, b) =>
          Number(b.status === "pending") - Number(a.status === "pending") ||
          b.created_at.localeCompare(a.created_at),
      );
  }
  return {
    leaves,
    invoices: invoices.filter(
      (i) =>
        child && (i.student_id || i.child_id || i.data?.child_id) === child,
    ),
  };
}

export async function workspace(ctx, child, signal) {
  const params = { p_school: ctx.school_id, p_child: child };
  const [work, notices, summary] = await Promise.all([
    rpc("erp_workspace", params, signal),
    rpc("erp_notices", params, signal),
    ["principal", "admin"].includes(ctx.role)
      ? rpc(
          "erp_principal_summary",
          {
            p_school: ctx.school_id,
            p_day: new Date().toLocaleDateString("sv-SE"),
          },
          signal,
        )
      : null,
  ]);
  return {
    ...work,
    notices,
    summary,
    ...(await completeLists(ctx, child, work, signal)),
  };
}
export async function attachment(school, id) {
  const item = await rpc("erp_asset_access", { p_school: school, p_asset: id });
  const { data, error } = await db.storage
    .from("school-files")
    .download(item.path);
  if (error) throw error;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download =
    "School attachment." +
    ({ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }[
      item.mime
    ] || "bin");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export async function upload(school, kind, linked, file, id) {
  if (
    !["image/jpeg", "image/png", "application/pdf"].includes(file.type) ||
    !file.size ||
    file.size > 10485760
  )
    throw Error("Choose a JPEG, PNG or PDF under 10 MB.");
  const path = await rpc("erp_reserve_asset", {
    p_school: school,
    p_kind: kind,
    p_asset: id,
    p_linked: linked,
    p_bytes: file.size,
    p_mime: file.type,
  });
  const { error } = await db.storage
    .from("school-files")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error && String(error.statusCode) !== "409") throw error;
  await rpc("erp_finish_asset", { p_school: school, p_asset: id });
}
export function readable(error) {
  if (error?.code === "42501")
    return "Your account no longer has access to this record. Refresh your workspace.";
  return error instanceof Error &&
    (error.message.startsWith("Choose a") ||
      error.message.startsWith("Check the noticeboard"))
    ? error.message
    : "The school service could not complete this request. Check your connection and try again.";
}
