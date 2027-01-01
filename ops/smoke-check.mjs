const apiUrl = (process.env.API_URL ?? '').replace(/\/+$/, '');
const clientUrl = (process.env.CLIENT_URL ?? '').replace(/\/+$/, '');

if (!apiUrl || !clientUrl) {
  console.error('Set API_URL and CLIENT_URL to the deployed HTTPS origins.');
  process.exit(2);
}

let failed = false;
async function check(label, url, validate) {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    const detail = await validate(response);
    console.log(`PASS ${label}: ${detail}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

await check('API health and database', `${apiUrl}/api/health`, async (response) => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (data.status !== 'ok') throw new Error('Health response is not ok');
  return 'HTTP 200, database check passed';
});

await check('API welcome route', `${apiUrl}/`, async (response) => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (data.status !== 'ok' || !String(data.message).includes('Saptech')) throw new Error('Unexpected welcome response');
  return 'HTTP 200, service is ready';
});

await check('Frontend document', `${clientUrl}/`, async (response) => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  if (!/<html[\s>]/i.test(html) || !/<title[\s>]/i.test(html)) throw new Error('Expected an HTML document with a page title');
  return 'HTTP 200, HTML document served';
});

await check('Protected school dashboard', `${apiUrl}/api/dashboard`, async (response) => {
  if (response.status !== 401) throw new Error(`Expected HTTP 401 without a session, got ${response.status}`);
  return 'HTTP 401 without a session';
});

if (failed) process.exitCode = 1;
