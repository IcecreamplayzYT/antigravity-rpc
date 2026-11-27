#!/usr/bin/env bash
set -euo pipefail
echo "Installing antigrav-rpc..."
npm install -g git+https://github.com/IcecreamplayzYT/antigravity-rpc.git
antigrav-rpc setup
antigrav-rpc start
echo "Done! Discord Rich Presence is live."
