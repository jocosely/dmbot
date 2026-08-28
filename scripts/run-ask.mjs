const PRIMARY_BASE = 'https://text.pollinations.ai/v1';
const PRIMARY_MODEL = 'openai';
const KILO_BASE = 'https://api.kilo.ai/api/gateway';
const KILO_MODEL = 'kilo-auto/small';
const OVH_BASE = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const OVH_MODEL = 'Qwen3-Coder-30B-A3B-Instruct';

const payload = JSON.parse(process.env.PAYLOAD || 'null');
if (!payload || !payload.app_id || !payload.token || !payload.message) {
  console.error('missing payload (app_id, token, message)');
  process.exit(1);
}

const systemPrompt =
  'You are a friendly, helpful Discord DM assistant. Keep replies concise and natural.';

async function call(url, model) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: payload.message },
      ],
      temperature: 0.7,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LLM ${res.status}: ${text.slice(0, 160)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '(No response text)';
}

async function reply(content) {
  const url = `https://discord.com/api/v10/webhooks/${payload.app_id}/${payload.token}/messages/@original`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: content.slice(0, 2000) }),
  });
  if (!res.ok) {
    throw new Error(`Discord reply ${res.status}: ${(await res.text()).slice(0, 160)}`);
  }
}

const targets = [
  { url: `${KILO_BASE}/chat/completions`, model: KILO_MODEL },
  { url: `${PRIMARY_BASE}/chat/completions`, model: PRIMARY_MODEL },
  { url: `${OVH_BASE}/chat/completions`, model: OVH_MODEL },
];

const tried = [];
for (const target of targets) {
  try {
    const text = await call(target.url, target.model);
    await reply(text);
    console.log(`replied via ${target.model}`);
    process.exit(0);
  } catch (e) {
    tried.push(`${target.model}: ${e.message}`);
  }
}

try {
  await reply(`All keyless providers failed: ${tried.join(' | ')}`);
  console.error('all providers failed');
  process.exit(1);
} catch (e) {
  console.error('failed to reply at all:', e.message);
  process.exit(1);
}