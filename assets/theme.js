const toggle = document.querySelector('.theme-toggle');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function currentTheme() {
  return document.documentElement.dataset.theme || (systemDark.matches ? 'dark' : 'light');
}

function updateToggle() {
  if (!toggle) return;
  const dark = currentTheme() === 'dark';
  toggle.textContent = dark ? 'Light mode' : 'Dark mode';
  toggle.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
  toggle.setAttribute('aria-pressed', String(dark));
}

// Structured logs go to PostHog Logs only via this helper (posthog.logger); console output is not captured.
// The snippet stub has no `logger` until array.js loads, so retry briefly instead of blocking anything.
function phLog(level, body, attributes, attempt = 0) {
  const ph = window.posthog;
  if (!ph) return;
  if (ph.logger && typeof ph.logger[level] === 'function') {
    try { ph.logger[level](body, attributes); } catch (error) {}
  } else if (attempt < 10) {
    setTimeout(() => phLog(level, body, attributes, attempt + 1), 500);
  }
}

if (toggle) {
  toggle.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (error) {}
    updateToggle();
    if (window.posthog) window.posthog.capture('theme_toggled', { theme: next });
    phLog('info', 'theme toggled', { theme: next });
  });
  systemDark.addEventListener('change', updateToggle);
  updateToggle();
}

const articleEl = document.querySelector('article[data-post-slug]');
if (articleEl && window.posthog) {
  window.posthog.capture('article_variant_viewed', {
    post_slug: articleEl.dataset.postSlug,
    variant: articleEl.dataset.variant,
  });
  phLog('info', 'article page rendered', {
    post_slug: articleEl.dataset.postSlug,
    variant: articleEl.dataset.variant,
  });
}

document.addEventListener('click', (event) => {
  if (!window.posthog || !(event.target instanceof Element)) return;
  const link = event.target.closest('a[href]');
  if (!link) return;
  if (link.dataset.postSlug && !articleEl) {
    window.posthog.capture('archive_post_clicked', { post_slug: link.dataset.postSlug });
    return;
  }
  if (articleEl && link.closest('.prose') && link.hostname && link.hostname !== location.hostname) {
    window.posthog.capture('outbound_link_clicked', {
      post_slug: articleEl.dataset.postSlug,
      variant: articleEl.dataset.variant,
      link_url: link.href,
    });
  }
});
