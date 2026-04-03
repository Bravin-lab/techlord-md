# Plugin System

Drop `.js` files in this folder.

Each plugin file should export either:
- a single command object, or
- an array of command objects.

## Command shape

```js
export default {
  command: 'hello',
  aliases: ['hi'],
  description: 'optional',
  ownerOnly: false,
  groupOnly: false,
  adminOnly: false,
  cooldown: 2000,
  async execute(ctx) {
    // ctx: sock, message, args, text, jid, isGroup, senderId, isOwner, config, command
    await ctx.sock.sendMessage(ctx.jid, { text: 'Hello from plugin' });
  }
}
```

## Built-in plugin management commands

- `.plugins` -> list loaded plugins and commands
- `.reloadplugins` -> reload all plugin files (owner-only)
