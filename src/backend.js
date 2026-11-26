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
  const { data, error } = await query;
  if (error) throw error;
  return data;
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
    invoices: (ctx.invoices || []).filter(
      (i) =>
        child && (i.student_id || i.child_id || i.data?.child_id) === child,
    ),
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
  return error instanceof Error && error.message.startsWith("Choose a")
    ? error.message
    : "The school service could not complete this request. Check your connection and try again.";
}
