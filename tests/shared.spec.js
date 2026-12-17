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
        erp_set_assignment: [
          "select erp_set_assignment($1,$2,$3,$4) value",
          ["p_school", "p_member", "p_target", "p_kind"],
        ],
        erp_sync_attendance: [
          "select erp_sync_attendance($1,$2::jsonb) value",
          ["p_school", "p_changes"],
        ],
        erp_roster: [
          "select erp_roster($1,$2,$3) value",
          ["p_school", "p_class", "p_after"],
        ],
        erp_grade_page: [
          "select erp_grade_page($1,$2,$3) value",
          ["p_school", "p_assessment", "p_after"],
        ],
        erp_attendance_delta: [
          "select erp_attendance_delta($1,$2) value",
          ["p_school", "p_cursor"],
        ],
        erp_publish_notice: [
          "select erp_publish_notice($1,$2,$3,$4,$5) value",
          ["p_school", "p_title", "p_body", "p_important", "p_operation"],
        ],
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
                k === "p_payload" || k === "p_changes"
                  ? JSON.stringify(body[k])
                  : (body[k] ?? null),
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
        // Only the HTTP adapter is simulated. Exercise the same signed-in
        // PostgreSQL roles and row policies as a PostgREST page.
        await page.route(
          /\/rest\/v1\/(school_content|erp_leave_requests)\?/,
          async (route) => {
            const url = new URL(route.request().url()),
              p = url.searchParams;
            const invoices = url.pathname.endsWith("school_content");
            const statement = invoices
              ? "select coalesce(jsonb_agg(t),'[]'::jsonb) value from (select * from school_content where school_id=$1 and id>$2 and kind='invoice' order by id limit 100) t"
              : "select coalesce(jsonb_agg(t),'[]'::jsonb) value from (select l.*,jsonb_build_object('name',s.name) student from erp_leave_requests l join erp_students s on s.id=l.student_id where l.school_id=$1 and l.id>$2 and ($3::uuid is null or l.student_id=$3) order by l.id limit 100) t";
            const args = [
              p.get("school_id").slice(3),
              p.get("id")?.slice(3) || id(0),
            ];
            if (!invoices) args.push(p.get("student_id")?.slice(3) || null);
            await route.fulfill({ json: await as(user, statement, args) });
          },
        );
        await page.route("**/rest/v1/erp_attendance?*", async (route) => {
          const p = new URL(route.request().url()).searchParams;
          const students = p.get("student_id");
          const rows = await as(
            user,
            "select coalesce(jsonb_agg(a),'[]'::jsonb) value from erp_attendance a where school_id=$1 and day=$2 and student_id=any($3::uuid[])",
            [
              p.get("school_id").slice(3),
              p.get("day").slice(3),
              students.slice(4, -1).split(","),
            ],
          );
          await route.fulfill({ json: rows });
        });
        await session(page, user);
      };
      await use({
        sql,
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
  await page.getByRole("button", { name: "Classes", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Classes sections" })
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
    await member.getByRole("button", { name: "Campus", exact: true }).click();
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
    await expect(member.getByRole("heading", { name: "Pulse" })).toBeVisible();
    const navigation = member.getByRole("navigation", { name: "Workspace" });
    await expect(
      navigation.getByRole("link", { name: "Platform admin" }),
    ).toHaveCount(0);
    await navigation
      .getByRole("button", { name: "Pulse", exact: true })
      .click();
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

// Each test uses a fresh PGlite school. These assertions describe the intended behavior.
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function nav(page, name) {
  const group = {
    Fees: "School",
    Messages: "Inbox",
    Assessments: "Marks",
    Noticeboard: "Today",
    Homework: "Classes",
    "Leave requests": "Classes",
  }[name];
  await button(
    page.getByRole("navigation", { name: "Workspace" }),
    group,
  ).click();
  if (group !== "Inbox")
    await button(
      page.getByRole("navigation", { name: group + " sections" }),
      name,
    ).click();
}
async function refreshWhileEditing(page, tenant) {
  await tenant.sql.query("insert into profiles values ($1, 'Refreshed')", [
    tenant.teacher,
  ]);
  await page.clock.fastForward(61000);
  await expect(page.locator('[title="Refreshed"]')).toHaveCount(1);
}

test("review | fee total includes unpaid invoices outside the first 100", async ({
  page,
  tenant,
}) => {
  const { sql, parent, school, child, connect } = tenant;
  await sql.query(
    `insert into school_content(school_id,kind,title,status,data,created_at)
    select $1, 'invoice', 'Fee '||n, case when n=1 then 'open' else 'paid' end,
      jsonb_build_object('student_id',$2::text,'currency','INR','amount','500'),
      now() - (101-n)*interval '1 day' from generate_series(1,101) n`,
    [school, child],
  );
  await connect(page, parent);
  await nav(page, "Fees");
  await expect(page.getByText(/Outstanding balance/)).toBeVisible();
  expect(await page.getByText(/Outstanding balance/).innerText()).toContain(
    "INR 500",
  );
});

test("review | refresh keeps the intended recipient when contacts change order", async ({
  page,
  tenant,
}) => {
  const { teacher, parent, school, id, connect, sql, as } = tenant;
  await sql.query(
    "insert into school_memberships(school_id,user_id,role,active) values ($1,$2,'parent',true)",
    [school, tenant.invited],
  );
  await sql.query(
    "insert into erp_students(id,school_id,name) values ($1,$2,'Second pupil')",
    [id(9), school],
  );
  await sql.query("insert into erp_class_students values ($1,$2,$3)", [
    school,
    id(5),
    id(9),
  ]);
  await sql.query("insert into erp_guardians values ($1,$2,$3)", [
    school,
    id(9),
    tenant.invited,
  ]);
  await sql.query("insert into profiles values ($1,'Amy'),($2,'Ben')", [
    parent,
    tenant.invited,
  ]);
  await page.clock.install();
  await connect(page, teacher);
  await nav(page, "Messages");
  await button(page, "Send message").click();
  const recipient = page.locator('select[name="contact"]');
  await recipient.selectOption({ label: "Amy · Test student" });
  const before = await recipient.locator("option").allTextContents();
  await page.locator('textarea[name="body"]').fill("Test note for Amy");
  // The SQL contact list has no ordering guarantee. Simulate the other valid order.
  await page.route("**/rpc/erp_workspace", async (route) => {
    const data = await as(teacher, "select erp_workspace($1) value", [school]);
    data.contacts.sort(
      (a, b) =>
        before.findIndex((v) => v.startsWith(b.name)) -
        before.findIndex((v) => v.startsWith(a.name)),
    );
    await route.fulfill({ json: data });
  });
  await refreshWhileEditing(page, tenant);
  await button(page, "Save").click();
  await expect(page.getByText("Saved to your school workspace.")).toBeVisible();
  const actual = await sql.query("select family_id from erp_conversations");
  expect(actual.rows.map((r) => r.family_id)).toEqual([parent]);
});

test("review | an open grade draft cannot overwrite a newer mark on refresh", async ({
  page,
  tenant,
}) => {
  const { teacher, school, child, id, connect, sql, as } = tenant;
  const write = (kind, n, data) =>
    as(teacher, "select erp_write($1,$2,$3,$4::jsonb) value", [
      school,
      kind,
      id(n),
      JSON.stringify(data),
    ]);
  await write("assessment", 21, {
    class_id: id(5),
    subject: "Math",
    title: "Quiz",
    max_score: 100,
    exam_at: "2027-01-15T12:00:00Z",
  });
  const grade = { student_id: child, assessment_id: id(21) };
  await write("grade", 22, { ...grade, expected_version: 0, score: 60 });
  await page.clock.install();
  await connect(page, teacher);
  await nav(page, "Assessments");
  await page.getByText("Quiz", { exact: true }).click();
  await button(page, "Record mark").click();
  await expect(page.locator('select[name="student_id"]')).toHaveValue(child);
  await page.locator('[name="score"]').fill("75");
  const mobile = await write("grade", 23, {
    ...grade,
    expected_version: 1,
    score: 90,
  });
  expect(mobile.conflict).toBe(false);
  await refreshWhileEditing(page, tenant);
  const response = page.waitForResponse("**/rpc/erp_write");
  await button(page, "Save").click();
  await response;
  const actual = await sql.query("select score::int, version from erp_grades");
  expect(actual.rows).toEqual([{ score: 90, version: 2 }]);
});

test("review | retry after a lost notice response publishes only once", async ({
  page,
  tenant,
}) => {
  const { teacher, connect, sql } = tenant;
  await connect(page, teacher);
  await nav(page, "Noticeboard");
  await button(page, "Publish notice").click();
  await page.locator('input[name="title"]').fill("Library hours");
  await page.locator('textarea[name="body"]').fill("Open from nine");
  // Fail the HTTP response only after the first transaction has committed.
  await page.route(
    "**/rpc/erp_publish_notice",
    async (route) => {
      const payload = route.request().postDataJSON();
      await tenant.as(
        teacher,
        "select erp_publish_notice($1,$2,$3,$4,$5) value",
        [
          payload.p_school,
          payload.p_title,
          payload.p_body,
          payload.p_important,
          payload.p_operation,
        ],
      );
      await route.fulfill({ status: 504, json: { message: "Timeout" } });
    },
    { times: 1 },
  );
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await button(page, "Save").click();
  await expect(page.getByText("Saved to your school workspace.")).toBeVisible();
  const rows = await sql.query(
    "select count(*)::int as notices from erp_notices",
  );
  const alerts = await sql.query(
    "select count(*)::int as alerts from erp_notification_outbox where category='notice'",
  );
  expect([rows.rows[0].notices, alerts.rows[0].alerts]).toEqual([1, 1]);
});

test("review | temporary background failure preserves unsaved homework", async ({
  page,
  tenant,
}) => {
  await page.clock.install();
  await tenant.connect(page, tenant.teacher);
  await nav(page, "Homework");
  await button(page, "Publish homework").click();
  const instructions = page.locator('textarea[name="body"]');
  await instructions.fill("Read chapter seven");
  await page.route(
    "**/rpc/erp_notices",
    (r) => r.fulfill({ status: 503, json: { message: "Unavailable" } }),
    { times: 1 },
  );
  await page.clock.fastForward(61000);
  await expect(page.locator('[role="alert"]')).toHaveCount(1);
  expect(
    await instructions.evaluateAll((nodes) => nodes.map((n) => n.value)),
  ).toEqual(["Read chapter seven"]);
});

test("review | family linking cannot save an old student after a failed search", async ({
  page,
  tenant,
}) => {
  await tenant.sql.exec("delete from erp_guardians");
  await tenant.connect(page, tenant.owner);
  await button(page, "Schools").click();
  await button(page, "Manage Testing School").click();
  await button(page, "Link children").click();
  const target = page.locator('select[name="target"]');
  await expect(target).toContainText("Test student");
  await page.route("**/rpc/erp_student_directory", (r) =>
    r.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page
    .getByLabel("Find student by name or roll number")
    .fill("Another pupil");
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  const save = button(page, "Save assignment");
  if (await save.isEnabled()) {
    const response = page.waitForResponse("**/rpc/erp_set_assignment");
    await save.click();
    expect((await response).ok()).toBe(true);
  }
  const result = await tenant.sql.query("select student_id from erp_guardians");
  expect(result.rows).toEqual([]);
});

test("review | a pending leave request stays reachable after 100 newer decisions", async ({
  page,
  tenant,
}) => {
  const { sql, school, parent, child, connect, teacher } = tenant;
  await sql.query(
    `insert into erp_leave_requests(id,school_id,student_id,author_id,starts_on,ends_on,reason,status,created_at)
     select gen_random_uuid(),$1,$2,$3,current_date,current_date,'Request '||n,
     case when n=1 then 'pending' else 'approved' end,now()-(101-n)*interval '1 minute'
     from generate_series(1,101) n`,
    [school, child, parent],
  );
  await connect(page, teacher);
  await nav(page, "Leave requests");
  const records = page.getByRole("button", { name: /Test student/ });
  await expect(records.first()).toBeVisible();
  const more = button(page, "Load more");
  if (await more.isVisible()) {
    await more.click();
    await expect(records).toHaveCount(101);
  }
  expect(await records.filter({ hasText: "pending" }).count()).toBe(1);
});
test("register switches stage marks, survive refresh and sync only on save", async ({
  page,
  tenant,
}) => {
  const { connect, teacher, parent, school, as } = tenant;
  await connect(page, teacher);
  await button(page, "Classes").click();
  await button(page, "Attendance").click();
  const toggle = page.getByRole("switch", { name: "Present for Test student" });
  const save = button(page, "Save attendance");
  const status = page.getByLabel("Status for Test student");
  await expect(status).toHaveValue("");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.getByLabel("Register date")).toBeDisabled();
  await button(page, "Refresh").click();
  await expect(button(page, "Refresh")).toBeEnabled();
  await expect(toggle).toBeChecked();
  const family = () =>
    as(parent, "select erp_attendance_delta($1,null) value", [school]);
  expect((await family()).records).toHaveLength(0);
  await toggle.click();
  await expect(status).toHaveValue("absent");
  await page.getByLabel("Reason for Test student").selectOption("sick");
  await button(page, "Discard").click();
  await expect(status).toHaveValue("");
  await button(page, "Mark remaining present").click();
  await save.click();
  await expect(page.getByText("Attendance saved.")).toBeVisible();
  expect((await family()).records[0].status).toBe("present");
  await expect(toggle).toBeEnabled();
  await toggle.click();
  await expect(status).toHaveValue("absent");
  await save.click();
  await expect(page.getByText("Attendance saved.")).toBeVisible();
  expect((await family()).records[0].status).toBe("absent");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(
    page.getByRole("navigation", { name: "Workspace", exact: true }),
  ).toBeVisible();
  await expect(toggle).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
