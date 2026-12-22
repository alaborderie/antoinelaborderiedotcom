(() => {
  const brief = document.querySelector("#brief");
  if (brief) {
    const fr = document.documentElement.lang === "fr";
    const slot = brief.elements.namedItem("slot");
    const updateMinimum = () => {
      const now = new Date();
      const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      slot.min = local.toISOString().slice(0, 16);
    };
    if (slot) {
      updateMinimum();
      slot.addEventListener("focus", updateMinimum);
    }
    brief.addEventListener("submit", (event) => {
      event.preventDefault();
      const { project, budget, deadline } = brief.elements;
      const lines = [
        project.value.trim(),
        budget.value && `Budget · ${budget.value}`,
        deadline.value && `${fr ? "Échéance" : "Deadline"} · ${deadline.value}`,
        slot?.value && `${fr ? "Créneau proposé" : "Proposed time"} · ${slot.value.replace("T", " ")} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`,
      ];
      const subject = fr ? "Projet freelance" : "Freelance project";
      const body = lines.filter(Boolean).join("\r\n\r\n");
      location.href = `mailto:antoine.laborderie@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    });
    brief.hidden = false;
  }

  const pipeline = document.querySelector(".pipeline");
  if (pipeline) {
    const button = pipeline.querySelector(".playback");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      button.hidden = reduced.matches;
    };
    button.addEventListener("click", () => {
      const paused = pipeline.classList.toggle("paused");
      button.setAttribute("aria-pressed", String(paused));
    });
    reduced.addEventListener("change", updateMotion);
    updateMotion();
    pipeline.classList.add("ready");
    new IntersectionObserver(([entry]) => {
      pipeline.classList.toggle("in-view", entry.isIntersecting);
    }).observe(pipeline);
  }

  // 9,000 squares, one per repository. A change spreads from one point, and each
  // square goes through the same steps: agent, tests, team approval, production.
  function setupField(pipeline) {
    const canvas = pipeline.querySelector("canvas");
    const counters = pipeline.querySelectorAll(".flow b");
    const context = canvas.getContext("2d");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const format = new Intl.NumberFormat(document.documentElement.lang);
    const styles = getComputedStyle(pipeline);
    const [waiting, agent, tests, approval, production, failed] = [0, 1, 2, 3, 4, 5];
    const colors = ["--waiting", "--agents", "--tests", "--approval", "--production", "--failed"]
      .map((name) => styles.getPropertyValue(name).trim());
    const total = 9000;
    const spread = 5200;
    const shown = new Uint8Array(total);
    const arrival = new Float32Array(total);
    const fails = new Uint8Array(total);
    const approvalTime = new Float32Array(total);
    let columns, pitch, elapsed, end, previous, frame;

    function stepAt(index, time) {
      if (time < 0) return waiting;
      if (fails[index]) {
        if (time < 550) return agent;
        if (time < 1000) return tests;
        if (time < 1700) return failed;
        time -= 1700;
      }
      if (time < 550) return agent;
      if (time < 1100) return tests;
      return time < 1100 + approvalTime[index] ? approval : production;
    }

    function paint(index, step) {
      const x = (index % columns) * pitch;
      const y = Math.floor(index / columns) * pitch;
      const size = pitch * (step === waiting || step === production ? .66 : .84);
      const inset = (pitch - size) / 2;
      context.clearRect(x, y, pitch, pitch);
      context.fillStyle = colors[step];
      context.fillRect(x + inset, y + inset, size, size);
    }

    function draw(all) {
      const counts = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < total; i++) {
        const step = stepAt(i, elapsed - arrival[i]);
        counts[step]++;
        if (!all && step === shown[i]) continue;
        shown[i] = step;
        paint(i, step);
      }
      counts[tests] += counts[failed];
      counters.forEach((counter, i) => { counter.textContent = format.format(counts[i + 1]).replace("\u202f", "\u00a0"); });
    }

    function start(x, y) {
      elapsed = end = 0;
      for (let i = 0; i < total; i++) {
        const distance = Math.hypot((i % columns) - x, Math.floor(i / columns) - y) + Math.random() * 6;
        arrival[i] = (distance / columns) * spread;
        fails[i] = Math.random() < .025;
        // Most changes are approved at once. A few wait for their reviewer.
        approvalTime[i] = Math.random() < .03 ? 1500 + Math.random() * 1800 : 550;
        end = Math.max(end, arrival[i] + approvalTime[i] + (fails[i] ? 2800 : 1100));
      }
      // Without motion, show the change halfway through.
      if (reduced.matches) elapsed = spread * .72;
    }

    function layout() {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      columns = Math.ceil(Math.sqrt((total * canvas.width) / canvas.height));
      while (Math.ceil(total / columns) * (canvas.width / columns) > canvas.height) columns++;
      pitch = canvas.width / columns;
      start(0, total / columns / 2);
      draw(true);
    }

    function step(now) {
      frame = requestAnimationFrame(step);
      elapsed += Math.min(50, now - (previous ?? now));
      previous = now;
      if (elapsed > end + 2500) start(Math.random() * columns, Math.random() * (total / columns));
      draw(false);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (!reduced.matches && pipeline.matches(".in-view:not(.paused)")) frame = requestAnimationFrame(step);
    }

    new ResizeObserver(layout).observe(canvas);
    new MutationObserver(refresh).observe(pipeline, { attributeFilter: ["class"] });
    reduced.addEventListener("change", () => {
      layout();
      refresh();
    });
    canvas.addEventListener("click", (event) => {
      const box = canvas.getBoundingClientRect();
      const scale = columns / box.width;
      start((event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
      draw(false);
    });
  }
  if (pipeline) setupField(pipeline);

  // Animate once on entry, without hiding content or changing the scroll targets.
  const entrance = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("entered");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8%" });
  document.querySelectorAll(".work-scene, .profile, .method li, .concept-section")
    .forEach((item) => entrance.observe(item));

  const root = document.documentElement;
  const sceneColors = {
    signal: "#0067b1",
    work: "#d0102b",
    flow: "#6c3baa",
    faq: "#007a4d",
    guides: "#b84a00",
    contact: "#14171f",
  };
  const stageColors = {
    peaksys: "#d0102b",
    hellowork: "#0067b1",
    royalcanin: "#007a4d",
  };

  const sections = [...document.querySelectorAll("[data-scene]")];
  const sectionsInBand = new Set();
  let activeSection;
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) sectionsInBand.add(entry.target);
        else sectionsInBand.delete(entry.target);
      });
      if (!sectionsInBand.has(activeSection)) {
        activeSection = sections.find((section) => sectionsInBand.has(section));
      }
      if (!activeSection) return;
      const scene = activeSection.dataset.scene;
      document.body.dataset.activeScene = scene;
      document.querySelectorAll(".concept-nav-links a").forEach((link) => {
        link.classList.toggle("is-here", link.hash === `#${activeSection.id}`);
      });
      root.style.setProperty(
        "--scene",
        sceneColors[scene] ?? sceneColors.signal,
      );
    },
    { rootMargin: "-30% 0px -45%", threshold: [0, 0.25, 0.5] },
  );
  sections.forEach((section) => sectionObserver.observe(section));

  const workScenes = [...document.querySelectorAll("[data-stage]")];
  const stageLinks = [...document.querySelectorAll("[data-stage-link]")];
  const stagesInBand = new Set();
  let activeStage;
  const stageObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) stagesInBand.add(entry.target);
        else stagesInBand.delete(entry.target);
      });
      if (!stagesInBand.has(activeStage)) {
        activeStage = workScenes.find((scene) => stagesInBand.has(scene));
      }
      if (!activeStage) return;
      const key = activeStage.dataset.stage;
      stageLinks.forEach((link) => {
        const isActive = link.dataset.stageLink === key;
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
      const color = stageColors[key] ?? sceneColors.signal;
      root.style.setProperty("--scene", color);
      activeStage
        .closest(".project-stage")
        ?.style.setProperty("--scene", color);
    },
    { rootMargin: "-18% 0px -45%", threshold: [0, 0.2, 0.5] },
  );
  workScenes.forEach((scene) => stageObserver.observe(scene));
})();
