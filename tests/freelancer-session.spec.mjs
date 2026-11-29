import { expect, test } from "@playwright/test";

test("freelancer can register from login and wait for email confirmation", async ({ page }) => {
  const email = "baru@example.test";
  await page.route("**/auth/v1/signup**", async route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("redirect_to")).toBe("http://127.0.0.1:3179/login");
    expect(route.request().postDataJSON().email).toBe(email);
    await route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000002", email } });
  });
  await page.goto("/login");
  await page.getByRole("link", { name: "Daftar Freelancer" }).click();
  await expect(page.getByRole("heading", { name: "Daftar Freelancer" })).toBeVisible();
  const form = page.getByRole("main");
  await form.getByLabel("Alamat Email").fill(email);
  await form.getByLabel("Kata Sandi").fill("demo-password");
  await page.getByRole("button", { name: "Buat Akun" }).click();
  await expect(page.getByRole("status").filter({ hasText: email })).toBeVisible();
  await page.getByRole("link", { name: "Masuk", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Masuk Freelancer" })).toBeVisible();
});

test("freelancer stays signed in on home, reload and a new tab until logout", async ({ context, page }) => {
  const email = "freelancer@example.test";
  const user = { id: "00000000-0000-4000-8000-000000000001", email, aud: "authenticated",
    role: "authenticated", created_at: new Date().toISOString(), app_metadata: {}, user_metadata: {} };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwtPart = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const accessToken = [jwtPart({ alg: "HS256", typ: "JWT" }), jwtPart({ sub: user.id, exp }), "ZGVtbw"].join(".");
  let logins = 0;
  await context.route("**/auth/v1/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/logout")) return route.fulfill({ status: 204 });
    if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
    expect(url.searchParams.get("grant_type")).toBe("password");
    logins++;
    return route.fulfill({ json: { user, access_token: accessToken, refresh_token: "demo-refresh",
      token_type: "bearer", expires_at: exp, expires_in: 3600 } });
  });

  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("demo-password");
  await page.getByRole("button", { name: "Masuk ke Akun" }).click();
  await expect(page).toHaveURL("/new");
  await page.getByRole("link", { name: "Kembali ke Beranda" }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Masuk/ })).toHaveCount(0);
  await page.getByRole("link", { name: /Buat Permintaan/ }).click();
  await expect(page.getByRole("heading", { name: /Buat permintaan/ })).toBeVisible();

  const other = await context.newPage();
  await other.goto("/login");
  await expect(other).toHaveURL("/new");
  await other.getByRole("link", { name: "Kembali ke Beranda" }).click();
  await other.getByRole("button", { name: "Keluar dari akun" }).click();
  await expect(other.getByRole("link", { name: "Masuk Freelancer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Perlu Login Freelancer" })).toBeVisible();
  expect(logins).toBe(1);
});
