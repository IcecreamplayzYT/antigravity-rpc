# Antigravity & Gemini CLI Discord Rich Presence (`antigravity-rpc`)

One-command Discord Rich Presence for **Antigravity** and **Gemini CLI**, featuring true **30fps animated GIF sprites** modeled after the official Gemini CLI `>` arrow and Antigravity pixel Art.

## Credits
Huge credit to **[`rar-file`](https://github.com/rar-file)** and **[`rar-file/claude-rpc`](https://github.com/rar-file/claude-rpc)** for pioneering the hook-driven split-process Discord Rich Presence architecture and pixel-art sprite design that inspired this project.

## One-Line Install

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.sh | bash
```

**Or via npm:**
```bash
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigravity-rpc setup && antigravity-rpc start
```

No Discord Developer Portal setup required! It uses pre-configured external 30fps GIFs and a default Discord Client ID out of the box (you can still pass `--client-id <ID>` or `--asset-base-url <URL>` to customize).

## Card Layout
- **Title**: `Antigravity`
- **Subtitle 1**: Alternates every **15 seconds** between current task/activity and cumulative session time across all chats (`48m total session time`)
- **Subtitle 2**: Active Gemini model name (`Gemini 4 Hydrogen`)
- **Sprite Hover**: `<State> · <Model> · Effort: <Low|Med|High|Extrahigh>`
- **Button**: `Install Antigravity RPC ->`
