# Project enquiry

At the end of each home page a visitor describes a project in a short form (project, budget, deadline, and a proposed time when no booking link is configured) and the page opens a prepared email in their mail client. There is no server side: the form never posts, and a plain email link, a Malt link and any booking link stay available for visitors without JavaScript. A booking link to a 20-minute call replaces the time proposal when the server has `CALENDLY_URL`.

## Sub-features

- `brief-form` shows the form with JavaScript on, shows either the booking link or the time field, and hides it without JavaScript while the email link stays.
- `brief-validation` refuses an empty project and a time in the past.
- `brief-mailto` builds the email draft from the typed values in the page's language and sends no typed value to any server.

## How to get to it (user POV)

- Choose `Contact` in the navigation or `Discuss my project` in the hero. Both lead to `#contact`.
- Fill `Your project` (`Votre projet`), optionally `Budget`, `Deadline` (`Échéance`) and `Suggest a 20-minute call` (`Proposer un créneau de 20 min`), then choose `Prepare email ↗` (`Préparer mon e-mail ↗`).

## Driving it with verify.mjs

Run `$V drive enquiry`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.
- `$V launch` leaves `CALENDLY_URL` empty, so a local or image instance shows the time field. `prod` may show the booking link instead. The checks accept either and say which they saw.

## Gotchas

- The driver catches the `mailto:` navigation through the DevTools protocol. It proves the draft, not that a mail client opens or that an email is sent.
- The booking mode is configured by the server. `$V launch` does not drive it. The Rust test `booking_uses_only_configured_calendly_links` covers a valid, an invalid and an empty `CALENDLY_URL`, and `build-and-deploy/ci-checks` runs it.
- A valid `CALENDLY_URL` starts with `https://calendly.com/` and holds only letters, digits, `-` and `_` in each path segment. Anything else is dropped.
- The minimum of the time field is the local time at load and at focus. `brief-validation` relies on a past date being refused.
- Submitting fires the PostHog event `email_prepared` with no value. [Analytics](./analytics.md) checks the event and that no typed text is posted.
