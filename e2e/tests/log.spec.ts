import { addPerson } from "../support/database";
import { ADMIN_URL } from "../support/env";
import { signInAdmin } from "../support/sign-in";
import { expect, test } from "../support/test";

test("the log shows a change made since it was last open", async ({ page }) => {
  const admin = await addPerson({ name: "Juna Protokoll", adminRole: "superadmin" });
  await signInAdmin(page, admin);
  await page.goto(`${ADMIN_URL}/log`);
  await expect(page.getByRole("table", { name: "Protokoll" })).toBeVisible();
  const entry = page.getByText("Juna Protokoll hat die Einstellungen der Runden geändert");
  await expect(entry).toHaveCount(0);

  await page.getByRole("link", { name: "Runden", exact: true }).click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await page.getByRole("link", { name: "Protokoll", exact: true }).click();
  await expect(entry).toBeVisible();
});
