(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const root = document.documentElement;
  const fr = root.lang === "fr";
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const small = matchMedia("(max-width: 900px)");
  const TURN = Math.PI * 2;

  /* ---------- Enquiry form ---------- */
  const brief = $("#brief");
  if (brief) {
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

  /* ---------- Helpers ---------- */
  // Draws on every frame while the element is near the screen. Under reduced
  // motion it draws once, then again on each call of the returned function.
  function animate(element, draw) {
    let frame = 0;
    let seen = false;
    const loop = (now) => {
      draw(now);
      if (seen && !still.matches) frame = requestAnimationFrame(loop);
    };
    const kick = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    };
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) kick();
    }, { rootMargin: "80px" }).observe(element);
    new ResizeObserver(kick).observe(element);
    still.addEventListener("change", kick);
    return kick;
  }
  function once(element, run, threshold = 0.35) {
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      run();
    }, { threshold }).observe(element);
  }
  function fit(canvas) {
    const ratio = Math.min(devicePixelRatio, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    return { context, width, height };
  }

  /* ---------- Portrait and waves ---------- */
  const portrait = $(".portrait");
  if (portrait) {
    const outline = (time, radius, offset) => {
      const points = Array.from({ length: 8 }, (_, i) => {
        const angle = (i / 8) * TURN;
        const r = radius + 11 * Math.sin(time * 0.7 + i * 1.9 + offset) + 8 * Math.cos(time * 0.5 + i * 3.1 + offset);
        return [200 + Math.cos(angle) * r, 206 + Math.sin(angle) * r];
      });
      const curves = points.map((point, i) => {
        const before = points[(i + 7) % 8];
        const next = points[(i + 1) % 8];
        const after = points[(i + 2) % 8];
        return `C${point[0] + (next[0] - before[0]) / 6} ${point[1] + (next[1] - before[1]) / 6} ${next[0] - (after[0] - point[0]) / 6} ${next[1] - (after[1] - point[1]) / 6} ${next}`;
      });
      return `M${points[0]}${curves.join("")}Z`;
    };
    animate(portrait, (now) => {
      const time = still.matches ? 2 : now / 1000;
      $("#portrait-front").setAttribute("d", outline(time, 176, 0));
      $("#portrait-back").setAttribute("d", outline(time, 186, 1.4));
    });
  }
  $$(".mission, .after").forEach((section, index) => {
    section.insertAdjacentHTML("afterbegin", '<svg class="wave" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true"><path/></svg>');
    const wave = section.firstElementChild;
    const offset = index * 2.1;
    animate(wave, (now) => {
      const time = still.matches ? 2 : now / 1000;
      let line = "M0 71";
      for (let x = 0; x <= 1200; x += 40) {
        line += `L${x} ${(36 + 16 * Math.sin(x * 0.0062 + time * 0.55 + offset) + 11 * Math.sin(x * 0.0135 - time * 0.4 + offset * 2)).toFixed(1)}`;
      }
      wave.firstElementChild.setAttribute("d", `${line}L1200 71Z`);
    });
  });

  /* ---------- Peaksys: the list of portal elements becomes a graph and a card ---------- */
  const list = $(".portal-list");
  if (list) setupPortal(list);

  function setupPortal(list) {
    const portal = document.createElement("div");
    portal.className = "portal";
    portal.innerHTML = '<div class="graph"><canvas aria-hidden="true"></canvas></div><div class="card"></div>';
    const graph = portal.firstElementChild;
    const card = portal.lastElementChild;
    const canvas = graph.firstElementChild;

    const nodes = $$("li", list).map((item, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "node";
      button.classList.toggle("main", "main" in item.dataset);
      button.textContent = $("h3", item).textContent;
      button.addEventListener("click", () => select(node));
      graph.append(button);
      const node = {
        id: item.dataset.id,
        main: "main" in item.dataset,
        html: item.innerHTML,
        button,
        x: 0.5 + 0.34 * Math.cos(i * 2.4),
        y: 0.5 + 0.34 * Math.sin(i * 2.4),
        vx: 0, vy: 0, halfWidth: 0, halfHeight: 0, opacity: 0, shown: false,
      };
      return node;
    });
    const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
    const links = $$("li", list).flatMap((item) =>
      (item.dataset.to ?? "").split(" ").filter(Boolean).map((to) => [byId[item.dataset.id], byId[to]]));
    const neighbours = (node) => links.flatMap(([a, b]) => (a === node ? [b] : b === node ? [a] : []));
    list.replaceWith(portal);

    let current = byId.shepherd;
    let width = 1;
    let height = 1;
    let heat = 1;

    const isShown = (node) => !small.matches || node.main || node === current || neighbours(current).includes(node);
    const measure = () => {
      const w = graph.clientWidth;
      const h = graph.clientHeight;
      if (!w) return;
      for (const node of nodes) {
        node.x *= w / width;
        node.y *= h / height;
        node.halfWidth = node.button.offsetWidth / 2;
        node.halfHeight = node.button.offsetHeight / 2;
      }
      width = w;
      height = h;
      heat = 1;
    };
    const keepInside = (node) => {
      node.x = Math.max(node.halfWidth + 12, Math.min(width - node.halfWidth - 12, node.x));
      node.y = Math.max(node.halfHeight + 12, Math.min(height - node.halfHeight - 12, node.y));
    };
    const step = () => {
      const shown = nodes.filter((node) => node.shown);
      const pairs = shown.flatMap((a, i) => shown.slice(i + 1).map((b) => [a, b]));
      for (const node of shown) {
        const pull = node === current ? 0.02 : small.matches ? 0.004 : 0.0015;
        node.vx = (width / 2 - node.x) * pull;
        node.vy = (height / 2 - node.y) * pull * 1.4;
      }
      for (const [a, b] of pairs) {
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const distance = Math.hypot(dx, dy);
        const push = Math.min(6, (width * (small.matches ? 5 : 11)) / ((dx * dx) / (small.matches ? 0.6 : 1.25) + dy * dy * 2 + 60));
        a.vx -= (dx / distance) * push;
        a.vy -= (dy / distance) * push;
        b.vx += (dx / distance) * push;
        b.vy += (dy / distance) * push;
      }
      for (const [a, b] of links) {
        if (!a.shown || !b.shown) continue;
        const near = a === current || b === current;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 1;
        const pull = (distance - width * (near ? 0.22 : 0.26)) * (near ? 0.02 : 0.01);
        a.vx += (dx / distance) * pull;
        a.vy += (dy / distance) * pull;
        b.vx -= (dx / distance) * pull;
        b.vy -= (dy / distance) * pull;
      }
      for (const node of shown) {
        node.x += node.vx * heat;
        node.y += node.vy * heat;
      }
      // Labels never overlap: push them apart along the shorter way.
      for (let pass = 0; pass < 6; pass++) {
        for (const [a, b] of pairs) {
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const overX = a.halfWidth + b.halfWidth + 10 - Math.abs(dx);
          const overY = a.halfHeight + b.halfHeight + 8 - Math.abs(dy);
          if (overX <= 0 || overY <= 0) continue;
          if (overX * 0.5 < overY) {
            const shift = Math.sign(dx) * overX * 0.3;
            a.x -= shift;
            b.x += shift;
          } else {
            const shift = Math.sign(dy) * overY * 0.3;
            a.y -= shift;
            b.y += shift;
          }
        }
        shown.forEach(keepInside);
      }
      heat *= 0.985;
    };
    const settle = () => { for (let i = 0; i < 280; i++) step(); };

    const kick = animate(graph, (now) => {
      if (heat > 0.02) step();
      const { context } = fit(canvas);
      context.lineCap = "round";
      context.fillStyle = "#fff";
      for (const node of nodes) {
        node.opacity += ((node.shown ? 1 : 0) - node.opacity) * (still.matches ? 1 : 0.12);
        node.button.style.transform = `translate(${node.x - node.halfWidth}px, ${node.y - node.halfHeight}px)`;
      }
      for (const [a, b] of links) {
        const opacity = Math.min(a.opacity, b.opacity);
        if (opacity < 0.03) continue;
        const active = a === current || b === current;
        const bend = 0.12 + (still.matches ? 0 : 0.03 * Math.sin(now / 1400 + a.x / 90));
        const midX = (a.x + b.x) / 2 - (b.y - a.y) * bend;
        const midY = (a.y + b.y) / 2 + (b.x - a.x) * bend;
        context.globalAlpha = opacity * (active ? 1 : 0.45);
        context.strokeStyle = active ? "#ffd21f" : "#9bf0e1";
        context.lineWidth = active ? 4 : 1.5;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.quadraticCurveTo(midX, midY, b.x, b.y);
        context.stroke();
        if (!active || still.matches) continue;
        let along = (now / 2600 + a.x / 500) % 1;
        if (a !== current) along = 1 - along;
        const rest = 1 - along;
        context.beginPath();
        context.arc(
          rest * rest * a.x + 2 * rest * along * midX + along * along * b.x,
          rest * rest * a.y + 2 * rest * along * midY + along * along * b.y,
          4.5, 0, TURN);
        context.fill();
      }
      context.globalAlpha = 1;
    });

    // Shepherd's card replays a run before and after the rewrite, at the true
    // ratio of the two: 48 hours against 1.
    const percent = new Intl.NumberFormat(root.lang, { style: "percent" });
    let raceFrame = 0;
    let raceHours = 0;
    let visible = false;
    const paintRace = () => {
      for (const lane of $$(".lane", card)) {
        const { context, width: w, height: h } = fit($("canvas", lane));
        const progress = Math.min(1, raceHours / Number(lane.dataset.hours));
        const cell = w / 100;
        const radius = Math.min(cell * 0.42, h * 0.036);
        for (const reached of [false, true]) {
          context.fillStyle = reached ? "#ffd21f" : "#2c7a70";
          context.beginPath();
          for (let i = 0; i < 1000; i++) {
            const column = Math.floor(i / 10);
            const row = i % 10;
            const front = progress * 104 - 2 + 2 * Math.sin(row * 0.9 + raceHours * 5);
            if ((progress >= 1 || (progress > 0 && column < front)) !== reached) continue;
            const x = (column + 0.5) * cell;
            const y = ((row + 0.5) * h) / 10;
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, TURN);
          }
          context.fill();
        }
        $("[data-progress]", lane).textContent = progress >= 1 ? (fr ? "Terminé" : "Done") : percent.format(Math.floor(progress * 100) / 100);
      }
    };
    const race = () => {
      const start = performance.now();
      const run = (now) => {
        raceHours = still.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 3200));
        paintRace();
        if (raceHours < 1) raceFrame = requestAnimationFrame(run);
      };
      raceFrame = requestAnimationFrame(run);
    };

    function select(node) {
      current = node;
      for (const other of nodes) {
        const before = other.shown;
        other.shown = isShown(other);
        other.button.classList.toggle("off", !other.shown);
        other.button.setAttribute("aria-pressed", String(other === current));
        if (other.shown && !before && other !== current && width > 1) {
          other.x = current.x + Math.random() * 40 - 20;
          other.y = current.y + Math.random() * 40 - 20;
        }
      }
      heat = 1;
      if (still.matches) settle();
      kick();
      cancelAnimationFrame(raceFrame);
      card.innerHTML = node.html;
      card.scrollTop = 0;
      if (node.id === "shepherd") {
        card.append($("#race").content.cloneNode(true));
        raceHours = 0;
        paintRace();
        if (visible) race();
        return;
      }
      const title = document.createElement("strong");
      title.textContent = fr ? "Relié à" : "Linked to";
      const linked = document.createElement("div");
      linked.className = "linked";
      for (const neighbour of neighbours(node)) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = neighbour.button.textContent;
        button.addEventListener("click", () => {
          select(neighbour);
          neighbour.button.focus({ preventScroll: true });
        });
        linked.append(button);
      }
      card.append(title, linked);
    }

    select(current);
    measure();
    settle();
    once(card, () => {
      visible = true;
      if (current.id === "shepherd") race();
    });
    const refresh = () => {
      measure();
      for (const node of nodes) {
        node.shown = isShown(node);
        node.button.classList.toggle("off", !node.shown);
      }
      if (still.matches) settle();
      kick();
      paintRace();
    };
    new ResizeObserver(refresh).observe(graph);
    document.fonts.ready.then(refresh);
  }

  /* ---------- HelloWork: the interview plays by itself while it is on screen ---------- */
  const talk = $(".talk");
  if (talk) setupTalk(talk, $(".voices"));

  function setupTalk(talk, canvas) {
    const lines = $(".lines", talk);
    const speaking = [0, 0];
    const level = [0, 0];
    let seen = false;
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }).observe(talk);

    const pause = async (duration) => {
      for (let waited = 0; waited < duration; waited += 50) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        while (!seen) await new Promise((resolve) => setTimeout(resolve, 150));
      }
    };
    if (!still.matches) {
      const turns = [...lines.children];
      lines.replaceChildren();
      once(talk, async () => {
        for (const turn of turns) {
          const speaker = Number(turn.classList.contains("student"));
          const words = turn.textContent.trim().split(/\s+/).map((word) => {
            const span = document.createElement("span");
            span.textContent = word;
            return span;
          });
          turn.replaceChildren(...words.flatMap((word) => [word, " "]));
          lines.append(turn);
          lines.animate(
            [{ transform: `translateY(${turn.offsetHeight + 10}px)` }, { transform: "none" }],
            { duration: 450, easing: "cubic-bezier(.2, .9, .3, 1)" });
          speaking[speaker] = 1;
          for (const word of words) {
            word.className = "said";
            await pause(100);
          }
          speaking[speaker] = 0;
          await pause(speaker ? 650 : 1000);
        }
      }, 0.3);
    }

    // Two liquid shapes. Each one swells while its speaker talks.
    const count = 16;
    const drops = new Float32Array(count * 4);
    liquid(canvas, count, (time) => {
      const box = talk.getBoundingClientRect();
      const origin = canvas.getBoundingClientRect();
      const size = Math.min(box.width * 0.19, 104);
      for (let speaker = 0; speaker < 2; speaker++) {
        level[speaker] += (speaking[speaker] - level[speaker]) * 0.09;
        const x = box.left - origin.left + box.width * (speaker ? 0.75 : 0.25);
        const y = box.top - origin.top + (small.matches ? 100 : 122);
        const radius = size * (0.84 + 0.16 * level[speaker]);
        for (let i = 0; i < 8; i++) {
          const voice = level[speaker] * (0.5 + 0.5 * Math.sin(time * 7.5 + i * 2.3 + speaker)) * (0.6 + 0.4 * Math.sin(time * 3.1 + i * 1.7));
          const angle = ((i - 1) / 7) * TURN + time * (speaker ? -0.14 : 0.12);
          const distance = i ? radius * (0.56 + 0.05 * Math.sin(time * 0.9 + i * 1.7 + speaker) + 0.36 * voice) : 0;
          drops.set([
            x + Math.cos(angle) * distance,
            y + Math.sin(angle) * distance,
            radius * (i ? 0.3 + 0.05 * Math.sin(i * 4.1 + speaker) : 0.58),
            speaker,
          ], (speaker * 8 + i) * 4);
        }
      }
      return drops;
    });
  }

  // Draws drops that merge into each other. Without WebGL the canvas stays empty.
  function liquid(canvas, count, place) {
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl?.getExtension("OES_standard_derivatives")) return;
    const program = gl.createProgram();
    const sources = [
      [gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"],
      [gl.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives:enable
precision highp float;
uniform vec2 size;
uniform float ratio;
uniform vec4 drops[${count}];
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / ratio;
  float field = 0., second = 0.;
  vec2 slope = vec2(0.);
  for (int i = 0; i < ${count}; i++) {
    vec2 away = p - drops[i].xy;
    float d = dot(away, away) + 1.;
    float v = drops[i].z * drops[i].z / d;
    v *= v;
    field += v;
    second += drops[i].w * v;
    slope -= away / d * v;
  }
  float hue = smoothstep(.42, .58, second / field);
  field = min(field, 3.);
  float width = fwidth(field) + .0001;
  float alpha = smoothstep(1. - width, 1. + width, field);
  vec3 color = mix(vec3(.10, .32, .92), vec3(1., .36, .16), hue);
  vec2 n = normalize(slope + .0001);
  float rim = 1. - smoothstep(1., 2.4, field);
  color = mix(color, color * .74, rim * smoothstep(0., 1., n.y));
  color = mix(color, mix(color, vec3(1.), .42), rim * smoothstep(.2, 1., -n.y * .8 - n.x * .5));
  gl_FragColor = vec4(color * alpha, alpha);
}`],
    ];
    for (const [type, source] of sources) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const [size, ratio, drops] = ["size", "ratio", "drops"].map((name) => gl.getUniformLocation(program, name));
    animate(canvas, (now) => {
      // The shapes are soft, so a lower resolution is enough.
      const scale = Math.min(devicePixelRatio, 2) * 0.6;
      const width = Math.round(canvas.clientWidth * scale);
      const height = Math.round(canvas.clientHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(size, width, height);
      gl.uniform1f(ratio, scale);
      gl.uniform4fv(drops, place(still.matches ? 8 : now / 1000));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  /* ---------- Royal Canin: the bag goes through six steps ---------- */
  const pack = $(".pack");
  if (pack) setupPack(pack, $(".flow"), $(".regions"));

  function setupPack(pack, flow, regions) {
    const markets = $$("button", regions);
    const state = fr ? ["Fait", "En cours", "À venir"] : ["Done", "In progress", "To do"];
    const steps = $$("li", flow).map((item) => {
      const button = document.createElement("button");
      button.type = "button";
      const name = document.createElement("span");
      name.textContent = item.textContent;
      button.append(name, document.createElement("span"));
      item.replaceChildren(button);
      return button;
    });
    const TRANSLATION = 3;
    const LABEL = 4;
    let market = markets[0];
    let step = 0;
    let run = 0;

    $("#kibbles").innerHTML = Array.from({ length: 14 }, (_, i) =>
      `<g class="kibble"><circle r="${13 + (i % 3) * 4}" fill="none" stroke="#c4354b" stroke-width="${9 + (i % 3) * 2}"/></g>`).join("");
    const write = ({ dataset }) => {
      for (const [selector, text] of [[".pack-name", dataset.name], [".pack-weight", dataset.weight], [".pack-label", dataset.label]]) {
        for (const element of $$(selector, pack)) element.textContent = text;
      }
    };
    const choose = (next) => {
      market = next;
      markets.forEach((button) => button.setAttribute("aria-pressed", String(button === market)));
    };
    const show = (next) => {
      step = next;
      steps.forEach((button, i) => {
        pack.classList.toggle(`s${i}`, i <= step);
        button.classList.toggle("done", i < step);
        button.lastElementChild.textContent = state[i < step ? 0 : i === step ? 1 : 2];
        if (i === step) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      $$(".kibble", pack).forEach((kibble, i) => {
        const angle = i * 2.4 + step * 0.5;
        const distance = 265 + (i % 4) * 34;
        kibble.style.transform = `translate(${320 + Math.cos(angle) * distance * 1.02}px, ${300 + Math.sin(angle) * distance * 0.98}px)`;
      });
      write(step < TRANSLATION ? markets[0] : market);
    };
    const play = async () => {
      const mine = ++run;
      const wait = async (duration) => {
        await new Promise((resolve) => setTimeout(resolve, duration));
        return mine === run;
      };
      for (let i = 0; i < steps.length; i++) {
        show(i);
        if (i === TRANSLATION) {
          for (const other of [...markets.filter((button) => button !== market), market]) {
            write(other);
            if (!(await wait(650))) return;
          }
        }
        if (!(await wait(i === TRANSLATION ? 300 : 1500))) return;
      }
    };

    regions.hidden = false;
    choose(market);
    show(still.matches ? steps.length - 1 : 0);
    new IntersectionObserver(([entry]) => pack.classList.toggle("in-view", entry.isIntersecting)).observe(pack);
    if (!still.matches) once(pack, () => { if (!run) play(); });
    steps.forEach((button, i) => button.addEventListener("click", () => {
      if (!i && !still.matches) return play();
      run++;
      show(i);
    }));
    markets.forEach((button) => button.addEventListener("click", () => {
      run++;
      choose(button);
      show(Math.max(step, LABEL));
    }));
  }

  /* ---------- Over 9,000: the scene from Dragon Ball Z ---------- */
  // YouTube is contacted only once the visitor asks for the video.
  const video = $(".over");
  function openVideo() {
    if ($(".video")) return;
    const dialog = document.createElement("dialog");
    dialog.className = "video";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = fr ? "Fermer" : "Close";
    close.addEventListener("click", () => dialog.close());
    const frame = document.createElement("iframe");
    frame.title = "It’s over 9000! (Dragon Ball Z)";
    frame.allow = "autoplay; encrypted-media; fullscreen";
    frame.src = `https://www.youtube-nocookie.com/embed/${new URL(video.href).searchParams.get("v")}?autoplay=1&rel=0`;
    dialog.append(close, frame);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  if (video) {
    document.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || !event.target.closest(".over")) return;
      event.preventDefault();
      openVideo();
    });
    let typed = "";
    document.addEventListener("keydown", (event) => {
      if (event.key.length > 1 || document.querySelector("dialog[open]") || event.target.closest("input, textarea")) return;
      typed = (typed + event.key).slice(-4);
      if (typed === "9000") openVideo();
    });
  }
})();
