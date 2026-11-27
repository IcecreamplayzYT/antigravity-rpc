# Antigravity & Gemini CLI Discord Rich Presence (`antigravity-rpc`)

One-click Discord Rich Presence for **Antigravity** and **Gemini CLI**, featuring **30fps animated pixel-art GIF sprites** modeled after the official Gemini CLI `>` arrow.

## Credits
Huge credit to **[`rar-file`](https://github.com/rar-file)** and **[`rar-file/claude-rpc`](https://github.com/rar-file/claude-rpc)** for pioneering the hook-driven split-process Discord Rich Presence architecture and pixel-art sprite design that inspired this project.

## Option 1: Windows Background Executable (`AntigravityRPC.exe` - Recommended)
Download **`AntigravityRPC.exe`** from [**GitHub Releases**](https://github.com/IcecreamplayzYT/antigravity-rpc/releases/latest) and run it once!
- Runs completely invisibly in the background (zero console window).
- Automatically installs the Antigravity & Gemini CLI hooks and Agent Skill.
- Registers with Windows Startup and watches for **Antigravity**: automatically starts Discord Rich Presence whenever Antigravity opens, and stops it cleanly when Antigravity closes.
- To uninstall startup & stop: `AntigravityRPC.exe --uninstall`.

## Option 2: CLI Package (`npm` / One-Liner)

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.sh | bash
```

**Or via npm directly:**
```bash
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigravity-rpc setup && antigravity-rpc start
```

## Card Layout
- **Title**: `Antigravity` (or `Gemini CLI`)
- **Subtitle 1**: Rotates every **15 seconds** across:
  1. Active task / status (`Cookin Code`, `Scheming`, `Digging Around`, `Swarm Mode`, `Chillin`)
  2. Cumulative session time across all chats (`277h 2m total session time`)
  3. Rolling 7-day weekly usage (`87.51M weekly tokens`)
- **Subtitle 2**: Clean active Gemini model name (`Gemini 4 Carbon`)
- **Sprite Hover**: `<State> · <Model> · Effort: <Low|Med|High|Extrahigh>`
- **Button**: `Install Antigravity RPC ->`
