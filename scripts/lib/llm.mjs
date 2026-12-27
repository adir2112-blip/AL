// One door to Claude for the scheduled scripts (owner 27.12.2026: "the money runs out fast").
// When CLAUDE_CODE_OAUTH_TOKEN is set (the owner's Max subscription, made with `claude setup-token`),
// calls go through the Claude Code CLI and are covered by the subscription, not by API credits.
// Without it, the Anthropic SDK is used exactly as before, so nothing changes until the secret exists.
//
// Usage (drop-in for `new Anthropic({ apiKey })`):
//   import Anthropic from "@anthropic-ai/sdk";
//   import { llmClient, llmAvailable } from "../lib/llm.mjs";
//   const client = llmClient(Anthropic);
//   const msg = await client.messages.create({ model, max_tokens, messages, tools?, tool_choice? });
// The SDK class is passed in because each scripts/<dir> has its own node_modules.
//
// What the CLI path emulates:
// - plain text replies -> content [{ type: "text", text }], stop_reason "end_turn"
// - web_search / web_fetch server tools -> the CLI's WebSearch / WebFetch tools (the CLI runs the turns,
//   so a caller's pause_turn loop ends after one call)
// - a forced custom tool (tool_choice { type: "tool", name }) -> --json-schema with the tool's
//   input_schema, returned as content [{ type: "tool_use", name, input }], stop_reason "tool_use"
// Not emulated (throws): images / documents in messages, other custom tools without a forced choice.
// max_tokens is not passed (the CLI has its own limit). LLM_FORCE_CLI=1 forces the CLI path (local tests).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TIMEOUT_MS = Number(process.env.LLM_CLI_TIMEOUT_MS || 10 * 60 * 1000);

export const useCli = () => !!process.env.CLAUDE_CODE_OAUTH_TOKEN || process.env.LLM_FORCE_CLI === "1";
export const llmAvailable = () => useCli() || !!process.env.ANTHROPIC_API_KEY;

export function llmClient(Anthropic) {
  if (useCli()) return { messages: { create: createMessageCli } };
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

function claudeBin() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  if (process.platform === "win32" && process.env.APPDATA) {
    const exe = path.join(process.env.APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
    if (fs.existsSync(exe)) return exe;
  }
  return "claude";
}

function blockText(content) {
  if (typeof content === "string") return content;
  return content.map((b) => {
    if (b.type === "text") return b.text;
    if (b.type === "image" || b.type === "document") throw new Error("llm (CLI): image/document input is not supported");
    return ""; // earlier server-tool blocks: the CLI already ran those turns
  }).join("");
}

function flatten(messages) {
  if (messages.length === 1 && messages[0].role === "user") return blockText(messages[0].content);
  return messages.map((m) => `${m.role === "assistant" ? "Assistant" : "User"}:\n${blockText(m.content)}`).join("\n\n");
}

function systemText(system) {
  if (!system) return "";
  return typeof system === "string" ? system : system.map((b) => b.text || "").join("\n");
}

export async function createMessageCli(params) {
  const tools = params.tools || [];
  const web = [];
  if (tools.some((t) => /^web_search/.test(t.type || ""))) web.push("WebSearch");
  if (tools.some((t) => /^web_fetch/.test(t.type || ""))) web.push("WebFetch");
  const custom = tools.filter((t) => !t.type || t.type === "custom");
  let forced = null;
  if (custom.length) {
    const name = params.tool_choice?.type === "tool" ? params.tool_choice.name : custom.length === 1 && params.tool_choice?.type === "any" ? custom[0].name : null;
    forced = name && custom.find((t) => t.name === name);
    if (!forced) throw new Error("llm (CLI): custom tools need a forced tool_choice");
  }

  // A plain system prompt instead of Claude Code's coding-agent prompt, so replies match the API path.
  let system = systemText(params.system) || "You are a helpful assistant.";
  if (forced) system += `\n\nReturn your answer as the structured output for the tool "${forced.name}": ${forced.description || ""}`;

  const args = ["-p", "--output-format", "json", "--model", params.model, "--system-prompt", system,
    "--tools", web.length ? web.join(",") : "", "--strict-mcp-config", "--no-session-persistence"];
  if (web.length) args.push("--allowedTools", web.join(","));
  if (forced) args.push("--json-schema", JSON.stringify(forced.input_schema));

  // ANTHROPIC_API_KEY must not reach the CLI: it would win over the OAuth token and bill the API.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;

  const out = await new Promise((resolve, reject) => {
    const child = spawn(claudeBin(), args, { env, cwd: os.tmpdir(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error(`llm (CLI): timed out after ${TIMEOUT_MS / 1000}s`)); }, TIMEOUT_MS);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => { clearTimeout(timer); reject(new Error(`llm (CLI): could not start claude (${e.message}). Is @anthropic-ai/claude-code installed?`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      let r;
      try { r = JSON.parse(stdout.trim().split("\n").pop()); } catch { r = null; }
      if (!r || r.is_error || code !== 0) {
        const why = (r && (r.result || r.subtype || r.api_error_status)) || stderr.trim() || stdout.trim();
        return reject(new Error(`llm (CLI): claude exited ${code}: ${String(why).slice(0, 800)}`));
      }
      resolve(r);
    });
    child.stdin.end(flatten(params.messages));
  });

  const usage = out.usage || {};
  if (forced) {
    let input = out.structured_output;
    if (input == null) { try { input = JSON.parse(out.result); } catch { input = null; } }
    if (input == null) return { role: "assistant", model: params.model, content: [{ type: "text", text: out.result || "" }], stop_reason: "end_turn", usage };
    return { role: "assistant", model: params.model, content: [{ type: "tool_use", id: "cli_" + out.session_id, name: forced.name, input }], stop_reason: "tool_use", usage };
  }
  return { role: "assistant", model: params.model, content: [{ type: "text", text: out.result || "" }], stop_reason: "end_turn", usage };
}
