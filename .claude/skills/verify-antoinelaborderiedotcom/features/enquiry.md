# Project enquiry

At the end of each home page a visitor describes a project in a short form (project, budget, deadline, and a proposed time when no booking link is configured) and the page opens a prepared email in their mail client. There is no server side: the form never posts, and a plain email link, a Malt link and any booking link stay available for visitors without JavaScript. A booking link to a 20-minute call replaces the time proposal when the server has `CALENDLY_URL`.

## Sub-features

- `brief-form` shows the form with JavaScript on, shows either the booking link or the time field, and hides it without JavaScript while the email link stays.
- `brief-validation` refuses an empty project and a time in the past.
- `brief-mailto` builds the email draft from the typed values in the page's language and sends no typed value to any server.

## How to get to it (user POV)

- Choose `Contact ↗` in the navigation or `Discuss my project` in the hero, or leave the demo with `Discuss my project ↗`. All lead to `#contact` and the last one focuses the project field.
- Fill `Project`, optionally the budget, the deadline and a time, then choose `Prepare email ↗` (`Préparer mon e-mail ↗`).

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.
- `$V launch` leaves `CALENDLY_URL` empty, so a local or image instance shows the time field. `prod` may show the booking link instead. The checks accept either and say which they saw.

- **Look at the form.** Run `$V drive enquiry`, check `brief-form`. In both locales `form#brief` is visible with `textarea[name=project]` (required), `budget` and `deadline`. Either `a.booking` holds an `https://calendly.com/...` link and there is no `slot` field, or there is one `input[type=datetime-local][name=slot]`. The plain `mailto:` link `a.final-primary` is there. With JavaScript off the form is hidden and the email link is visible.
- **Submit nothing.** Check `brief-validation`. Press `Prepare email` with an empty project: the field is invalid, no submit event fires and the address stays `/`. With a time in 2000 the field is invalid too.
- **Prepare the email.** Check `brief-mailto`, in both locales with the time zone `Europe/Paris`. Type `React & IA ? #1`, `2 500 €`, `Juin` and `2099-04-04T15:00`, then submit. The browser navigates to a `mailto:` URL for the address of the page's email link, with the subject `Freelance project` (`Projet freelance`), and a body that holds every typed value, `Deadline · Juin` (`Échéance · Juin`) and `Proposed time · 2099-04-04 15:00 (Europe/Paris)` (`Créneau proposé · ...`). The page stays where it is, no request goes to the site or any host other than PostHog, and no typed value reaches it.
- **Proof.** `enquiry.brief-form.en.png` and `enquiry.brief-form.fr.png`, with the `enquiry/` blocks of `run.log`.

## Gotchas

- The driver catches the `mailto:` navigation through the DevTools protocol. It proves the draft, not that a mail client opens or that an email is sent.
- The booking mode is configured by the server. `$V launch` does not drive it. The Rust test `booking_uses_only_configured_calendly_links` covers a valid, an invalid and an empty `CALENDLY_URL`, and `build-and-deploy/ci-checks` runs it.
- A valid `CALENDLY_URL` starts with `https://calendly.com/` and holds only letters, digits, `-` and `_` in each path segment. Anything else is dropped.
- The minimum of the time field is the local time at load and at focus. `brief-validation` relies on a past date being refused.
- Submitting fires the PostHog event `email_prepared` with no value. [Analytics](./analytics.md) checks the event and that no typed text is posted.
