# File Browser Agent

[![CI](https://github.com/dassi-git/file-browser-agent-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/dassi-git/file-browser-agent-skills/actions/workflows/ci.yml)
![Electron](https://img.shields.io/badge/Electron-React_19-47848F)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)

A Windows desktop file browser with a built-in Claude agent.
Select a file or folder and ask about it in the chat panel: the agent sees what you selected, uses tools to inspect it, and can be extended at runtime with **Agent Skills** (`SKILL.md` folders).

<p align="center">
  <img src="docs/demo.gif" alt="File Browser Agent demo: asking about a CSV file and approving a dir command" width="900">
</p>
<p align="center"><sub>Demo with Hebrew and English subtitles · <a href="docs/demo.webm">sharper video (webm)</a></sub></p>

## Features

- **File browser** – drives, folder tree and file list, with the current selection passed to the agent as context.
- **Agent with tools** – the agent decides which tools to call:

  | Tool | What it does |
  |---|---|
  | `get_file_info`, `list_dir` | Cheap metadata: names, sizes, types, folder listings |
  | `read_text_file` | Reads text files |
  | `load_file` | Attaches the full file (including PDFs and images) only when it is really needed |
  | `activate_skill` | Loads a skill's full instructions when a task matches its description |
  | `run_command` | Runs a shell command – **only after you approve it** in the UI |

- **Agent Skills** – install a skill from a `.zip` with the "Add skill" button. The agent sees each skill's name and description and loads the full instructions only when it needs them.
- **Streaming chat** with Markdown rendering.
- **Secure API key storage** – the key is encrypted with Electron `safeStorage`.

## Design decisions

- **Metadata first, content on demand.** Attaching the selected file to every message made even simple questions ("how many pages?") pay for the whole file. The agent now gets metadata by default and calls `load_file` only when it needs the content. See [docs/TECH_DEBT.md](docs/TECH_DEBT.md).
- **Human approval for side effects.** `run_command` pauses on a promise until the user clicks Approve or Deny in the UI, so nothing runs on the machine without consent.
- **Safe skill installation.** Skill names are validated, existing skills are never overwritten, and every extracted path is checked so a malicious zip cannot write outside the skill folder (zip-slip).
- **Process isolation.** All file-system and API access lives in the Electron main process; the React renderer reaches it only through a small, typed `window.api` exposed by the preload script.

The full spec – screens, IPC channels and tools – is in [docs/SPEC.md](docs/SPEC.md) (Hebrew).

## Getting started

Requirements: Windows, Node.js 18+, and an Anthropic API key.

```bash
npm install
node node_modules/electron/install.js   # completes the Electron download if npm skipped it
npm run dev
```

On first launch the app asks for your API key. You can also put `ANTHROPIC_API_KEY=...` in a `.env` file (see [.env.example](.env.example)).

Skills are stored in `%USERPROFILE%\.file-browser-agent\skills` (created automatically). To use a different folder, set `FILE_BROWSER_SKILLS_DIR` in `.env`.

| Script | Purpose |
|---|---|
| `npm run dev` | Run in development mode with hot reload |
| `npm run build` | Production build (`electron-vite build`) |
| `npm start` | Preview the production build |
| `npm run typecheck` | Type-check the main and renderer processes |
| `npm test` | Unit tests (Vitest) |

## Tests

The skills module is covered by unit tests that run against a temporary folder: loading and parsing `SKILL.md` files (including Windows line endings), skipping invalid skills, and installing from zip – wrapped and flat archives, duplicates, invalid names, non-zip files and zip-slip attempts.

## Tech stack

Electron, electron-vite, React 19, TypeScript, Zustand, Anthropic SDK (tool runner), fflate, Vitest, GitHub Actions.

## Project structure

```
src/
  main/
    ipc/         IPC handlers: file system, selection, chat, skills
    services/    Agent loop and tools, skills, file access, command approvals
    secrets.ts   API key storage (safeStorage)
  preload/       contextBridge – the typed window.api
  renderer/src/  React UI: browser, folder tree, chat; Zustand stores
  shared/        Types shared by main and renderer
docs/            Spec and design notes
```

## License

MIT
