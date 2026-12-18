import { execFileSync } from "node:child_process";
import fs from "node:fs";

// Repository rules that ESLint cannot see (docs/quality/rules.md, groups F-H).
//   node scripts/checkRepoRules.mjs hygiene                 root allowlist, reasons on eslint-disable
//   node scripts/checkRepoRules.mjs branch                  no commits straight onto main
//   node scripts/checkRepoRules.mjs commit-msg <file>       Conventional Commit subject, at most 72 chars
//   node scripts/checkRepoRules.mjs size --staged           commit size (warn > 400, fail > 800)
//   node scripts/checkRepoRules.mjs size <base>..<head>     pull request size (fail > 400)
// A change may go over a size limit only with a "Size-Exception: <reason>" line in the
// commit message or pull request body (pass the body file with --body <file>).

const ROOT_ALLOWLIST = new Set([
  ".audit", ".claude", ".easignore", ".env.example", ".firebaserc", ".gitattributes", ".githooks", ".github", ".gitignore", ".maestro", ".serena", ".store",
  "App.tsx", "CLAUDE.md", "INSTALL.md", "README.md", "android", "app.json", "assets", "docs", "eas.json",
  "eslint.config.mjs", "firebase.json", "firestore.indexes.json", "firestore.rules", "package-lock.json",
  "package.json", "public", "scripts", "skills-lock.json", "src", "tests", "tsconfig.json",
]);
const COMMIT_TYPES = ["feat", "fix", "refactor", "perf", "test", "docs", "chore", "ci", "build", "style", "revert", "content", "a11y", "release"];
// Bundled catalogues, translations, lock files and generated reports do not count toward size.
const SIZE_EXEMPT = /^(package-lock\.json|src\/content\/|src\/i18n\/|\.audit\/|docs\/|scripts\/quality\/|graphify-out\/)/;

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const fail = message => { console.error(`✖ ${message}`); process.exitCode = 1; };

/**
 * The text outside HTML comments. An unclosed comment hides the rest of the
 * text, as it does when GitHub renders the description.
 */
function withoutHtmlComments(text) {
  let visible = "";
  let from = 0;
  for (;;) {
    const start = text.indexOf("<!--", from);
    if (start < 0) return visible + text.slice(from);
    visible += text.slice(from, start);
    const end = text.indexOf("-->", start + 4);
    if (end < 0) return visible;
    from = end + 3;
  }
}

function hygiene() {
  const files = git("ls-files", "-z").split("\0").filter(Boolean);
  const outside = [...new Set(files.map(file => file.split("/")[0]))].filter(entry => !ROOT_ALLOWLIST.has(entry));
  if (outside.length) fail(`Not allowed in the repository root: ${outside.join(", ")} (logs and screenshots go to .audit/runs/)`);
  const sources = files.filter(file => /^(src|tests|scripts)\/.*\.(ts|tsx|mjs)$/.test(file) && fs.existsSync(file));
  for (const file of sources) {
    fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line, index) => {
      if (/(\/\/|\/\*)\s*eslint-disable/.test(line) && !/eslint-disable\S*(\s+[\w@/-]+,?)*\s+--\s+\S/.test(line)) {
        fail(`${file}:${index + 1}: eslint-disable needs a reason ("// eslint-disable-next-line rule -- why")`);
      }
    });
  }
  if (!process.exitCode) console.log("Repository hygiene passed.");
}

function branch() {
  const name = git("rev-parse", "--abbrev-ref", "HEAD");
  if (["main", "master"].includes(name)) fail(`Commit on a ${name} branch: create a feat/, fix/ or chore/ branch first.`);
}

function commitMessage(file) {
  const message = fs.readFileSync(file, "utf8").replace(/^#.*$/gm, "").trim();
  const subject = message.split(/\r?\n/)[0];
  if (/^(Merge|Revert) /.test(subject)) return;
  const pattern = new RegExp(`^(${COMMIT_TYPES.join("|")})(\\([a-z0-9-]+\\))?!?: \\S`);
  if (!pattern.test(subject)) fail(`Subject must look like "feat(scope): add …"; types: ${COMMIT_TYPES.join(", ")}`);
  if (subject.length > 72) fail(`Subject is ${subject.length} characters; the limit is 72.`);
}

function changedLines(args) {
  return git("diff", "--numstat", ...args).split(/\r?\n/).filter(Boolean).reduce((sum, row) => {
    const [added, removed, file] = row.split("\t");
    if (SIZE_EXEMPT.test(file) || added === "-") return sum;
    return sum + Number(added) + Number(removed);
  }, 0);
}

function size(target, bodyFile) {
  const staged = target === "--staged";
  const lines = changedLines(staged ? ["--cached"] : [target]);
  // HTML comments are the template's guidance, not the author's justification.
  const raw = bodyFile && fs.existsSync(bodyFile) ? fs.readFileSync(bodyFile, "utf8") : "";
  const body = withoutHtmlComments(raw);
  const excused = /^Size-Exception: \S/m.test(body);
  const [warnAt, failAt] = staged ? [400, 800] : [400, 400];
  const label = staged ? "This commit" : "This pull request";
  if (lines > failAt && !excused) {
    fail(`${label} changes ${lines} lines (limit ${failAt}, content and generated files excluded). Split it, ` +
      `or explain with a "Size-Exception: <reason>" line.`);
  } else if (lines > warnAt) {
    console.warn(`⚠ ${label} changes ${lines} lines; aim for ${warnAt} or fewer.`);
  }
}

const [command, ...rest] = process.argv.slice(2);
const option = name => { const index = rest.indexOf(name); return index >= 0 ? rest[index + 1] : undefined; };
if (command === "hygiene") hygiene();
else if (command === "branch") branch();
else if (command === "commit-msg") commitMessage(rest[0]);
else if (command === "size") size(rest[0], option("--body"));
else fail(`Unknown command "${command}". Use hygiene, branch, commit-msg or size.`);
