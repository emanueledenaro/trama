// Captures the AppState and a screenshot of the Electron app with the example project open, so the Tauri shell can be
// compared against the same state (Rust migration, phase 0). Usage: node scripts/capture-state.mjs <outDir> [theme]
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron as electron } from "playwright";

const outDir = resolve(process.argv[2] ?? "capture");
const theme = process.argv[3] ?? "light";
mkdirSync(outDir, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), "trama-capture-"));

const app = await electron.launch({
  args: ["."],
  env: {
    ...process.env,
    TRAMA_DATA_DIR: dataDir,
    TRAMA_CODEX_PATH: resolve("test-fixtures/fake-codex.mjs"),
    TRAMA_SYSTEM_LANGUAGE: "it",
  },
});
const page = await app.firstWindow();
await page.setViewportSize({ width: 1280, height: 800 });
await page.emulateMedia({ colorScheme: theme });
await page.waitForLoadState("domcontentloaded");
await page.waitForTimeout(2500);
const states = {};
states.welcome = await page.evaluate(() => window.trama.getState());
await page.screenshot({ path: join(outDir, `electron-welcome-${theme}.png`) });
await page.evaluate(() => window.trama.invoke("project:openDemo", undefined));
await page.waitForTimeout(4000);
states.demo = await page.evaluate(() => window.trama.getState());
await page.screenshot({ path: join(outDir, `electron-demo-${theme}.png`) });
for (const [name, state] of Object.entries(states)) writeFileSync(join(outDir, `state-${name}.json`), JSON.stringify(state, null, 2));
await app.close();
console.log("captured in", outDir);
