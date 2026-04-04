# Scripts

Utility scripts for managing the bot.

## generate-cookies.js

Automatically generate YouTube cookies for `yt-dlp` to bypass anti-bot blocks on VPS.

### How it works

1. Launches a headless browser.
2. Navigates to YouTube.
3. Logs in with your email and password.
4. Extracts all cookies in Netscape format (compatible with `yt-dlp`).
5. Saves to `cookies.txt`.

### Usage

**Option 1: Command line arguments**
```bash
npm install
node scripts/generate-cookies.js your@email.com yourpassword /path/to/cookies.txt
```

**Option 2: Environment variables** (more secure)
```bash
export YOUTUBE_EMAIL=your@email.com
export YOUTUBE_PASSWORD=yourpassword
export YTDLP_COOKIES_FILE=/home/ubuntu/techlord-md/cookies.txt
node scripts/generate-cookies.js
```

**Option 3: .env file** (local development only)
```
YOUTUBE_EMAIL=your@email.com
YOUTUBE_PASSWORD=yourpassword
YTDLP_COOKIES_FILE=./cookies.txt
```
Then run:
```bash
node scripts/generate-cookies.js
```

### On VPS

1. Run the script locally to generate `cookies.txt`.
2. Copy the file to your VPS:
   ```bash
   scp cookies.txt ubuntu@your-vps:/home/ubuntu/techlord-md/cookies.txt
   ```
3. In your VPS `.env`, set:
   ```
   YTDLP_COOKIES_FILE=/home/ubuntu/techlord-md/cookies.txt
   ```
4. Restart the bot.

### Security Notes

- **Never hardcode credentials** in the source code.
- Use environment variables or `.env` (add `.env` to `.gitignore`, which you already have).
- The generated `cookies.txt` grants access to your YouTube session; keep it private.
- Regenerate cookies if you suspect they have expired (~1 year typical).

### Troubleshooting

- **"Missing credentials"**: Set `YOUTUBE_EMAIL` and `YOUTUBE_PASSWORD`.
- **Browser hangs**: Google may require 2FA or device verification. Try logging in manually first to approve the browser.
- **Cookies not working**: YouTube cookies expire; regenerate them monthly for reliability.

### References

- [yt-dlp cookies guide](https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp)
- [Netscape cookie format](https://curl.se/docs/http-cookies.html)
