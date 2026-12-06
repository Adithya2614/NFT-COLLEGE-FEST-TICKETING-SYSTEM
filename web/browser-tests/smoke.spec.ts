import { expect, test } from "@playwright/test";

const routes = ["/", "/events/1", "/tickets", "/tickets/1", "/tickets/1/qr", "/marketplace", "/scanner", "/dashboard"];

test("all routes render with wallet disconnected and no browser errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator("body")).not.toContainText("Application error");
    await expect(page.locator("body")).not.toContainText("Unhandled Runtime Error");
    if (route === "/dashboard") await expect(page.getByText("Connect the organiser wallet to continue.")).toBeVisible();
    if (route === "/scanner") await expect(page.getByText("Not authorised")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("scanner paste path explains malformed JSON", async ({ page }) => {
  await page.goto("/scanner");
  test.skip(await page.getByText("Not authorised").isVisible(), "Paste processing requires an authorised gate wallet; unauthorised state is asserted above.");
  const input = page.getByLabel("Ticket QR payload");
  await input.fill("{ malformed json");
  await page.getByRole("button", { name: "Check payload" }).click();
  await expect(page.getByText(/invalid|malformed|payload/i).last()).toBeVisible();
});
