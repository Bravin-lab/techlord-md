# 📋 Tech Lords WhatsApp Bot — Feature Requirements Document

**Project Name:** Tech Lords WhatsApp Bot  
**Version:** 1.0  
**Platform:** WhatsApp Multi-Device  
**Stack:** Node.js · Baileys · MongoDB · Gemini / OpenAI APIs  
**Date:** 2026-03-28

---

## Table of Contents

1. [Core System Features](#1-core-system-features)
2. [Group Management Features](#2-group-management-features)
3. [Status Automation](#3-status-automation)
4. [Media & Download Features](#4-media--download-features)
5. [AI Features](#5-ai-features)
6. [Fun Features](#6-fun-features)
7. [Utility Features](#7-utility-features)
8. [Database Design](#8-database-design)
9. [Security Features](#9-security-features)

---

## 1. 👑 Core System Features

> Controls the general behavior and accessibility of the bot.

### 1.1 Bot Mode Control

Allows the owner to switch the bot between **public** and **private** access modes.

| Command | Description |
|---|---|
| `.mode public` | Opens the bot to all users |
| `.mode private` | Restricts the bot to owner and allowed admins only |

**Behavior:**
- **Public Mode:** All users can invoke commands.
- **Private Mode:** Only the owner and whitelisted admins can invoke commands.
- Mode setting is persisted in the `settings` MongoDB collection.

---

### 1.2 Bot Health Commands

| Command | Function |
|---|---|
| `.menu` | Display all available commands grouped by category |
| `.help` | Show help information for a specific command |
| `.ping` | Check bot response time (latency) |
| `.alive` | Verify the bot is online and operational |
| `.owner` | Show the owner's contact information |

---

## 2. 👥 Group Management Features

> Admin tools for maintaining safe, organized group environments.

### 2.1 Anti-Link

Automatically detects and blocks unauthorized links shared in groups.

| Command | Description |
|---|---|
| `.antilink on` | Enable anti-link protection |
| `.antilink off` | Disable anti-link protection |

**Behavior:**
- Detect standard URLs (http/https).
- Detect WhatsApp group invite links (`chat.whatsapp.com`).
- Issue a **warning** on first offense; **remove user** after threshold is hit.
- Support a **domain whitelist** for approved links (stored in DB per group).

---

### 2.2 Anti-Spam

Prevents message flooding and repeated content abuse.

| Command | Description |
|---|---|
| `.antispam on` | Enable spam detection |
| `.antispam off` | Disable spam detection |

**Behavior:**
- Detect repeated identical messages from the same user.
- Detect excessive messages within a short time window (rate-based).
- Auto-warn the user on detection.
- Optional: kick the user after repeated violations.

---

### 2.3 Welcome / Goodbye Messages

| Command | Description |
|---|---|
| `.welcome on` | Enable welcome messages for new members |
| `.welcome off` | Disable welcome messages |
| `.goodbye on` | Enable goodbye messages for departing members |
| `.goodbye off` | Disable goodbye messages |

**Behavior:**
- Send a **custom welcome message** when a new member joins.
- Send a **goodbye message** when a member leaves or is removed.
- Optionally **tag the user** in the message.
- Welcome/goodbye templates are configurable and stored in the `groups` collection.

---

### 2.4 Admin Controls

| Command | Description |
|---|---|
| `.kick @user` | Remove a user from the group |
| `.promote @user` | Promote a user to group admin |
| `.demote @user` | Demote an admin to regular user |
| `.tagall` | Mention all group members |
| `.lock` | Lock the group (only admins can send messages) |
| `.unlock` | Unlock the group (all members can send messages) |
| `.mute` | Mute the bot in the group |
| `.unmute` | Unmute the bot in the group |

**Access Level:** All admin control commands require **group admin** or **bot owner** privileges.

---

### 2.5 Warning System

Track and manage member violations across group sessions.

| Command | Description |
|---|---|
| `.warn @user` | Issue a warning to a user |
| `.resetwarn @user` | Reset a user's warning count |

**Behavior:**
- Warnings are stored per user per group in the `warnings` collection.
- Auto-kick user after reaching the configurable threshold (default: **3 warnings**).
- Warning history is persistent across sessions.

---

### 2.6 Anti-Delete 🔥

One of the most impactful group features — restores messages that were deleted by users.

| Command | Description |
|---|---|
| `.antidelete on` | Enable deleted message recovery |
| `.antidelete off` | Disable deleted message recovery |

**Behavior:**
- Listen for the `message.delete` event via Baileys.
- Detect the deleted message content (text or media).
- Forward the restored message to the group or privately to the admin.

**Text Delete Example Output:**
```
⚠️ Deleted Message Detected
👤 User: @john
💬 Message: Hello everyone
```

**Media Delete:**
- Re-send the original image, video, or sticker with a deletion notice.

---

## 3. 📡 Status Automation

> Automate interactions with WhatsApp statuses.

### 3.1 Auto View Status

| Command | Description |
|---|---|
| `.autoview on` | Automatically mark all contacts' statuses as viewed |
| `.autoview off` | Disable auto-view |

**Behavior:**
- Periodically poll and mark new statuses as viewed.
- Works silently in the background.

---

### 3.2 Auto React to Status

| Command | Description |
|---|---|
| `.autoreact on` | Automatically react to statuses with the configured emoji |
| `.autoreact off` | Disable auto-react |
| `.setreact 🔥` | Set the preferred reaction emoji |

**Behavior:**
- React to each viewed status with the configured emoji.
- Default reaction emoji: `❤️`.
- Custom emoji is stored in the `settings` collection per user/owner.

---

## 4. 🎵 Media & Download Features

### 4.1 Music Downloader

| Command | Description |
|---|---|
| `.play <song name>` | Search YouTube and send audio as MP3 |

**Behavior:**
- Search YouTube for the given query.
- Download audio using `ytdl-core` or equivalent.
- Send as an audio message (MP3 format).

---

### 4.2 Video Downloader

| Command | Description |
|---|---|
| `.video <song/video name>` | Search YouTube and send video file |

**Behavior:**
- Similar to `.play` but sends the video file.
- Enforce size/duration limits to avoid timeouts.

---

### 4.3 Sticker Converter

| Command | Description |
|---|---|
| `.sticker` | Convert a replied image or video into a sticker |

**Behavior:**
- Image → static WebP sticker.
- Short video/GIF → animated WebP sticker.
- Use `sharp` and `ffmpeg` for conversion.

---

### 4.4 Sticker to Image

| Command | Description |
|---|---|
| `.toimg` | Convert a replied sticker back to a PNG/JPEG image |

---

### 4.5 Image Search

| Command | Description |
|---|---|
| `.img <query>` | Search the web and return a relevant image |

**Behavior:**
- Use a search API (e.g., Google Custom Search, DuckDuckGo) to fetch images.
- Send the first matching result.

---

### 4.6 Voice Features

| Command | Description |
|---|---|
| `.transcribe` | Convert a replied voice message to text (STT) |
| `.say <text>` | Convert text to a voice message (TTS) |

**Behavior:**
- **STT:** Use Whisper API or Google Speech-to-Text.
- **TTS:** Use Google TTS, ElevenLabs, or similar.

---

## 5. 🤖 AI Features

### 5.1 AI Chat

| Command | Description |
|---|---|
| `.ai <prompt>` | Send a prompt to the active AI provider and get a response |

**Supported Providers:**
- **Google Gemini** (default)
- **OpenAI GPT**

---

### 5.2 AI Provider Switch

| Command | Description |
|---|---|
| `.aiprovider gemini` | Switch active AI to Google Gemini |
| `.aiprovider openai` | Switch active AI to OpenAI |

**Behavior:**
- Store the active provider in the `settings` collection.
- Validates that a valid API key exists for the selected provider before switching.

---

### 5.3 Chatbot Mode

| Command | Description |
|---|---|
| `.chatbot on` | Bot automatically replies to all messages using AI |
| `.chatbot off` | Disable automatic AI replies |

**Behavior:**
- When enabled, the bot intercepts all incoming messages and feeds them to the active AI provider.
- Works in both DMs and group chats.
- Respects rate limiting to avoid API overuse.

---

### 5.4 Translation

| Command | Description |
|---|---|
| `.translate <lang_code> <text>` | Translate the given text into the target language |

**Example:** `.translate sw Hello` → *Habari*  
**Provider:** Google Translate API or LibreTranslate.

---

### 5.5 Summarization

| Command | Description |
|---|---|
| `.summarize` | Summarize a replied long message or pasted chat excerpt |

**Behavior:**
- Sends the content to the active AI provider with a summarization prompt.
- Returns a concise bullet-point or paragraph summary.

---

## 6. 🎮 Fun Features

> Engagement commands to build community culture.

| Command | Description |
|---|---|
| `.joke` | Send a random joke |
| `.quiz` | Start a trivia quiz question |
| `.truth` | Send a random "truth" prompt |
| `.dare` | Send a random "dare" prompt |
| `.roll` | Roll a virtual dice (1–6) |
| `.fact` | Share a random interesting fact |
| `.quote` | Share a random motivational or famous quote |

**Data Source:** Static JSON files or external APIs (e.g., Official Joke API, Quotable.io).

---

## 7. 🛠 Utility Features

| Command | Description |
|---|---|
| `.weather <city>` | Get current weather for a city |
| `.time <city/timezone>` | Get the current time in a city or timezone |
| `.calculate <expression>` | Evaluate a math expression |
| `.reminder <time> <message>` | Set a reminder (bot DMs you at the specified time) |
| `.poll <question>` | Create a WhatsApp poll in the group |

**APIs / Libraries:**
- Weather: OpenWeatherMap API
- Time: `moment-timezone`
- Math: `mathjs`
- Reminders: Node.js `node-cron` stored in MongoDB

---

## 8. 💾 Database Design

> MongoDB Collections

| Collection | Purpose |
|---|---|
| `settings` | Global and per-group bot configuration (mode, AI provider, cooldowns, etc.) |
| `groups` | Group-specific data (anti-link whitelist, welcome messages, admin list) |
| `warnings` | Per-user, per-group warning records |
| `status` | Auto-view/auto-react state and logs |
| `analytics` | Command usage stats, user activity metrics |
| `users` | User profiles, permission levels, cooldown timestamps |

### Example: `settings` Document

```json
{
  "_id": "global",
  "mode": "public",
  "aiProvider": "gemini",
  "autoView": true,
  "autoReact": true,
  "reactEmoji": "🔥",
  "chatbot": false
}
```

### Example: `warnings` Document

```json
{
  "groupId": "120363xxxxxxxx@g.us",
  "userId": "254700000000@s.whatsapp.net",
  "count": 2,
  "history": [
    { "reason": "Sent a link", "timestamp": "2026-03-28T10:00:00Z" },
    { "reason": "Spam", "timestamp": "2026-03-28T10:15:00Z" }
  ]
}
```

---

## 9. 🔒 Security Features

| Feature | Description |
|---|---|
| **Admin-only command protection** | Group management commands require admin or owner role |
| **Owner-only sensitive commands** | Mode switch, provider change, and global settings are owner-only |
| **Rate limiting** | Per-user command cooldowns to prevent abuse |
| **Command cooldowns** | Minimum time between successive uses of the same command |
| **Anti-command abuse** | Detect and temporarily block users sending rapid command bursts |
| **API key security** | API keys stored in `.env` file, never hardcoded or exposed in messages |

### Role Hierarchy

```
Owner
  └── Bot Admins (whitelisted)
        └── Group Admins
              └── Regular Users
```

### Cooldown Strategy

```
- Media commands (.play, .video):  30 seconds
- AI commands (.ai, .summarize):   10 seconds
- Fun commands (.joke, .quiz):      5 seconds
- Admin commands:                  No cooldown (for admins)
```

---

## Appendix: Command Reference Summary

| Category | Commands |
|---|---|
| **System** | `.mode`, `.menu`, `.help`, `.ping`, `.alive`, `.owner` |
| **Group** | `.antilink`, `.antispam`, `.welcome`, `.goodbye`, `.kick`, `.promote`, `.demote`, `.tagall`, `.lock`, `.unlock`, `.mute`, `.unmute`, `.warn`, `.resetwarn`, `.antidelete` |
| **Status** | `.autoview`, `.autoreact`, `.setreact` |
| **Media** | `.play`, `.video`, `.sticker`, `.toimg`, `.img`, `.transcribe`, `.say` |
| **AI** | `.ai`, `.aiprovider`, `.chatbot`, `.translate`, `.summarize` |
| **Fun** | `.joke`, `.quiz`, `.truth`, `.dare`, `.roll`, `.fact`, `.quote` |
| **Utility** | `.weather`, `.time`, `.calculate`, `.reminder`, `.poll` |

---

*Document maintained by the Tech Lords development team.*
