export async function session(
  page,
  id = "11111111-1111-4111-8111-111111111111",
) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const jwt =
    enc({ alg: "HS256", typ: "JWT" }) +
    "." +
    enc({
      sub: id,
      role: "authenticated",
      aud: "authenticated",
      iat: now,
      exp: now + 3600,
    }) +
    ".fixture";
  await page.route("**/auth/v1/token**", (r) =>
    r.fulfill({
      json: {
        access_token: jwt,
        refresh_token: "test-only",
        token_type: "bearer",
        expires_in: 3600,
        user: {
          id,
          email: "school@example.test",
          app_metadata: {},
          user_metadata: {},
          aud: "authenticated",
          created_at: new Date().toISOString(),
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("School email").fill("school@example.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
