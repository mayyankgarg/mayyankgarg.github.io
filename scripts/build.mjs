import { readFile, readdir, mkdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { build as bundle } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
const source = path.join(root, 'content', 'posts');
try { process.loadEnvFile(path.join(root, '.env')); } catch {}
const repo = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';
const inferredBase = repo && !repo.endsWith('.github.io') ? `/${repo}/` : '/';
const rawBase = process.env.BASE_PATH || inferredBase;
const base = `/${rawBase.split('/').filter(Boolean).join('/')}${rawBase === '/' ? '' : '/'}`;
const url = (part = '') => base + part.replace(/^\/+/, '');
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const output = async (name, html) => {
  const target = path.join(out, name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html);
};
const dateParts = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) throw new Error(`Invalid date: ${value}`);
  const [year, month, day] = value.split('-').map(Number);
  return { year, month, day };
};
const displayDate = value => {
  const { month, day } = dateParts(value);
  return `${day} ${new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, month - 1, 1)))}`;
};
const analyticsTag = (page, slug = '', variant = '') => `<script defer src="${url('assets/posthog.js')}" data-posthog-page="${page}" data-post-slug="${slug}" data-variant="${variant}"></script>`;
const chrome = (title, body, description = '', analytics = { page: 'archive' }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f4ecd8">
  <meta name="description" content="${escapeHtml(description)}">
  <title>${escapeHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${url('assets/style.css')}">
  <script>try{const t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch{}</script>
  <script src="${url('assets/theme.js')}" defer></script>
  ${analyticsTag(analytics.page, analytics.slug, analytics.variant)}
</head>
<body>
  <header class="site-header"><a class="site-name" href="${url()}">alpha &amp; weights</a><button class="theme-toggle" type="button" aria-label="Toggle dark mode">Dark mode</button></header>
  ${body}
  <footer class="site-footer"><span>Written with Agents · Published by Harness</span><span>© 2026 Mayyank Garg</span></footer>
</body>
</html>`;

const entries = await readdir(source, { withFileTypes: true });
const posts = [];
for (const entry of entries) {
  if (!entry.isDirectory()) continue;
  const slug = entry.name;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid post slug: ${slug}`);
  const dir = path.join(source, slug);
  const meta = JSON.parse(await readFile(path.join(dir, 'post.json'), 'utf8'));
  if (!meta.title || !meta.date || !meta.description) throw new Error(`Missing metadata in ${slug}`);
  dateParts(meta.date);
  const variants = {};
  for (const variant of ['simple', 'wordy']) {
    const markdown = await readFile(path.join(dir, `${variant}.md`), 'utf8');
    if (!markdown.trim()) throw new Error(`Empty ${variant}.md in ${slug}`);
    variants[variant] = markdown;
  }
  posts.push({ slug, ...meta, variants });
}
posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

const byYear = new Map();
for (const post of posts) {
  const year = dateParts(post.date).year;
  if (!byYear.has(year)) byYear.set(year, []);
  byYear.get(year).push(post);
}
const archive = [...byYear].map(([year, group]) => `
  <section class="archive-year" aria-labelledby="year-${year}">
    <h2 id="year-${year}">${year}</h2>
    <ul class="archive-list">${group.map(post => `
      <li><a href="${url(`blog/${post.slug}/`)}" data-post-slug="${post.slug}"><span class="archive-title">${escapeHtml(post.title)}</span><time datetime="${post.date}">${displayDate(post.date)}</time></a></li>`).join('')}
    </ul>
  </section>`).join('');
await output('index.html', chrome('alpha & weights', `<main class="archive-shell"><h1 class="sr-only">Articles</h1>${archive || '<p>No posts yet.</p>'}</main>`, 'Essays and notes.'));

for (const post of posts) {
  const canonical = url(`blog/${post.slug}/`);
  const route = `blog/${post.slug}/`;
  const redirect = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(post.title)}</title><meta name="robots" content="noindex"><script>
(function(){
  var key = 'blog-variant:${post.slug}';
  window.__blogGo = function(variant) {
    if (window.__blogRedirected || (variant !== 'simple' && variant !== 'wordy')) return;
    window.__blogRedirected = true;
    clearTimeout(window.__blogFallbackTimer);
    try { localStorage.setItem(key, variant); } catch (error) {}
    location.replace(${JSON.stringify(canonical)} + variant + '/' + location.search + location.hash);
  };
  window.__blogFallback = function() {
    if (window.__blogRedirected) return;
    var stored;
    try { stored = localStorage.getItem(key); } catch (error) {}
    if (stored !== 'simple' && stored !== 'wordy') {
      var random = new Uint32Array(1);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(random);
      else random[0] = Math.floor(Math.random() * 4294967296);
      stored = random[0] % 2 === 0 ? 'simple' : 'wordy';
    }
    window.__blogGo(stored);
  };
  window.__blogFallbackTimer = setTimeout(window.__blogFallback, 3500);
})();
</script>${analyticsTag('route', post.slug)}<noscript><meta http-equiv="refresh" content="0;url=${url(`${route}simple/`)}"></noscript></head><body><p>Opening article… <a href="${url(`${route}simple/`)}">Read the article</a>.</p></body></html>`;
  await output(`${route}index.html`, redirect);
  for (const variant of ['simple', 'wordy']) {
    const markdown = post.variants[variant].split('\n').filter(line => line.trim() !== `# ${post.title}`).join('\n');
    const article = marked.parse(markdown, { gfm: true });
    const body = `<main class="article-shell"><a class="back-link" href="${url()}">← All posts</a><article data-post-slug="${post.slug}" data-variant="${variant}"><header class="article-header"><p class="article-date"><time datetime="${post.date}">${new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${post.date}T00:00:00Z`))}</time></p><h1>${escapeHtml(post.title)}</h1></header><div class="prose">${article}</div></article></main>`;
    await output(`${route}${variant}/index.html`, chrome(`${post.title} · alpha & weights`, body, post.description, { page: 'article', slug: post.slug, variant }));
  }
}
await mkdir(path.join(out, 'assets'), { recursive: true });
for (const asset of ['style.css', 'theme.js']) await copyFile(path.join(root, 'assets', asset), path.join(out, 'assets', asset));
const posthogConfig = JSON.parse(await readFile(path.join(root, 'posthog.config.json'), 'utf8'));
posthogConfig.projectToken = process.env.POSTHOG_PROJECT_TOKEN || posthogConfig.projectToken;
posthogConfig.apiHost = process.env.POSTHOG_HOST || posthogConfig.apiHost;
if (!/^phc_[A-Za-z0-9]+$/.test(posthogConfig.projectToken) || !/^https:\/\/[A-Za-z0-9.-]+$/.test(posthogConfig.apiHost)) throw new Error('Invalid PostHog configuration');
await bundle({
  entryPoints: [path.join(root, 'scripts', 'posthog-client.js')],
  outfile: path.join(out, 'assets', 'posthog.js'),
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  define: { BLOG_POSTHOG_TOKEN: JSON.stringify(posthogConfig.projectToken), BLOG_POSTHOG_HOST: JSON.stringify(posthogConfig.apiHost) },
});
await writeFile(path.join(out, '.nojekyll'), '');
console.log(`Built ${posts.length} post(s) at ${base}`);
