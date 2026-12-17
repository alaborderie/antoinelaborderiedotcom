// A local, deterministic walkthrough. No infrastructure or AI services are contacted.
(() => {
  const dialog = document.querySelector("#production-demo");
  const launch = document.querySelector(".launch");
  if (!dialog?.showModal || !launch) return;

  const fr = document.documentElement.lang === "fr";
  const t = (french, english) => fr ? french : english;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const find = (selector) => dialog.querySelector(selector);
  const parser = new DOMParser();
  const nodes = (html) => {
    const parsed = parser.parseFromString(html, "text/html");
    return [...parsed.body.childNodes].map((node) => document.importNode(node, true));
  };
  const element = (html) => {
    const parsed = parser.parseFromString(html, "text/html");
    return document.importNode(parsed.body.firstElementChild, true);
  };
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
    [3, 184, "v1.0", t("Relay est en production", "Relay is in production"),
      t("Les sondes sont au vert. Cette première version liste les colis. Les équipes veulent maintenant les suivre sur une carte.", "Health checks pass. This first version lists parcels. Now the team wants to track them on a map."), () => preview(0)],
    [5, 192, "Jira", t("Deux tickets, un prompt", "Two tickets, one prompt"),
      t("Depuis Backstage, je confie les spécifications Jira à mes agents cloud.", "From Backstage, I hand the Jira requirements to my cloud agents."), prompt],
    [6, 203, "REL-42", t("Les trajets apparaissent", "Routes come to life"),
      t("Les agents développent la carte et testent le suivi. Après validation de la PR, le pipeline déploie la version 1.1.", "Agents build and test parcel tracking. Once the PR is approved, the pipeline rolls out version 1.1."), () => workbench(0)],
    [6, 298, "REL-43", t("Le tableau devient interactif", "The dashboard becomes interactive"),
      t("Une deuxième PR ajoute les filtres par statut. L’image 1.2 remplace la précédente sans couper le service.", "A second PR adds status filters. Image 1.2 replaces the previous release without interrupting service."), () => workbench(1)],
    [0, 381, "Relay", t("À vous de jouer", "Try it yourself"),
      t("Filtrez les envois et sélectionnez un colis pour afficher son trajet sur la carte.", "Filter shipments and select a parcel to display its route on the map."), result],
  ];
  const last = steps.length - 1;
  let index = 0;
  let elapsed = 0;
  let playing = false;
  let frame;
  let previousTime;
  let opening = [];
  let jobRows;
  let completedJobs;
  let selected = 0;
  let filter = "all";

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
    if (!dialog.open) return;
    elapsed += Math.max(0, now - previousTime) / 1000;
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
    if (jobRows.length) updateJobs(progress);
    if (index === 5) typePrompt(progress);
  }

  function show(next, run = playing) {
    const from = index;
    const hadFocus = stage.contains(document.activeElement) ||
      document.activeElement === find('[data-do="skip"]');
    if (index === last) {
      selected = 0;
      filter = "all";
    }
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
    find(".back-to-site").hidden = index !== last;
    const rendered = render();
    stage.replaceChildren(...(typeof rendered === "string" ? nodes(rendered) : [rendered]));
    if (index === last && from !== last) {
      dialog.dispatchEvent(new Event("demo:result", { bubbles: true }));
    }
    jobRows = stage.querySelectorAll(".job");
    completedJobs = -1;
    if (!reduced.matches) enterScene(from);
    find(".show-body").scrollTop = 0;
    if (hadFocus || !dialog.contains(document.activeElement)) toggle.focus({ preventScroll: true });
    paint();
    playback(run);
  }

  function enterScene(from) {
    const duration = 540;
    const ease = "cubic-bezier(.16,.88,.25,1)";
    const direction = index < from ? -1 : 1;
    const enter = (node, transform, delay = 0) => {
      node.animate([{ opacity: 0, transform }, { opacity: 1, transform: "none" }],
        { duration, delay, easing: ease, fill: "backwards" });
    };
    enter(find(".show-copy"), "translateY(14px)");
    if (index === 3) {
      stage.querySelectorAll(".studio-panel").forEach((panel, i) => {
        enter(panel, `translateX(${i ? 36 : -36}px) scale(.93)`, 120 * i);
      });
    } else if (index === 6 || index === 7) {
      enter(find(".agents"), "translateX(-22px)");
      if (from !== 6) enter(find(".release"), "translateX(32px)");
    } else {
      enter(stage.firstElementChild, `perspective(900px) translateY(${direction * 36}px) rotateX(${direction * 9}deg) scale(.91)`);
    }
  }

  function start() {
    show(0, !reduced.matches);
  }

  // Pull the visible pieces of the portfolio into a single point before opening the stage.
  function open() {
    dialog.returnValue = "";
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
    jobRows = null;
    if (!document.querySelector("#contact").contains(document.activeElement)) {
      launch.focus({ preventScroll: true });
    }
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
        dialog.close("contact");
        document.querySelector("#brief").scrollIntoView();
        document.querySelector("#brief textarea").focus({ preventScroll: true });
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
    const panel = element(`<div class="studio-panel editor">
      <div class="panel-top"><span class="code-symbol">⑂</span> relay-api <span>/</span> main <code>${infra ? "k8s + pipelines" : "dotnet-boilerplate"}</code></div>
      <div class="editor-grid">
        <div class="file-tree">▾ relay-api${tree}</div>
        <div class="source" style="--duration: ${steps[index][0]}s"><div class="source-lines"></div></div>
      </div>
      <div class="console-bar"><span>$</span> ${infra ? "git push origin main" : "git commit -m 'Initial scaffold'"}<b>▊</b></div>
    </div>`);
    const source = panel.querySelector(".source-lines");
    const pattern = /("[^"]*"|\b(?:var|using|async|await|return|public|record|kind|steps|run|name|namespace|image|spec)\b)/g;
    lines.forEach((line, i) => {
      const row = document.createElement("div");
      const number = document.createElement("span");
      number.textContent = pad(i + 1);
      row.append(number);
      let cursor = 0;
      for (const match of line.matchAll(pattern)) {
        if (match.index > cursor) row.append(line.slice(cursor, match.index));
        const token = document.createElement(match[0].startsWith('"') ? "i" : "b");
        token.textContent = match[0];
        row.append(token);
        cursor = match.index + match[0].length;
      }
      if (cursor < line.length) row.append(line.slice(cursor));
      source.append(row);
    });
    return panel;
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
      <div class="connect" aria-hidden="true">
        <svg viewBox="0 0 160 110" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
          <path d="M0 55H160M91 55l31-31h38M91 55l31 31h38" opacity=".6" stroke-dasharray="4 5"/>
          <g class="image-box">
            <path d="M80 27 106 42V71L80 86 54 71V42Z" fill="#192d20"/>
            <path d="M80 27 106 42 80 57 54 42Z" fill="currentColor"/>
            <path d="M80 57V86M60 52l12 7m-12-1 8 5"/>
          </g>
          <g class="pods" fill="currentColor">
            <circle cx="142" cy="24" r="4"/><circle cx="142" cy="55" r="4"/><circle cx="142" cy="86" r="4"/>
          </g>
        </svg>
        <code>v1.0</code>
      </div>
      <div class="studio-panel">
        <div class="panel-top">02 <span>/</span> Continuous Delivery</div>
        ${jobs([["Namespace", (config.fresh ? "create " : "use ") + namespace()],
          ...resources, ["Kubernetes", "relay-api · 3 pods"], ["Readiness", "GET /health · 200"]])}
      </div>
    </div>`;
  }

  function updateJobs(progress) {
    const rows = jobRows;
    const duration = index === 3 ? .85 : .72;
    const done = Math.floor(Math.min(progress / duration, 1) * rows.length);
    if (index === 3 && (done !== completedJobs || done === 2)) {
      // The registry hands the image to the deployment workflow after the third job.
      const transfer = Math.min(1, Math.max(0, progress * rows.length / duration - 2));
      find(".image-box").style.transform = `translateX(${(transfer - 1) * 55}px)`;
      find(".pods").style.opacity = done >= rows.length - 1 ? 1 : .15;
    }
    if (completedJobs === done) return;
    completedJobs = done;
    rows.forEach((row, i) => {
      const status = done > i ? "done" : done === i ? "current" : "pending";
      if (row.dataset.status === status) return;
      row.dataset.status = status;
      row.firstElementChild.textContent = status === "done" ? "✓" : status === "current" ? "●" : "·";
    });
    if (index >= 6 && done === rows.length && !find(".released")) {
      const target = find(".release");
      target.classList.add("released");
      // Keep the running app in place and patch only the newly shipped feature.
      const next = element(preview(index - 5));
      const app = target.querySelector(".app-window");
      app.dataset.version = next.dataset.version;
      app.querySelector(".browser-bar").replaceWith(next.querySelector(".browser-bar"));
      if (index === 6) {
        app.querySelector(".app-data").replaceWith(next.querySelector(".app-data"));
      } else {
        app.querySelector(".app-heading").after(next.querySelector(".filters"));
      }
    }
  }

  const instruction = t(
    "Suis les spécifications Jira REL-42 et REL-43. Ajoute la carte de suivi et les filtres à Relay, puis ouvre les PR avec leurs tests.",
    "Follow Jira specs REL-42 and REL-43. Add live tracking and status filters to Relay, then open PRs with tests.",
  );

  function prompt() {
    return `<div class="studio-panel prompt">
      <div class="panel-top"><span class="code-symbol">✳</span> Backstage <span>/</span> Cloud agents</div>
      <div class="tickets">
        <div><code>Jira · REL-42</code>${t("Carte de suivi", "Tracking map")}</div>
        <div><code>Jira · REL-43</code>${t("Filtres de livraison", "Delivery filters")}</div>
      </div>
      <div class="instruction"><span aria-hidden="true"></span><span class="spoken">${instruction}</span></div>
      <div class="console-bar">⑂ relay-api <span>→</span> Backstage · AI workflow</div>
    </div>`;
  }

  function typePrompt(progress) {
    const line = find(".instruction span");
    const text = instruction.slice(0, Math.ceil(instruction.length * Math.min(1, progress * 1.23)));
    if (line.textContent !== text) line.textContent = text;
  }

  function workbench(version) {
    const ticket = version ? "REL-43" : "REL-42";
    return `<div class="workbench">
      <div class="studio-panel agents">
        <div class="panel-top">✳ Backstage <span>/</span> ${ticket}</div>
        ${jobs([
          ["API agent", version ? "?status=" : "GET /route"],
          ["UI agent", version ? "Filters.tsx" : "RouteMap.tsx"],
          ["QA agent", "E2E + .NET"],
          [t("PR validée", "PR approved"), version ? "#3" : "#2"],
          ["CI / CD", "rollout v1." + (version + 1)],
        ])}
      </div>
      <div class="release">${preview(version)}</div>
    </div>`;
  }

  const statuses = {
    all: t("Tous", "All"),
    moving: t("En route", "In transit"),
    delivered: t("Livrés", "Delivered"),
  };
  const parcels = [
    { city: "Paris", status: "moving", route: "M32 137L80 97H125L177 45H251L287 19", end: [287,19], at: [154,68] },
    { city: "Lyon", status: "delivered", route: "M32 137L80 97H133L159 123H235L277 81H306", end: [306,81], at: [306,81] },
    { city: "Nantes", status: "moving", route: "M32 137L80 97V62L45 27H17", end: [17,27], at: [80,73] },
  ];

  function routeMap(parcel) {
    return `<div class="route-map">
      <svg viewBox="0 0 330 162" role="img" aria-label="Bordeaux → ${parcel.city}" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <defs>
          <pattern id="road-grid" width="38" height="31" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
            <path d="M0 0H38V31M19 0V31" stroke="#fff" stroke-width="2"/>
          </pattern>
        </defs>
        <rect width="330" height="162" fill="#e1e9ee"/>
        <path d="M0 0h105l-47 41H0ZM330 100l-56 62h56ZM169 162l-31-30-47 30" fill="#b9e2ca"/>
        <rect width="330" height="162" fill="url(#road-grid)"/>
        <path d="M185-15Q126 31 182 74T188 197" stroke="#96c9fd" stroke-width="15"/>
        <path d="M0 137h32l48-40h45l52-52h74l36-26h43M80 162V62L18 0M125 97h8l26 26h76l42-42h53M235 123l48 48" stroke="#fff" stroke-width="7"/>
        <path d="${parcel.route}" stroke="white" stroke-width="8"/>
        <path class="trip-line" d="${parcel.route}" stroke="#3a4bdf" stroke-width="4" pathLength="1"/>
        <g fill="#2836ba" stroke="white" stroke-width="3">
          <circle cx="32" cy="137" r="6"/>
          <circle cx="${parcel.end[0]}" cy="${parcel.end[1]}" r="6"/>
        </g>
        <g transform="translate(${parcel.at.join(" ")})">
          <circle class="trip-marker" r="15" fill="#3946f1" opacity=".22"/>
          <circle r="8" fill="#3a4bdf" stroke="white" stroke-width="3"/>
        </g>
      </svg>
      <strong>Bordeaux → ${parcel.city}</strong>
    </div>`;
  }

  function preview(version) {
    const final = index === last;
    const tabs = Object.entries(statuses).map(([id, label]) =>
      `<button data-filter="${id}" aria-pressed="${id === filter}" ${final ? "" : "disabled"}>${label}</button>`
    ).join("");
    const list = parcels.map((parcel, i) => {
      if (filter !== "all" && parcel.status !== filter) return "";
      return `<button class="shipment" data-parcel="${i}" aria-pressed="${version > 0 && selected === i}" ${final ? "" : "disabled"}>
        <span><small>RL-10${i + 1}</small>${parcel.city}</span>
        <small class="${parcel.status}">${parcel.status === "delivered" ? t("Livré", "Delivered") : statuses.moving}</small>
      </button>`;
    }).join("");
    return `<div class="app-window" data-version="1.${version}">
      <div class="browser-bar"><i></i><i></i><i></i><code>relay.example</code><b>● PROD · v1.${version}</b></div>
      <div class="app-inner">
        <div class="app-heading">
          <strong><span>◩</span> Relay</strong>
          <span>${t("Expéditions", "Shipments")}</span>
        </div>
        ${version >= 2 ? `<div class="filters">${tabs}</div>` : ""}
        <div class="app-data">
          <div class="parcels">${list}</div>
          ${version >= 1 ? routeMap(parcels[selected]) : ""}
        </div>
      </div>
    </div>`;
  }

  function result() {
    return `${preview(2)}
      <div class="result-actions">
        <button data-do="replay">↻ ${t("Rejouer", "Replay")}</button>
        <button data-do="contact" class="demo-primary">${t("Parler de mon projet", "Discuss my project")} ↗</button>
      </div>`;
  }

  stage.addEventListener("click", (event) => {
    const control = event.target.closest("[data-filter], [data-parcel]");
    if (index !== last || !control) return;
    if (control.dataset.filter) {
      filter = control.dataset.filter;
      selected = parcels.findIndex((parcel) => filter === "all" || parcel.status === filter);
    } else {
      selected = Number(control.dataset.parcel);
    }
    const selector = control.dataset.filter ? `[data-filter="${filter}"]` : `[data-parcel="${selected}"]`;
    find(".app-window").replaceWith(element(preview(2)));
    find(selector).focus({ preventScroll: true });
  });
})();
