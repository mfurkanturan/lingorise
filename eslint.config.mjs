import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

// Rule catalogue: docs/quality/rules.md. Existing violations are recorded in
// scripts/quality/eslint-baseline.json and may only shrink (npm run lint:ratchet).
const PRESENTATION = [
  "src/app/**/*.tsx", "src/components/**/*.tsx", "src/context/**/*.tsx",
  "src/features/**/*.tsx", "src/screens/**/*.tsx", "src/state/**/*.tsx",
];

const STYLE_PROP = "JSXAttribute[name.name=/^(style|contentContainerStyle)$/]";
// A fixed value at `path`: a literal, a template without ${}, a negative
// number or a named colour token (C.x, not data-driven C[key]).
const fixedAt = (path) => [
  `[${path}.type='Literal']`,
  `[${path}.type='TemplateLiteral'][${path}.expressions.length=0]`,
  `[${path}.type='UnaryExpression'][${path}.argument.type='Literal']`,
  `[${path}.type='MemberExpression'][${path}.computed=false][${path}.object.name='C']`,
].join(", ");
const STATIC_VALUE = `Property:matches(${fixedAt("value")}, `
  + `[value.type='ConditionalExpression']:matches(${fixedAt("value.consequent")})`
  + `:matches(${fixedAt("value.alternate")}))`;
// A plain string: a quoted literal or a template without ${}.
const textAt = (path) => `:matches([${path}.type='Literal'][${path}.raw=/^["']/], `
  + `[${path}.type='TemplateLiteral'][${path}.expressions.length=0])`;
const TEXT_BRANCH = `${textAt("consequent")}${textAt("alternate")}`;

export default tseslint.config(
  {
    ignores: [
      "node_modules/**",
      "android/**",
      ".audit/**",
      "coverage/**",
      "src/content/questions/**",
      "src/content/vocabulary/**",
      "src/i18n/**",
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}", "tests/**/*.ts", "scripts/**/*.{ts,mjs}"],
    languageOptions: { globals: globals.node },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  // Size and shape limits for application code. Bundled lesson data in
  // src/content is a catalogue, not logic, so it is exempt.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/content/**"],
    rules: {
      "max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 80, skipBlankLines: true, skipComments: true, IIFEs: true }],
      "complexity": ["error", 15],
      "max-params": ["error", 4],
      "max-depth": ["error", 3],
      "max-len": ["error", {
        code: 120, ignoreStrings: true, ignoreTemplateLiterals: true, ignoreUrls: true, ignoreRegExpLiterals: true,
      }],
    },
  },
  // Domain is pure: time and randomness are passed in, never read here.
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-syntax": ["error",
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: "Domain must not read the clock: take `now` as a parameter." },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: "Domain must not read the clock: take `today` as a parameter." },
        { selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']", message: "Domain must not create randomness: take a random source as a parameter." },
      ],
    },
  },
  // User-facing text comes from src/i18n and styles from StyleSheet objects.
  {
    files: PRESENTATION,
    rules: {
      "no-restricted-syntax": ["error",
        // Only fixed values belong in StyleSheet.create. Animated values,
        // computed sizes and data-driven colours are dynamic by nature.
        {
          selector: `${STYLE_PROP} ObjectExpression:not(CallExpression > ObjectExpression):has(> ${STATIC_VALUE})`,
          message: "Inline style with a fixed value: move it into a StyleSheet.create block.",
        },
        // Picking between two hard-coded strings is copy that belongs in
        // src/i18n. Picking a localised data field (titleTr / titleEn) is not.
        {
          selector: `ConditionalExpression[test.type='Identifier'][test.name='tr']${TEXT_BRANCH}`,
          message: "Locale-picked text: put the copy in src/i18n and read it from copy.",
        },
        {
          selector: `ConditionalExpression[test.type='BinaryExpression'][test.right.value='tr']${TEXT_BRANCH}`,
          message: "Locale-picked text: put the copy in src/i18n and read it from copy.",
        },
      ],
    },
  },
);
