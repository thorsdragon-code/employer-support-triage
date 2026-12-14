import { envelope, modes } from './schemas.js';

export function configuration(env) {
  const mode = modes.parse(env.TRIAGE_MODE || 'offline-fixture');
  if (mode === 'offline-fixture') return { mode };
  const { N8N_WEBHOOK_URL: url, WEBHOOK_SECRET: webhookKey, TOOL_SECRET: toolKey } = env;
  if (
    ![webhookKey, toolKey].every((k) => /^[a-zA-Z0-9_-]{32,128}$/.test(k || '')) ||
    webhookKey === toolKey
  )
    throw new Error('Configure two distinct local secrets of 32–128 URL-safe characters.');
  if (!/^http:\/\/(?:n8n|127\.0\.0\.1|localhost):5678\/webhook\/employer-support-triage$/.test(url))
    throw new Error('Use the documented local production webhook URL.');
  return { mode, url, webhookKey, toolKey };
}

// Only trusted server configuration sets the destination. Do not follow redirects or retry.
export async function requestProposal(config, payload, signal, send = fetch) {
  try {
    const response = await send(config.url, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { 'content-type': 'application/json', 'x-triage-key': config.webhookKey },
      body: JSON.stringify(payload),
    });
    if (!response.ok)
      return { error: [408, 504].includes(response.status) ? 'timeout' : 'provider_error' };
    if (!response.body) return { error: 'invalid_response' };
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > 16384) return { error: 'invalid_response' };
      chunks.push(chunk);
    }
    const data = envelope.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if (data.run_id !== payload.run_id) return { error: 'invalid_response' };
    if (data.error) return { error: data.error };
    return { proposal: JSON.parse(data.proposal) };
  } catch (e) {
    if (signal.aborted) return { error: 'timeout' };
    return { error: e instanceof TypeError ? 'connection_error' : 'invalid_response' };
  }
}
