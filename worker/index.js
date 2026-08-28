import nacl from 'tweetnacl';

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'POST') {
      return new Response('Expected POST', { status: 405 });
    }

    const signature = request.headers.get('x-signature-ed25519') || '';
    const timestamp = request.headers.get('x-signature-timestamp') || '';
    const body = await request.arrayBuffer();

    const valid = nacl.sign.detached.verify(
      new Uint8Array(body),
      hexToU8(signature),
      hexToU8(env.DISCORD_PUBLIC_KEY),
    );
    if (!valid) {
      return new Response('Bad request signature', { status: 401 });
    }

    const interaction = JSON.parse(new TextDecoder().decode(body));

    if (interaction.type === 1) {
      return json({ type: 1 });
    }

    if (interaction.type !== 2) {
      return new Response('Unsupported interaction', { status: 400 });
    }

    if (interaction.data.name === 'ask') {
      const message = interaction.data.options?.find((o) => o.name === 'message')?.value || '';
      if (!message) {
        return json({
          type: 4,
          data: { content: 'You must pass a message.', flags: 64 },
        });
      }

      const accepted = json({ type: 5 });
      ctx.waitUntil(
        dispatchAsk(interaction, message, env).catch((err) =>
          patchReply(interaction, `Error dispatching to runner: ${err.message}`),
        ),
      );
      return accepted;
    }

    if (interaction.data.name === 'image') {
      const prompt = interaction.data.options?.find((o) => o.name === 'prompt')?.value || 'a beautiful scene';
      const suffix = env.IMAGE_SUFFIX || '';
      const url =
        'https://image.pollinations.ai/prompt/' +
        encodeURIComponent(prompt + ' ' + suffix) +
        '?width=1024&height=1024&nologo=true';
      return json({
        type: 4,
        data: {
          embeds: [
            {
              title: 'Your image',
              description: `Prompt: ${prompt}`,
              image: { url },
              color: 0x5865f2,
            },
          ],
        },
      });
    }

    return new Response('Unknown command', { status: 400 });
  },
};

async function dispatchAsk(interaction, message, env) {
  const repo = env.GH_REPO || 'wafarqwafaf-gif/dmbot';
  const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      event_type: 'ask',
      client_payload: {
        app_id: interaction.application_id,
        token: interaction.token,
        message,
        timestamp: new Date().toISOString(),
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`GitHub dispatch ${res.status}: ${(await res.text()).slice(0, 120)}`);
  }
}

async function patchReply(interaction, content) {
  const res = await fetch(
    `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: content.slice(0, 2000) }),
    },
  );
  if (!res.ok) {
    console.error('followup patch failed', res.status, await res.text());
  }
}

const json = (data) =>
  new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json' },
  });

function hexToU8(hex) {
  const clean = (hex || '').replace(/\s/g, '');
  if (!/^[0-9a-f]+$/i.test(clean) || clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}