import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("the verification map matches the driver and the site", () => {
  const { status, stderr } = spawnSync(process.execPath, [".claude/skills/verify-antoinelaborderiedotcom/verify.mjs", "list"], { encoding: "utf8" });
  assert.equal(status, 0, stderr);
});
