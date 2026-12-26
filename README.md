# Intrastack

Build, preview, and deploy apps on Intrastack from your coding agent. Setup installs [`@intrastack/cli`](https://www.npmjs.com/package/@intrastack/cli) with npm when `intrastack` is not already on PATH, then guides browser sign-in.

Repository: https://github.com/intrastack-ai/intrastack-plugin

## Install the plugin

### Claude Code

```bash
claude plugin marketplace add intrastack-ai/intrastack-plugin
claude plugin install intrastack@intrastack
```

Setup installs @intrastack/cli with npm when the command is not already on PATH.

### Grok Build (Cursor)

```bash
npx skills add intrastack-ai/intrastack-plugin -a cursor -g -y
```

Grok Build (Cursor) also installs this from Settings, Plugins, Add marketplace, using the GitHub repository. Setup installs @intrastack/cli with npm when the command is not already on PATH.

### Codex

```bash
codex plugin marketplace add https://github.com/intrastack-ai/intrastack-plugin
codex plugin add intrastack@intrastack
```

Setup installs @intrastack/cli with npm when the command is not already on PATH.

### Gemini CLI

```bash
gemini extensions install https://github.com/intrastack-ai/intrastack-plugin
```

Gemini CLI loads the skills shipped with the extension. Setup installs @intrastack/cli with npm when the command is not already on PATH.

### Copilot

```bash
copilot plugin marketplace add intrastack-ai/intrastack-plugin
copilot plugin install intrastack@intrastack
```

Setup installs @intrastack/cli with npm when the command is not already on PATH.

### Other agents

```bash
npx skills add intrastack-ai/intrastack-plugin --all
```

Windsurf, OpenCode, Cline, Roo Code, Amp, Goose, Kiro, Zed, and other Agent Skills hosts. Setup installs @intrastack/cli with npm when the command is not already on PATH.


## Install the CLI directly

```bash
npm install -g @intrastack/cli
```

The standalone binary and Homebrew install remain available at https://intrastack.ai. An existing `intrastack` command is reused and is not replaced by npm.

## What setup does

1. Uses `intrastack` when it is already installed.
2. Otherwise runs `npm install -g @intrastack/cli`, then a user-local prefix at `~/.intrastack/npm-cli`, then `npx`.
3. Opens browser sign-in. Installing the plugin does not sign in by itself.
