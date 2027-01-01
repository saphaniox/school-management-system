import { readFile, writeFile } from 'node:fs/promises';

const apiUrl = (process.env.API_URL ?? '').replace(/\/+$/, '');
const webhook = process.env.MONITOR_WEBHOOK_URL ?? '';
const statePath = process.env.MONITOR_STATE_FILE ?? './.monitor-state.json';
if (!apiUrl) {
  console.error('Set API_URL to the deployed API origin.');
  process.exit(2);
}

let status = 'error';
let detail = 'The API readiness endpoint could not be reached.';
try {
  const response = await fetch(`${apiUrl}/api/health/ready`, { signal: AbortSignal.timeout(15_000) });
  const payload = await response.json();
  status = response.ok && payload.status === 'ok' ? 'ok' : 'error';
  detail = response.ok ? 'API and registry migrations are responding.' : `Readiness returned HTTP ${response.status}.`;
} catch (error) {
  detail = error instanceof Error ? error.message : String(error);
}

let previous;
try { previous = JSON.parse(await readFile(statePath, 'utf8')).status; } catch { previous = undefined; }
await writeFile(statePath, JSON.stringify({ status, checked_at: new Date().toISOString() }), { mode: 0o600 });
console.log(`${status.toUpperCase()} ${detail}`);
if (webhook && previous !== status) {
  const message = status === 'ok' ? `SapSMS recovered: ${apiUrl}` : `SapSMS health alert: ${apiUrl} — ${detail}`;
  const response = await fetch(webhook, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message, content: message }), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    console.error(`Alert webhook returned HTTP ${response.status}.`);
    process.exitCode = 1;
  }
}
if (status !== 'ok') process.exitCode = 1;
