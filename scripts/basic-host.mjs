// Runs the official MCP Apps example host (basic-host) against our MCP server.
// The first run downloads it into basic-host-local/, which git ignores.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TAG = "v2.2.0"; // Change this to upgrade. The next run downloads again.
const REPO = "https://github.com/modelcontextprotocol/ext-apps.git";
// The example normally gets these from its monorepo root.
const EXTRA_DEPENDENCIES = ["@types/cors@2.8.19", "cross-env@10.1.0", "tsx@4.23.16"];

// The folder name must not start with a dot: the example's web server (Express) returns 404
// for files under a dot folder, including its own sandbox page.
const root = fileURLToPath(new URL("../basic-host-local/", import.meta.url));
const clone = `${root}ext-apps`;
const app = `${root}app`;
const ready = `${root}ready`;

// `npm run` passes npm_* settings for this project down to child processes. Drop them,
// so that the nested npm commands act on the example only.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("npm_")));
env.SERVERS ??= JSON.stringify(["http://localhost:3001/mcp"]);

function run(command, args, cwd) {
  const { status, error } = spawnSync(command, args, { cwd, env, stdio: "inherit", shell: process.platform === "win32" });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

if (!existsSync(ready) || readFileSync(ready, "utf8") !== TAG) {
  console.log(`Setting up basic-host ${TAG} (first run only)...`);
  rmSync(root, { recursive: true, force: true });
  run("git", ["clone", "--quiet", "--depth", "1", "--branch", TAG, REPO, clone]);
  cpSync(`${clone}/examples/basic-host`, app, { recursive: true });
  // Keep their license next to the copied code.
  cpSync(`${clone}/LICENSE`, `${app}/LICENSE`);
  rmSync(clone, { recursive: true, force: true });
  run("npm", ["install", "--no-audit", "--no-fund"], app);
  run("npm", ["install", "--no-audit", "--no-fund", "--save-dev", ...EXTRA_DEPENDENCIES], app);
  run("npm", ["run", "build"], app);
  writeFileSync(ready, TAG);
}

console.log(`basic-host will connect to ${env.SERVERS}. Start the MCP server first.`);
run("npx", ["tsx", "serve.ts"], app);
