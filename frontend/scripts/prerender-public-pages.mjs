import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const frontendDirectory = path.resolve(scriptDirectory, '..');
const outputDirectory = path.join(frontendDirectory, 'dist');
const pages = JSON.parse(
  await readFile(path.join(frontendDirectory, 'src', 'lib', 'public-seo-pages.json'), 'utf8')
);

if (!pages['/'] || Object.keys(pages).length < 1) {
  throw new Error('Public SEO page configuration must include the homepage.');
}

for (const [route, page] of Object.entries(pages)) {
  if (!route.startsWith('/') || route.includes('..') || !page.title || !page.description || !page.heading) {
    throw new Error(`Invalid public SEO page configuration for "${route}".`);
  }
  if (!Array.isArray(page.sections) || !Array.isArray(page.links)) {
    throw new Error(`Public SEO page "${route}" must define sections and links.`);
  }
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replaceExactlyOnce(html, pattern, replacement, description) {
  const matches = html.match(pattern);
  if (!matches || matches.length !== 1) {
    throw new Error(`Expected exactly one ${description} in the built HTML.`);
  }
  return html.replace(pattern, replacement);
}

function renderPageContent(page, route) {
  const sections = page.sections.map((section) => `
    <section>
      <h2 style="margin:2rem 0 0.5rem;font-size:1.25rem">${escapeHtml(section.heading)}</h2>
      ${section.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}
    </section>`).join('');
  const links = page.links.map((link) =>
    `<a href="${escapeHtml(link.href)}" style="color:#1d4ed8">${escapeHtml(link.label)}</a>`
  ).join(' · ');
  const homeLink = route === '/' ? '' : '<p><a href="/">Saptech School Management System home</a></p>';

  return `<main style="box-sizing:border-box;max-width:760px;margin:40px auto;padding:0 20px;font-family:Arial,Helvetica,sans-serif;line-height:1.65;color:#17202a">
    ${homeLink}
    <h1 style="margin:1.5rem 0 0.75rem;font-size:2rem;line-height:1.2">${escapeHtml(page.heading)}</h1>
    <p>${escapeHtml(page.intro)}</p>
    ${sections}
    <p>${links}</p>
  </main>`;
}

function renderDocument(template, route, page) {
  const canonical = `https://sapsms.com${route === '/' ? '/' : route}`;
  let html = template;
  html = replaceExactlyOnce(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`, 'title');
  html = replaceExactlyOnce(
    html,
    /<meta name="description" content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    'description'
  );
  html = replaceExactlyOnce(
    html,
    /<link rel="canonical" href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${canonical}" />`,
    'canonical link'
  );
  html = replaceExactlyOnce(
    html,
    /<meta property="og:url" content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${canonical}" />`,
    'Open Graph URL'
  );

  html = replaceExactlyOnce(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
    'Open Graph title'
  );
  html = replaceExactlyOnce(
    html,
    /<meta name="twitter:title" content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`,
    'Twitter title'
  );
  html = replaceExactlyOnce(
    html,
    /<meta property="og:description" content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
    'Open Graph description'
  );
  html = replaceExactlyOnce(
    html,
    /<meta name="twitter:description" content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`,
    'Twitter description'
  );
  html = replaceExactlyOnce(
    html,
    /<div id="root"><\/div>/,
    `<div id="root">${renderPageContent(page, route)}</div>`,
    'React root'
  );

  return html;
}

const template = await readFile(path.join(outputDirectory, 'index.html'), 'utf8');
const sitemapUrls = [];
const vercelConfig = JSON.parse(await readFile(path.join(frontendDirectory, 'vercel.json'), 'utf8'));
const vercelDestinations = new Set(
  vercelConfig.routes
    .map((route) => route.dest)
    .filter((destination) => typeof destination === 'string')
);

for (const [route, page] of Object.entries(pages)) {
  const html = renderDocument(template, route, page);
  if (route === '/') {
    await writeFile(path.join(outputDirectory, 'index.html'), html);
  } else {
    const destination = `${route}/index.html`;
    if (!vercelDestinations.has(destination)) {
      throw new Error(`Vercel must map the public route "${route}" to "${destination}".`);
    }
    const pageDirectory = path.join(outputDirectory, route.slice(1));
    await mkdir(pageDirectory, { recursive: true });
    await writeFile(path.join(pageDirectory, 'index.html'), html);
  }
  if (!html.includes(`<h1 style="margin:1.5rem 0 0.75rem;font-size:2rem;line-height:1.2">${escapeHtml(page.heading)}</h1>`)) {
    throw new Error(`Prerendered page "${route}" is missing its configured heading.`);
  }
  sitemapUrls.push(`  <url><loc>https://sapsms.com${route === '/' ? '/' : route}</loc></url>`);
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapUrls,
  '</urlset>',
  '',
].join('\n');
await writeFile(path.join(outputDirectory, 'sitemap.xml'), sitemap);
