import { test, expect } from "@playwright/test";

test.describe("Homepage", () => {
  test("page loads and hero section is visible", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Kiril Klein, PhD" })
    ).toBeVisible();
    await expect(
      page.locator("#home").getByText("Machine Learning Engineer with a PhD")
    ).toBeVisible();
  });

  test("hero CTA buttons are visible", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("link", { name: "View Projects" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Get In Touch" })).toBeVisible();
  });

  test("hero proof links are visible", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("link", { name: "CORE-BEHRT (PMLR 2024)" })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "CV", exact: true })).toBeVisible();
  });

  test("projects section shows selected work", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "projects", exact: true }).click();
    const projects = page.locator("#projects");
    await expect(projects.getByText("BONSAI", { exact: true })).toBeVisible();
    await expect(projects.getByText("CORE-BEHRT", { exact: true })).toBeVisible();
  });
});

test.describe("Navigation", () => {
  test("navigation links are visible", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("link", { name: "home" })).toBeVisible();
    await expect(page.getByRole("link", { name: "about" })).toBeVisible();
    await expect(page.getByRole("link", { name: "projects", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "contact" })).toBeVisible();
  });

  test("navigation to about section works", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "about" }).click();

    // URL should have #about
    await expect(page).toHaveURL("/#about");
  });
});
