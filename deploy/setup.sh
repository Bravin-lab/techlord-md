#!/usr/bin/env bash
# TECHLORDS bot - Ubuntu 22.04/24.04 setup. Run as a normal user with sudo.
#   bash deploy/setup.sh
set -euo pipefail

echo "==> Installing system packages (git, ffmpeg, python3 for yt-dlp, build tools)"
sudo apt-get update -y
sudo apt-get install -y git curl ffmpeg python3 python-is-python3 build-essential ca-certificates

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo "==> Installing Node.js 20 LTS"
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v && npm -v

echo "==> Installing npm dependencies (skipping Chromium download)"
PUPPETEER_SKIP_DOWNLOAD=true npm install --omit=dev --no-audit --no-fund

# yt-dlp-exec downloads its binary via the GitHub API, which can be rate-limited. Fallback:
YTBIN="node_modules/yt-dlp-exec/bin/yt-dlp"
if [ ! -x "$YTBIN" ]; then
  echo "==> Fetching yt-dlp binary directly"
  mkdir -p "$(dirname "$YTBIN")"
  curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o "$YTBIN"
  chmod +x "$YTBIN"
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "==> Created .env - EDIT IT NOW:  nano .env"
fi

echo
echo "Next steps:"
echo "  1. nano .env                 (set OWNER_NUMBER, MONGO_URI, keys)"
echo "  2. npm start                 (scan QR / enter pairing code ONCE, then Ctrl+C)"
echo "  3. bash deploy/install-service.sh   (run it 24/7 with systemd)"
