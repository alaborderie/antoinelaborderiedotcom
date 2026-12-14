# Home page interactions

The experience index shows an icon and a short description for each mission. The current mission and section follow the visitor as they scroll. Visitors can expand project details and browse six offers by dragging the carousel or using its buttons. Without JavaScript, the mission links and project details still work and the six offers appear together. The workflow drawing can be paused and stops when it leaves the screen.

## Sub-features

- `selected-work-index` checks each mission’s icon and summary and follows its link to the corresponding project.
- `service-carousel` wraps between offers, drags to the next offer and jumps to an offer by name.
- `scroll-follows-reading` moves the active scene and the current index link in page order while the visitor scrolls.
- `work-details` opens and closes the details of a project.
- `workflow-animation` plays the workflow drawing, pauses it from its button and off screen, and drops every animation under reduced motion.
- `no-pointer-light` checks that the mouse has no following light.
- `no-script-errors` loads and scrolls both locales without an uncaught script error.

## How to get to it (user POV)

- Open `/` or `/fr` in a browser with JavaScript on.
- Choose `Peaksys`, `HelloWork` or `Royal Canin` in the index beside the case studies (`#projects`), under the label `Experience`.
- Open `#services` and use the arrows, drag a card or select a dot below the cards.
- Scroll the page with the wheel, the keyboard or touch.
- Choose `Explore the system` (`Explorer le système`) or `View practices and stack` under a project.
- Watch the workflow drawing in the hero and press its play or pause button.
- Move a mouse over the page.

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.
- The browser is the full Chromium build at 1280x800. `workflow-animation` sets motion allowed itself and then switches to reduced motion.

- **Jump from the index.** On a fresh page, scroll another project to the top of the viewport until its link is the current one, then choose `a[data-stage-link="peaksys"]`. Repeat on fresh pages for `hellowork` and `royalcanin`, in both locales. Run `$V drive interactions`, check `selected-work-index`. Each link has an icon and a mission summary. When the scroll ends, the chosen link is the only one with `aria-current`, `body[data-active-scene]` is `work` and `#scene-<stage>` is in the upper half of the viewport.
- **Browse the offers.** Check `service-carousel` in both languages with reduced motion. From the first offer, choose the previous arrow to reach the last, then the next arrow to return. Drag the first card toward the card on its left. The second offer comes into focus and the home page stays open. Choose the dot named for the fourth offer. At each step the active heading matches the selected dot’s accessible name.
- **Scroll to the bottom.** Move the pointer over the page and turn the wheel 200 px at a time to the end, in both locales. Check `scroll-follows-reading`. The sequence of active scenes is `signal`, then `work` with the current link going `peaksys`, `hellowork`, `royalcanin`, then `signal` (services), `flow` (about), `faq`, `guides` and `contact`, with no step backward.
- **Open project details.** Choose the `summary` of `#scene-peaksys`, then choose it again. Check `work-details`. The `.evidence-grid` becomes visible, then hidden.
- **Watch the workflow.** Check `workflow-animation`. Under allowed motion `.pipeline .automation` runs animations and `.playback` has `aria-pressed="false"`. The button pauses them (`true`) and resumes them. Scrolling `#scene-peaksys` to the top pauses them, scrolling back resumes them, and emulating reduced motion hides the button and leaves no CSS animation on the page.
- **Move the pointer.** Move the mouse to (321, 234). Check `no-pointer-light`. No overlay or pointer coordinates appear.
- **Watch for errors.** Open each locale and scroll to the bottom. Check `no-script-errors`. The page reports no uncaught error and `html` has the classes `studio-no-js studio-js`.
- **Proof.** `interactions.service-carousel.en.png`, `interactions.service-carousel.fr.png`, `interactions.scroll-follows-reading.en-bottom.png`, `interactions.scroll-follows-reading.fr-bottom.png`, `interactions.work-details.open.png` and `interactions.workflow-animation.running.png`, with the `interactions/` blocks of `run.log`.

## Gotchas

- Chromium 156.0.8078.4 can crash the page when a second index link is clicked on the same page after the first smooth scroll. Chromium 158.0.8127.18 and Firefox 157 do not. `selected-work-index` uses a fresh page per link. Do not chain index clicks on one page with that build.
- The Peaksys link is already the current one when the page loads, and the scroll sets the current link, not the click. Start from another project, or a check on Peaksys proves nothing.
- Put the other project at the top of the viewport (`scrollIntoView` with `block: "start"`). Centering it can leave the previous project current.
- The index link becomes current while the page is still scrolling. Wait for the scroll to end before you read a position.
- The highlight depends on the viewport height. The scene sequence above is for 1280x800. The `verify-scroll-highlight` skill model-checks the rule for every scroll position, and this map only proves the visitor's path.
- Reduced motion hides `.playback` and removes the CSS animations. Under reduced motion the section entrances and the reading-progress bar are off too, and this map does not drive them.
- Moving a pointer never changes the page background.
- With JavaScript off, project details still open and index links still jump, because both are plain HTML. The current link, the meter and the accent color are still drawn but never change: `Peaksys` stays marked, with the meter at 33%, even after a jump to another project. Do not read that as the current link. `home/home-without-javascript` covers that page.
- The "Push to prod" demo and the enquiry form are interactions of the same page with their own files: [Push to prod demo](./demo.md) and [Project enquiry](./enquiry.md).
