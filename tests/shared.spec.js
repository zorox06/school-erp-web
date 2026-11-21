import { test, expect } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { session } from "./session.js";
const migrations = process.env.SCHOOL_ERP_MIGRATIONS;
test("website and mobile calls read each other’s writes through the mobile migrations", async ({
  page,
}) => {
  test.skip(
    !migrations,
    "Set SCHOOL_ERP_MIGRATIONS to the mobile repository migration directory.",
  );
  test.setTimeout(60000);
  const sql = new PGlite();
  const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  const school = id(1),
    teacher = id(2),
    parent = id(3),
    child = id(4),
    classId = id(5);
  try {
    await sql.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth,public to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;`,
    );
    for (const file of (await readdir(migrations))
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await sql.exec(await readFile(path.join(migrations, file), "utf8"));
    await sql.query("insert into auth.users values($1),($2)", [
      teacher,
      parent,
    ]);
    await sql.query("insert into schools(id,name) values($1,$2)", [
      school,
      "Testing School",
    ]);
    await sql.query(
      "insert into school_memberships(school_id,user_id,role,active) values($1,$2,'teacher',true),($1,$3,'parent',true)",
      [school, teacher, parent],
    );
    await sql.query(
      "insert into school_content(id,school_id,kind,title) values($1,$2,'class','Grade 7')",
      [classId, school],
    );
    await sql.query(
      "insert into erp_students(id,school_id,name) values($1,$2,'Test student')",
      [child, school],
    );
    await sql.query("insert into erp_class_students values($1,$2,$3)", [
      school,
      classId,
      child,
    ]);
    await sql.query("insert into erp_class_teachers values($1,$2,$3)", [
      school,
      classId,
      teacher,
    ]);
    await sql.query("insert into erp_guardians values($1,$2,$3)", [
      school,
      child,
      parent,
    ]);
    const as = async (user, statement, params = []) =>
      sql.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          user,
        ]);
        await tx.exec("set local role authenticated");
        return (await tx.query(statement, params)).rows[0].value;
      });
    const calls = {
      mobile_context: ["select mobile_context() value", []],
      erp_workspace: [
        "select erp_workspace($1,$2) value",
        ["p_school", "p_child"],
      ],
      erp_notices: ["select erp_notices($1,$2) value", ["p_school", "p_child"]],
      erp_write: [
        "select erp_write($1,$2,$3,$4::jsonb) value",
        ["p_school", "p_kind", "p_operation", "p_payload"],
      ],
    };
    await page.route("**/rest/v1/rpc/*", async (route) => {
      const name = route.request().url().split("/").pop(),
        [query, keys] = calls[name];
      const body = route.request().postDataJSON();
      const data = await as(
        teacher,
        query,
        keys.map((k) =>
          k === "p_payload" ? JSON.stringify(body[k]) : body[k],
        ),
      );
      await route.fulfill({ json: data });
    });
    await session(page, teacher);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Homework", exact: true })
      .click();
    await page.getByRole("button", { name: "Publish homework" }).click();
    await page.getByLabel("Title", { exact: true }).fill("Web assignment");
    await page.getByLabel("Instructions").fill("Read chapter three.");
    await page.getByLabel("Due date").fill("2027-01-25T15:00");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Web assignment")).toBeVisible();
    const mobile = await as(parent, "select erp_workspace($1,$2) value", [
      school,
      child,
    ]);
    expect(
      mobile.homework.find((r) => r.title === "Web assignment")?.body,
    ).toBe("Read chapter three.");
    await as(parent, "select erp_write($1,$2,$3,$4::jsonb) value", [
      school,
      "leave",
      id(8),
      JSON.stringify({
        student_id: child,
        starts_on: "2027-01-25",
        ends_on: "2027-01-25",
        reason: "Family appointment",
      }),
    ]);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Leave requests" })
      .click();
    await page.getByRole("button", { name: "Refresh" }).click();
    await page.getByRole("button", { name: /Test student/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Family appointment");
  } finally {
    await page.close();
    await sql.close();
  }
});
