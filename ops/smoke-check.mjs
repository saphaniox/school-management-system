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

await check('API readiness and registry migrations', `${apiUrl}/api/health/ready`, async (response) => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (data.status !== 'ok') throw new Error('Health response is not ok');
  return 'HTTP 200, registry and migration checks passed';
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

async function signIn(prefix) {
  const schoolCode = process.env[`${prefix}_SCHOOL_CODE`];
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!schoolCode || !email || !password) return null;
  const response = await fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: clientUrl },
    body: JSON.stringify({ school_code: schoolCode, email, password }), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${prefix} login failed with HTTP ${response.status}`);
  const context = await response.json();
  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  if (!context?.profile?.school_id || !cookie) throw new Error(`${prefix} login did not return a school session.`);
  return { cookie, schoolId: context.profile.school_id, role: context.profile.role };
}

async function authenticatedRequest(session, path, init = {}) {
  return fetch(`${apiUrl}/api${path}`, {
    ...init,
    headers: { Origin: clientUrl, Cookie: session.cookie, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
}

const ownerConfigured = process.env.E2E_OWNER_SCHOOL_CODE && process.env.E2E_OWNER_EMAIL && process.env.E2E_OWNER_PASSWORD;
if (!ownerConfigured) {
  console.log('SKIP Authenticated workflows: configure E2E_OWNER_SCHOOL_CODE, E2E_OWNER_EMAIL, and E2E_OWNER_PASSWORD for a dedicated test school.');
} else {
  let owner;
  await check('School owner sign-in', apiUrl, async () => {
    owner = await signIn('E2E_OWNER');
    if (!owner || !['school_owner', 'school_admin'].includes(owner.role)) throw new Error('Use a school owner or admin test account.');
    return `authenticated to the configured test school as ${owner.role}`;
  });
  if (owner) {
    for (const [label, path] of [
      ['School dashboard', '/dashboard'], ['Student register', '/students?limit=10'],
      ['Library catalog and loans', '/library/books'], ['Library circulation', '/library/loans'],
      ['Admissions workflow', '/admissions/applications'], ['Family message access', '/messages/students'],
    ]) {
      await check(label, apiUrl, async () => {
        const response = await authenticatedRequest(owner, path);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return 'authenticated request succeeded';
      });
    }
    await check('Private upload and delete', apiUrl, async () => {
      const bytes = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64'));
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: 'image/png' }), 'smoke-check.png');
      const uploaded = await authenticatedRequest(owner, '/files', { method: 'POST', body: form });
      if (!uploaded.ok) throw new Error(`Upload returned HTTP ${uploaded.status}`);
      const file = await uploaded.json();
      const removed = await authenticatedRequest(owner, `/files/${file.id}`, { method: 'DELETE' });
      if (!removed.ok) throw new Error(`Temporary upload could not be removed (HTTP ${removed.status})`);
      return 'private upload served and test file removed';
    });
    const studentId = process.env.E2E_STUDENT_ID;
    if (studentId) await check('Student lifecycle history', apiUrl, async () => {
      const response = await authenticatedRequest(owner, `/students/${studentId}/lifecycle`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const history = await response.json();
      if (!history.student || !Array.isArray(history.events)) throw new Error('Lifecycle response is missing the student or timeline.');
      return `${history.events.length} lifecycle and school-record events loaded`;
    });
  }
}

const secondSchoolConfigured = process.env.E2E_SECOND_SCHOOL_CODE && process.env.E2E_SECOND_EMAIL && process.env.E2E_SECOND_PASSWORD;
if (owner && secondSchoolConfigured) {
  await check('School data isolation', apiUrl, async () => {
    const second = await signIn('E2E_SECOND');
    if (!second || second.schoolId === owner.schoolId) throw new Error('The second account must belong to a different test school.');
    const [firstResponse, secondResponse] = await Promise.all([
      authenticatedRequest(owner, '/library/books'), authenticatedRequest(second, '/library/books'),
    ]);
    if (!firstResponse.ok || !secondResponse.ok) throw new Error('Could not read both isolated school catalogs.');
    const [firstBooks, secondBooks] = await Promise.all([firstResponse.json(), secondResponse.json()]);
    if (firstBooks.some((book) => book.school_id !== owner.schoolId) || secondBooks.some((book) => book.school_id !== second.schoolId)) {
      throw new Error('A catalog response contained a record from another school.');
    }
    const firstIds = new Set(firstBooks.map((book) => book.id));
    if (secondBooks.some((book) => firstIds.has(book.id))) throw new Error('School catalogs overlap.');
    return 'two distinct school accounts returned separate catalog records';
  });
} else if (owner) {
  console.log('SKIP Cross-school isolation: configure E2E_SECOND_SCHOOL_CODE, E2E_SECOND_EMAIL, and E2E_SECOND_PASSWORD for a second test school.');
}

const readonlyConfigured = process.env.E2E_READONLY_SCHOOL_CODE && process.env.E2E_READONLY_EMAIL && process.env.E2E_READONLY_PASSWORD;
if (readonlyConfigured) {
  await check('Read-only role cannot create library books', apiUrl, async () => {
    const readOnly = await signIn('E2E_READONLY');
    if (!readOnly || !['teacher', 'bursar'].includes(readOnly.role)) throw new Error('Use a teacher or bursar test account.');
    const response = await authenticatedRequest(readOnly, '/library/books', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Permission check', author: 'Smoke test', total_copies: 1 }) });
    if (response.status !== 403) throw new Error(`Expected HTTP 403, got HTTP ${response.status}`);
    return 'write request rejected with HTTP 403';
  });
} else {
  console.log('SKIP Role enforcement: configure E2E_READONLY_* credentials for a teacher or bursar test account.');
}

const familyConfigured = process.env.E2E_FAMILY_SCHOOL_CODE && process.env.E2E_FAMILY_EMAIL && process.env.E2E_FAMILY_PASSWORD;
if (familyConfigured) {
  await check('Family portal and linked-student boundaries', apiUrl, async () => {
    const family = await signIn('E2E_FAMILY');
    if (!family || !['parent', 'student'].includes(family.role)) throw new Error('Use a parent or student test account.');
    const [portalResponse, messageStudentsResponse, reservationResponse] = await Promise.all([
      authenticatedRequest(family, '/portal/me'), authenticatedRequest(family, '/messages/students'), authenticatedRequest(family, '/library/reservations'),
    ]);
    if (!portalResponse.ok || !messageStudentsResponse.ok || !reservationResponse.ok) throw new Error('A family portal, message, or reservation request failed.');
    const [portal, messageStudents, reservations] = await Promise.all([portalResponse.json(), messageStudentsResponse.json(), reservationResponse.json()]);
    const linked = new Set(portal.students.map((student) => student.id));
    if (messageStudents.some((student) => !linked.has(student.id)) || reservations.some((reservation) => !linked.has(reservation.student_id))) throw new Error('A family endpoint returned an unlinked student.');
    return `${linked.size} linked student record(s) stayed within account scope`;
  });
} else {
  console.log('SKIP Family access checks: configure E2E_FAMILY_SCHOOL_CODE, E2E_FAMILY_EMAIL, and E2E_FAMILY_PASSWORD for a parent or student test account.');
}

const platformConfigured = process.env.E2E_PLATFORM_EMAIL && process.env.E2E_PLATFORM_PASSWORD;
if (platformConfigured) {
  await check('Platform configuration and dependency health', apiUrl, async () => {
    const response = await fetch(`${apiUrl}/api/platform-auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: clientUrl },
      body: JSON.stringify({ email: process.env.E2E_PLATFORM_EMAIL, password: process.env.E2E_PLATFORM_PASSWORD }), signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Platform admin login returned HTTP ${response.status}`);
    const admin = await response.json();
    if (admin.role !== 'super_admin') throw new Error('Platform health checks require a super-admin account.');
    const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
    const health = await fetch(`${apiUrl}/api/platform/system-health`, { headers: { Cookie: cookie ?? '' }, signal: AbortSignal.timeout(30_000) });
    if (!health.ok) throw new Error(`System health returned HTTP ${health.status}`);
    const payload = await health.json();
    const failures = payload.checks?.filter((item) => item.status === 'error') ?? [];
    if (failures.length) throw new Error(failures.map((item) => `${item.label}: ${item.detail}`).join('; '));
    return `${payload.status} (${payload.checks?.length ?? 0} configuration checks; provider connectivity checked)`;
  });
} else {
  console.log('SKIP Platform configuration and email-provider checks: configure E2E_PLATFORM_EMAIL and E2E_PLATFORM_PASSWORD with a dedicated super-admin account.');
}

if (failed) process.exitCode = 1;
