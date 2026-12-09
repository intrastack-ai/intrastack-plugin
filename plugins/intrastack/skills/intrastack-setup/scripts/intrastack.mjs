#!/usr/bin/env node
// Managed CLI runner. Uses an existing `intrastack` command, otherwise installs @intrastack/cli with npm.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { homedir, platform, arch } from "node:os";
import { delimiter, join } from "node:path";

const PACKAGE_NAME = "@intrastack/cli";
const isWin = platform() === "win32";

function die(message) {
  console.error(`Intrastack: ${message}`);
  process.exit(1);
}

function fail(message) {
  const error = new Error(message);
  error.name = "SetupError";
  throw error;
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function cliHome() {
  return process.env.INTRASTACK_NPM_CLI_HOME || join(homedir(), ".intrastack", "npm-cli");
}

function targetName() {
  const os =
    platform() === "darwin" ? "darwin" : platform() === "win32" ? "windows" : platform();
  const cpu = arch() === "x64" || arch() === "arm64" ? arch() : arch();
  return `${os}-${cpu}`;
}

function findOnPath(name) {
  const exts = isWin ? [".cmd", ".exe", ".bat", ""] : [""];
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = join(dir, name + ext);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function packageEntry(prefix) {
  const entry = join(prefix, "node_modules", "@intrastack", "cli", "bin", "intrastack.js");
  return existsSync(entry) ? entry : null;
}

function npm(args, { capture = false } = {}) {
  if (!findOnPath("npm")) return { status: 127, stdout: "" };
  const result = spawnSync("npm", args, {
    encoding: "utf8",
    shell: isWin,
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

function globalPackageRoot() {
  const result = npm(["root", "-g"], { capture: true });
  if (result.status !== 0) return null;
  const root = result.stdout.trim();
  return root || null;
}

function globalEntry() {
  const root = globalPackageRoot();
  if (!root) return null;
  const entry = join(root, "@intrastack", "cli", "bin", "intrastack.js");
  return existsSync(entry) ? entry : null;
}

function resolveCli() {
  const onPath = findOnPath("intrastack");
  if (onPath) return { bin: onPath, managed: false };
  const prefixEntry = packageEntry(cliHome());
  if (prefixEntry) return { bin: prefixEntry, managed: true };
  const installed = globalEntry();
  if (installed) return { bin: installed, managed: true };
  return null;
}

function withInstallLock(fn) {
  const lock = `${cliHome()}.lock`;
  mkdirSync(join(lock, ".."), { recursive: true });
  let acquired = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      mkdirSync(lock);
      acquired = true;
      break;
    } catch {
      if (attempt === 29) {
        fail(`Another installation is running, or a stale lock remains at ${lock}.`);
      }
      sleep(1000);
    }
  }
  try {
    return fn();
  } finally {
    if (acquired) rmSync(lock, { recursive: true, force: true });
  }
}

function installWithNpm() {
  return withInstallLock(() => {
    const ready = resolveCli();
    if (ready) return ready;

    if (!findOnPath("npm")) {
      fail(
        "npm is required to install the CLI. Install Node.js 20 or newer, or install the standalone binary from https://intrastack.ai.",
      );
    }

    console.error(`Installing ${PACKAGE_NAME} with npm…`);
    const globalInstall = npm(["install", "-g", PACKAGE_NAME, "--no-fund", "--no-audit"]);
    if (globalInstall.status === 0) {
      const entry = globalEntry() ?? findOnPath("intrastack");
      if (entry) return { bin: entry, managed: true };
    }

    const prefix = cliHome();
    mkdirSync(prefix, { recursive: true });
    console.error(`Global npm install is unavailable. Installing into ${prefix}…`);
    const localInstall = npm([
      "install",
      "--prefix",
      prefix,
      PACKAGE_NAME,
      "--no-fund",
      "--no-audit",
    ]);
    if (localInstall.status === 0) {
      const entry = packageEntry(prefix);
      if (entry) return { bin: entry, managed: true };
    }

    return null;
  });
}

function launch(bin, args, managed) {
  const env = managed
    ? { ...process.env, INTRASTACK_INSTALL_METHOD: "npm" }
    : process.env;
  const isJs = bin.endsWith(".js") || bin.endsWith(".mjs");
  const child = isJs
    ? spawn(process.execPath, [bin, ...args], { stdio: "inherit", env })
    : spawn(bin, args, { stdio: "inherit", env, shell: isWin });
  child.on("error", (error) => die(error.message));
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
}

function launchNpx(args) {
  if (!findOnPath("npx")) {
    die(
      "Could not install @intrastack/cli. Install Node.js 20 or newer, or install the standalone binary from https://intrastack.ai.",
    );
  }
  console.error(`Running ${PACKAGE_NAME} with npx…`);
  const child = spawn("npx", ["-y", PACKAGE_NAME, ...args], {
    stdio: "inherit",
    shell: isWin,
    env: { ...process.env, INTRASTACK_INSTALL_METHOD: "npm" },
  });
  child.on("error", (error) => die(error.message));
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
}

function ensureCli() {
  return resolveCli() ?? installWithNpm();
}

const command = process.argv[2];
const forward = process.argv.slice(command === "--plugin-install" || command === "--plugin-doctor" ? 3 : 2);

try {
  if (command === "--plugin-doctor") {
    const resolved = resolveCli();
    console.log(`Platform: ${targetName()}`);
    if (!resolved) {
      console.log("CLI is not installed. Run plugin setup.");
      process.exit(0);
    }
    console.log(`CLI path: ${resolved.bin}`);
    console.log(`Source: ${resolved.managed ? "npm" : "existing command"}`);
    launch(resolved.bin, ["--version"], resolved.managed);
  } else if (command === "--plugin-install") {
    const resolved = ensureCli();
    if (!resolved) launchNpx(["--version"]);
    else {
      console.log(resolved.bin);
      launch(resolved.bin, ["--version"], resolved.managed);
    }
  } else {
    const resolved = ensureCli();
    if (!resolved) launchNpx(forward);
    else launch(resolved.bin, forward, resolved.managed);
  }
} catch (error) {
  if (error instanceof Error && error.name === "SetupError") die(error.message);
  throw error;
}
