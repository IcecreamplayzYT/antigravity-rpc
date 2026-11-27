$ErrorActionPreference = 'Stop'
Write-Host "Installing antigrav-rpc..." -ForegroundColor Cyan
npm install -g https://github.com/IcecreamplayzYT/antigravity-rpc/releases/download/v1.3.2/antigrav-rpc-1.3.2.tgz
antigrav-rpc setup
antigrav-rpc start
Write-Host "Done! Discord Rich Presence is live." -ForegroundColor Green
