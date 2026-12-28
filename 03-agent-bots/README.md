# 03: Agent Bots

**Your coding agents, living on three floating islands.** Claude Code, OpenAI Codex and Antigravity each get a bot. Every project is a rover, and every sub-agent is a small helper. Click anything to see what you asked and the latest answer.

![Agent Bots: three floating islands with a bot on each. One is clicked and shown large with its details, then the page switches to the light theme and the plain list](demo.gif)

*The demo uses invented projects.*

- **Finds your agents by itself:** no paths, keys or sign-in. If you don't have one of them, the others still work.
- **Uses no AI tokens:** it reads the session files already on your computer, and never changes them.
- **Private:** it sends nothing out, and only your own computer can open the page.

You need Windows 10 or 11 (64-bit Intel or AMD). This is a side project made for fun, so use it at your own risk.

## Start it with a prompt

Paste this into Claude Code, Codex or Antigravity:

```text
Clone the branch 03-agent-bots of https://github.com/chakraloom/ai-builds-lab and run 03-agent-bots\start.cmd to open Agent Bots. It needs Rust from https://rustup.rs and the toolchain stable-x86_64-pc-windows-gnu. If one is missing, ask me before you install it. Then tell me the address of the page.
```

## Start it yourself

1. Install [Rust](https://rustup.rs). You can skip the Visual Studio Build Tools it offers. Then add one more part:

   ```powershell
   rustup toolchain install stable-x86_64-pc-windows-gnu --profile minimal
   ```

2. Get the code:

   ```powershell
   git clone --branch 03-agent-bots --single-branch https://github.com/chakraloom/ai-builds-lab.git
   ```

3. Start it, or double-click `start.cmd` in the `03-agent-bots` folder:

   ```powershell
   .\ai-builds-lab\03-agent-bots\start.cmd
   ```

The first start builds the app, which takes a minute or two. Then your browser opens `http://127.0.0.1:8799/`.

To close it, run `.\start.cmd -Stop` in that folder. For another port, use `.\start.cmd -Port 8800`.

## Use it

- **Click** a bot, rover or helper for its details. Drag to look around, scroll to zoom.
- **No nonsense** shows the same chats as a plain list, without 3D. Use it if the 3D is slow.
- **New chat** starts a real chat with the agent you pick. That uses the agent's own plan, and in a window it follows that agent's own permission settings.
- **Hide bar** (or the H key) and **Light / Dark** do what they say.
- **Poke All** and **Runaway Rover** have no use at all. Click them anyway.

An update to one of the tools can change its session files and break its island until this app is updated.

## Built with

[Rust](https://www.rust-lang.org) with axum and rusqlite for the small local server (`src/`), and plain JavaScript with [Three.js](https://threejs.org) r128 (MIT License) for the page and its animations (`web/`).
