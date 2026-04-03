// ─── commands/fun/index.js ────────────────────────────────────────────────────
import axios from 'axios';

/**
 * Enhanced Entertainment Controller
 * Supports: .joke, .quiz, .truth, .dare, .fact, .quote, .roll
 */
export async function funCommand(sock, message, command) {
    const jid = message.key.remoteJid;

    try {
        switch (command) {
            case 'joke':
                const jokeRes = await axios.get('https://official-joke-api.appspot.com/random_joke');
                await sock.sendMessage(jid, {
                    text: `😂 *${jokeRes.data.setup}*\n\n👉 _${jokeRes.data.punchline}_`
                }, { quoted: message });
                break;

            case 'fact':
                const factRes = await axios.get('https://uselessfacts.jsph.pl/api/v2/facts/random');
                await sock.sendMessage(jid, {
                    text: `🧠 *Did you know?*\n\n${factRes.data.text}`
                }, { quoted: message });
                break;

            case 'quote':
                const quoteRes = await axios.get('https://api.quotable.io/random');
                await sock.sendMessage(jid, {
                    text: `💬 "${quoteRes.data.content}"\n\n— *${quoteRes.data.author}*`
                }, { quoted: message });
                break;

            case 'roll':
                const roll = Math.floor(Math.random() * 6) + 1;
                await sock.sendMessage(jid, {
                    text: `🎲 You rolled a *${roll}*!`
                }, { quoted: message });
                break;

            case 'truth':
                const truths = [
                    "When was the last time you lied?", "What is your biggest fear?",
                    "What is your worst habit?", "What is a secret you've never told?",
                    "Who is your crush?", "What's the most embarrassing thing you've done?",
                    "What's your biggest regret?", "Who was your first kiss?"
                ];
                await sock.sendMessage(jid, {
                    text: `🤫 *TRUTH:* ${truths[Math.floor(Math.random() * truths.length)]}`
                }, { quoted: message });
                break;

            case 'dare':
                const dares = [
                    "Send a voice note singing your favorite song.",
                    "Change your WhatsApp status to 'I love TechLords' for 1 hour.",
                    "Send a funny sticker.", "Type your next 5 messages blindfolded.",
                    "Tell a joke in this chat.", "Post a picture of your current view.",
                    "Send your most recent screenshot."
                ];
                await sock.sendMessage(jid, {
                    text: `🔥 *DARE:* ${dares[Math.floor(Math.random() * dares.length)]}`
                }, { quoted: message });
                break;

            case 'quiz':
                const quizRes = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple');
                const q = quizRes.data.results[0];
                const options = [...q.incorrect_answers, q.correct_answer].sort(() => Math.random() - 0.5);

                await sock.sendMessage(jid, {
                    poll: {
                        name: `📝 *QUIZ: ${q.category}*\n\n${q.question.replace(/&quot;/g, '"').replace(/&#039;/g, "'")}`,
                        values: options.map(o => o.replace(/&quot;/g, '"').replace(/&#039;/g, "'")),
                        selectableCount: 1
                    }
                }, { quoted: message });
                break;
        }
    } catch (error) {
        console.error(`[FUN ERROR - ${command}]`, error.message);
        await sock.sendMessage(jid, { text: `❌ Failed to run command: ${command}` });
    }
}

export default { funCommand };
