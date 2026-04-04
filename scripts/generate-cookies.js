#!/usr/bin/env node
/**
 * Generate YouTube cookies.txt for yt-dlp
 * Uses Puppeteer to automate browser login and extract cookies
 * 
 * Usage:
 *   node scripts/generate-cookies.js <email> <password> [output-path]
 *   or set YOUTUBE_EMAIL and YOUTUBE_PASSWORD env vars
 * 
 * Example:
 *   YOUTUBE_EMAIL=your@email.com YOUTUBE_PASSWORD=yourpass node scripts/generate-cookies.js
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';

const EMAIL = process.argv[2] || process.env.YOUTUBE_EMAIL;
const PASSWORD = process.argv[3] || process.env.YOUTUBE_PASSWORD;
const OUTPUT_PATH = process.argv[4] || process.env.YTDLP_COOKIES_FILE || './cookies.txt';

if (!EMAIL || !PASSWORD) {
    console.error('❌ Missing credentials.');
    console.error('Usage: node scripts/generate-cookies.js <email> <password> [output-path]');
    console.error('Or set YOUTUBE_EMAIL and YOUTUBE_PASSWORD env vars');
    process.exit(1);
}

async function generateCookies() {
    let browser;
    try {
        console.log('🌐 Launching browser...');
        browser = await puppeteer.launch({ headless: true });
        const page = await browser.newPage();

        console.log('📱 Navigating to YouTube...');
        await page.goto('https://www.youtube.com', { waitUntil: 'networkidle2' });

        // Check if already logged in
        const loggedIn = await page.evaluate(() => {
            return !!document.querySelector('ytd-topbar-menu-button-renderer[button-renderer]');
        });

        if (!loggedIn) {
            console.log('🔐 Signing in...');
            // Click sign in
            await page.click('a[href*="accounts.google"], button[aria-label*="Sign in"]');
            await page.waitForNavigation({ waitUntil: 'networkidle2' });

            // Enter email
            await page.type('input[type="email"]', EMAIL);
            await page.click('#identifierNext, button[type="button"]:has-text("Next")');
            await page.waitForTimeout(2000);

            // Enter password
            await page.type('input[type="password"]', PASSWORD);
            await page.click('#passwordNext, button[type="button"]:has-text("Next")');
            await page.waitForNavigation({ waitUntil: 'networkidle2' });
        }

        console.log('✅ Logged in successfully. Extracting cookies...');

        // Get cookies from browser
        const cookies = await page.cookies();

        // Convert to Netscape format (curl/wget compatible)
        const netscapeCookies = [
            '# Netscape HTTP Cookie File',
            '# This is a generated file!  Do not edit.',
            '',
            ...cookies.map(cookie => {
                const secure = cookie.secure ? 'TRUE' : 'FALSE';
                const httpOnly = cookie.httpOnly ? 'TRUE' : 'FALSE';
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

        // Write to file
        const dir = path.dirname(OUTPUT_PATH);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(OUTPUT_PATH, netscapeCookies);

        console.log(`✅ Cookies saved to: ${OUTPUT_PATH}`);
        console.log(`📝 Total cookies: ${cookies.length}`);
        console.log('\n📌 Add to your .env:');
        console.log(`YTDLP_COOKIES_FILE=${OUTPUT_PATH}`);

    } catch (err) {
        console.error('❌ Error:', err.message);
        process.exit(1);
    } finally {
        if (browser) await browser.close();
    }
}

generateCookies();
