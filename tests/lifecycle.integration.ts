import { expect, test, type FrameLocator } from "@playwright/test";

async function action(page: FrameLocator, name: string, label: string) {
  const row = page.getByRole("row").filter({ hasText: name });
  await row.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: label, exact: true }).click();
}

for (const family of ["spot", "usdm"]) {
  test(
    family + " account lifecycle through the Binance API",
    async ({ page, request }) => {
      const port = family === "spot" ? 18621 : 18622;
      const calls: string[] = [];
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      const anonymous = await request.get(
        "http://127.0.0.1:" + port + "/v1/accounts",
      );
      expect(anonymous.status()).toBe(401);

      const releases: Record<number, string> = {
        18621: "11111111-1111-4111-8111-111111111111",
        18622: "22222222-2222-4222-8222-222222222222",
      };
      page.on("request", (current) => {
        const url = new URL(current.url());
        if (!url.pathname.startsWith("/v1/") || current.method() === "OPTIONS")
          return;
        const target = Number(url.port);
        if (current.method() !== "GET" && target !== port)
          errors.push("Write routed to wrong market");
        if (current.headers()["x-resource-release-uid"] !== releases[target])
          errors.push("Wrong release");
        if (url.search.includes("private-")) errors.push("Credential in URL");
        calls.push(target + url.pathname);
      });
      page.on("response", (response) => {
        if (response.status() >= 400)
          errors.push(
            new URL(response.url()).pathname + " " + response.status(),
          );
      });
      // The test parent supplies synthetic delegated credentials. No API responses are intercepted.
      const host = "http://127.0.0.1:4674";
      await page.goto(host);
      const frame = page.frameLocator("iframe");
      const button = (name: string) =>
        frame.getByRole("button", { name, exact: true }).first();
      await expect(
        frame.getByRole("combobox", { name: "Market", exact: true }),
      ).toBeVisible();
      if (family === "usdm") {
        await frame
          .getByRole("combobox", { name: "Market", exact: true })
          .selectOption(family);
        await button("Register account").click();
        await frame.getByLabel("Account name").fill("Demo usdm");
      } else {
        await button("Enter keys").click();
        await expect(frame.getByLabel("Environment")).toBeDisabled();
        await expect(frame.getByLabel("Account name")).toHaveValue("Demo spot");
      }
      const form = frame.locator("form.workflow-form");
      await form
        .getByLabel("API key", { exact: true })
        .fill("public-" + family);
      await form
        .getByLabel("Secret key", { exact: true })
        .fill("private-" + family);
      await button("Review registration").click();
      await expect(form).toContainText("Binance assets to register");
      if (family === "usdm") await expect(form).toContainText("one-way mode");
      const registration = page.waitForResponse(
        (r) =>
          r.url().endsWith("/v1/accounts") && r.request().method() === "POST",
      );
      await button("Register account").click();
      expect(
        (await (await registration).text()).includes("private-" + family),
      ).toBe(false);
      const name = "Demo " + family;
      const symbol = family === "spot" ? "ETH" : "BTCUSDT";
      const row = frame.getByRole("row").filter({ hasText: name });
      await row.getByText(name, { exact: true }).click();
      await expect(
        frame.getByText(symbol, { exact: true }).first(),
      ).toBeVisible();
      await expect(
        frame
          .getByText(family === "spot" ? "Long" : "Short", { exact: true })
          .first(),
      ).toBeVisible();
      await button("Sync holdings").click();
      await expect(
        frame.getByText(family === "spot" ? /0 rows/ : /1 row /).first(),
      ).toBeVisible();
      if (family === "spot")
        await expect(frame.getByText(symbol, { exact: true })).toHaveCount(0);
      await button("View holdings history").click();
      await expect(
        frame.getByText(symbol, { exact: true }).first(),
      ).toBeVisible();
      await button("Back to accounts").click();

      await action(frame, name, "Edit");
      const updated = "Edited " + family;
      await form.getByLabel("Account name").fill(updated);
      await form.getByLabel("Active").uncheck();
      await button("Save changes").click();
      await expect(
        frame.getByRole("row").filter({ hasText: updated }),
      ).toContainText("Inactive");
      await action(frame, updated, "Edit");
      await form.getByLabel("Active").check();
      await form.getByLabel("API key", { exact: true }).fill("new-key");
      await expect(button("Save changes")).toBeDisabled();
      await form.getByLabel("Secret key", { exact: true }).fill("new-secret");
      await button("Save changes").click();

      const dialog = frame.getByRole("dialog");
      const word = dialog.getByLabel("Confirmation word");
      await action(frame, updated, "Delete");
      await expect(dialog).toContainText("Fixture blocker");
      await expect(
        dialog.getByRole("button", { name: "Action blocked", exact: true }),
      ).toBeDisabled();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      const edited = frame.getByRole("row").filter({ hasText: updated });
      const bulk = family === "spot" ? "Capture holdings" : "Remove keys";
      const route = family === "spot" ? "capture-holdings" : "remove-keys";
      await edited.getByRole("checkbox").check();
      await frame
        .locator(".cc-resource-selection-bar")
        .getByRole("button", { name: "Actions" })
        .click();
      await frame.getByRole("menuitem", { name: bulk, exact: true }).click();
      await dialog.getByRole("button", { name: bulk, exact: true }).click();
      await expect(
        frame.getByText(bulk + " completed.", { exact: true }),
      ).toBeVisible();
      const endpoint = port + "/v1/accounts/actions/" + route;
      expect(calls.filter((path) => path.startsWith(endpoint))).toEqual([
        endpoint + "/preflight",
        endpoint,
      ]);
      if (family === "spot") {
        await action(frame, updated, "Remove keys");
        await word.fill("DELETE");
        await expect(
          dialog.getByRole("button", { name: "Remove keys" }),
        ).toBeDisabled();
        await word.fill("REMOVE");
        await dialog.getByRole("button", { name: "Remove keys" }).click();
        await expect(frame.getByText(/Removed the keys of/)).toBeVisible();
      }
      await expect(edited).toContainText("Removed");
      await action(frame, updated, "Delete");
      await word.fill("DELETE");
      await dialog.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(frame.getByText(/Retained portfolios/)).toBeVisible();
      await expect(
        frame.getByRole("row").filter({ hasText: updated }),
      ).toHaveCount(0);
      expect(calls.includes(port + "/v1/accounts/key-requests")).toBe(
        family === "spot",
      );
      await button("Register account").click();
      await form.getByLabel("API key", { exact: true }).fill("discard-this");
      await page.evaluate(() =>
        (window as unknown as { identify(uid: null): void }).identify(null),
      );
      await expect(
        frame.getByText("Sign in to Command Center to continue.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(form).toHaveCount(0);
      expect(errors).toEqual([]);
    },
  );
}
