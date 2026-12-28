# Build and deploy

A change reaches visitors in three steps. The CI commands pass on the pull request. A push to `main` runs them again, then builds the Docker image, pushes it and restarts the deployment. Production then serves the release that is on `main`. Antoine and his agents are the users of this feature.

## Sub-features

- `ci-checks` runs the five commands that gate a pull request. Local only.
- `image-serves` proves that the Docker image serves the pages, a detail page and the `static/` scripts and styles of this checkout. Image only.
- `image-runs-hardened` proves that the container runs as the non-root `app` user (uid 10001) and that its `HEALTHCHECK` reports healthy. Image only.
- `deploy-pipeline` proves that the newest `rust.yml` run on `main` is for `origin/main` and that all seven jobs succeeded. Prod only.
- `live-release` proves that production serves the CSS, JavaScript and social image files and the `LAST_MODIFIED` date of `origin/main`. Prod only.

## How to get to it (user POV)

- Open a pull request. GitHub runs the `build`, `fmt`, `clippy`, `test` and `browser` jobs of `.github/workflows/rust.yml`.
- Merge to `main`. The same workflow runs the five jobs again, then `deploy` once all five pass, then `rollout`.
- Open `https://antoinelaborderie.com` after the rollout.

## Driving it with verify.mjs

Run `$V drive build-and-deploy`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- For `ci-checks`, a `local` instance is recorded. The commands run in the checkout and do not use the instance.
- For `image-serves` and `image-runs-hardened`, `$V launch --target image` built the image and `$V doctor` reports `healthy`.
- For the two `prod` checks, `gh` is logged in with read access to the repository and `git fetch origin main` works.

## Gotchas

- `deploy-pipeline` fails while a run on `main` is queued or in progress, and for a few minutes after a merge. Wait for the run to end, then drive again. Do not count the earlier run.
- `rollout` restarts the deployment and returns before the new pod serves. `live-release` is the check that sees the new release.
- `live-release` compares files that a release may leave unchanged. After a change that touches only templates or Rust code, drive the changed feature with `--target prod` to see it live.
- The binary listens on `LISTEN_ADDR` (default `0.0.0.0:3000`, which the Docker image keeps). `launch --target local` sets it to a free port on `127.0.0.1`. `CALENDLY_URL` and `POSTHOG_KEY` are the other settings: the driver leaves the first empty and sets the second to a placeholder.
- The Kubernetes manifest, the ingress and the TLS certificate live in another repository. This map sees them only through what production answers.
- `npm test` compiles a debug build on a cold run. [tests/README.md](../../../../tests/README.md) says how to install its browser.
- The driver never pushes an image, restarts a deployment or reruns a workflow. A red pipeline is reported, not repaired.
