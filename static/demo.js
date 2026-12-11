// A local, deterministic walkthrough. No infrastructure or AI services are contacted.
(() => {
  const dialog = document.querySelector("#production-demo");
  const launch = document.querySelector(".launch");
  if (!dialog?.showModal || !launch) return;

  const fr = document.documentElement.lang === "fr";
  const t = (french, english) => fr ? french : english;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const find = (selector) => dialog.querySelector(selector);
  const stage = find(".show-stage");
  const track = find(".show-track");
  const toggle = find('[data-do="toggle"]');
  const clock = find("output");
  const config = { fresh: true, db: true, kafka: true };
  const namespace = () => config.fresh ? "relay-prod" : "logistics";
  const pad = (n) => String(n).padStart(2, "0");

  // Playback duration in seconds, then elapsed time in the simulated deployment.
  const steps = [
    [6, 0, "Backstage", t("Une appli en quelques clics", "An app in a few clicks"),
      t("Chez Peaksys, je travaille sur ces automatisations. Essayez le formulaire ou laissez la démo se dérouler.", "I work on this kind of automation at Peaksys. Try the form or let the demo run."), scaffold],
    [4, 12, "Git", t("Le dépôt prend forme", "The repository takes shape"),
      t("Le Scaffolder crée relay-api à partir d’un modèle .NET et pousse le premier commit.", "The Scaffolder creates relay-api from a .NET boilerplate and pushes the first commit."), () => editor(false)],
    [4, 27, "Config", t("L’infra entre dans le code", "Infrastructure becomes code"),
      t("Le modèle génère les manifestes Kubernetes et les pipelines d’intégration et de déploiement continus.", "The template generates Kubernetes manifests and continuous integration and delivery pipelines."), () => editor(true)],
    [6, 45, "CI / CD", t("Du commit au cluster", "From commit to cluster"),
      t("La CI teste le code et publie l’image. La CD prépare les ressources demandées et déploie les pods.", "CI tests the code and publishes the image. CD provisions the requested resources and deploys the pods."), deploy],
    [0, 184, "Relay", t("Relay est en production", "Relay is in production"),
      t("Les sondes sont au vert. Cette première version liste les colis.", "Health checks pass. This first version lists parcels."), result],
  ];
  const last = steps.length - 1;
  let index = 0;
  let elapsed = 0;
  let playing = false;
  let frame;
  let previousTime;
  let opening = [];

  const chapters = steps.map((step, i) => {
    const button = document.createElement("button");
    button.textContent = step[2];
    button.setAttribute("aria-label", `${i + 1} · ${step[3]}`);
    button.addEventListener("click", () => show(i));
    track.append(button);
    return button;
  });

  function playback(run) {
    playing = run && index < last;
    cancelAnimationFrame(frame);
    dialog.classList.toggle("hold", !playing && index < last);
    toggle.toggleAttribute("data-ended", index === last);
    toggle.textContent = index === last ? "↻" : playing ? "Ⅱ" : "▶";
    toggle.setAttribute("aria-label", index === last ? t("Rejouer", "Replay") :
      playing ? "Pause" : t("Lecture", "Play"));
    if (playing) {
      previousTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    elapsed += (now - previousTime) / 1000;
    previousTime = now;
    if (elapsed >= steps[index][0]) {
      show(index + 1);
      return;
    }
    paint();
    frame = requestAnimationFrame(tick);
  }

  function paint() {
    const [duration, start] = steps[index];
    const fraction = duration ? elapsed / duration : 1;
    const end = steps[index + 1]?.[1] ?? start;
    const time = Math.floor(start + fraction * (end - start));
    const label = `+${pad(Math.floor(time / 60))}:${pad(time % 60)}`;
    if (clock.textContent !== label) clock.textContent = label;
    chapters[index].style.setProperty("--progress", `${fraction * 100}%`);
    // With reduced motion the visitor can inspect the completed state of each chapter.
    const progress = reduced.matches ? 1 : fraction;
    if (index === 1 || index === 2) scrollCode(progress);
    if (index === 3) updateJobs(progress);
  }

  function show(next, run = playing) {
    const hadFocus = stage.contains(document.activeElement);
    index = next;
    elapsed = 0;
    const [, , name, title, caption, render] = steps[index];
    dialog.dataset.step = index;
    find(".show-kicker").textContent = `${pad(index + 1)} / ${pad(steps.length)}    ·    ${name}`;
    find(".show-copy h2").textContent = title;
    find(".show-copy p").textContent = caption;
    chapters.forEach((button, i) => {
      button.classList.toggle("complete", i < index);
      button.style.removeProperty("--progress");
      if (i === index) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    find('[data-do="previous"]').disabled = index === 0;
    find('[data-do="next"]').disabled = index === last;
    find('[data-do="skip"]').hidden = index === last;
    stage.innerHTML = render();
    find(".show-body").scrollTop = 0;
    if (hadFocus || !dialog.contains(document.activeElement)) toggle.focus({ preventScroll: true });
    paint();
    playback(run);
  }

  function start() {
    show(0, !reduced.matches);
  }

  // Pull the visible pieces of the portfolio into a single point before opening the stage.
  function open() {
    dialog.showModal();
    start();
    if (reduced.matches) return;
    const parts = document.querySelectorAll(
      ".concept-nav, .threshold > div:first-child > *, .pipeline, .featured a, .references, main > section, .concept-footer",
    );
    for (const [i, part] of parts.entries()) {
      const box = part.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) continue;
      const x = (innerWidth - box.width) / 2 - box.left;
      const y = (innerHeight - box.height) / 2 - box.top;
      opening.push(part.animate([
        { transform: "none", opacity: 1 },
        { transform: `translate(${-x * .08}px,${-y * .08}px) rotate(${i % 2 ? 3 : -3}deg)`, offset: .24 },
        { transform: `translate(${x}px,${y}px) scale(.03) rotate(${i % 2 ? 34 : -34}deg)`, opacity: 0 },
      ], { duration: 750, easing: "cubic-bezier(.58,0,.7,1)", fill: "forwards" }));
    }
    opening.push(find(".cinema").animate([
      { clipPath: "circle(0% at 50% 50%)" },
      { clipPath: "circle(80% at 50% 50%)" },
    ], { duration: 620, delay: 610, fill: "backwards", easing: "cubic-bezier(.18,.75,.22,1)" }));
  }

  function clearOpening() {
    for (const animation of opening) animation.cancel();
    opening = [];
  }

  launch.hidden = false;
  launch.addEventListener("click", open);
  dialog.addEventListener("close", () => {
    playback(false);
    clearOpening();
    stage.replaceChildren();
    launch.focus({ preventScroll: true });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && dialog.open) playback(false);
  });
  reduced.addEventListener("change", () => {
    if (!dialog.open) return;
    clearOpening();
    playback(false);
    paint();
  });
  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-do]");
    if (!button) return;
    switch (button.dataset.do) {
      case "close": dialog.close(); break;
      case "previous": show(index - 1); break;
      case "next": show(index + 1); break;
      case "skip": show(last); break;
      case "toggle": index === last ? start() : playback(!playing); break;
      case "build": show(1, !reduced.matches); break;
      case "replay": start(); break;
      case "contact":
        dialog.close();
        document.querySelector("#contact").scrollIntoView();
        break;
    }
  });

  function scaffold() {
    return `<div class="studio-panel scaffold">
      <div class="panel-top"><span class="code-symbol">✳</span> Backstage <span>/</span> Scaffolder <span>/</span> .NET</div>
      <div class="config-body">
        <div class="template-card">
          <div class="net-icon">.NET</div>
          <strong>Create a .NET app</strong>
          <small>ASP.NET Core · API</small>
          <code>relay-api</code>
        </div>
        <div class="config-fields">
          <label>Namespace
            <select name="namespace">
              <option value="new" ${config.fresh ? "selected" : ""}>relay-prod · ${t("à créer", "create new")}</option>
              <option value="existing" ${config.fresh ? "" : "selected"}>logistics · ${t("existant", "existing")}</option>
            </select>
          </label>
          <div class="config-options">
            <label><input type="checkbox" name="db" ${config.db ? "checked" : ""}> PostgreSQL</label>
            <label><input type="checkbox" name="kafka" ${config.kafka ? "checked" : ""}> Kafka</label>
          </div>
          <button type="button" class="demo-primary" data-do="build">${t("Créer l’application", "Create application")} →</button>
        </div>
      </div>
    </div>`;
  }

  stage.addEventListener("focusin", () => {
    if (index === 0) playback(false);
  });
  stage.addEventListener("change", (event) => {
    if (index !== 0) return;
    const field = event.target;
    if (field.name === "namespace") config.fresh = field.value === "new";
    if (field.name === "db" || field.name === "kafka") config[field.name] = field.checked;
    playback(false);
  });

  function editor(infra) {
    const files = infra
      ? ["k8s/deployment.yaml", "k8s/service.yaml", ".ci/build.yml", ".cd/release.yml"]
      : ["Relay.sln", "Relay.Api.csproj", "Program.cs", "Parcel.cs", "Dockerfile"];
    const lines = infra ? [
      "apiVersion: apps/v1", "kind: Deployment", "metadata:", "  name: relay-api",
      "  namespace: " + namespace(), "spec:", "  replicas: 3", "  template:", "    spec:",
      "      containers:", "        - name: relay-api", "          image: registry.example/relay-api:1.0",
      "          ports:", "            - containerPort: 8080", "---", "# CI · build.yml",
      "steps:", "  - run: dotnet test", "  - run: docker build -t $IMAGE .", "  - run: docker push $IMAGE",
      "# CD · release.yml", "steps:", "  - run: kubectl apply -f k8s/",
      "  - run: kubectl rollout status deployment/relay-api",
    ] : [
      "using Relay.Api;", "using Microsoft.AspNetCore.Http;", "",
      "var builder = WebApplication.CreateBuilder(args);", "var services = builder.Services;",
      "services.AddHealthChecks();",
      config.db ? "services.AddDbContext<ParcelDb>();" : "services.AddSingleton<MemoryStore>();",
      ...(config.kafka ? ["services.AddHostedService<ParcelConsumer>();"] : []),
      "var app = builder.Build();", 'app.MapHealthChecks("/health");', "",
      'app.MapGet("/parcels", async (IStore store) =>', "{", "    var parcels = await store.ListAsync();",
      "    return Results.Ok(parcels);", "});", "",
      'app.MapGet("/parcels/{id}", Parcel.Find);', "app.Run();", "",
      "// Relay.Api · Parcel.cs", "public record Parcel(", "    string Id, string City, string Status);",
    ];
    const tree = files.map((name) => `<div>└ ${name}</div>`).join("");
    const code = lines.map((line, i) => {
      const escaped = line.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      const highlighted = escaped.replace(/("[^"]*"|\b(?:var|using|async|await|return|public|record|kind|steps|run|name|namespace|image|spec)\b)/g,
        (token) => token.startsWith('"') ? `<i>${token}</i>` : `<b>${token}</b>`);
      return `<div><span>${pad(i + 1)}</span>${highlighted}</div>`;
    }).join("");
    return `<div class="studio-panel editor">
      <div class="panel-top"><span class="code-symbol">⑂</span> relay-api <span>/</span> main <code>${infra ? "k8s + pipelines" : "dotnet-boilerplate"}</code></div>
      <div class="editor-grid">
        <div class="file-tree">▾ relay-api${tree}</div>
        <div class="source"><div class="source-lines">${code}</div></div>
      </div>
      <div class="console-bar"><span>$</span> ${infra ? "git push origin main" : "git commit -m 'Initial scaffold'"}<b>▊</b></div>
    </div>`;
  }

  function scrollCode(progress) {
    const lines = find(".source-lines");
    const distance = lines.offsetHeight - lines.parentNode.clientHeight;
    lines.style.transform = `translateY(${-Math.max(0, distance) * Math.min(progress * 1.1, 1)}px)`;
  }

  function jobs(entries) {
    return entries.map(([name, detail]) =>
      `<div class="job"><span class="job-indicator"></span><strong>${name}</strong><code>${detail}</code></div>`
    ).join("");
  }

  function deploy() {
    const resources = [
      ...(config.db ? [["PostgreSQL", "relay_db"]] : []),
      ...(config.kafka ? [["Kafka", "relay.parcels"]] : []),
    ];
    return `<div class="deploy">
      <div class="studio-panel">
        <div class="panel-top">01 <span>/</span> Continuous Integration</div>
        ${jobs([[".NET", "build + test"], ["Docker", "build relay-api:1.0"], ["Registry", "push relay-api:1.0"]])}
      </div>
      <div class="connect" aria-hidden="true">→</div>
      <div class="studio-panel">
        <div class="panel-top">02 <span>/</span> Continuous Delivery</div>
        ${jobs([["Namespace", (config.fresh ? "create " : "use ") + namespace()],
          ...resources, ["Kubernetes", "relay-api · 3 pods"], ["Readiness", "GET /health · 200"]])}
      </div>
    </div>`;
  }

  function updateJobs(progress) {
    const rows = stage.querySelectorAll(".job");
    const done = Math.floor(Math.min(progress / .85, 1) * rows.length);
    rows.forEach((row, i) => {
      const status = done > i ? "done" : done === i ? "current" : "pending";
      if (row.dataset.status === status) return;
      row.dataset.status = status;
      row.firstElementChild.textContent = status === "done" ? "✓" : status === "current" ? "●" : "·";
    });
  }

  function result() {
    return `<div class="app-window">
      <div class="browser-bar"><code>relay.example</code><b>● PROD · v1.0</b></div>
      <div class="app-inner">
        <div class="app-heading"><strong>Relay</strong></div>
        <div class="parcels">
          <div class="shipment">RL-101 · Paris</div>
          <div class="shipment">RL-102 · Lyon</div>
          <div class="shipment">RL-103 · Nantes</div>
        </div>
      </div>
    </div>
    <div class="result-actions">
      <button data-do="replay">↻ ${t("Rejouer", "Replay")}</button>
      <button data-do="contact" class="demo-primary">${t("Parler de mon projet", "Discuss my project")} ↗</button>
    </div>`;
  }
})();
