// ESLint for the dashboard code (src/, shared/, tests/, scripts/ and the root config files).
// The video work (remotion/, projects/, experiments/, tools/, services/, seed/) is out of scope.
//
// The Worker (src/worker), the wire types (shared/contracts) and the web (src/web) are held to every
// rule as an error, with the import boundaries on. The rest (tests, scripts) is linted as it is:
// rules it breaks in bulk are warnings.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// ---- import boundaries (docs/engineering/code-architecture.md) ----
// The Worker's rules: the layers of a feature, features talking only through index.ts,
// platform/ and integrations/ below every feature, Hono only at the HTTP edge, SQL only in repos.
// The web's rules (docs/engineering/code-architecture.md "Web", also checked by
// src/web/architecture.test.tsx): a feature uses another only through its index.ts and never
// imports app/; ui/ and lib/ import no feature and not app/; lib/ does not import ui/.
const WEB_BOUNDARY = "error";

const pattern = (group, message) => ({ group, message });
const regex = (re, message, allowTypeImports = false) => ({ regex: re, message, allowTypeImports });
const worker = (...patterns) => ["error", { patterns }];
const web = (...patterns) => [WEB_BOUNDARY, { patterns }];

// Import specifiers as a file inside src/worker/features/<name>/ writes them.
const HONO = regex("^hono(/|$)", "Only *.routes.ts and *.middleware.ts (and index.ts, mcp/server.ts) use Hono.");
const MCP = regex("^\\.\\./\\.\\./mcp/", "Only *.mcp.ts files use mcp/. Formatters shared with services are in platform/format.ts.");
const INTEGRATIONS = regex("^\\.\\./\\.\\./integrations/", "Outside services are called from a service (or a *.files.ts), never from here.");
const INSIDE_OTHER_FEATURE = regex("^\\.\\./[^./][^/]*/", "Import another feature from its index.ts (../<feature>), never a file inside it.");
const ANY_FEATURE = regex("^\\.\\./[^./][^/]*$", "A repo is SQL only: it imports no other feature.");
const OWN_ROUTES_OR_TOOLS = regex("^\\./[^/]+\\.(routes|mcp)$", "index.ts exports services, types and the auth middleware; never routes or tools.");
const INTEGRATION_TYPES = regex("^\\.\\./\\.\\./integrations/", "Pure layers may use an integration's types only; its calls belong in a service.", true);
const OWN_EDGE = regex("^\\./[^/]+\\.(routes|mcp|middleware)$", "The edge (routes, tools) calls the service; nothing below it imports the edge.");
const OWN_UPPER_FOR_REPO = regex("^\\./[^/]+\\.(service|files|markdown|view)$", "A repo is SQL only: rows in, rows out.");
const OWN_REPO = regex(
  "^\\./[^/]+\\.repo$",
  "Call the feature's service; only its services (and *.files.ts) read a repo. Row types reach the edge through the service.",
  true,
);
const OWN_VIEW_OR_MARKDOWN = regex(
  "^\\./[^/]+\\.(view|markdown)$",
  "Services return rows or domain objects: the routes and tools build the view (*.view.ts) and the Markdown (*.markdown.ts).",
);
const FEATURES = regex("(^|/)features(/|$)", "platform/ and integrations/ import nothing from features/.");
const ANY_HONO = regex("^hono(/|$)", "platform/ uses Hono only for types (platform/http.ts).", true);

const SQL = { selector: "CallExpression[callee.property.name='prepare']", message: "SQL lives in *.repo.ts (or platform/db.ts)." };
const env = (binding) => ({
  selector: `MemberExpression[property.name='${binding}'][object.property.name='env'], MemberExpression[property.name='${binding}'][object.name='env']`,
  message: `The edge never touches env.${binding}: call a service.`,
});

const NO_WEB_FEATURES = pattern(["**/features", "**/features/**", "**/app", "**/app/**"], "ui/ and lib/ know nothing about features or the app.");
const NO_WEB_UI = pattern(["**/ui", "**/ui/**"], "lib/ does not import ui/.");
// A file `depth` folders below src/web/features/<name>/ reaches another feature with depth+1 "../".
const up = (depth) => `^(\\.\\./){${depth + 1}}`;
const webFeature = (depth) => [
  regex(`${up(depth)}[^./][^/]*/(?!index$).+`, "Import another feature from its index.ts (features/<name>), never a file inside it."),
  regex(`${up(depth + 1)}app(/|$)`, "A feature does not import app/."),
];

const F = "src/worker/features/*";
const boundaries = [
  // Every file of a feature: other features only through their index.ts.
  { files: [`${F}/*.ts`], rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP) } },
  {
    files: [`${F}/*.repo.ts`],
    rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, INTEGRATIONS, ANY_FEATURE, OWN_EDGE, OWN_UPPER_FOR_REPO) },
  },
  {
    files: [`${F}/*.service.ts`, `${F}/*.rules.ts`, `${F}/*.files.ts`, `${F}/*.markdown.ts`, `${F}/*.view.ts`, `${F}/*.types.ts`],
    rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, OWN_EDGE) },
  },
  {
    files: [`${F}/*.rules.ts`, `${F}/*.markdown.ts`, `${F}/*.view.ts`],
    rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, OWN_EDGE, INTEGRATION_TYPES, OWN_REPO) },
  },
  // Below the edge nothing builds a view or Markdown of its own feature.
  {
    files: [`${F}/*.service.ts`, `${F}/*.files.ts`],
    rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, OWN_EDGE, OWN_VIEW_OR_MARKDOWN) },
  },
  {
    files: [`${F}/*.rules.ts`],
    rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, OWN_EDGE, INTEGRATION_TYPES, OWN_REPO, OWN_VIEW_OR_MARKDOWN) },
  },
  { files: [`${F}/*.routes.ts`, `${F}/*.middleware.ts`], rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, MCP, INTEGRATIONS, OWN_REPO) } },
  { files: [`${F}/*.mcp.ts`], rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, INTEGRATIONS, OWN_REPO) } },
  { files: [`${F}/index.ts`], rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO, MCP, OWN_ROUTES_OR_TOOLS) } },
  { files: [`${F}/*.test.ts`], rules: { "no-restricted-imports": worker(INSIDE_OTHER_FEATURE, HONO) } },
  { files: ["src/worker/platform/**/*.ts", "src/worker/integrations/**/*.ts"], rules: { "no-restricted-imports": worker(FEATURES, ANY_HONO) } },
  // SQL only in repos; the edge and the pure layers never touch the bindings.
  {
    files: ["src/worker/**/*.ts"],
    ignores: ["src/worker/**/*.repo.ts", "src/worker/platform/db.ts", "src/worker/**/*.test.ts"],
    rules: { "no-restricted-syntax": ["error", SQL] },
  },
  {
    files: [`${F}/*.routes.ts`, `${F}/*.mcp.ts`, `${F}/*.middleware.ts`, `${F}/*.rules.ts`, `${F}/*.markdown.ts`, `${F}/*.view.ts`],
    rules: { "no-restricted-syntax": ["error", SQL, env("DB"), env("ASSETS_BUCKET")] },
  },
  { files: ["src/web/ui/**/*.{ts,tsx}"], rules: { "no-restricted-imports": web(NO_WEB_FEATURES) } },
  { files: ["src/web/lib/**/*.{ts,tsx}"], rules: { "no-restricted-imports": web(NO_WEB_FEATURES, NO_WEB_UI) } },
  ...[0, 1, 2, 3].map((depth) => ({
    files: [`src/web/features/*/${"*/".repeat(depth)}*.{ts,tsx}`],
    rules: { "no-restricted-imports": web(...webFeature(depth)) },
  })),
];

// ---- colours only in src/web/styles/tokens.css ----
// Hex and rgb()/hsl() literals in web code. The two declared data files hold colours that are data
// (a brand's palette, a style's swatches), not the dashboard's look.
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(/.source;
const COLOUR_DATA_FILES = ["src/web/features/projects/branding-data.ts", "src/web/features/styles/style-data.ts"];
const NO_COLOURS = [
  { selector: `Literal[value=/${COLOUR}/]`, message: "No colour values in components: use a variable from src/web/styles/tokens.css." },
  { selector: `TemplateElement[value.raw=/${COLOUR}/]`, message: "No colour values in components: use a variable from src/web/styles/tokens.css." },
];
// ---- features compose the kit ----
// A feature draws no control of its own: Button, IconButton, TextButton, Pressable, Input, Select,
// Textarea, Checkbox, Switch, RadioGroup, FileInput, ColorInput (src/web/ui) carry focus, names,
// press feedback and the Field wiring. And a fixed look is a class, not an inline style.
const KIT_ONLY = ["button", "input", "select", "textarea"].map((tag) => ({
  selector: `JSXOpeningElement[name.name='${tag}']`,
  message: `No raw <${tag}> in a feature: use the kit control from src/web/ui (docs/DESIGN.md "The kit").`,
}));
const NO_STATIC_STYLE = {
  selector: "JSXAttribute[name.name='style'] > JSXExpressionContainer > ObjectExpression > Property[value.type='Literal']",
  message: "A fixed value is a class in the feature's CSS; inline style is only for values computed at run time.",
};

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      ".wrangler/**",
      "remotion/**",
      "projects/**",
      "experiments/**",
      "tools/**",
      "services/**",
      "seed/**",
      "renders/**",
      "brand/**",
      "public/**",
      "docs/**",
      "src/worker/seed/bundle.json",
      "src/worker/seed/assets.manifest.json",
      "worker-configuration.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module" },
    rules: {
      // Rules today's code breaks are warnings until the refactor fixes those places (the source is
      // not edited before then); every other rule of the recommended sets is an error.
      // PHASE 3: turn these back to "error" once the code they flag has moved and been cleaned up.
      "@typescript-eslint/no-non-null-assertion": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/no-unused-expressions": "warn",
      "no-irregular-whitespace": "warn",
      "no-control-regex": "warn",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["warn", { fixStyle: "inline-type-imports" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: ["src/worker/**/*.ts", "shared/**/*.ts"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    // The Worker and the wire types are clean: what is a warning elsewhere is an error here.
    files: ["src/worker/**/*.ts", "shared/contracts/**/*.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/no-unused-expressions": "error",
      "no-irregular-whitespace": "error",
      "no-control-regex": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  {
    files: ["src/web/**/*.{ts,tsx}", "tests/ui/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // The web is clean: what is a warning elsewhere is an error here.
    files: ["src/web/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/no-unused-expressions": "error",
      "no-irregular-whitespace": "error",
      "no-control-regex": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: ["src/web/**/*.{ts,tsx}"],
    ignores: COLOUR_DATA_FILES,
    rules: { "no-restricted-syntax": ["error", ...NO_COLOURS] },
  },
  {
    files: ["src/web/features/**/*.tsx"],
    ignores: ["src/web/features/**/*.test.tsx"],
    rules: { "no-restricted-syntax": ["error", ...NO_COLOURS, ...KIT_ONLY, NO_STATIC_STYLE] },
  },
  {
    // Allowed: the two range sliders of the ElevenLabs voice form. features/voice is being changed
    // on another branch; they become the kit's <Input type="range"> when that lands.
    files: ["src/web/features/voice/components/ElevenVoiceForm.tsx"],
    rules: { "no-restricted-syntax": ["error", ...NO_COLOURS, NO_STATIC_STYLE] },
  },
  {
    files: ["scripts/**/*.{js,mjs}", "*.config.{js,ts}", "vitest.config.ts", "eslint.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["tests/**/*.ts"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  ...boundaries,
);
