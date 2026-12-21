// ─── commands/utility/reminder.js ───────────────────────────────────────────
import cron from 'node-cron';
import { Reminder } from '../../models/Reminder.js';
import config from '../../config.js';
import moment from 'moment-timezone';

/**
 * Initializes a cron job to check and send due reminders every minute.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 */
let currentSock = null;
let cronStarted = false;

export function initReminderCron(sock) {
    currentSock = sock; // always point at the newest socket after a reconnect
    if (cronStarted) return;
    cronStarted = true;
    cron.schedule('* * * * *', async () => {
        const sock = currentSock;
        if (!sock) return;
        try {
            const now = new Date();
            const dueReminders = await Reminder.find({
                time: { $lte: now },
                isSent: false
            });

            for (const rem of dueReminders) {
                await sock.sendMessage(rem.jid, {
                    text: `🔔 *REMINDER:* @${rem.userId.split('@')[0]}\n\n📝 ${rem.message}`,
                    mentions: [rem.userId]
                });
                rem.isSent = true;
                await rem.save();
            }
        } catch (err) {
            console.error('[REMINDER CRON ERROR]', err);
        }
    });
}

/**
 * Sets a new reminder.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function reminderCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    // Expected format: .reminder 10m Take out the trash
    const timeStr = args[0];
    const msgText = args.slice(1).join(' ');

    if (!timeStr || !msgText) {
        return await sock.sendMessage(jid, { text: `❌ Please provide a time and message.\nExample: *${config.prefix}reminder 30m Meeting starts!*` });
    }

    const durationStr = timeStr.toLowerCase();
    const amount = parseInt(durationStr);
    const unit = durationStr.replace(amount, '');

    let reminderDate = moment();

    if (unit === 'm' || unit === 'min') reminderDate = reminderDate.add(amount, 'minutes');
    else if (unit === 'h' || unit === 'hour') reminderDate = reminderDate.add(amount, 'hours');
    else if (unit === 'd' || unit === 'day') reminderDate = reminderDate.add(amount, 'days');
    else {
        return await sock.sendMessage(jid, { text: '❌ Invalid time format. Use m (minutes), h (hours), or d (days).\nExample: *10m*' });
    }

    try {
        const newReminder = new Reminder({
            userId: senderId,
            jid: jid,
            message: msgText,
            time: reminderDate.toDate()
        });

        await newReminder.save();

        await sock.sendMessage(jid, {
            text: `✅ Reminder set for *${reminderDate.format('LLL')}* (in ${timeStr}).`
        });

    } catch (err) {
        console.error('[REMINDER COMMAND ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Failed to set the reminder.' });
    }
}

export default { reminderCommand, initReminderCron };
