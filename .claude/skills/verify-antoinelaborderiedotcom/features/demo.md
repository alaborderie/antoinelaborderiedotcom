# Push to prod demo

A visitor presses `Push to prod` under the hero and watches a 40-second simulation in a full-screen dialog: a project is created in Backstage, its files and pipeline are generated, it reaches production, and two simulated Jira tickets are released by cloud agents into a small shipment tracker. The visitor can choose the resources first, step through the nine chapters, use the tracker, replay, or leave at any time. The simulation needs no network: its only requests are the [analytics](./analytics.md) events, when the server has a PostHog key. Only the home pages have it, and only with JavaScript.

## Sub-features

- `demo-launch-and-exit` opens the demo from the home page and closes it with Escape, the exit button and the return button, each time giving focus back to the launch button.
- `demo-chapters` steps through the nine chapters with their clock and the three releases of the app.
- `demo-configuration` makes the generated files and the pipeline follow the namespace, database and Kafka choices.
- `demo-tracker` filters and selects shipments in the final app and replays the demo.
- `demo-mobile-exit` keeps the exit and return controls on screen as 44px touch targets at 320 and 390 px wide, and lands on the enquiry field after `Discuss my project`.
- `demo-offline` runs the whole demo with the network off and no request.
- `demo-playback` plays on its own, pauses and resumes, with motion allowed.

## How to get to it (user POV)

- On `/` or `/fr`, press `Demo: Push to prod · 40 s` (`Démo : Push to prod · 40 s`) in the hero.
- Inside the demo, choose `Create application →` (`Créer l’application →`, the build button of the first chapter), the arrows, a chapter in the track, `Pause` or `Play`, `Try app →` (`Voir l’app →`), the shipment filters and parcels, the round `↻` button (labelled `Replay`) and `Discuss my project`.
- Leave with `Exit demo` (`Quitter la démo`), Escape, or `Back to site` (`Retour au site`) on the last chapter.

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.
- The browser is full Chromium. Every check but `demo-playback` asks for reduced motion, so the demo starts paused and each chapter shows its finished state. The checks step through it with the arrows instead of waiting 40 seconds.

- **Open and leave.** Run `$V drive demo`, check `demo-launch-and-exit`, in both locales. Press `.launch`. `#production-demo` opens modal at `data-step` 0 with the `Simulation` label. Escape, then the exit button in `.show-bar`, each close it, focus returns to `.launch` every time, and the address never changes. `Try app` does not close it: it jumps to the last chapter, where `Back to site` closes it.
- **Step through.** Check `demo-chapters`. Build, then press next to the end. The kicker reads `02 / 09` to `09 / 09`, the clock only moves forward (`+00:12` to `+06:21`), chapter `05 / 09` shows release 1.0 without a route map, `07 / 09` adds the route map, `08 / 09` adds the filters, the last chapter shows release 1.2, every job is done, `next` is disabled and the dialog does not overflow sideways.
- **Choose resources.** Check `demo-configuration`. By default the namespace is new and PostgreSQL and Kafka are on, and the files hold `ParcelDb`, `ParcelConsumer` and `relay-prod`, with the pipeline creating `relay-prod`, PostgreSQL and Kafka. With the existing namespace and both off, the files lose them and the pipeline says `use logistics`.
- **Use the tracker.** Check `demo-tracker`. On the last chapter there are three shipments and the route reads Bordeaux to Paris. `delivered` leaves one (Lyon) and is pressed, `moving` leaves two, a parcel changes the route to Nantes. `Replay` returns to chapter 1 and `Try app` returns to three shipments.
- **Leave on a phone.** Check `demo-mobile-exit`. At 320x640 in French and 390x640 in English with touch, the exit button on the first chapter and `Back to site` on the last are visible, at least 44 px tall and inside the screen, next to the `Simulation` label. After `Discuss my project` the dialog closes and `#brief textarea` is focused and fully in view.
- **Cut the network.** Check `demo-offline`. After load, switch the browser offline and run the whole demo. No request leaves the page except the PostHog calls the driver answers itself, and no script error is reported.
- **Let it play.** Check `demo-playback` with motion allowed. The toggle reads `Pause`, the demo reaches chapter 2 by itself, `Pause` holds the chapter for 2.5 seconds, `Play` resumes it and Escape closes.
- **Proof.** `demo.demo-launch-and-exit.en-open.png`, `demo.demo-chapters.en-result.png`, `demo.demo-tracker.en-tracker.png`, `demo.demo-mobile-exit.en-contact.png` and `demo.demo-playback.paused.png`, with the `demo/` blocks of `run.log`.

## Gotchas

- The demo is compiled into the binary and inlined in the home pages. A stale instance serves a stale demo: after an edit to `static/demo.js` or `static/demo.css`, `doctor` reports it and the fix is `cleanup`, then `launch`.
- While the dialog is open the page behind is inert. Click inside the dialog only.
- The chosen resources live in the page. They survive closing and reopening, and reset on reload, so a check that wants the defaults opens a fresh page.
- The buttons inside the stage, such as the build button, are redrawn at each chapter. Find them again after each step. The chapter track and the controls around the stage stay.
- Without reduced motion the opening takes about 1.2 seconds and the stage ignores clicks until it ends. Only `demo-playback` runs that way.
- Pressing `Discuss my project` also counts as a click on the contact section for analytics. [Analytics](./analytics.md) lists the events.
- The `.launch` button is `hidden` until the script runs. [Home page](./home.md) covers the page without JavaScript.
