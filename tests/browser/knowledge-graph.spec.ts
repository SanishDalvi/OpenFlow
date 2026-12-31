import { expect, test, type Page } from "@playwright/test";

const trackNames = ["DSA", "Aptitude", "CS fundamentals"] as const;

async function expectActiveTrack(page: Page, active: string) {
  const tablist = page.getByRole("tablist", { name: "Learning tracks" });
  const tabs = tablist.getByRole("tab");

  await expect(tabs).toHaveCount(3);
  await expect(tablist.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
  await expect(page.getByRole("tabpanel")).toHaveCount(1);

  for (const name of trackNames) {
    const tab = tablist.getByRole("tab", { name, exact: true });
    const selected = name === active;

    await expect(tab).toHaveAttribute("aria-selected", String(selected));
    await expect(tab).toHaveAttribute("tabindex", selected ? "0" : "-1");

    const id = await tab.getAttribute("id");
    const controls = await tab.getAttribute("aria-controls");

    expect(id).toBeTruthy();
    expect(controls).toBeTruthy();

    // Resolve the ID directly: React useId() values need CSS escaping.
    const association = await tab.evaluate(element => {
      const panel = document.getElementById(
        element.getAttribute("aria-controls") ?? "",
      );

      return panel
        ? {
            role: panel.getAttribute("role"),
            labelledBy: panel.getAttribute("aria-labelledby"),
            hidden: panel.hidden,
          }
        : null;
    });

    expect(association).toEqual({
      role: "tabpanel",
      labelledBy: id,
      hidden: !selected,
    });
  }

  await expect(
    page.getByRole("tabpanel", { name: active, exact: true }),
  ).toBeVisible();
}

test("knowledge dependency graph renders, filters tracks, searches, and selects topics", async ({ page }) => {
  await page.goto("/knowledge-graph");

  await expect(page.getByRole("heading", { name: "Knowledge dependency graph" })).toBeVisible();
  await expect(page.getByRole("img", { name: "DSA knowledge dependency graph" })).toBeVisible();

  // Details panel displays initial topic
  const panel = page.getByRole("complementary", { name: "Selected topic details" });
  await expect(panel).toBeVisible();

  // Switch to Aptitude track
  await page.getByRole("tab", { name: "Aptitude" }).click();
  await expect(page.getByRole("img", { name: "Aptitude knowledge dependency graph" })).toBeVisible();

  // Search for a DSA topic from Aptitude view and jump to it
  const search = page.getByRole("searchbox", { name: "Search topics" });
  await search.fill("Dynamic programming");
  await page.getByRole("button", { name: /Dynamic programming/i }).click();
  await expect(page.getByRole("img", { name: "DSA knowledge dependency graph" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Dynamic programming" })).toBeVisible();

  // Toggle accessible list view
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByRole("list", { name: "DSA topics list" })).toBeVisible();
  await page.getByRole("button", { name: "Graph view" }).click();
  await expect(page.getByRole("img", { name: "DSA knowledge dependency graph" })).toBeVisible();

  // Zoom and reset controls
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Reset view" }).click();
});

test("study tools links to knowledge dependency graph", async ({ page }) => {
  await page.goto("/study");
  const link = page.getByRole("link", { name: "Knowledge dependency graph" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/knowledge-graph$/);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`track tabs support keyboard navigation with ${reducedMotion} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/knowledge-graph");

    const tab = (name: string) =>
      page.getByRole("tab", { name, exact: true });

    await expectActiveTrack(page, "DSA");

    // Shift+Tab from search enters the tablist through its active tab.
    const search = page.getByRole("searchbox", { name: "Search topics" });
    await search.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(tab("DSA")).toBeFocused();

    const initialScroll = await page.evaluate(() => ({
      x: window.scrollX,
      y: window.scrollY,
    }));

    const moves = [
      ["ArrowRight", "Aptitude"],
      ["ArrowRight", "CS fundamentals"],
      ["ArrowRight", "DSA"],
      ["ArrowLeft", "CS fundamentals"],
      ["Home", "DSA"],
      ["End", "CS fundamentals"],
    ] as const;

    for (const [key, selected] of moves) {
      await page.keyboard.press(key);

      await expect(tab(selected)).toBeFocused();
      await expectActiveTrack(page, selected);

      const focusStyle = await tab(selected).evaluate(element => {
        const style = getComputedStyle(element);
        return {
          visible: element.matches(":focus-visible"),
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      });

      expect(focusStyle.visible).toBe(true);
      expect(focusStyle.outlineStyle).toBe("solid");
      expect(focusStyle.outlineWidth).toBeGreaterThanOrEqual(3);

      expect(
        await page.evaluate(() => ({
          x: window.scrollX,
          y: window.scrollY,
        })),
      ).toEqual(initialScroll);
    }

    // Keyboard navigation must not trap focus in the tabs.
    await page.keyboard.press("Tab");
    await expect(search).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expect(tab("CS fundamentals")).toBeFocused();
  });
}

test("search-driven track changes keep tab semantics and topic selection aligned", async ({
  page,
}) => {
  await page.goto("/knowledge-graph");

  await expect(page.getByTestId("branded-loader")).toHaveCount(0, {
    timeout: 8000,
  });

  await page.getByRole("tab", { name: "Aptitude", exact: true }).click();
  await expectActiveTrack(page, "Aptitude");

  const search = page.getByRole("searchbox", { name: "Search topics" });
  await search.fill("Dynamic programming");

  await page
    .getByRole("list", { name: "Topic search results" })
    .getByRole("button", { name: /Dynamic programming/i })
    .click();

  await expectActiveTrack(page, "DSA");
  await expect(search).toHaveValue("");

  const details = page.getByRole("complementary", {
    name: "Selected topic details",
  });

  await expect(
    details.getByRole("heading", { name: "Dynamic programming", exact: true }),
  ).toBeVisible();

  // Home on the already-active first tab must preserve the searched topic.
  const dsa = page.getByRole("tab", { name: "DSA", exact: true });
  await dsa.focus();
  await dsa.press("Home");

  await expect(
    details.getByRole("heading", { name: "Dynamic programming", exact: true }),
  ).toBeVisible();

  await dsa.press("ArrowRight");
  await expectActiveTrack(page, "Aptitude");
  await expect(details).toBeVisible();
  await expect(
    details.getByRole("heading", { name: "Dynamic programming", exact: true }),
  ).toHaveCount(0);
});

test("mobile list navigation remains usable after keyboard track selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/knowledge-graph");

  await page.getByRole("button", { name: "List view", exact: true }).click();

  const dsa = page.getByRole("tab", { name: "DSA", exact: true });
  await dsa.focus();
  await dsa.press("ArrowRight");

  await expectActiveTrack(page, "Aptitude");

  const list = page.getByRole("list", { name: "Aptitude topics list" });
  await expect(list).toBeVisible();

  const item = list.getByRole("listitem").first();
  const topic = await item.locator("strong").innerText();
  const inspect = item.getByRole("button", { name: "Inspect", exact: true });

  await inspect.focus();
  await inspect.press("Enter");

  const details = page.getByRole("complementary", {
    name: "Selected topic details",
  });

  await expect(
    details.getByRole("heading", { name: topic, exact: true }),
  ).toBeVisible();

  const practice = details.getByRole("link", {
  name: `Practice ${topic}`,
  exact: true,
  });
  const href = await practice.getAttribute("href");
  expect(href).toBeTruthy();

  await practice.click();
  await expect(page).toHaveURL(new URL(href!, page.url()).href);
});
