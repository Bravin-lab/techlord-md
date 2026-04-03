// Example plugin: .echo <text>
export default {
    command: 'echo',
    aliases: ['repeat'],
    description: 'Echoes back the provided text',
    cooldown: 1500,
    async execute(ctx) {
        const input = ctx.args.join(' ').trim();
        if (!input) {
            await ctx.sock.sendMessage(ctx.jid, {
                text: '⚠️ Usage: .echo <text>',
            });
            return;
        }

        await ctx.sock.sendMessage(ctx.jid, { text: input });
    },
};
