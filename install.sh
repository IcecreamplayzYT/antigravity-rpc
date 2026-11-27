#!/usr/bin/env bash
set -euo pipefail
echo "Installing antigrav-rpc..."
npm install -g https://github.com/IcecreamplayzYT/antigravity-rpc/releases/download/v1.3.2/antigrav-rpc-1.3.2.tgz
antigrav-rpc setup
antigrav-rpc start
echo "Done! Discord Rich Presence is live."
