$ErrorActionPreference = 'Stop'
Write-Host "Installing Antigravity RPC..." -ForegroundColor Cyan
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
gemini-rpc setup
gemini-rpc start
Write-Host "Done! Antigravity Discord Rich Presence is live." -ForegroundColor Green
