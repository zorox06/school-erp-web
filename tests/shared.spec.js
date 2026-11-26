import { test as base, expect } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { session } from "./session.js";
const migrations =
  process.env.SCHOOL_ERP_MIGRATIONS ||
  path.resolve("tests/contract/migrations");
const test = base.extend({
  tenant: async ({}, use) => {
    const sql = new PGlite();
    const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
    const school = id(1),
      teacher = id(2),
      parent = id(3),
      child = id(4),
      classId = id(5);
    try {
      await sql.exec(
        `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth,public to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated,service_role;grant select,insert on storage.objects to authenticated;`,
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
      const owner = id(70),
        invited = id(71);
      await sql.query(
        "insert into auth.users values ($1,'owner@test.invalid',now()),($2,'member@test.invalid',now())",
        [owner, invited],
      );
      await sql.query("insert into erp_platform_owners values($1)", [owner]);
      const calls = {
        erp_audit_page: [
          "select erp_audit_page($1,$2,$3) value",
          ["p_school", "p_before", "p_limit"],
        ],
        erp_principal_summary: [
          "select erp_principal_summary($1) value",
          ["p_school"],
        ],
        erp_create_school: ["select erp_create_school($1) value", ["p_name"]],
        erp_school_access: ["select erp_school_access($1) value", ["p_school"]],
        erp_issue_enrollment: [
          "select erp_issue_enrollment($1,$2,$3) value",
          ["p_school", "p_email", "p_role"],
        ],
        erp_accept_enrollment: [
          "select erp_accept_enrollment($1,$2,$3) value",
          ["p_code", "p_token", "p_name"],
        ],
        erp_set_access: [
          "select erp_set_access($1,$2,$3) value",
          ["p_school", "p_id", "p_action"],
        ],
        erp_student_directory: [
          "select erp_student_directory($1,$2,$3,$4) value",
          ["p_school", "p_class", "p_search", "p_after"],
        ],
        erp_student_details: [
          "select erp_student_details($1,$2) value",
          ["p_school", "p_student"],
        ],
        erp_add_roster_record: [
          "select erp_add_roster_record($1,$2,$3,$4) value",
          ["p_school", "p_name", "p_class", "p_roll"],
        ],

        erp_platform_overview: ["select erp_platform_overview() value", []],
        erp_platform_school: [
          "select erp_platform_school($1) value",
          ["p_school"],
        ],
        erp_web_entry: ["select erp_web_entry() value", []],
        erp_school_context: [
          "select erp_school_context($1) value",
          ["p_school"],
        ],
        mobile_context: ["select mobile_context() value", []],
        erp_workspace: [
          "select erp_workspace($1,$2) value",
          ["p_school", "p_child"],
        ],
        erp_notices: [
          "select erp_notices($1,$2) value",
          ["p_school", "p_child"],
        ],
        erp_write: [
          "select erp_write($1,$2,$3,$4::jsonb) value",
          ["p_school", "p_kind", "p_operation", "p_payload"],
        ],
      };
      const connect = async (page, user) => {
        await page.route("**/rest/v1/rpc/*", async (route) => {
          const name = route.request().url().split("/").pop(),
            [query, keys] = calls[name];
          const body = route.request().postDataJSON();
          try {
            const data = await as(
              user,
              query,
              keys.map((k) =>
                k === "p_payload" ? JSON.stringify(body[k]) : (body[k] ?? null),
              ),
            );
            await route.fulfill({
              contentType: "application/json",
              body: JSON.stringify(data ?? null),
            });
          } catch (error) {
            await route.fulfill({
              status: 403,
              json: { code: error.code, message: error.message },
            });
          }
        });
        await session(page, user);
      };
      await use({
        connect,
        owner,
        invited,
        id,
        teacher,
        parent,
        child,
        school,
        as,
      });
    } finally {
      await sql.close();
    }
  },
});
test("website and mobile calls read each other’s writes through the mobile migrations", async ({
  page,
  tenant,
}) => {
  const { connect, id, teacher, parent, child, school, as } = tenant;
  await connect(page, teacher);
  await page.getByRole("button",{name:"Classes",exact:true}).click();
  await page
    .getByRole("navigation",{name:"Classes sections"})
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
  expect(mobile.homework.find((r) => r.title === "Web assignment")?.body).toBe(
    "Read chapter three.",
  );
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
});
test("owner registers a school, enrols a student and controls principal access", async ({
  page,
  browser,
  tenant,
}) => {
  test.setTimeout(90000);
  const { connect, owner, invited } = tenant;
  await connect(page, owner);
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(
    page.getByText("Sign-in accounts", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Homework", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("navigation", { name: "Platform operations" })
    .getByRole("button", { name: "Issues", exact: true })
    .click();
  await expect(page.getByText("No active principal")).toBeVisible();
  await page.getByRole("button", { name: "System", exact: true }).click();
  await expect(page.getByText("Responding", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Schools", exact: true }).click();
  await page.getByRole("button", { name: "Register a school" }).click();

  await page.getByLabel("School name").fill("New Valley School");
  await page
    .getByRole("button", { name: "Create school", exact: true })
    .click();
  await page.getByRole("button", { name: "Classes & students" }).click();
  await page.getByText("Manage class register").click();
  await page.getByLabel("Class name", { exact: true }).fill("Grade 4");
  await page.getByRole("button", { name: "Add class", exact: true }).click();
  await expect(page.getByLabel("Student class")).toContainText("Grade 4");
  await page.getByLabel("Student name").fill("Taylor");
  await page.getByRole("button", { name: "Add student", exact: true }).click();
  await expect(page.getByRole("button", { name: /Taylor/ })).toBeVisible();
  await page.getByRole("button", { name: "Member access" }).click();
  await page.getByLabel("Member email").fill("member@test.invalid");
  await page.getByRole("button", { name: "Create invitation" }).click();
  const dialog = page.getByRole("dialog");
  const code = await dialog.getByLabel("School ID").inputValue();
  const key = await dialog.getByLabel("Activation key").inputValue();
  await dialog.getByRole("button", { name: "Done" }).click();
  const member = await browser.newPage();
  try {
    await connect(member, invited);
    await member.getByRole("button", { name: "Use an invitation" }).click();
    await member.getByLabel("School ID", { exact: true }).fill(code);
    await member.getByLabel("Activation key").fill(key);
    await member.getByLabel("Your name").fill("Alex Principal");
    await member.getByRole("button", { name: "Activate access" }).click();
    await member.getByRole("button", { name: "Campus",exact:true }).click();
    await member.getByRole("button", { name: /Taylor/ }).click();
    await expect(member.getByRole("dialog")).toContainText("Fee statements");
    await expect(
      member.getByRole("button", { name: "Member access" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page
      .getByRole("button", { name: "Revoke access", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Revoke access", exact: true })
      .click();
    await expect(page.getByText(/member@test.invalid.*Revoked/)).toBeVisible();
    await member.reload();
    await expect(
      member.getByRole("heading", { name: "Waiting for school access" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Restore access", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Restore access", exact: true })
      .click();
    await expect(page.getByText(/member@test.invalid.*Active/)).toBeVisible();
    await member.reload();
    await expect(
      member.getByRole("heading", { name: "Pulse" }),
    ).toBeVisible();
    const navigation = member.getByRole("navigation", { name: "Workspace" });
    await expect(
      navigation.getByRole("link", { name: "Platform admin" }),
    ).toHaveCount(0);
    await navigation.getByRole("button", { name: "Pulse",exact:true }).click();
    await expect(
      member.getByRole("heading", { name: "Daily register" }),
    ).toBeVisible();
    await expect(
      member.getByRole("heading", { name: "Leave requests" }),
    ).toBeVisible();
    await member.getByRole("button", { name: "Audit history" }).click();
    await expect(
      member.getByRole("region", { name: "Audit history" }),
    ).toBeVisible();
  } finally {
    await member.close();
  }
});
