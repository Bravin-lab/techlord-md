# TECHLORDS WhatsApp Bot

> 👑 A powerful WhatsApp Multi-Device bot built with **Baileys + Node.js + MongoDB + Gemini/OpenAI**
> Created by **Bravin**

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy and fill in your env variables
cp .env.example .env

# 3. Add your welcome banner image
#    Place any image here → assets/start-banner.jpg
#    (You can change it any time — just replace the file)

# 4. Run the bot
npm start
```

Scan the **QR code** that appears in the terminal with your WhatsApp.

## Alternative Login: Pairing Code

If you prefer linking with a phone-number code instead of QR:

1. Edit `.env`:
```env
USE_PAIRING_CODE=true
PAIRING_NUMBER=2547XXXXXXX
```
2. Start the bot: `npm start`
3. Copy the pairing code shown in terminal.
4. In WhatsApp: `Linked devices` -> `Link with phone number` -> enter the code.

Set `USE_PAIRING_CODE=false` any time to go back to QR login.

## Plugin System

This bot now supports dynamic plugins.

- Put plugin files in `plugins/*.js`
- List loaded plugins: `.plugins`
- Reload plugins at runtime: `.reloadplugins` (owner only)

A starter plugin is included:
- `.echo <text>`

## Silent Auto Status View

Owner commands:
- `.autoview on`
- `.autoview off`
- `.status on` / `.status off` (alias)
- `.autoview mode silent`
- `.autoview mode react`
- `.autoview emoji 👀`

Behavior:
- Views `status@broadcast` updates silently
- Optional visible mode sends reaction to appear on viewer list
- Uses random anti-ban delay before marking as viewed

---

## Changing the .start Image

Just replace the file at:
```
assets/start-banner.jpg
```
No code changes needed. Restart the bot and the new image will be used automatically.

To point to a different file path, edit `config.js`:
```js
startImagePath: join(__dirname, 'assets', 'your-new-image.jpg'),
```

---

## Project Structure

```
techlords-bot/
├── index.js              ← Entry point
├── config.js             ← All bot settings (image path, name, prefix, etc.)
├── handler/
│   └── index.js          ← Command router
├── commands/
│   └── start.js          ← .start command handler
├── assets/
│   └── start-banner.jpg  ← Welcome image (replace to change it)
├── auth_info/            ← WhatsApp session (auto-generated)
├── .env                  ← Your private keys (never commit this)
└── package.json
```

---

## Commands (so far)

| Command | Description |
|---|---|
| `.start` | Show welcome message + bot intro image |
| `.menu` | Show all available commands |
| `.ping` | Check bot response time |
| `.alive` | Verify the bot is online |
| `.fb <url>` | Download a Facebook video/reel |
| `.tiktok <url>` | Download a TikTok video/reel |
| `.ig <url>` | Download an Instagram reel/video |
| `.reel <fb|tiktok|ig> <url>` | Generic social downloader |

More features coming soon — see `REQUIREMENTS.md` for the full roadmap.

---

## Deploying to an Ubuntu VPS

```bash
git clone https://github.com/Bravin-lab/techlord-md.git && cd techlord-md
bash deploy/setup.sh          # node 20, ffmpeg, python3, npm deps
nano .env                     # OWNER_NUMBER, MONGO_URI, API keys
npm start                     # link WhatsApp once (QR or pairing code), then Ctrl+C
bash deploy/install-service.sh  # run 24/7 via systemd
journalctl -u techlords -f    # live logs
```

**MongoDB:** use a free MongoDB Atlas cluster (put its URI in `MONGO_URI`), or run a local one with Docker:
`docker run -d --name mongo --restart unless-stopped -p 127.0.0.1:27017:27017 -v mongo_data:/data/db mongo:7`

The bot makes outbound connections only, so no Nginx, open ports or SSL are needed.
Back up `auth_info/` - it is your WhatsApp session.


---

## Anti-Delete

Restores messages that someone deletes *for everyone*.

| Command | Where | What it does |
|---|---|---|
| `.antidelete on` / `off` | group (admins) | enable for that group |
| `.antidelete on` / `off` | private chat (owner) | enable for all private chats |
| `.antidelete owner` | anywhere (owner) | send restored messages **privately to the owner** |
| `.antidelete chat` | anywhere (owner) | post restored messages back **in the same chat** (default) |
| `.antidelete status` | anywhere | show current settings |

Notes:
- Messages are cached in MongoDB for 24h, so restores keep working across restarts and deploys.
- The bot can only restore messages it received **while running**.
- In a group, the notice also says who deleted it when that is not the original sender (e.g. an admin).
- Run the automated tests with `npm test`.
