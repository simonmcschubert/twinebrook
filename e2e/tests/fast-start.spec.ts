import type { Page } from "@playwright/test";
import { addOrganization, addPerson } from "../support/database";
import { ADMIN_URL, APP_URL } from "../support/env";
import { signIn, signInAdmin } from "../support/sign-in";
import { expect, test } from "../support/test";

/** Opens a page and waits until it and the pages loaded ahead are there. Returns what it asked the API for. */
async function requestsOf(page: Page, url: string, ahead: string) {
  const asked: string[] = [];
  const note = (request: { url(): string }) => {
    const { pathname, search } = new URL(request.url());
    if (pathname.startsWith("/api/v1/")) asked.push(pathname.slice("/api/v1".length) + search);
  };
  page.on("request", note);
  await page.goto(url);
  await expect.poll(() => asked).toContain(ahead);
  await page.waitForLoadState("networkidle");
  page.off("request", note);
  return asked;
}

async function signInLead(page: Page) {
  const organization = await addOrganization();
  const person = await addPerson({ name: "Mika Muster", organizationId: organization.id, role: "lead" });
  await signIn(page, person);
  return person;
}

const once = (list: string[]) => [...new Set(list)];

test("the membership app asks for everything once and opens no message ahead", async ({ page }) => {
  await signInLead(page);
  for (const path of ["/", "/check", "/results", "/experiments", "/team"]) {
    const asked = await requestsOf(page, APP_URL + path, "/team");
    expect(asked, path).toEqual(once(asked));
    expect(asked.filter((url) => url.startsWith("/support/"))).toEqual([]);
  }
});

test("the admin app asks for everything once, and for nothing when signed out", async ({ page }) => {
  await signInAdmin(page, await addPerson({ name: "Toni Muster", adminRole: "superadmin" }));
  for (const path of ["/", "/inbox", "/organizations", "/members"]) {
    const asked = await requestsOf(page, ADMIN_URL + path, "/members?limit=50&offset=0");
    expect(asked, path).toEqual(once(asked));
  }
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto(`${ADMIN_URL}/signed-out`);
  await page.waitForLoadState("networkidle");
  expect(asked.filter((path) => path.startsWith("/api/"))).toEqual([]);
});

test("an early script that comes late changes nothing", async ({ page }) => {
  await signInLead(page);
  await page.route("**/assets/early-*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue();
  });
  const late = page.waitForResponse("**/assets/early-*.js");
  const asked = await requestsOf(page, APP_URL, "/team");
  await (await late).finished();
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual(once(asked));
});

test("a page that cannot be loaded ahead is not tried again and again", async ({ page }) => {
  await signInLead(page);
  let tries = 0;
  await page.route("**/api/v1/team", (route) => {
    tries += 1;
    return route.fulfill({ status: 403, json: { error: { code: "forbidden", message: "No" } } });
  });
  await page.goto("/");
  await expect.poll(() => tries).toBe(1);
  // Nothing to wait for: an endless loop would take a third of a second per round.
  await page.waitForTimeout(1_500);
  expect(tries).toBe(1);
});

test("nothing loaded ahead can be opened after the session ended", async ({ page }) => {
  const person = await signInLead(page);
  await requestsOf(page, APP_URL, "/team");
  await page.context().clearCookies();
  await page.getByRole("link", { name: "Experimente", exact: true }).click();
  // One experiment was not loaded ahead: the answer to its request ends the visit.
  await page.getByRole("main").locator('a[href^="/experiments/"]').first().click();
  const signInHeading = page.getByRole("heading", { name: "Anmelden" });
  await expect(signInHeading).toBeVisible();
  await page.goBack();
  await expect(signInHeading).toBeVisible();
  await expect(page.getByText(person.email)).toHaveCount(0);
  expect(await page.evaluate(() => document.body.innerText)).not.toContain(person.name);
});

/** As when coming back from another tab. */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange", { bubbles: true })));

test("a tab notices that the person signed out in another one", async ({ page }) => {
  const person = await signInLead(page);
  await requestsOf(page, `${APP_URL}/team`, "/team");
  await expect(page.getByRole("main").getByText(person.email)).toBeVisible();
  await page.context().clearCookies();
  await comeBack(page);
  await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("redirect")).toBe("/team");
  await expect(page.getByText(person.email)).toHaveCount(0);
});

test("a tab shows nothing of the person before after someone else signed in", async ({ page }) => {
  const before = await signInLead(page);
  await requestsOf(page, `${APP_URL}/team`, "/team");
  await expect(page.getByRole("main").getByText(before.email)).toBeVisible();
  await page.context().clearCookies();
  const after = await signInLead(page);
  await comeBack(page);
  await expect(page.getByRole("main").getByText(after.email)).toBeVisible();
  await expect(page.getByText(before.email)).toHaveCount(0);
});

test("an admin who signs in after a superadmin sees no log", async ({ page }) => {
  await signInAdmin(page, await addPerson({ name: "Toni Muster", adminRole: "superadmin" }));
  await page.goto(`${ADMIN_URL}/log`);
  const log = page.getByRole("heading", { name: "Protokoll" });
  await expect(log).toBeVisible();
  await page.waitForLoadState("networkidle");
  await signInAdmin(page, await addPerson({ name: "Mika Muster", adminRole: "admin" }));
  await comeBack(page);
  await expect(page.getByRole("button", { name: "Mika Muster" })).toBeVisible();
  await expect(log).toHaveCount(0);
  const menu = page.getByRole("navigation", { name: "Hauptnavigation" });
  await expect(menu.getByRole("link", { name: "Protokoll" })).toHaveCount(0);
});

test("windows side by side follow a sign-in and a sign-out at once", async ({ page, context }) => {
  const before = await signInLead(page);
  await requestsOf(page, APP_URL, "/team");
  const other = await context.newPage();
  await context.clearCookies();
  const after = await signInLead(other);
  await other.goto("/");
  await expect(other.getByRole("button", { name: after.name })).toBeVisible();
  // The first window never got the focus. Its team page was loaded ahead for the person before.
  await page.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("main").getByText(after.email)).toBeVisible();
  await expect(page.getByText(before.email)).toHaveCount(0);

  await other.getByRole("button", { name: after.name }).click();
  await other.getByRole("menuitem", { name: "Abmelden" }).click();
  await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
});

test("a new name shows on a page that was loaded ahead", async ({ page }) => {
  const person = await signInLead(page);
  await requestsOf(page, `${APP_URL}/settings`, "/team");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Alex Beispiel");
  await name.press("Enter");
  await expect(page.getByRole("button", { name: "Alex Beispiel" })).toBeVisible();
  await page.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("main").getByText(person.email)).toBeVisible();
  await expect(page.getByRole("main").getByText(person.name)).toHaveCount(0);
});

test("the admin sign-in page tells other windows who is signed in", async ({ page, context }) => {
  const before = await signInLead(page);
  await requestsOf(page, APP_URL, "/team");
  await context.clearCookies();
  const admin = await addPerson({ name: "Robin Muster", adminRole: "admin" });
  const other = await context.newPage();
  await signIn(other, admin);
  await other.goto("/admin-sign-in");
  await expect(page.getByRole("button", { name: admin.name })).toBeVisible();
  await expect(page.getByRole("button", { name: before.name })).toHaveCount(0);
});

test("signing out of the admin app signs out its other windows, and does not sign in again", async ({
  page,
  context,
}) => {
  await signInAdmin(page, await addPerson({ name: "Toni Muster", adminRole: "admin" }));
  await page.goto(ADMIN_URL);
  const user = { name: "Toni Muster" };
  await expect(page.getByRole("button", user)).toBeVisible();
  const other = await context.newPage();
  await other.goto(ADMIN_URL);
  await other.getByRole("button", user).click();
  await other.getByRole("menuitem", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(`${ADMIN_URL}/signed-out`);
  await expect(page.getByRole("heading", { name: "Du bist abgemeldet" })).toBeVisible();
});

test("a sign-out that fails leaves other windows alone", async ({ page, context }) => {
  const person = await signInLead(page);
  await page.goto("/support");
  await expect(page.getByRole("button", { name: person.name })).toBeVisible();
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  const other = await context.newPage();
  await other.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500, json: {} }));
  await other.goto("/");
  await other.getByRole("button", { name: person.name }).click();
  const left = other.waitForResponse("**/api/auth/sign-out");
  await other.getByRole("menuitem", { name: "Abmelden" }).click();
  await left;
  // The session goes on, so this window comes back to its start page.
  await expect(other.getByRole("button", { name: person.name })).toBeVisible();
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
});
