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

  // Animate once on entry, without hiding content or changing the scroll targets.
  const entrance = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("entered");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8%" });
  document.querySelectorAll(".work-scene, .services-grid article, .profile, .method li")
    .forEach((item) => entrance.observe(item));

  const root = document.documentElement;
  const sceneColors = {
    signal: "#b9ff4a",
    flow: "#b9ff4a",
    work: "#b9ff4a",
    contact: "#ff8c5a",
  };
  const stageColors = {
    peaksys: "#b9ff4a",
    hellowork: "#4de4ff",
    royalcanin: "#ff8c5a",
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
  const meter = document.querySelector(".stage-meter i");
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
      const index = workScenes.indexOf(activeStage);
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
      meter?.style.setProperty(
        "--stage-progress",
        `${((index + 1) / workScenes.length) * 100}%`,
      );
    },
    { rootMargin: "-18% 0px -45%", threshold: [0, 0.2, 0.5] },
  );
  workScenes.forEach((scene) => stageObserver.observe(scene));
})();
