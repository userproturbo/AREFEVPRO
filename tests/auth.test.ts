import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { readAuthSettings } from "../src/server/auth/config";
import { isValidEmail, normalizeEmail } from "../src/server/auth/credentials";

test("email normalization and validation work for CLI and sign-in", () => {
  const email = normalizeEmail("  Reader+Local@EXAMPLE.TEST ");
  assert.equal(email, "reader+local@example.test");
  assert.ok(isValidEmail(email));
  assert.ok(!isValidEmail("reader..test@example.test"));
  assert.ok(!isValidEmail("reader@example"));
});

test("auth requires a secret and an explicit production origin, with HTTP allowed on loopback", () => {
  const AUTH_SECRET = randomBytes(32).toString("hex");
  const production = { NODE_ENV: "production" as const, AUTH_SECRET };
  assert.throws(() => readAuthSettings({ ...production, AUTH_SECRET: "short" }), /AUTH_SECRET/);
  assert.throws(() => readAuthSettings(production), /AUTH_ORIGIN/);
  assert.throws(() => readAuthSettings({ ...production, AUTH_ORIGIN: "http://example.test" }), /AUTH_ORIGIN/);
  assert.throws(() => readAuthSettings({ ...production, AUTH_ORIGIN: "https://example.test/path" }), /AUTH_ORIGIN/);
  assert.equal(readAuthSettings({ ...production, AUTH_ORIGIN: "https://example.test/" }).origin, "https://example.test");
  assert.equal(readAuthSettings({ ...production, AUTH_ORIGIN: "http://127.0.0.1:3000" }).origin, "http://127.0.0.1:3000");
});
