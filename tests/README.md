Run the browser regression suite from the repository root.

```sh
npm ci
npx playwright-core install --with-deps chromium-headless-shell
npm test
```

Set `CHROME=/path/to/chrome-headless-shell` to use an existing browser. Node 22 or later is required. CI runs `npm test` on pull requests and main, before deployment.

The scroll tests load the actual English and French content templates, stylesheet and `static/main.js` in Chromium. All network requests are blocked. They replay C1, C2 and C3, then scroll the whole page down and up in 60 px steps.

At every step the highlighted section must be in the reading band, and the highlight must never move against the scroll. When the band is empty, the previous highlight stays until a section enters.

The mobile enquiry test uses Cargo to run the rendered site on an ephemeral loopback port. It blocks external requests, follows the featured case study to the contact form in both languages and checks the requested mailto URL and the analytics event arguments. It does not send an email.

The static security checks guard the container's base tags, non-root user and healthcheck, and environment-based SSH password handoff in the deployment workflow.

The phone navigation test taps each section link at 320, 390 and 768 px on the home, offer, legal and 404 pages. It checks 44 px targets and that the section heading lands below the fixed header.
