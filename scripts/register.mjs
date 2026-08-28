const token = process.env.DISCORD_TOKEN;
const appId = process.env.DISCORD_APPLICATION_ID;
if (!token || !appId) {
  console.error('Set DISCORD_TOKEN and DISCORD_APPLICATION_ID env vars.');
  process.exit(1);
}

const commands = [
  {
    name: 'ask',
    description: 'Chat with the AI assistant (works in DMs and group DMs)',
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
      {
        name: 'message',
        description: 'Your message',
        type: 3,
        required: true,
      },
    ],
  },
  {
    name: 'image',
    description: 'Generate an image (works in DMs and group DMs)',
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
      {
        name: 'prompt',
        description: 'Describe the image you want',
        type: 3,
        required: true,
      },
    ],
  },
];

const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: 'PUT',
  headers: {
    Authorization: `Bot ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(commands),
});

if (!res.ok) {
  const text = await res.text();
  console.error('Register failed', res.status, text);
  process.exit(1);
}
console.log('Slash commands registered.');