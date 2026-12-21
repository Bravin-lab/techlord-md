#!/usr/bin/env bash
# Installs a systemd service so the bot starts on boot and restarts on crash.
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_USER="$(whoami)"
NODE_BIN="$(command -v node)"

sudo tee /etc/systemd/system/techlords.service >/dev/null <<UNIT
[Unit]
Description=TECHLORDS WhatsApp Bot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN} index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production
# Keep memory in check on small VPSes
MemoryMax=900M

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now techlords
echo "Done. Logs:  journalctl -u techlords -f"
