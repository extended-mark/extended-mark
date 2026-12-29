import { test } from "node:test";
import assert from "node:assert/strict";
import { systemOf, took } from "../agent.mjs";

const said = (content, more = {}) => ({ type: "message_end", message: { role: "assistant", content, usage: { input: 10, cacheRead: 5, output: 3 }, stopReason: "stop", ...more } });

test("a run is counted by what the agent said: its turns, its tools, its tokens", () => {
  const events = [{ type: "agent_start" }, { type: "message_end", message: { role: "user", content: "A page" } }, said([{ type: "toolCall", name: "write" }]), said([{ type: "text", text: "Now" }, { type: "toolCall", name: "bash" }]), said([{ type: "text", text: "Done" }])];
  assert.deepEqual(took(events), { turns: 3, calls: ["write", "bash"], read: 45, wrote: 9, failed: undefined });
});

test("an agent whose model failed, or that never spoke, isn't taken for one that finished", () => {
  assert.equal(took([said([], { stopReason: "error", errorMessage: "401" })]).failed, "401");
  assert.equal(took([]).failed, "no answer");
});

test("the system prompt is read whole, in either role and in parts", () => {
  assert.equal(systemOf({ messages: [{ role: "system", content: "a" }, { role: "developer", content: [{ type: "text", text: "b" }, { type: "text", text: "c" }] }, { role: "user", content: "d" }] }), "a\n\nbc");
});
