$ErrorActionPreference = 'Stop'
Write-Host "Installing antigrav-rpc..." -ForegroundColor Cyan
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigrav-rpc setup
antigrav-rpc start
Write-Host "Done! Discord Rich Presence is live." -ForegroundColor Green
