---
name: intrastack-setup
description: Set up Intrastack in a coding agent, install its CLI with npm if needed, sign in, create a project, or troubleshoot a missing Intrastack command. Use before building or deploying when Intrastack is not ready.
---

# Intrastack setup

Handle terminal work for the user. Do not ask them to run mkdir, install a package manager, or type CLI commands.

This skill runs in Grok Build (Cursor), Claude Code, Codex, Gemini CLI, GitHub Copilot, and other Agent Skills hosts such as Windsurf, OpenCode, Cline, Roo Code, Amp, Goose, Kiro, and Zed. macOS, Linux, and Windows are supported. Installing with npm needs Node.js 20 or newer. An `intrastack` command already on PATH does not need Node.js.

## 1. Install the CLI

If `intrastack` is already on PATH (Homebrew, a standalone archive, winget, or a previous npm install), use that command for every step below.

Otherwise resolve `scripts/intrastack.mjs` relative to this SKILL.md's actual installed directory. Use its absolute path, quoted, with Node. Never assume the plugin is in the user's project or hardcode a developer's home path.

```bash
node "<this-skill-directory>/scripts/intrastack.mjs" --plugin-install
```

The helper installs `@intrastack/cli` from npm when the command is missing. It tries `npm install -g @intrastack/cli`, then a user-local prefix at `~/.intrastack/npm-cli`, then `npx -y @intrastack/cli`. It does not edit shell profiles. Repeated calls reuse an existing installation.

Use the host's normal permission mechanism if network access or writing the install directory is restricted.

When `intrastack` is not on PATH, invoke the helper for every later command. It preserves the working directory:

```bash
node "<this-skill-directory>/scripts/intrastack.mjs" whoami
```

## 2. Sign in

Run `whoami`. If it reports that login is required, run `login` in a persistent terminal session. Relay the browser verification link and explain that the user must complete sign-in. Keep the process alive and poll in short intervals until it succeeds or expires. Never read credential files, print tokens, or ask for passwords or login codes in chat. A successful plugin install alone does not mean the user is signed in. Verify with `whoami`.

If the user only requested setup, stop after verifying installation and sign-in. Do not scaffold or deploy an app without a corresponding request.

## 3. Create or select the project

For an app request, read the sibling [Intrastack app skill](../intrastack-app/SKILL.md). Use the existing project when one is clearly selected. In the Intrastack platform source repository or another unrelated populated directory, create a separate app directory in an authorized location; never initialize over platform source. Choose a descriptive folder/slug from the request. Ask for location only if the available workspace gives no safe choice. Create the directory yourself.

In the chosen app directory, run `init <app-slug> --skip-skill`. Skip init if `intrastack.config.json` already exists; inspect it and preserve existing code. Never use `--force` to overwrite existing work without a reason authorized by the user. The plugin already supplies the app skill. Some CLI versions still write `.cursor/mcp.json` during init. That file is a legacy side effect, not a requirement of this host. Do not run `mcp install` or change the host's MCP configuration unless the user asked.

Init may fetch company style. Read `.cursor/skills/intrastack-app/COMPANY_STYLE.md` if it was generated, and follow it alongside the app skill.

## 4. Preview and deploy

Build the requested app following the app skill. Run `dev` in a persistent process, verify the local URL responds, and give the user the preview link. Keep preview processes scoped to this project.

When deployment is requested, run `deploy`, handle reported errors, and verify the returned URL after allowing up to 30 seconds for rollout. Report success only after the CLI confirms it. Honor the user's deployment authorization; do not deploy merely because setup finished.

For an explicitly requested CLI update, run `update-cli`. An npm install prints `npm install -g @intrastack/cli@latest` and expects that command to be run. For a failed installation, inspect `--plugin-doctor` and the reported error. The plugin does not register an admin MCP server; do not claim its MCP tools are available. This plugin provides local build, preview, and deployment through the CLI.
