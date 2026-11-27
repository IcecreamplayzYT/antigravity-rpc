#!/usr/bin/env bash
set -euo pipefail
echo "Installing Antigravity RPC..."
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
gemini-rpc setup
gemini-rpc start
echo "Done! Antigravity Discord Rich Presence is live."
