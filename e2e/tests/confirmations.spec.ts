import type { Page } from "@playwright/test";
import { addOrganization, addPerson } from "../support/database";
import { ADMIN_URL } from "../support/env";
import { signInAdmin } from "../support/sign-in";
import { expect, test } from "../support/test";

/** What changed may leave the page first, and with it whatever was waiting there for the rest. */
const slowInbox = (page: Page) =>
  page.route(/\/api\/v1\/inbox/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });

test("deleting an experiment leads back to the list", async ({ page }) => {
  const admin = await addPerson({ name: "Robin Muster", adminRole: "admin" });
  await signInAdmin(page, admin);
  const text = { de: `Test ${admin.id}`, en: `Test ${admin.id}` };
  const response = await page.request.post(`${ADMIN_URL}/api/v1/content/experiments`, {
    headers: { origin: ADMIN_URL },
    data: {
      ...{ title: text, summary: text, goal: text, steps: [text], success: text },
      ...{ dimension: "direction", effort: "small", weeks: 2, published: false },
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  const { id } = (await response.json()) as { id: string };

  await page.goto(`${ADMIN_URL}/content/experiments/${id}`);
  await page.getByRole("button", { name: "Experiment löschen" }).click();
  await slowInbox(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Experiment löschen" }).click();
  await expect(page.getByText("Experiment gelöscht")).toBeVisible();
  await expect(page).toHaveURL(`${ADMIN_URL}/content/experiments`);
  await expect(page.getByText(text.de)).toHaveCount(0);
});

test("removing an admin is confirmed", async ({ page }) => {
  const admin = await addPerson({ name: "Robin Muster", adminRole: "superadmin" });
  const other = await addPerson({ name: `Kim ${admin.id}`, adminRole: "admin" });
  await signInAdmin(page, admin);
  await page.goto(`${ADMIN_URL}/settings/admins`);
  await page.getByRole("button", { name: new RegExp(other.name) }).click();
  await page.getByRole("menuitem", { name: "Zugang entziehen" }).click();
  await slowInbox(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Zugang entziehen" }).click();
  await expect(page.getByText(`${other.name} hat keinen Zugang mehr`)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: other.email })).toHaveCount(0);
});

test("removing a member is confirmed", async ({ page }) => {
  const admin = await addPerson({ name: "Robin Muster", adminRole: "admin" });
  const organization = await addOrganization();
  const member = await addPerson({ name: `Mika ${admin.id}`, organizationId: organization.id });
  await signInAdmin(page, admin);
  await page.goto(`${ADMIN_URL}/members?q=${member.email}`);
  await page.getByRole("button", { name: new RegExp(member.name) }).click();
  await page.getByRole("menuitem", { name: "Entfernen" }).click();
  await slowInbox(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByText(`${member.name} ist entfernt`)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: member.email })).toHaveCount(0);
});

test("a new role is confirmed in a list of the old one", async ({ page }) => {
  const admin = await addPerson({ name: "Robin Muster", adminRole: "admin" });
  const organization = await addOrganization();
  const member = await addPerson({ name: `Mika ${admin.id}`, organizationId: organization.id });
  await signInAdmin(page, admin);
  await page.goto(`${ADMIN_URL}/members?role=member&q=${member.email}`);
  await page.getByRole("button", { name: new RegExp(member.name) }).click();
  await slowInbox(page);
  await page.getByRole("menuitem", { name: "Zur Leitung machen" }).click();
  await expect(page.getByText(`${member.name} gehört jetzt zur Leitung`)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: member.email })).toHaveCount(0);
});
