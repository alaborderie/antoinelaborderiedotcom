import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), "utf8");

test("container image is pinned, runs as a non-root user and has a healthcheck", async () => {
  const dockerfile = await read("Dockerfile");
  const froms = dockerfile.match(/^FROM\s+.+$/gm) ?? [];
  assert.equal(froms.length, 2);
  assert.ok(dockerfile.includes("cargo install --locked --path ."), "build with the tested lockfile");
  for (const from of froms) {
    const image = from.trim().split(/\s+/)[1];
    assert.ok(image.includes(":"), `${from} must pin a tag`);
    assert.notEqual(image.split(":").at(-1), "latest", from);
  }
  const user = dockerfile.match(/^USER\s+(\S+)/m);
  assert.ok(user && !["root", "0", "0:0"].includes(user[1]), "runtime USER must be non-root");
  assert.match(dockerfile, /^HEALTHCHECK\s+/m);
  assert.match(dockerfile, /"--healthcheck"/);
});

test("deployment passes the SSH password through sshpass's environment", async () => {
  const workflow = await read(".github/workflows/rust.yml");
  assert.doesNotMatch(workflow, /sshpass\s+-p/);
  assert.match(workflow, /sshpass\s+-e/);
  assert.match(workflow, /SSHPASS:\s*\$\{\{\s*secrets\.VPS_SSH_PASSWORD\s*\}\}/);
});

test("demo does not assign HTML sinks", async () => {
  const script = await read("static/demo.js");
  assert.doesNotMatch(script, /\.(?:inner|outer)HTML\s*=/);
});
