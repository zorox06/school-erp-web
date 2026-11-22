import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const project = fileURLToPath(new URL("../", import.meta.url));
const mobile = resolve(process.argv[2] || join(project, "../school-erp"));
const sync = process.argv[3] === "--sync";
const read = (p) =>
  readFile(p, "utf8").then((s) =>
    s.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n"),
  );
const cfg = JSON.parse(await read(join(mobile, "config/build.public.json")));
if (
  !String(cfg.SUPABASE_PUBLISHABLE_KEY).startsWith("sb_publishable_") ||
  !/^https:\/\//.test(cfg.SUPABASE_URL)
)
  throw Error("Expected a public mobile project configuration");
const local = JSON.parse(await read(join(project, "src/backend.public.json")));
if (
  local.url !== cfg.SUPABASE_URL ||
  local.key !== cfg.SUPABASE_PUBLISHABLE_KEY
) {
  if (!sync) throw Error("Shared Supabase configuration differs");
  await writeFile(
    join(project, "src/backend.public.json"),
    JSON.stringify(
      { url: cfg.SUPABASE_URL, key: cfg.SUPABASE_PUBLISHABLE_KEY },
      null,
      2,
    ) + "\n",
  );
}
const source = join(mobile, "supabase/migrations"),
  target = join(project, "tests/contract/migrations");
const names = (await readdir(source)).filter((n) => n.endsWith(".sql")).sort();
if (!names.length) throw Error("No mobile migrations found");
if (sync) await mkdir(target, { recursive: true });
const extra = (await readdir(target)).filter(
  (n) => n.endsWith(".sql") && !names.includes(n),
);
if (extra.length)
  throw Error("Unexpected historical migration(s): " + extra.join(", "));
for (const [src, dst] of [
  ...names.map((n) => [join(source, n), join(target, n)]),
  [
    join(mobile, "test/fixtures/fees.json"),
    join(project, "tests/contract/fees.json"),
  ],
]) {
  const wanted = await read(src);
  const current = await read(dst).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (current === wanted) continue;
  if (!sync) throw Error("Shared contract differs: " + dst);
  await mkdir(dirname(dst), { recursive: true });
  await writeFile(dst, wanted);
}
console.log(
  "Verified shared public configuration, " +
    names.length +
    " migrations and fee examples.",
);
