// ─── commands/system/gencookies.js ────────────────────────────────────────────
/**
 * Auto-generate YouTube cookies for yt-dlp
 * Owner-only command that uses Puppeteer to log in and extract cookies
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { isOwner } from '../../lib/security.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default async function genCookiesCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const isGroup = jid.endsWith('@g.us');
    const sender = isGroup ? message.key.participant : jid;

    // Owner check
    if (!isOwner(sender)) {
        console.log('[GENCOOKIES] Not owner. Sender:', sender, 'Owner:', process.env.OWNER_NUMBER);
        return sock.sendMessage(jid, { text: '❌ Owner-only command.' });
    }

    // Puppeteer is optional (large Chromium download) - load only when this command runs.
    let puppeteer;
    try {
        puppeteer = (await import('puppeteer')).default;
    } catch {
        return sock.sendMessage(jid, { text: '❌ Puppeteer is not installed on this server. Run: npm install puppeteer' });
    }

    const email = (process.env.YOUTUBE_EMAIL || '').trim();
    const password = (process.env.YOUTUBE_PASSWORD || '').trim();
    const cookiePath = process.env.YTDLP_COOKIES_FILE || './cookies.txt';

    if (!email || !password) {
        return sock.sendMessage(jid, {
            text: `❌ Missing credentials.

Set in your .env:
\`\`\`
YOUTUBE_EMAIL=your_email@gmail.com
YOUTUBE_PASSWORD=your_password
YTDLP_COOKIES_FILE=${cookiePath}
\`\`\`

Then try again.`
        });
    }

    try {
        await sock.sendMessage(jid, { text: '⏳ Generating cookies... (this may take 30-60 seconds)' });

        // Delete old cookies if they exist
        if (fs.existsSync(cookiePath)) {
            fs.unlinkSync(cookiePath);
            console.log(`[GENCOOKIES] Deleted old cookies at ${cookiePath}`);
        }

        // Launch browser and login
        console.log('[GENCOOKIES] Launching Puppeteer...');
        let browser;
        try {
            browser = await puppeteer.launch({
                headless: true,
                args: ['--no-sandbox', '--disable-setuid-sandbox'],
            });
        } catch (err) {
            // Fallback: try without sandbox args (some VPS environments)
            browser = await puppeteer.launch({ headless: true });
        }

        const page = await browser.newPage();
        page.setDefaultTimeout(90000);

        console.log('[GENCOOKIES] Navigating to Google login...');
        try {
            await page.goto('https://accounts.google.com/signin', { 
                waitUntil: 'domcontentloaded',
                timeout: 90000 
            });
        } catch (err) {
            console.log('[GENCOOKIES] Google direct nav failed, trying YouTube...');
            await page.goto('https://www.youtube.com/signin', { 
                waitUntil: 'domcontentloaded',
                timeout: 90000 
            });
        }

        // Check if already logged in
        const loggedIn = await page.evaluate(() => {
            return !!document.querySelector('ytd-topbar-menu-button-renderer');
        });

        if (!loggedIn) {
            console.log('[GENCOOKIES] Not logged in. Finding sign-in button...');
            try {
                // Look for sign in button
                await page.click('a[href*="accounts.google"], button[aria-label*="Sign in"], a[role="button"]:has-text("Sign in")');
                await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 });
            } catch (e) {
                console.warn('[GENCOOKIES] Could not find sign-in button, trying direct nav...');
                await page.goto('https://accounts.google.com/signin', { waitUntil: 'networkidle2' });
            }

            console.log('[GENCOOKIES] Entering email...');
            await page.waitForSelector('input[type="email"]', { timeout: 15000 });
            await page.type('input[type="email"]', email, { delay: 50 });
            await page.click('#identifierNext, button:not([disabled])');
            await page.waitForTimeout(3000);

            console.log('[GENCOOKIES] Entering password...');
            await page.waitForSelector('input[type="password"]', { timeout: 15000 });
            await page.type('input[type="password"]', password, { delay: 50 });
            await page.click('#passwordNext, button:not([disabled])');

            try {
                await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 });
            } catch (e) {
                console.warn('[GENCOOKIES] Navigation timed out, but may still be logged in...');
            }
        }

        console.log('[GENCOOKIES] Navigating back to YouTube...');
        try {
            await page.goto('https://www.youtube.com', { 
                waitUntil: 'domcontentloaded',
                timeout: 90000 
            });
        } catch (err) {
            console.warn('[GENCOOKIES] YouTube nav failed, but continuing anyway...');
        }

        console.log('[GENCOOKIES] Extracting cookies...');
        const cookies = await page.cookies();

        // Convert to Netscape format
        const netscapeCookies = [
            '# Netscape HTTP Cookie File',
            '# This is a generated file!  Do not edit.',
            '',
            ...cookies.map(cookie => {
                const secure = cookie.secure ? 'TRUE' : 'FALSE';
                const expiration = cookie.expires ? Math.floor(cookie.expires) : '0';
                return [
                    cookie.domain,
                    'TRUE',
                    cookie.path,
                    secure,
                    expiration,
                    cookie.name,
                    cookie.value,
                ].join('\t');
            }),
        ].join('\n');

        // Ensure directory exists
        const dir = path.dirname(cookiePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        // Write cookies
        fs.writeFileSync(cookiePath, netscapeCookies);
        console.log(`[GENCOOKIES] Cookies saved: ${cookiePath}`);

        await browser.close();

        await sock.sendMessage(jid, {
            text: `✅ Cookies generated successfully!

📝 Details:
• Total cookies: ${cookies.length}
• Path: \`${cookiePath}\`
• Expires: ~1 year (regenerate if .play fails)

💡 The bot will use these cookies for the next .play/.video command.
✨ YouTube blocks on VPS should now work!`
        });

    } catch (err) {
        console.error('[GENCOOKIES ERROR]', err);
        
        const isNetworkError = err.message.includes('timeout') || err.message.includes('ENOTFOUND') || err.message.includes('ECONNREFUSED');
        
        await sock.sendMessage(jid, {
            text: isNetworkError ? 
            `❌ VPS network cannot reach Google/YouTube.

**Best solution:**
1. On your **local machine**, run:
   \`\`\`
   npm install
   YOUTUBE_EMAIL=your@gmail.com YOUTUBE_PASSWORD=yourpass node scripts/generate-cookies.js
   \`\`\`

2. Copy generated \`cookies.txt\` to VPS:
   \`\`\`
   scp cookies.txt ubuntu@your-vps:/home/ubuntu/techlord-md/
   \`\`\`

3. Ensure .env has:
   \`\`\`
   YTDLP_COOKIES_FILE=/home/ubuntu/techlord-md/cookies.txt
   \`\`\`

4. Restart the bot.

This works better because your local IP is trusted by Google, while VPS datacenter IPs are often blocked.`
            :
            `❌ Cookie generation failed:

\`\`\`
${err.message}
\`\`\`

Troubleshooting:
• Check if credentials are correct
• Gmail may require app password (not regular password)
• Try logging in to YouTube manually first
• Check VPS resources (Puppeteer needs ~500MB RAM)`
        });
    }
}
