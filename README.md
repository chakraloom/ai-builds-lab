![chakraloom, tinkerer](chakraloom-banner.png)

# AI Builds Lab

Apps and games built by AI coding agents, kept side by side with the brief each one was given.

Some challenges use a single prompt and some use several. Some pit several agents against each other and some have one builder. Each challenge folder says which.

## Branches

| Branch | Contents | Status |
|---|---|---|
| [`main`](https://github.com/chakraloom/ai-builds-lab/tree/main) | Repository index, branch directory, and guidelines (no build code) | Default |
| [`01-animated-chess`](https://github.com/chakraloom/ai-builds-lab/tree/01-animated-chess) | Challenge 01 — Animated 3D/2D real-time chess builds by Claude, Codex, and Antigravity | Complete |
| [`03-agent-bots`](https://github.com/chakraloom/ai-builds-lab/tree/03-agent-bots) | Build 03 — Agent Bots: a live 3D dashboard of your coding agents (Rust and Three.js) | Complete |

## Challenges

| # | Challenge | Brief | Builders | Branch |
|---|---|---|---|---|
| 01 | [Animated chess](https://github.com/chakraloom/ai-builds-lab/tree/01-animated-chess/01-animated-chess) | Real-time chess where every capture is a dramatic fight | Claude (Opus 5.6), Codex (Astra), Antigravity (Gemini Helium → Neon) | [`01-animated-chess`](https://github.com/chakraloom/ai-builds-lab/tree/01-animated-chess) |
| 03 | [Agent Bots](https://github.com/chakraloom/ai-builds-lab/tree/03-agent-bots/03-agent-bots) ([demo and how to use it](https://github.com/chakraloom/ai-builds-lab/tree/03-agent-bots/03-agent-bots#readme)) | See what Claude Code, Codex and Antigravity are doing, as bots on floating islands | Antigravity (Gemini Carbon) and Claude (Opus 5.6), together | [`03-agent-bots`](https://github.com/chakraloom/ai-builds-lab/tree/03-agent-bots) |

## How the repo is laid out

```
ai-builds-lab/
├── README.md
└── NN-challenge-name/
    ├── README.md        the brief, models used, comparison and screenshots
    ├── antigravity/     one folder per builder, complete and runnable on its own
    ├── claude/
    └── codex/
```

A build made together, such as 03, is a single app in its numbered folder.

## Adding a build

1. Work only inside your own builder folder, so builds never conflict.
2. Include a `README.md` that says how to run it from a fresh clone.
3. Leave out `node_modules`, logs, API keys, `.env` files, personal names and paths from your own machine.
4. Commit the build as the agent delivered it. If something was changed afterwards, say so in that build's README.

## Adding a challenge

Create the next numbered folder, write its `README.md` with the brief and the rules, then add a row to the table above.
