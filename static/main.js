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

  function setupServices(cards, controls) {
    const items = [...cards.querySelectorAll("article")];
    const dots = controls.querySelector(".service-dots");
    const rotation = controls.querySelector(".rotation");
    const status = controls.querySelector(".service-status");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const names = items.map((item) => item.querySelector("h3").textContent);
    let current = 0;
    let visible = false;
    let hovered = false;
    let playing = !reduced.matches;
    let timer;

    function updateRotation() {
      clearTimeout(timer);
      rotation.hidden = reduced.matches;
      rotation.setAttribute("aria-pressed", String(playing));
      if (playing && visible && !hovered && !document.hidden) {
        timer = setTimeout(() => select(current + 1, true), 7000);
      }
    }

    function nearestOffset(offset) {
      return offset - items.length * Math.round(offset / items.length);
    }

    // Fractional positions move the cards without changing focus or selection.
    function positionCards(index) {
      items.forEach((item, i) => {
        item.style.setProperty("--offset", nearestOffset(i - index));
      });
    }

    function select(index, automatic = false) {
      const count = items.length;
      current = ((index % count) + count) % count;
      positionCards(current);
      if (cards.contains(document.activeElement)) {
        items[current].removeAttribute("aria-hidden");
        items[current].querySelector("a").focus({ preventScroll: true });
      }
      items.forEach((item, i) => {
        const offset = nearestOffset(i - current);
        item.dataset.position = offset;
        item.toggleAttribute("data-away", Math.abs(offset) > 1);
        const link = item.querySelector("a");
        link.tabIndex = offset === 0 ? 0 : -1;
        if (offset === 0) {
          item.removeAttribute("aria-hidden");
          dots.children[i].setAttribute("aria-current", "true");
        } else {
          item.setAttribute("aria-hidden", "true");
          dots.children[i].removeAttribute("aria-current");
        }
      });
      if (!automatic) {
        playing = false;
        status.textContent = names[current];
      }
      updateRotation();
    }

    items.forEach((item, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", names[index]);
      dot.addEventListener("click", () => select(index));
      dots.append(dot);
      item.addEventListener("click", (event) => {
        if (index === current) return;
        event.preventDefault();
        select(index);
      });
    });
    controls.querySelector(".previous").addEventListener("click", () => select(current - 1));
    controls.querySelector(".next").addEventListener("click", () => select(current + 1));
    rotation.addEventListener("click", () => {
      playing = !playing;
      updateRotation();
    });

    const section = cards.closest("section");
    section.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight") select(current + 1);
      if (event.key === "ArrowLeft") select(current - 1);
    });
    section.addEventListener("focusin", (event) => {
      if (event.target !== rotation) {
        playing = false;
        updateRotation();
      }
    });
    section.addEventListener("mouseenter", () => {
      hovered = true;
      updateRotation();
    });
    section.addEventListener("mouseleave", () => {
      hovered = false;
      updateRotation();
    });
    reduced.addEventListener("change", () => {
      playing = !reduced.matches;
      updateRotation();
    });
    document.addEventListener("visibilitychange", updateRotation);
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .5;
      updateRotation();
    }, { threshold: .5 }).observe(cards);

    let drag;
    let dragged = false;
    cards.addEventListener("dragstart", (event) => event.preventDefault());
    cards.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      dragged = false;
      const item = event.target.closest("article");
      if (!item) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, width: item.offsetWidth };
      // Capture on the original target so an ordinary tap still activates its link.
      event.target.setPointerCapture(event.pointerId);
      playing = false;
      updateRotation();
    });
    cards.addEventListener("pointermove", (event) => {
      if (event.pointerId !== drag?.id) return;
      const distance = drag.x - event.clientX;
      if (!dragged) {
        if (Math.hypot(distance, drag.y - event.clientY) < 6) return;
        dragged = true;
        cards.classList.add("is-dragging");
      }
      positionCards(current + distance / drag.width);
    });
    function endDrag(event) {
      if (event.pointerId !== drag?.id) return;
      const { x, width } = drag;
      drag = undefined;
      cards.classList.remove("is-dragging");
      if (!dragged) return;
      const distance = x - event.clientX;
      if (event.type !== "pointerup" || Math.abs(distance) < 40) {
        positionCards(current);
        return;
      }
      const steps = Math.max(1, Math.round(Math.abs(distance) / width));
      select(current + Math.sign(distance) * steps);
    }
    cards.addEventListener("pointerup", endDrag);
    cards.addEventListener("pointercancel", endDrag);
    cards.addEventListener("lostpointercapture", endDrag);
    // Suppress only the click generated by a drag, never a keyboard activation.
    cards.addEventListener("click", (event) => {
      if (!dragged || event.detail === 0) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);

    select(0, true);
    cards.classList.add("is-carousel");
    controls.hidden = false;
  }

  const cards = document.querySelector(".service-cards");
  const controls = document.querySelector(".service-controls");
  if (cards && controls) setupServices(cards, controls);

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
