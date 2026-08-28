require('dotenv').config();
const http = require('http');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const PRIMARY_BASE = 'https://text.pollinations.ai/v1';
const PRIMARY_MODEL = 'openai';
const KILO_BASE = 'https://api.kilo.ai/api/gateway';
const KILO_MODEL = 'kilo-auto/small';
const OVH_BASE = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const OVH_MODEL = 'Qwen3-Coder-30B-A3B-Instruct';
const IMAGE_BASE = 'https://image.pollinations.ai/prompt/';

const port = process.env.PORT || 3000;
http
  .createServer((req, res) => {
    res.setHeader('Content-Type', 'text/plain');
    res.end('ok');
  })
  .listen(port, () => console.log(`[info] dummy HTTP server up on :${port}`));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.DirectMessages],
  partials: ['CHANNEL'],
});

function getLlmConfig() {
  require('dotenv').config({ override: true });
  const key = process.env.LLM_API_KEY || process.env.OPENROUTER_API_KEY || '';

  const isExplicitlyDisabled = process.env.LLM_KEYLESS === 'false';
  const keyless = !isExplicitlyDisabled && (!key || process.env.LLM_KEYLESS === 'true');

  const model =
    process.env.LLM_MODEL ||
    process.env.OPENROUTER_MODEL ||
    (keyless ? KILO_MODEL : 'x-ai/grok-4.6');

  const baseUrl =
    process.env.LLM_BASE_URL ||
    process.env.OPENROUTER_BASE_URL ||
    (keyless ? KILO_BASE : 'https://api.puter.com/puterai/openai/v1');

  return { key, keyless, model, baseUrl };
}

const systemPrompt = () =>
  process.env.SYSTEM_PROMPT ||
  'You are a friendly, helpful Discord DM assistant. Keep replies concise and natural.';

async function llmChat(messages) {
  const { key, keyless, model, baseUrl } = getLlmConfig();

  const payload = {
    model,
    messages,
    temperature: 0.7,
  };
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;

  const call = async (url, m) => {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, model: m }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`LLM ${res.status}: ${text.slice(0, 160)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '(No response text)';
  };

  if (keyless) {
    const tried = [];
    const targets = [
      { url: `${baseUrl}/chat/completions`, model: model },
      { url: `${PRIMARY_BASE}/chat/completions`, model: PRIMARY_MODEL },
      { url: `${KILO_BASE}/chat/completions`, model: KILO_MODEL },
      { url: `${OVH_BASE}/chat/completions`, model: OVH_MODEL },
    ];

    for (const target of targets) {
      try {
        return await call(target.url, target.model);
      } catch (e) {
        tried.push(`${target.model}: ${e.message}`);
      }
    }
    throw new Error(`All keyless providers failed: ${tried.join(' | ')}`);
  }

  return call(`${baseUrl}/chat/completions`, model);
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}!`);

  if (process.env.SLASH !== 'false') {
    try {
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

      await client.application.commands.set(commands);
      console.log('Global slash commands registered (guild + user install).');
    } catch (e) {
      console.error('Failed to register commands:', e.message);
    }
  }
});

async function onlyDMs(interaction) {
  if (interaction.inGuild && !interaction.inGuild()) return true;

  const channel = interaction.channel;
  const isDM =
    !channel ||
    channel.type === 1 ||
    channel.type === 3 ||
    channel.isDMBased?.();
  if (!isDM) {
    await interaction.reply({
      content: 'This bot only works in DMs. Please message me directly.',
      ephemeral: true,
    });
    return false;
  }
  return true;
}

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (!(await onlyDMs(interaction))) return;

  if (interaction.commandName === 'ask') {
    const message = interaction.options.getString('message');
    const { key, keyless } = getLlmConfig();

    if (!key && !keyless) {
      return interaction.reply({
        content:
          'No LLM key set and keyless mode is off. Set LLM_API_KEY (or OPENROUTER_API_KEY), or set LLM_KEYLESS=true for the free zero-key gateway.',
        ephemeral: true,
      });
    }

    await interaction.deferReply();

    try {
      const reply = await llmChat([
        { role: 'system', content: systemPrompt() },
        { role: 'user', content: message },
      ]);
      await interaction.editReply({ content: reply.slice(0, 2000) });
    } catch (e) {
      console.error('Chat error:', e.message);
      await interaction
        .editReply({ content: `Error generating reply: ${e.message}` })
        .catch(() => {});
    }
  }

  if (interaction.commandName === 'image') {
    const prompt = interaction.options.getString('prompt');

    await interaction.deferReply();

    const url =
      IMAGE_BASE +
      encodeURIComponent(prompt + ' ' + (process.env.IMAGE_SUFFIX || '')) +
      '?width=1024&height=1024&nologo=true';

    const embed = new EmbedBuilder()
      .setTitle('Your image')
      .setDescription(`Prompt: ${prompt}`)
      .setImage(url);

    await interaction.editReply({ embeds: [embed] });
  }
});

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('[!] DISCORD_TOKEN is not set. Add it to Render Env Vars and redeploy.');
} else {
  client.login(token).catch((e) => {
    console.error('Login failed:', e.message);
    process.exit(1);
  });
}