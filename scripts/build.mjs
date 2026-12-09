import { execFileSync, spawnSync } from "node:child_process";
import { readFile, writeFile, rename } from "node:fs/promises";

const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", ...process.argv.slice(2)], {
  stdio: "inherit", env: process.env,
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

let branch;
if (!process.env.CI) {
  try {
    branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || undefined;
  } catch { /* A source archive can be built without Git metadata. */ }
}
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const id = (await readFile(".next/BUILD_ID", "utf8")).trim();
const metadata = { version, id, environment: "production", builtAt: new Date().toISOString(), branch };
const path = ".next/arefevpro-build-info.json";
await writeFile(path + ".tmp", JSON.stringify(metadata));
await rename(path + ".tmp", path);
