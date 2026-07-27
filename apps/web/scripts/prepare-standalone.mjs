import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");
const server = join(standalone, "server.js");

if (!existsSync(server)) {
  throw new Error("Standalone server output is missing. Run `next build` first.");
}

mkdirSync(join(standalone, ".next"), { recursive: true });
for (const [source, target] of [
  [join(root, "public"), join(standalone, "public")],
  [join(root, ".next", "static"), join(standalone, ".next", "static")],
]) {
  if (existsSync(source)) cpSync(source, target, { recursive: true, force: true });
}

console.log("Standalone web assets prepared.");
