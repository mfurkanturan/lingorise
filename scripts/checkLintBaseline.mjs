import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";

// Lint baseline ratchet.
//   node scripts/checkLintBaseline.mjs            check: fail on any count above the baseline,
//                                                 and on baseline entries the code has outgrown
//   node scripts/checkLintBaseline.mjs --ratchet  shrink the baseline to the current counts (never grows it)
//   node scripts/checkLintBaseline.mjs --backlog  print the cleanup backlog from the baseline (no linting)
//   --files <paths…>                              check only these files (used by the Claude edit hook)
//   --no-metrics                                  skip writing .audit/quality/lint-metrics.json (git hooks)
//   node scripts/checkLintBaseline.mjs --rebase   record current counts as the baseline; only when a
//                                                 new rule is introduced (docs/quality/rules.md)
const root = process.cwd();
const baselinePath = path.join(root, "scripts", "quality", "eslint-baseline.json");
const filesIndex = process.argv.indexOf("--files");
const onlyFiles = filesIndex >= 0 ? process.argv.slice(filesIndex + 1).filter(arg => !arg.startsWith("--")) : null;
const mode = process.argv.includes("--rebase") ? "rebase" : process.argv.includes("--ratchet") ? "ratchet" : "check";

function countsByFile(results) {
  const files = {};
  for (const result of results) {
    if (!result.messages.length) continue;
    const relative = path.relative(root, result.filePath).replaceAll("\\", "/");
    const counts = {};
    for (const message of result.messages) {
      const key = `${message.ruleId || "parse"}:${message.severity}`;
      counts[key] = (counts[key] || 0) + 1;
    }
    files[relative] = counts;
  }
  return files;
}

function sorted(entries) {
  return Object.fromEntries(Object.keys(entries).sort().map(file =>
    [file, Object.fromEntries(Object.keys(entries[file]).sort().map(key => [key, entries[file][key]]))]));
}

function writeBaseline(baseline, entries) {
  fs.writeFileSync(baselinePath, `${JSON.stringify({ ...baseline, entries: sorted(entries) }, null, 2)}\n`);
}

function ratchet(baselineEntries, current) {
  const next = {};
  for (const [file, rules] of Object.entries(baselineEntries)) {
    for (const [key, allowed] of Object.entries(rules)) {
      const count = Math.min(allowed, current[file]?.[key] || 0);
      if (count > 0) (next[file] ??= {})[key] = count;
    }
  }
  return next;
}

function compare(baselineEntries, current) {
  const regressions = [];
  const outgrown = [];
  for (const [file, rules] of Object.entries(current)) {
    for (const [key, count] of Object.entries(rules)) {
      const allowed = baselineEntries[file]?.[key] || 0;
      if (count > allowed) regressions.push(`${file}: ${key} ${count} (baseline ${allowed})`);
    }
  }
  for (const [file, rules] of Object.entries(baselineEntries)) {
    for (const [key, allowed] of Object.entries(rules)) {
      const count = current[file]?.[key] || 0;
      if (count < allowed) outgrown.push(`${file}: ${key} ${count} (baseline ${allowed})`);
    }
  }
  return { regressions, outgrown };
}

function printBacklog(entries) {
  const byRule = {};
  const byFile = [];
  for (const [file, rules] of Object.entries(entries)) {
    let total = 0;
    for (const [key, count] of Object.entries(rules)) {
      const rule = key.replace(/:\d$/, "");
      byRule[rule] = (byRule[rule] || 0) + count;
      total += count;
    }
    byFile.push([total, file]);
  }
  console.log("Remaining violations by rule:");
  for (const [rule, count] of Object.entries(byRule).sort((a, b) => b[1] - a[1])) console.log(`  ${String(count).padStart(4)}  ${rule}`);
  console.log("\nFiles with the most violations:");
  for (const [total, file] of byFile.sort((a, b) => b[0] - a[0]).slice(0, 15)) console.log(`  ${String(total).padStart(4)}  ${file}`);
}

async function main() {
  if (process.argv.includes("--backlog")) {
    printBacklog(JSON.parse(fs.readFileSync(baselinePath, "utf8")).entries);
    return;
  }
  // Files outside the lint scope (eslint.config.mjs ignores) are skipped silently.
  const eslint = new ESLint({ warnIgnored: false });
  const targets = onlyFiles ?? ["src/**/*.{ts,tsx}", "tests/**/*.ts", "scripts/**/*.{ts,mjs}"];
  const results = await eslint.lintFiles(targets);
  const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
  const current = countsByFile(results);

  if (mode === "rebase") {
    writeBaseline(baseline, current);
    console.log(`Baseline rebased: ${Object.keys(current).length} files carry recorded violations.`);
    return;
  }
  if (mode === "ratchet") {
    writeBaseline(baseline, ratchet(baseline.entries, current));
    console.log("Baseline ratcheted to the current counts.");
    return;
  }

  if (onlyFiles) {
    const checked = new Set(results.map(result => path.relative(root, result.filePath).replaceAll("\\", "/")));
    const scoped = Object.fromEntries(Object.entries(baseline.entries).filter(([file]) => checked.has(file)));
    const { regressions } = compare(scoped, current);
    for (const result of results) {
      const relative = path.relative(root, result.filePath).replaceAll("\\", "/");
      if (!regressions.some(line => line.startsWith(`${relative}:`))) continue;
      for (const message of result.messages) console.error(`${relative}:${message.line}:${message.column} ${message.ruleId} ${message.message}`);
    }
    if (regressions.length) {
      console.error(`Above the lint baseline:\n${regressions.join("\n")}`);
      process.exitCode = 1;
    }
    return;
  }

  const { regressions, outgrown } = compare(baseline.entries, current);
  const errors = results.reduce((sum, result) => sum + result.errorCount, 0);
  const warnings = results.reduce((sum, result) => sum + result.warningCount, 0);
  const cleanFiles = results.filter(result => !result.messages.length).length;
  const report = {
    baselineVersion: baseline.version,
    filesScanned: results.length,
    cleanFiles,
    cleanFileRate: results.length ? Number((cleanFiles / results.length * 100).toFixed(2)) : 100,
    errors,
    warnings,
    regressions,
    outgrown,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!process.argv.includes("--no-metrics")) {
    fs.mkdirSync(path.join(root, ".audit", "quality"), { recursive: true });
    fs.writeFileSync(path.join(root, ".audit", "quality", "lint-metrics.json"), `${JSON.stringify(report, null, 2)}\n`);
  }
  if (regressions.length) {
    console.error("New lint violations above the baseline. Fix them; the baseline never grows for new code.");
    process.exitCode = 1;
  } else if (outgrown.length) {
    console.error("Violations were fixed: run `npm run lint:ratchet` and commit the smaller baseline.");
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
