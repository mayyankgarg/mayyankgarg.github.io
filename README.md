# Markdown blog

A static blog built from Markdown and deployed to GitHub Pages. The archive uses a centered list, sepia colors, and an automatic dark theme with a manual toggle. The type pairing is Newsreader (editorial serif) and Inter (clean sans), with local fallback fonts.

## Add a post

Create `content/posts/<slug>/` with:

- `post.json` containing `title`, `date` (`YYYY-MM-DD`), and `description`.
- `simple.md` and `wordy.md`, each containing the full article in Markdown.

The supplied two drafts are in `content/posts/big-beautiful-squeeze/`. Set the date in `post.json` to the intended publication date before publishing. The build finds each post automatically, sorts the archive newest first, and fails if a version is missing.

## Build locally

Requires Node 20 or later.

```sh
npm ci
npm run build
npm run serve
```

Open `http://localhost:8000/`. The generated site is in `dist/`.

For a GitHub project site, set `BASE_PATH` to the repository name when building locally, for example `BASE_PATH=/my-repo npm run build`. The workflow derives the repository path automatically. For a custom domain, set the repository Actions variable `BASE_PATH` to `/`.

## Publish to GitHub Pages

The workflow in `.github/workflows/pages.yml` builds and deploys `dist/` when `main` changes. In the destination repository, choose **Settings → Pages → Build and deployment → Source: GitHub Actions**.

- **Replace the existing root site:** use the repository named `mayyankgarg.github.io`. Bring these source files into a branch of that existing repository, review what the old site needs to retain (especially any `CNAME` file), then merge to `main`. The workflow builds with base path `/`, so the blog will appear at `https://mayyankgarg.github.io/`.
- **Keep the existing site:** create a separate repository, such as `md-blog`, and push this source there. Enable Pages with GitHub Actions. The workflow infers `/md-blog/`, so the blog will appear at `https://mayyankgarg.github.io/md-blog/` while the root site stays as it is.

This local checkout has no Git remote yet. If using the existing root-site repository, clone it first and bring these files into a new branch; do not force-push over its history. The build output (`dist/`) does not need to be committed. The repository must be public on GitHub Free, and the workflow expects the publishing branch to be named `main`.


## PostHog experiment

The build bundles `posthog-js` and loads it on the archive and article pages. The Pages workflow reads `POSTHOG_PROJECT_TOKEN` and `POSTHOG_API_HOST` from repository secrets. `POSTHOG_API_HOST` is the public ingestion host (for example, `https://us.i.posthog.com`); keep `POSTHOG_API_TOKEN` private and do not pass it to the client-side build. Browser analytics only needs the public project token and API host. Local builds without `POSTHOG_PROJECT_TOKEN` omit PostHog initialization and default to the US API host. Localhost previews do not send events to PostHog.

To activate native A/B analysis, create an experiment in PostHog with feature flag key **`big-beautiful-squeeze-format`**, variants **`simple`** and **`wordy`**, and a 50/50 split. Set `article_engaged` as the primary metric if active reading for 30 seconds is the outcome you want. Add `article_completed` (90% scroll) as a secondary metric. Launch the experiment in PostHog after deployment and verify the two variant exposures in its Activity view. For a new post, use `<slug>-format` as the flag key with the same variant names.

Archive links go to `/blog/<slug>/`. The route waits briefly for its PostHog flag and sends the visitor to the assigned article; it falls back to a local 50/50 assignment when the flag or SDK is unavailable. The article page records `article_viewed`, `article_engaged`, and `article_completed` with `post_slug` and `variant`. Exposure is recorded on the article page only when its variant matches the flag. Direct variant links remain available. PostHog captures landing-page UTM parameters and geography; the redirect preserves query parameters.

