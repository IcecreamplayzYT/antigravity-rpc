# antigrav-rpc

Shows what you're doing in **Antigravity** and **Gemini CLI** live on your Discord profile.

## Install

### Windows (Easiest)
Download **[`AntigravityRPC.exe`](https://github.com/IcecreamplayzYT/antigravity-rpc/releases/latest)** from Releases and open it once. It runs quietly in the background whenever Antigravity is open.

To remove it later:
```powershell
AntigravityRPC.exe --uninstall
```

### Terminal (Windows / Mac / Linux)
**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.ps1 | iex
```

**Mac / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/install.sh | bash
```

**Or with npm:**
```bash
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigrav-rpc setup && antigrav-rpc start
```

## Credits
Inspired by [rar-file/claude-rpc](https://github.com/rar-file/claude-rpc) by [rar-file](https://github.com/rar-file).
