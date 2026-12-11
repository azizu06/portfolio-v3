import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const mockFetch = `
globalThis.fetch = async (url, { method, body }) => {
  const { pathname } = new URL(url);
  const route = method + " " + pathname;
  switch (route) {
    case "GET /v1/convai/agents/test-agent":
      return Response.json({
        conversation_config: {
          tts: { voice_id: "dashboard-voice", model_id: "dashboard-model" },
          agent: { prompt: { llm: "dashboard-llm" } },
        },
      });
    case "GET /v1/convai/knowledge-base":
      return Response.json({ documents: [{ name: "test-doc", id: "existing-doc" }] });
    case "PATCH /v1/convai/agents/test-agent":
      console.log("AGENT_PATCH " + body);
      return Response.json({});
    case "DELETE /v1/convai/knowledge-base/existing-doc":
      return Response.json({});
    case "POST /v1/convai/knowledge-base/text":
      return Response.json({ id: "replacement-doc" });
    case "POST /v1/convai/knowledge-base/existing-doc/rag-index":
    case "POST /v1/convai/knowledge-base/replacement-doc/rag-index":
      return Response.json({});
    case "GET /v1/convai/knowledge-base/existing-doc/rag-index":
    case "GET /v1/convai/knowledge-base/replacement-doc/rag-index":
      return Response.json({ indexes: [{ status: "completed" }] });
    default:
      throw new Error("Unexpected request: " + route);
  }
};
`;

test("knowledge-base updates leave the dashboard voice out of every agent patch", (t) => {
  const root = mkdtempSync(join(tmpdir(), "elevenlabs-agent-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = join(root, "scripts", "push-elevenlabs-agent.mjs");
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "elevenlabs", "knowledge-base"), { recursive: true });
  copyFileSync(new URL("./push-elevenlabs-agent.mjs", import.meta.url), script);
  writeFileSync(join(root, ".env"), "ELEVENLABS_API_KEY=test-key\nELEVENLABS_AGENT_ID=test-agent\n");
  writeFileSync(join(root, "elevenlabs", "system-prompt.md"), "```text\nTest prompt\n```\n");
  writeFileSync(join(root, "elevenlabs", "knowledge-base", "test-doc.md"), "Test document");

  for (const [args, expectedAttachments] of [
    [[], [["existing-doc"]]],
    [["--replace"], [[], ["replacement-doc"]]],
  ]) {
    const preload = "data:text/javascript," + encodeURIComponent(mockFetch);
    const result = spawnSync(process.execPath, ["--import", preload, script, ...args], {
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    const patches = [...result.stdout.matchAll(/^AGENT_PATCH (.+)$/gm)]
      .map(([, json]) => JSON.parse(json).conversation_config);
    assert.deepEqual(
      patches.map((patch) => patch.agent.prompt.knowledge_base.map(({ id }) => id)),
      expectedAttachments,
    );
    for (const patch of patches) {
      assert.equal(Object.hasOwn(patch, "tts"), false);
      assert.equal(patch.agent.prompt.llm, "dashboard-llm");
    }
  }
});
