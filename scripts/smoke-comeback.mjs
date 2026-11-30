import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

// Coming back, played by the test instance: nothing touches it from 8 s to 14 s after start, and meanwhile the
// portrait screen hops from HDMI 1 to DisplayPort 1 by itself. "Tell me" is the default; the notice brings it back on
// request. Then "bring the screens now" uses the input named after this computer. The test leaves the name, the
// association and the notice as it found them.
export async function testComeback(page, shot) {
  await openSettings(page, "Telas");
  const block = page.locator(".this-computer");
  await block.getByRole("group", { name: "Ao voltar ao computador" }).locator("button[aria-pressed=true]").getByText("Avisar", { exact: true }).waitFor();
  const original = (await page.evaluate(() => window.api.getSyncView())).me.name;
  await block.getByRole("textbox", { name: "Nome" }).fill("Bancada");
  await block.getByRole("button", { name: "Salvar nome" }).click();
  await block.getByText("Nome salvo.").waitFor();
  assert.equal((await page.evaluate(() => window.api.getSyncView())).me.name, "Bancada");
  await shot("this-computer", block);

  await page.locator(".tab").nth(0).click();
  const notice = page.locator(".notice.comeback");
  await notice.getByText("Enquanto você estava fora, mudou sozinho:").waitFor({ timeout: 30000 });
  await notice.getByText("HDMI 1 → DisplayPort 1").waitFor();
  await shot("comeback");
  await notice.getByRole("button", { name: "Trazer de volta" }).click();
  await notice.getByText("Trazidas de volta:").waitFor();
  await notice.getByText("Troca confirmada pela leitura").waitFor();
  assert.equal((await page.evaluate(() => window.api.readInput("fixture:portrait", "current"))).input, 17);
  await notice.getByRole("button", { name: "Dispensar" }).click();
  await notice.waitFor({ state: "detached" });

  // Named "Bancada" on HDMI 1, the portrait screen goes back there on request, even after a switch someone asked for.
  // A name of its own keeps the test clear of names other scenarios left on this screen.
  await page.evaluate(() => window.api.saveInputComputer("fixture:portrait", "Studio 27", 10, 17, "Bancada"));
  assert.equal(await page.evaluate(() => window.api.switchInput("fixture:portrait", "Studio 27", 15)), "switchConfirmed");
  await page.evaluate(() => window.api.bringScreensHome());
  await notice.getByText("Telas trazidas para este computador:").waitFor();
  assert.equal((await page.evaluate(() => window.api.readInput("fixture:portrait", "current"))).input, 17);
  await page.evaluate(() => window.api.bringScreensHome());
  await notice.getByText("As telas já mostram este computador.").waitFor();
  await notice.getByRole("button", { name: "Dispensar" }).click();
  await notice.waitFor({ state: "detached" });

  await page.evaluate(() => window.api.saveInputComputer("fixture:portrait", "Studio 27", 10, 17, ""));
  await page.evaluate((name) => window.api.renameComputer(name), original);
}
