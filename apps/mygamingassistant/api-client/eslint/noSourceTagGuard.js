// A "No Forever source" tag may only be built from a Forever table that was checked and found missing
// (data/provenance/noSourceTags.ts, backed by foreverTableCheck.json). Every other file gets the tag by importing
// one of those shared tags, so a screen can't claim it without the evidence.
//
// The rule works on the syntax tree, not on text. It makes the obvious ways of hand-building the tag fail lint; it is not a
// proof. The types stop a hand-written tag from compiling, and `checkedProvenanceTag` (noSourceTags.ts) turns whatever still gets
// through into an "Unconfirmed" badge at runtime. It closes these doors:
//   1. Spelling the name: "noSource" in a string, template, JSX attribute or type, and any string that
//      adds up to it (`"no" + "Source"`, a template with parts, a const alias, .concat, [..].join("")).
//   2. Reaching it through PROVENANCE: `.noSource` however it is written (optional, `!`, `as`, ["noSource"], a computed key
//      that can't be read at lint time), `typeof PROVENANCE.noSource`.
//   3. Casting to those types: any type name inside an `as` / `<T>` (`as Exclude<ProvenanceTag, X>`, `as NoSourceProvenanceTag["detail"]`,
//      `as Parameters<(t: ProvenanceTag) => void>[0]`), and importing the brand types (`noSourceEvidence`, `noSourceProvenanceTag`),
//      which is how a renamed `as Ev` would get in. The types stop a hand-written tag from compiling; casts, JSON.parse and Object.assign
//      still get past tsc, so `checkedProvenanceTag` re-checks every tag at the badge.
//   4. Carrying PROVENANCE somewhere else so the name is spelled out of sight: an alias (`const P = PROVENANCE`,
//      `import { PROVENANCE as P }`), a spread, Object.values/entries, a destructure, a re-export. Outside the
//      files that define it, PROVENANCE may only be read as `PROVENANCE.<name>`.
// Shared by the website, the phone app and this package; `src/__tests__/noSourceTagGuardLint.test.ts` proves each form.

const NAME = "noSource";
const PROVENANCE = "PROVENANCE";
const MESSAGE =
  "Don't build a No Forever source tag here: import NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG or NO_SOURCE_TRAINERS_TAG from data/provenance/noSourceTags, which tie the tag to a checked Forever table.";

const WRAPPERS = new Set(["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion", "ChainExpression"]);
const MAX_DEPTH = 8;
// Casting to one of these would hand a plain value the type system's proof that a source was checked.
const CAST_TYPES = new Set(["Provenance", "ProvenanceTag", "NoSourceProvenanceTag", "NoSourceEvidence"]);
// The two type files that make a tag "No Forever source": only noSourceTags.ts (and the type files themselves) may import them.
// Names that lead to the tag types or a shared tag from inside a type: `typeof NO_SOURCE_LOOT_TAG.detail`, `ReturnType<typeof withNote>`.
const TAG_VALUE_NAME = /^(NO_SOURCE_[A-Z_]+|withNote|checkedProvenanceTag|legendTag)$/;
// Type operators that derive a type from another: an alias built with one over a tag type hides the tag's name from a later cast.
const DERIVING = new Set(["Exclude", "Extract", "Pick", "Omit", "ReturnType", "Parameters", "Awaited", "NonNullable"]);
// A file that deals in No Forever source tags: the checks that would be noise elsewhere only run in these.
const TAG_MENTION = /NO_SOURCE_|NoSourceProvenanceTag|noSourceTags|ProvenanceTag/;
const BRAND_MODULES = /(^|\/)(noSourceEvidence|noSourceProvenanceTag)$/;

/** Every type name written anywhere inside a type: `Exclude<ProvenanceTag, X>`, `NoSourceProvenanceTag["detail"]`, `Parameters<(t: ProvenanceTag) => void>[0]`. */
function typeNames(node, found = new Set(), seen = new Set()) {
  if (!node || typeof node.type !== "string" || seen.has(node)) return found;
  seen.add(node);
  if (node.type === "Identifier") found.add(node.name);
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || key === "loc" || key === "range") continue;
    if (Array.isArray(value)) value.forEach((child) => typeNames(child, found, seen));
    else if (value && typeof value === "object") typeNames(value, found, seen);
  }
  return found;
}

function unwrap(node) {
  let current = node;
  while (current && WRAPPERS.has(current.type)) current = current.expression;
  return current;
}

function resolveConst(context, identifier) {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      const [definition] = variable.defs;
      const declaration = definition?.node;
      const isConst = definition?.type === "Variable" && declaration?.id?.type === "Identifier" && declaration.parent?.kind === "const";
      return isConst ? declaration.init : null;
    }
    scope = scope.upper;
  }
  return null;
}

/** The string an expression always evaluates to, or null when it can't be known without running the code. */
function staticString(context, node, depth = 0) {
  const inner = unwrap(node);
  if (!inner || depth > MAX_DEPTH) return null;
  const next = (child) => staticString(context, child, depth + 1);
  switch (inner.type) {
    case "Literal":
      return typeof inner.value === "string" ? inner.value : null;
    case "TemplateLiteral": {
      let text = "";
      for (let i = 0; i < inner.quasis.length; i += 1) {
        text += inner.quasis[i].value.cooked ?? "";
        if (i < inner.expressions.length) {
          const part = next(inner.expressions[i]);
          if (part === null) return null;
          text += part;
        }
      }
      return text;
    }
    case "BinaryExpression": {
      if (inner.operator !== "+") return null;
      const left = next(inner.left);
      const right = left === null ? null : next(inner.right);
      return right === null ? null : left + right;
    }
    case "Identifier": {
      const init = resolveConst(context, inner);
      return init ? next(init) : null;
    }
    case "CallExpression": {
      const callee = unwrap(inner.callee);
      if (callee?.type !== "MemberExpression" || callee.computed || inner.arguments.some((a) => a.type === "SpreadElement")) return null;
      if (callee.property.name === "concat") {
        const parts = [callee.object, ...inner.arguments].map(next);
        return parts.includes(null) ? null : parts.join("");
      }
      const target = unwrap(callee.object);
      if (callee.property.name === "join" && target?.type === "ArrayExpression") {
        const separator = inner.arguments.length ? next(inner.arguments[0]) : ",";
        const parts = target.elements.map((element) => (element && element.type !== "SpreadElement" ? next(element) : null));
        return separator === null || parts.includes(null) ? null : parts.join(separator);
      }
      return null;
    }
    default:
      return null;
  }
}

/** `PROVENANCE`, or `<namespace>.PROVENANCE`: the expression that reaches the tag kinds. */
function isProvenanceRef(context, node) {
  if (node.type === "Identifier") return node.name === PROVENANCE;
  if (node.type !== "MemberExpression") return false;
  return node.computed ? staticString(context, node.property) === PROVENANCE : node.property.name === PROVENANCE;
}

const rule = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const report = (node) => context.report({ node, message: MESSAGE });
    const mentionsATag = () => TAG_MENTION.test(context.sourceCode.getText());
    const namesNoSource = (node) => {
      return staticString(context, node) === NAME;
    };

    /** A reference to PROVENANCE is fine only as `PROVENANCE.<anything but noSource>`. */
    function checkUse(ref) {
      let child = ref;
      let parent = ref.parent;
      while (parent && WRAPPERS.has(parent.type) && parent.expression === child) {
        child = parent;
        parent = parent.parent;
      }
      if (parent.type === "MemberExpression" && parent.object === child) {
        if (!parent.computed) return parent.property.name === NAME ? report(parent) : undefined;
        return staticString(context, parent.property) === null || namesNoSource(parent.property) ? report(parent) : undefined;
      }
      if (parent.type === "TSQualifiedName" && parent.left === child) return parent.right.name === NAME ? report(parent) : undefined;
      if (parent.type === "VariableDeclarator" && parent.id === child) return undefined;
      report(ref);
    }

    return {
      Literal(node) {
        if (node.value === NAME) report(node);
      },
      TemplateElement(node) {
        if (node.value.cooked === NAME) report(node);
      },
      "BinaryExpression, TemplateLiteral, CallExpression"(node) {
        const parent = node.parent;
        const partOfLarger = parent.type === "BinaryExpression" || (parent.type === "CallExpression" && parent.callee === node);
        if (!partOfLarger && namesNoSource(node)) report(node);
      },
      Identifier(node) {
        if (node.name !== PROVENANCE) return;
        const parent = node.parent;
        if (parent.type === "ImportSpecifier") {
          if (parent.imported === node && parent.local.name !== PROVENANCE) report(parent);
          return;
        }
        if (parent.type === "ExportSpecifier") return report(parent);
        if (parent.type === "MemberExpression" && parent.property === node && !parent.computed) return;
        if (parent.type === "Property" && parent.key === node && !parent.computed && !parent.shorthand) return;
        checkUse(node);
      },
      MemberExpression(node) {
        if (node.type === "MemberExpression" && isProvenanceRef(context, node)) checkUse(node);
      },
      "ObjectPattern > Property"(node) {
        if (!node.computed && ((node.key.type === "Identifier" && node.key.name === PROVENANCE) || (node.key.type === "Literal" && node.key.value === PROVENANCE))) report(node);
        if (node.computed && staticString(context, node.key) === PROVENANCE) report(node);
      },
      "TSAsExpression, TSTypeAssertion"(node) {
        const names = [...typeNames(node.typeAnnotation)];
        if (names.some((name) => CAST_TYPES.has(name) || TAG_VALUE_NAME.test(name))) return report(node);
        // `as never`, `as any` and `as ReturnType<...>` are ordinary casts elsewhere: they only count in a file that deals in tags.
        const bottom = node.typeAnnotation.type === "TSNeverKeyword" || node.typeAnnotation.type === "TSAnyKeyword";
        if ((bottom || names.includes("ReturnType")) && mentionsATag()) report(node);
      },
      TSTypeAliasDeclaration(node) {
        const names = [...typeNames(node.typeAnnotation)];
        if (names.some((name) => DERIVING.has(name)) && names.some((name) => CAST_TYPES.has(name) || TAG_VALUE_NAME.test(name))) report(node);
      },
      TSTypePredicate(node) {
        if (node.typeAnnotation && [...typeNames(node.typeAnnotation)].some((name) => CAST_TYPES.has(name))) report(node);
      },
      Program() {
        if (!mentionsATag()) return;
        for (const comment of context.sourceCode.getAllComments()) {
          if (/@ts-(expect-error|ignore|nocheck)/.test(comment.value)) context.report({ loc: comment.loc, message: MESSAGE });
        }
      },
      ImportDeclaration(node) {
        if (BRAND_MODULES.test(node.source.value)) report(node);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal" && BRAND_MODULES.test(String(node.source.value))) report(node);
      },
      TSImportType(node) {
        const source = node.argument?.literal ?? node.argument;
        if (source?.type === "Literal" && BRAND_MODULES.test(String(source.value))) report(node);
      },
    };
  },
};

const RULE_ID = "mga-provenance/no-hand-built-no-source";
// Anchored at the package root (each package's own config uses them): its tests, e2e specs and this folder, nothing else.
const NOT_SHIPPED = ["__tests__/**", "src/**/__tests__/**", "updater/__tests__/**", "src/**/*.test.{ts,tsx}", "e2e/**", "eslint/**"];

/**
 * Flat-config blocks: the rule everywhere, off for tests, e2e specs, lint config and for `allowedFiles` (the shared tag modules).
 * @param {string[]} allowedFiles globs, relative to the package using this config
 */
export function noSourceTagGuard(allowedFiles = []) {
  return [
    { plugins: { "mga-provenance": { rules: { "no-hand-built-no-source": rule } } }, rules: { [RULE_ID]: "error" } },
    { files: [...NOT_SHIPPED, ...allowedFiles], rules: { [RULE_ID]: "off" } },
  ];
}

/** The only api-client files that may name the tag: its definition, labels, icons, the shared tags and the unrelated plan-note kind. */
export const NO_SOURCE_ALLOWED_FILES = [
  "src/wow/types/provenance/provenance.ts",
  "src/wow/data/provenance/noSourceTags.ts",
  "src/wow/types/provenance/noSourceProvenanceTag.ts",
  "src/wow/types/provenance/noSourceEvidence.ts",
  "src/wow/types/provenance/provenanceTag.ts",
  "src/wow/types/provenance/plainProvenance.ts",
  "src/wow/data/provenance/provenanceLabels.ts",
  "src/wow/data/provenance/provenanceIcons.ts",
  "src/wow/types/goalPlanner/planNoteKind.ts",
];
