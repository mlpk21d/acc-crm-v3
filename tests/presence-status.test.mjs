import assert from "node:assert/strict";
import test from "node:test";
import { presenceStatus, ONLINE_WINDOW_MS, AWAY_WINDOW_MS } from "../src/features/presence/status.ts";

const now = Date.parse("2026-12-15T18:00:00Z");
const ago = (duration) => new Date(now - duration);
test("presence boundaries use server time", () => {
  assert.equal(presenceStatus(ago(0), true, now), "online");
  assert.equal(presenceStatus(ago(ONLINE_WINDOW_MS - 1), true, now), "online");
  assert.equal(presenceStatus(ago(ONLINE_WINDOW_MS), true, now), "away");
  assert.equal(presenceStatus(ago(AWAY_WINDOW_MS - 1), true, now), "away");
  assert.equal(presenceStatus(ago(AWAY_WINDOW_MS), true, now), "offline");
});
test("missing activity or active session is offline", () => {
  assert.equal(presenceStatus(null, true, now), "offline");
  assert.equal(presenceStatus(ago(1), false, now), "offline");
  assert.equal(presenceStatus("not a date", true, now), "offline");
});
