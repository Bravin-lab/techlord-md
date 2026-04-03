// ─── commands/utility/index.js ────────────────────────────────────────────────
import axios from 'axios';
import { evaluate } from 'mathjs';
import moment from 'moment-timezone';
import config from '../../config.js';

export async function weatherCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const city = args.join(' ');
    if (!city) return sock.sendMessage(jid, { text: '❌ Please specify a city.' });

    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) return sock.sendMessage(jid, { text: '❌ Weather API key not configured.' });

    try {
        const res = await axios.get(`https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${apiKey}&units=metric`);
        const data = res.data;

        const text = `🌤 *Weather for ${data.name}, ${data.sys.country}*\n\n` +
            `🌡️ *Temp:* ${data.main.temp}°C (Feels like ${data.main.feels_like}°C)\n` +
            `☁️ *Condition:* ${data.weather[0].description}\n` +
            `💨 *Wind:* ${data.wind.speed} m/s\n` +
            `💧 *Humidity:* ${data.main.humidity}%`;

        await sock.sendMessage(jid, { text });
    } catch (err) {
        await sock.sendMessage(jid, { text: `❌ Weather failed: ${err.response?.data?.message || err.message}` });
    }
}

export async function timeCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const query = args.join('_');
    if (!query) return sock.sendMessage(jid, { text: '❌ Try specifying a timezone (e.g., Africa/Nairobi or Tokyo).' });

    try {
        // Attempt relaxed matching (e.g. 'tokyo' -> 'Asia/Tokyo')
        const match = moment.tz.names().find(tz => tz.toLowerCase().includes(query.toLowerCase()));
        if (!match) throw new Error('Timezone not found.');

        const time = moment().tz(match).format('dddd, MMMM Do YYYY, h:mm:ss a');
        await sock.sendMessage(jid, { text: `🕒 *Time in ${match}*\n\n${time}` });
    } catch (err) {
        await sock.sendMessage(jid, { text: '❌ Timezone not found. Use a valid TZ identifier like Europe/London.' });
    }
}

export async function calculateCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const expr = args.join('');
    if (!expr) return sock.sendMessage(jid, { text: '❌ Provide a math expression (e.g., .calculate 4*8)' });

    try {
        const result = evaluate(expr);
        await sock.sendMessage(jid, { text: `🧮 *Result:* ${result}` });
    } catch (err) {
        await sock.sendMessage(jid, { text: '❌ Invalid math expression.' });
    }
}

export async function pollCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const raw = args.join(' ');
    const parts = raw.split('|').map(s => s.trim());

    if (parts.length < 3) {
        return sock.sendMessage(jid, {
            text: `❌ Usage: *${config.prefix}poll Question | Option1 | Option2 | ...*`
        });
    }

    const [name, ...options] = parts;

    // Baileys poll creation
    await sock.sendMessage(jid, {
        poll: {
            name,
            values: options,
            selectableCount: 1, // only allow one vote per person
        }
    });
}

export async function jokeCommand(sock, message) {
    const jid = message.key.remoteJid;
    try {
        const res = await axios.get('https://official-joke-api.appspot.com/random_joke');
        const text = `😂 *${res.data.setup}*\n\n_... ${res.data.punchline}_`;
        await sock.sendMessage(jid, { text }, { quoted: message });
    } catch (err) {
        await sock.sendMessage(jid, { text: '❌ Failed to get a joke.' });
    }
}

export async function quizCommand(sock, message) {
    const jid = message.key.remoteJid;
    try {
        const res = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple');
        const data = res.data.results[0];
        const options = [...data.incorrect_answers, data.correct_answer].sort(() => Math.random() - 0.5);

        await sock.sendMessage(jid, {
            poll: {
                name: `📝 *QUIZ: ${data.category}*\n\n${data.question.replace(/&quot;/g, '"').replace(/&#039;/g, "'")}`,
                values: options.map(o => o.replace(/&quot;/g, '"').replace(/&#039;/g, "'")),
                selectableCount: 1
            }
        }, { quoted: message });
    } catch (err) {
        await sock.sendMessage(jid, { text: '❌ Failed to start a quiz.' });
    }
}

export default { weatherCommand, timeCommand, calculateCommand, pollCommand };
