// PostToolUse hook: lint the file Claude just wrote against the lint baseline
// (docs/quality/rules.md). Exit code 2 sends the findings back to Claude.
import { spawnSync } from "node:child_process";
import path from "node:path";

let input = "";
process.stdin.on("data", chunk => { input += chunk; });
process.stdin.on("end", () => {
  const file = JSON.parse(input || "{}").tool_input?.file_path;
  if (!file) return;
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const relative = path.relative(root, file).replaceAll("\\", "/");
  if (!/^(src|tests|scripts)\/.*\.(ts|tsx|mjs)$/.test(relative)) return;
  const result = spawnSync(process.execPath, ["scripts/checkLintBaseline.mjs", "--no-metrics", "--files", relative],
    { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(`${result.stderr || result.stdout}\nFix these before moving on (rules: docs/quality/rules.md).\n`);
    process.exit(2);
  }
});
