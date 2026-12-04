import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";

const API_CLIENT = "@mygamingassistant/api-client/";
const API_CLIENT_SRC = resolve(__dirname, "../../api-client/src");
const SUFFIXES = ["", ".ts", ".tsx", ".js", "/index.ts", "/index.tsx"];

/** What one file imports at run time, lazy `import()`s included; type-only imports leave nothing in a bundle. */
function importsOf(file: string): string[] {
  const names: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) add(node.moduleSpecifier);
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly) add(node.moduleSpecifier);
    else if (ts.isCallExpression(node) && isLoad(node.expression)) add(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  const add = (name: ts.Node | undefined) => {
    if (name && ts.isStringLiteral(name)) names.push(name.text);
  };
  visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false));
  return names;
}

function isLoad(callee: ts.Expression): boolean {
  return callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");
}

/** The file an import of the app's own code or the api-client's names; null for any other package. */
function fileFor(name: string, from: string): string | null {
  let base: string;
  if (name.startsWith(".")) base = join(dirname(from), name);
  else if (name.startsWith(API_CLIENT)) base = join(API_CLIENT_SRC, name.slice(API_CLIENT.length));
  else return null;
  const found = SUFFIXES.map((suffix) => base + suffix).find((path) => existsSync(path) && statSync(path).isFile());
  if (!found) throw new Error(`${from} imports ${name}, which isn't a file`);
  return found;
}

/**
 * Every file of the app and the api-client that Metro puts in the bundle for these entry files. Metro doesn't split:
 * a file behind an `import()` ships whether or not anything ever calls it.
 */
export function bundledFiles(entries: readonly string[]): string[] {
  const seen = new Set<string>(entries);
  const queue = [...entries];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (file.endsWith(".json")) continue;
    for (const name of importsOf(file)) {
      const next = fileFor(name, file);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return [...seen];
}
