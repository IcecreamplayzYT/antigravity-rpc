<div align="center">

<img src="assets/logo.svg" width="120" alt="antigrav-rpc pixel-art logo" />

<h1>antigrav-rpc</h1>

<p><b>Discord Rich Presence for Antigravity and Gemini CLI</b><br/>Shows your live model, what you're doing, session time, and weekly usage on your Discord profile.</p>

<br/>

<img src="assets/sprites/gemini_coding.gif" width="84" alt="coding" />
<img src="assets/sprites/gemini_thinking.gif" width="84" alt="thinking" />
<img src="assets/sprites/gemini_planning.gif" width="84" alt="planning" />
<img src="assets/sprites/gemini_searching.gif" width="84" alt="searching" />
<img src="assets/sprites/gemini_swarm.gif" width="84" alt="swarm" />
<img src="assets/sprites/gemini_terminal.gif" width="84" alt="running" />
<img src="assets/sprites/gemini_idle.gif" width="84" alt="idle" />
<img src="assets/sprites/gemini_sleeping.gif" width="84" alt="sleeping" />

<br/>
<sub>live card states · <b>coding</b> · <b>thinking</b> · <b>planning</b> · <b>searching</b> · <b>swarm</b> · <b>running</b> · <b>idle</b> · <b>sleeping</b></sub>

<br/><br/>

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/IcecreamplayzYT/antigravity-rpc)
[![Node 18+](https://img.shields.io/badge/node-%3E%3D18-43853d.svg?logo=node.js&logoColor=white)](https://nodejs.org)
[![Discord RPC](https://img.shields.io/badge/Discord-RPC-5865F2.svg?logo=discord&logoColor=white)](https://github.com/IcecreamplayzYT/antigravity-rpc/releases/latest)
[![Release](https://img.shields.io/github/v/release/IcecreamplayzYT/antigravity-rpc?color=4c1&label=release)](https://github.com/IcecreamplayzYT/antigravity-rpc/releases/latest)

</div>

---

## install

**One command with `npx` (macOS / Linux / Windows with Node 18+):**

```sh
npx github:IcecreamplayzYT/antigravity-rpc setup
```

*(Once published to npm, `npx antigrav-rpc@latest setup` works too!)*

**Or install globally with `npm`:**

```sh
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigrav-rpc setup
```

**Windows background app (easiest on Windows):**

Grab **[`AntigravityRPC.exe`](https://github.com/IcecreamplayzYT/antigravity-rpc/releases/latest)** from Releases and open it once. It runs quietly in the background whenever Antigravity is open and stops when you close it.

```powershell
AntigravityRPC.exe --uninstall   # remove startup & stop anytime
```

**One-liner scripts:**

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.ps1 | iex
```

```sh
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.sh | bash
```

## credits

Inspired by **[rar-file/claude-rpc](https://github.com/rar-file/claude-rpc)** by **[rar-file](https://github.com/rar-file)**.
