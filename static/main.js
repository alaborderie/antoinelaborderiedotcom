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

  // 9,000 squares, one per repository. A wave updates them from a point outward.
  function setupField(pipeline) {
    const canvas = pipeline.querySelector("canvas");
    const count = pipeline.querySelector(".field-count b");
    const context = canvas.getContext("2d");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const format = new Intl.NumberFormat(document.documentElement.lang);
    const total = 9000;
    const styles = getComputedStyle(pipeline);
    const color = (name) => styles.getPropertyValue(name).trim();
    const ground = color("--cobalt");
    const flash = color("--flash");
    const versions = [color("--ice"), color("--paper")];
    const settled = new Uint8Array(total).fill(1);
    const reviewing = new Map();
    const distance = new Float32Array(total);
    const order = Uint16Array.from({ length: total }, (_, i) => i);
    let version = 1;
    let columns, pitch, next, elapsed, rest, previous, frame;

    function paint(index, fill, size) {
      const x = (index % columns) * pitch;
      const y = Math.floor(index / columns) * pitch;
      const inset = (pitch - size) / 2;
      context.fillStyle = ground;
      context.fillRect(x, y, pitch, pitch);
      context.fillStyle = fill;
      context.fillRect(x + inset, y + inset, size, size);
    }

    function layout() {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      columns = Math.ceil(Math.sqrt((total * canvas.width) / canvas.height));
      while (Math.ceil(total / columns) * (canvas.width / columns) > canvas.height) columns++;
      pitch = canvas.width / columns;
      for (let i = 0; i < total; i++) paint(i, versions[settled[i]], pitch * .62);
    }

    function start(x, y) {
      version = 1 - version;
      for (let i = 0; i < total; i++) {
        distance[i] = Math.hypot((i % columns) - x, Math.floor(i / columns) - y) + Math.random() * 7;
      }
      order.sort((a, b) => distance[a] - distance[b]);
      next = elapsed = rest = 0;
      reviewing.clear();
    }

    function step(now) {
      frame = requestAnimationFrame(step);
      const delta = Math.min(50, now - (previous ?? now));
      previous = now;
      elapsed += delta;
      const reach = (elapsed / 4200) * columns;
      while (next < total && distance[order[next]] < reach) {
        const index = order[next++];
        paint(index, flash, pitch);
        // Most updates pass at once. A few wait for their owner's review.
        reviewing.set(index, elapsed + (Math.random() < .03 ? 1500 + Math.random() * 1800 : 260));
      }
      for (const [index, due] of reviewing) {
        if (due > elapsed) continue;
        reviewing.delete(index);
        settled[index] = version;
        paint(index, versions[version], pitch * .62);
      }
      count.textContent = format.format(next - reviewing.size);
      if (next < total || reviewing.size) return;
      rest += delta;
      if (rest > 3500) start(Math.random() * columns, Math.random() * (total / columns));
    }

    function refresh() {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (!reduced.matches && pipeline.matches(".in-view:not(.paused)")) frame = requestAnimationFrame(step);
    }

    new ResizeObserver(() => {
      layout();
      start(columns * .12, 0);
    }).observe(canvas);
    new MutationObserver(refresh).observe(pipeline, { attributeFilter: ["class"] });
    reduced.addEventListener("change", refresh);
    canvas.addEventListener("click", (event) => {
      if (reduced.matches) {
        version = 1 - version;
        settled.fill(version);
        layout();
        return;
      }
      const box = canvas.getBoundingClientRect();
      const scale = columns / box.width;
      start((event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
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
  document.querySelectorAll(".work-scene, .profile, .method li")
    .forEach((item) => entrance.observe(item));

  const root = document.documentElement;
  const sceneColors = { signal: "#1238e8" };
  const stageColors = {};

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
