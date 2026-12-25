# Home page interactions

The experience index shows an icon and a short description for each mission. The current mission and section follow the visitor as they scroll. Visitors can expand project details and read the six offers together. Without JavaScript, the mission links, project details and offers still work. The hero draws 9,000 squares, one per repository, that go through agents, tests, team approval and production. It can be paused, and it stops when it leaves the screen.

## Sub-features

- `selected-work-index` checks each mission’s icon and summary and follows its link to the corresponding project.
- `service-list` shows the six offers together and opens an offer from a click anywhere on its card.
- `scroll-follows-reading` moves the active scene and the current index link in page order while the visitor scrolls.
- `work-details` opens and closes the details of a project.
- `workflow-animation` plays the field of repositories, pauses it from its button and off screen, and shows a still image of all four steps under reduced motion.
- `no-pointer-light` checks that the mouse has no following light.
- `no-script-errors` loads and scrolls both locales without an uncaught script error.

## How to get to it (user POV)

- Open `/` or `/fr` in a browser with JavaScript on.
- Choose `Peaksys`, `HelloWork` or `Royal Canin` in the index beside the case studies (`#projects`), under the label `Experience` (`Expériences`).
- Open `#services` and click an offer.
- Scroll the page with the wheel, the keyboard or touch.
- Choose `Explore the system` (`Explorer le système`) or `View practices and stack` (`Voir les pratiques et la stack`) under a project.
- Watch the field of squares in the hero. It starts by itself from the left when it is on screen. Click it to restart a change from that point, and press its play or pause button.
- Move a mouse over the page.

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.
- The browser is the full Chromium build at 1280x800. `workflow-animation` sets motion allowed itself and then switches to reduced motion.

- **Jump from the index.** On a fresh page, scroll another project to the top of the viewport until its link is the current one, then choose `a[data-stage-link="peaksys"]`. Repeat on fresh pages for `hellowork` and `royalcanin`, in both locales. Run `$V drive interactions`, check `selected-work-index`. Each link has an icon and a mission summary. When the scroll ends, the chosen link is the only one with `aria-current`, `body[data-active-scene]` is `work` and `#scene-<stage>` is in the upper half of the viewport.
- **Read the offers.** Check `service-list` in both languages. The six headings and texts are visible without any control. Click the middle of the fifth card. Its own page opens.
- **Scroll to the bottom.** Move the pointer over the page and turn the wheel 200 px at a time to the end, in both locales. Check `scroll-follows-reading`. The sequence of active scenes is `signal`, then `work` with the current link going `peaksys`, `hellowork`, `royalcanin`, then `signal` (services), `flow` (about), `faq`, `guides` and `contact`, with no step backward.
- **Open project details.** Choose the `summary` of `#scene-peaksys`, then choose it again. Check `work-details`. The `.evidence-grid` becomes visible, then hidden.
- **Watch the workflow.** Check `workflow-animation`. Click the canvas to start a change. Under allowed motion the four counters in `.flow b` change and `.playback` has `aria-pressed="false"`. The button stops them (`true`) and resumes them. Scrolling `#scene-peaksys` to the top stops them and scrolling back resumes them. Emulating reduced motion hides the button, leaves no CSS animation on the page and shows a still image with repositories in all four steps.
- **Move the pointer.** Move the mouse to (321, 234). Check `no-pointer-light`. No overlay or pointer coordinates appear.
- **Watch for errors.** Open each locale and scroll to the bottom. Check `no-script-errors`. The page reports no uncaught error and `html` has the classes `studio-no-js studio-js`.
- **Proof.** `interactions.service-list.en.png`, `interactions.service-list.fr.png`, `interactions.scroll-follows-reading.en-bottom.png`, `interactions.scroll-follows-reading.fr-bottom.png`, `interactions.work-details.open.png` and `interactions.workflow-animation.running.png`, with the `interactions/` blocks of `run.log`.

## Gotchas

- Chromium 156.0.8078.4 can crash the page when a second index link is clicked on the same page after the first smooth scroll. Chromium 158.0.8127.18 and Firefox 157 do not. `selected-work-index` uses a fresh page per link. Do not chain index clicks on one page with that build.
- The Peaksys link is already the current one when the page loads, and the scroll sets the current link, not the click. Start from another project, or a check on Peaksys proves nothing.
- Put the other project at the top of the viewport (`scrollIntoView` with `block: "start"`). Centering it can leave the previous project current.
- The index link becomes current while the page is still scrolling. Wait for the scroll to end before you read a position.
- The highlight depends on the viewport height. The scene sequence above is for 1280x800. The `verify-scroll-highlight` skill model-checks the rule for every scroll position, and this map only proves the visitor's path.
- The field rests for 2.5 s once every repository is up to date. The counters do not change then, so read them during a change.
- `.playback` keeps one fixed label (`Pause animation`). Only its `aria-pressed` changes, so read that and not the label.
- Reduced motion hides `.playback` and removes the CSS animations. Under reduced motion the section entrances are off too, and this map does not drive them.
- Moving a pointer never changes the page background.
- With JavaScript off, project details still open and index links still jump, because both are plain HTML. The current link and the accent color are still drawn but never change: `Peaksys` stays marked even after a jump to another project. Do not read that as the current link. `home/home-without-javascript` covers that page.
- The enquiry form is an interaction of the same page with its own file: [Project enquiry](./enquiry.md).
