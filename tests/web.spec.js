import { session } from "./session.js";
import { test, expect } from "@playwright/test";
test("school and owner sign-in fit portrait, landscape and widescreen viewports", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [667, 375],
    [768, 1024],
    [1024, 768],
    [1366, 620],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: "Forgot password?" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: /preview|demo/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Workspace" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("link", { name: "Platform admin" }).click();
    await expect(
      page.getByRole("heading", { name: "Platform admin sign-in" }),
    ).toBeVisible();
    await expect(page.getByLabel("Owner email")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: "Forgot password?" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(page.getByLabel("School ID (optional)")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const ownerForm = await page.getByLabel("Owner email").boundingBox();
    expect(ownerForm.width).toBeLessThanOrEqual(440);
  }
});
test("unconfirmed owner can request a fresh confirmation email", async ({
  page,
}) => {
  await page.route("**/auth/v1/token**", (route) =>
    route.fulfill({
      status: 400,
      json: { error_code: "email_not_confirmed", msg: "Email not confirmed" },
    }),
  );
  const resent = [];
  await page.route("**/auth/v1/resend**", (route) => {
    resent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await page.goto("/?admin=1");
  await page.getByLabel("Owner email").fill("owner@example.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Confirm your email");
  await page.getByRole("button", { name: "Resend confirmation email" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Confirmation email sent",
  );
  expect(resent).toEqual([
    expect.objectContaining({ type: "signup", email: "owner@example.test" }),
  ]);
});
test("account membership gates all school requests", async ({ page }) => {
  const calls = [];
  await page.route("**/rest/v1/rpc/*", (r) => {
    const name = r.request().url().split("/").pop();
    calls.push(name);
    if (name === "erp_platform_overview")
      return r.fulfill({ status: 403, json: { code: "42501" } });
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
  const days = page.getByRole("group", { name: "Select a day" });
  const nextDay = days.locator('button[aria-pressed="false"]').first();
  const selectedLabel = await nextDay.getAttribute("aria-label");
  await nextDay.click();
  await expect(
    days.getByRole("button", { name: selectedLabel }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".daybook-date strong")).toContainText(
    selectedLabel.split(",")[0],
  );
  for (const asset of [
    "/daybook-campus.webp",
    "/InstrumentSerif-Regular.ttf",
  ]) {
    expect((await page.request.get(asset)).ok()).toBeTruthy();
  }
  await page.getByRole("button",{name:"Learning",exact:true}).click();
  await page
    .getByRole("navigation",{name:"Learning sections"})
    .getByRole("button", { name: "Homework", exact: true })
    .click();
  await expect(page.getByText("First notebook")).toBeVisible();
  await page.getByLabel("Selected student").selectOption("b");
  await page.getByRole("button",{name:"Learning",exact:true}).click();
  await page
    .getByRole("navigation",{name:"Learning sections"})
    .getByRole("button", { name: "Homework", exact: true })
    .click();
  await expect(page.getByText("Second notebook")).toBeVisible();
  await expect(page.getByText("First notebook")).toHaveCount(0);
  denied = true;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("Second notebook")).toHaveCount(0);
});
