import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

/**
 * End-to-end tests run against the production build (`npm run build` first) at 360 px wide,
 * with every provider key forced empty, so they prove the app works with no keys at all.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    // No sound from test runs (audio elements); speech synthesis is silenced in tests/e2e/fixtures.ts.
    launchOptions: { args: ["--mute-audio"] },
    viewport: { width: 360, height: 780 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { WISPR_API_KEY: "", ELEVENLABS_API_KEY: "", GEMINI_API_KEY: "", SARVAM_API_KEY: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", NEXT_TELEMETRY_DISABLED: "1" },
  },
  projects: [{ name: "chromium-360", use: { browserName: "chromium" } }],
});
