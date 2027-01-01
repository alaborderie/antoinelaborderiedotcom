# Home page interactions

Each of the three missions fills a screen and moves by itself once it is visible. Peaksys shows its developer portal as a graph: choosing an element opens its card. Shepherd's card replays a run before and after its rewrite, at the true speed ratio. HelloWork plays an interview between an AI recruiter and a student. Royal Canin shows a pet food bag that goes through six steps and changes with the region. The words `over 9,000` open a scene of Dragon Ball Z. With reduced motion every scene shows its final state.

## Sub-features

- `portal-graph` replays the Shepherd run, then opens elements from the graph and from the card.
- `interview` plays the seven lines once the visitor reaches them, and shows them all at once under reduced motion.
- `pack-steps` takes the bag to printing, then changes its text with the region.
- `over-9000-video` opens and closes the video from the link and from the typed digits `9000`, and contacts YouTube only after the visitor asks for it.
- `no-pointer-light` checks that the mouse has no following light.
- `no-script-errors` loads and scrolls both locales without an uncaught script error.

## How to get to it (user POV)

- Open `/` or `/fr` in a browser with JavaScript on and scroll, or choose a mission in the hero.
- Under `Peaksys`, choose an element of the graph, or one under `Linked to` (`Relié à`) in the card.
- Under `HelloWork`, read the interview as it plays.
- Under `Royal Canin`, choose a step or a region.
- Choose `over 9,000` (`plus de 9 000`), or type `9000` outside a field.

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.
- `over-9000-video` needs outbound HTTPS to `www.youtube-nocookie.com`.

- **Open the portal.** Scroll to `.graph`. Run `$V drive interactions`, check `portal-graph`. The card shows Shepherd, and the old run is at 2 % when the new one is done. Choose `Backstage`, then the first element it is linked to. The card and the pressed element follow.
- **Watch the interview.** Scroll to `.talk`. Check `interview`. No line is there before, and seven are there at the end. Under reduced motion the seven lines are there from the start.
- **Follow the bag.** Scroll to `.pack`. Check `pack-steps`. The last step becomes the current one. Choose the last region: the name on the bag changes.
- **Open the video.** Check `over-9000-video`. No frame of YouTube exists before the click. The click opens one from `www.youtube-nocookie.com`, and Escape removes it. Then press `Shift+9`, `Shift+0`, `Shift+0` and `Shift+0` one after the other, as an AZERTY keyboard does: the same frame opens again, and Escape removes it.
- **Move the pointer.** Move the mouse to (321, 234). Check `no-pointer-light`. No overlay or pointer coordinates appear.
- **Watch for errors.** Open each locale and scroll to the bottom. Check `no-script-errors`. The page reports no uncaught error and `html` has the classes `studio-no-js studio-js`.
- **Proof.** `interactions.portal-graph.en.png`, `interactions.portal-graph.fr.png`, `interactions.interview.end.png`, `interactions.pack-steps.en.png` and `interactions.pack-steps.fr.png`, with the `interactions/` blocks of `run.log`.

## Gotchas

- A scene starts when about a third of it is visible. Scroll to the scene itself, not to its section, on a small viewport.
- The interview takes about 20 s and stops while it is off screen.
- The graph shows 16 elements above 900 px, and only the current element, its neighbours and the four main ones below.
- A driver that blocks YouTube sees the frame but not the video. The map does not prove that the video plays.
