Run the browser regression suite from the repository root.

```sh
npm ci
npx playwright-core install --with-deps chromium-headless-shell
npm test
```

Set `CHROME=/path/to/chrome-headless-shell` to use an existing browser. Node 22 or later is required. CI runs `npm test` on pull requests and main, before deployment.

The mission tests load the English and French content templates, the stylesheet and `static/main.js` in Chromium, with every network request blocked. They check that each scene plays once it is on screen, that reduced motion shows its final state, that the portal graph opens each element without overlapping labels, that the bag follows the chosen step and region, and that all the text is readable without JavaScript.

The video test blocks YouTube. It checks that no request reaches YouTube before the visitor asks for the video, and that Escape closes it.

The mobile enquiry test uses Cargo to run the rendered site on an ephemeral loopback port. It blocks external requests, goes from the home page to the contact form in both languages and checks the requested mailto URL and the analytics event arguments. It does not send an email.

The static security checks guard the container's base tags, non-root user and healthcheck, and environment-based SSH password handoff in the deployment workflow.

The phone navigation test taps each section link at 320, 390 and 768 px on the home, offer, legal and 404 pages. It checks 44 px targets and that the section heading lands below the fixed header.
