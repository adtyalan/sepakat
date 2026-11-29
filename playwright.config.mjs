import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.mjs",
  use: { baseURL: "http://127.0.0.1:3179", channel: process.env.SEPAKAT_BROWSER_CHANNEL || "chrome" },
  globalSetup: "./tests/server.mjs",
});
