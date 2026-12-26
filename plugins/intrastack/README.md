# Intrastack agent plugin

Skills for creating, previewing, and deploying Intrastack apps from Grok Build (Cursor), Claude Code, Codex, Gemini CLI, GitHub Copilot, and other Agent Skills hosts. Setup installs `@intrastack/cli` with npm when `intrastack` is not already on PATH, then guides browser sign-in. Installing the plugin does not download the CLI or sign in by itself.

The helper is `skills/intrastack-setup/scripts/intrastack.mjs`. It accepts normal CLI arguments and preserves the working directory. It tries, in order:

1. An `intrastack` command already on PATH (Homebrew, winget, a standalone archive, or a previous npm install).
2. `npm install -g @intrastack/cli`.
3. A user-local prefix at `~/.intrastack/npm-cli` when the global install cannot write its prefix.
4. `npx -y @intrastack/cli`.

No shell profile is edited. Credentials stay in the CLI's OS credential store. For isolated tests, set `INTRASTACK_NPM_CLI_HOME` to an absolute temporary directory. `--plugin-install` installs and prints the CLI path and version. `--plugin-doctor` reports the path without installing.

## Pack and try it locally

From the Intrastack repository:

```bash
npm run pack:plugin
```

This writes a multi-agent marketplace under `packaging/plugin/` and a plugin ZIP at `packaging/plugin/intrastack-plugin-<version>.zip`. The ZIP contains only the plugin.

Register that marketplace with the host you are testing. Examples:

```bash
claude plugin marketplace add /absolute/path/to/Intrastack/packaging/plugin
claude plugin install intrastack@intrastack

codex plugin marketplace add /absolute/path/to/Intrastack/packaging/plugin
codex plugin add intrastack@intrastack

gemini extensions install /absolute/path/to/Intrastack/packaging/plugin

copilot plugin marketplace add /absolute/path/to/Intrastack/packaging/plugin
copilot plugin install intrastack@intrastack

npx skills add /absolute/path/to/Intrastack/packaging/plugin --all
```

In Grok Build (Cursor), add `packaging/plugin` from Settings → Plugins, or run `npx skills add /absolute/path/to/Intrastack/packaging/plugin -a cursor -g -y`.

Open a new chat after installation. Select **Run setup**, or ask: "Use Intrastack to set me up."

For a useful first test, open an empty app project and ask:

> Use Intrastack to build a simple habit tracker and show me a local preview.

Then ask to deploy it. Check that the browser sign-in succeeds, a preview URL opens, and deployment returns a working app URL. Setup alone does not create or deploy an app. Do not use the platform source directory as the test app.

## Publishing

`./scripts/publish-cli-release.sh` publishes `@intrastack/cli` to npm and pushes `packaging/plugin/` to `https://github.com/intrastack-ai/intrastack-plugin`. Retry a plugin-only push with `--plugin-only`.

Removing the plugin does not remove an npm-installed CLI or revoke CLI credentials. Use `logout` to revoke the current CLI session.
