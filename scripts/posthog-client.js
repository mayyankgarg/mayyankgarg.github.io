import posthog from 'posthog-js';

const script = document.querySelector('script[data-posthog-page]');
const page = script?.dataset.posthogPage;
const slug = script?.dataset.postSlug;
const variant = script?.dataset.variant;
const localPreview = ['localhost', '127.0.0.1'].includes(location.hostname);
const flag = slug ? `${slug}-format` : null;
const article = slug && variant ? { post_slug: slug, variant } : null;

if (page === 'route' && localPreview) {
  window.__blogFallback();
} else if (!localPreview && page && BLOG_POSTHOG_TOKEN) {
  try {
    posthog.init(BLOG_POSTHOG_TOKEN, {
      api_host: BLOG_POSTHOG_HOST,
      defaults: '2026-08-30',
      autocapture: false,
      capture_pageview: page !== 'route',
    });

    if (page === 'route') {
      posthog.onFeatureFlags((flags, variants, context = {}) => {
        const assigned = posthog.getFeatureFlag(flag, { send_event: false });
        if (assigned === 'simple' || assigned === 'wordy') window.__blogGo(assigned);
        else if (context.errorsLoading) window.__blogFallback();
      });
    }

    if (page === 'article') {
      posthog.capture('article_viewed', article);
      posthog.onFeatureFlags(() => {
        if (posthog.getFeatureFlag(flag, { send_event: false }) === variant) {
          // Record exposure only after the assigned article has loaded.
          posthog.getFeatureFlag(flag);
        }
      });

      let activeSeconds = 0;
      const timer = setInterval(() => {
        if (!document.hidden && document.hasFocus()) activeSeconds += 1;
        if (activeSeconds >= 30) {
          clearInterval(timer);
          posthog.capture('article_engaged', { ...article, active_seconds: 30 });
        }
      }, 1000);

      let completed = false;
      const checkCompletion = () => {
        if (completed || document.documentElement.scrollHeight <= innerHeight) return;
        const progress = (scrollY + innerHeight) / document.documentElement.scrollHeight;
        if (progress >= 0.9) {
          completed = true;
          posthog.capture('article_completed', { ...article, scroll_percent: 90 });
          removeEventListener('scroll', checkCompletion);
        }
      };
      addEventListener('scroll', checkCompletion, { passive: true });
    }
  } catch (error) {
    if (page === 'route') window.__blogFallback();
  }
}
