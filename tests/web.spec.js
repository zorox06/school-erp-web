import { session } from "./session.js";
import { test, expect } from "@playwright/test";
test("preview, search, record details and exit work at phone and desktop sizes", async ({
  page,
}) => {
  const failures = [];
  page.on("pageerror", (e) => failures.push(e.message));
  const backend = [];
  page.on("request", (r) => {
    if (r.url().includes("supabase.co")) backend.push(r.url());
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 880 });
    await page.goto("/");
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Day planner" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Today’s timetable" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Platform admin" }),
    ).toBeVisible();
    if (width === 390)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Homework", exact: true })
      .click();
    await page.getByLabel("Filter records").fill("geometry");
    await page
      .getByRole("button", { name: /Patterns in everyday geometry/ })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "Sketch three examples",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 390)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Exit preview" }).click();
    await page.getByRole("link", { name: "Platform admin" }).click();
    await expect(
      page.getByRole("heading", { name: "Platform admin sign-in" }),
    ).toBeVisible();
    await expect(page.getByLabel("Owner email")).toBeVisible();
    await expect(page.getByLabel("School ID (optional)")).toHaveCount(0);
  }
  expect(failures).toEqual([]);
  expect(backend).toEqual([]);
});
test("account membership gates all school requests", async ({ page }) => {
  const calls = [];
  await page.route("**/rest/v1/rpc/*", (r) => {
    calls.push(r.request().url().split("/").pop());
    return r.fulfill({ json: { owner: false, schools: [] } });
  });
  await session(page);
  await expect(
    page.getByRole("heading", { name: "Waiting for school access" }),
  ).toBeVisible();
  expect(calls).toEqual(["erp_web_entry"]);
  await page.goto("/?admin=1");
  await expect(
    page.getByRole("heading", { name: "Platform owner access required" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Create school" })).toHaveCount(
    0,
  );
});
test("changing children discards old records and access errors clear the workspace", async ({
  page,
}) => {
  let denied = false;
  const children = [
    { id: "a", title: "First student" },
    { id: "b", title: "Second student" },
  ];
  await page.route("**/rest/v1/rpc/*", async (r) => {
    const fn = r.request().url().split("/").pop();
    const p = r.request().postDataJSON();
    if (fn === "erp_web_entry")
      return r.fulfill({
        json: {
          owner: false,
          schools: [{ id: "school", name: "School", code: "SCH-1" }],
        },
      });
    if (fn === "erp_school_context")
      return r.fulfill({
        json: { school_id: "school", role: "parent", children, invoices: [] },
      });
    if (denied)
      return r.fulfill({
        status: 403,
        json: { code: "42501", message: "Denied" },
      });
    return r.fulfill({
      json:
        fn === "erp_notices"
          ? []
          : {
              timetable: [],
              homework: [
                {
                  id: "work",
                  title:
                    p.p_child === "a" ? "First notebook" : "Second notebook",
                },
              ],
            },
    });
  });
  await session(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Homework", exact: true })
    .click();
  await expect(page.getByText("First notebook")).toBeVisible();
  await page.getByLabel("Selected student").selectOption("b");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Homework", exact: true })
    .click();
  await expect(page.getByText("Second notebook")).toBeVisible();
  await expect(page.getByText("First notebook")).toHaveCount(0);
  denied = true;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("Second notebook")).toHaveCount(0);
});
