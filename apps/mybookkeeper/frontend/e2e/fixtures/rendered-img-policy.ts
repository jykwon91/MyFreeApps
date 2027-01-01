/** The img-src directive of the policy rendered into the app's Caddyfile. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const CADDYFILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docker/Caddyfile.docker");

/** One entry per Content-Security-Policy header in the file, so a second policy can't drift unseen. */
export function renderedImgPolicies(): string[] {
  const policies = fs.readFileSync(CADDYFILE, "utf-8").matchAll(/Content-Security-Policy "([^"]*)"/g);
  return Array.from(policies, ([, policy]) => /img-src [^;]*/.exec(policy)?.[0] ?? "");
}
