window.tagFields = function (text) {
  const start = performance.now(),
    w = window.crfWeights,
    tags = ["F", "S", "V"];
  const paths = text
    .split(/[;|\t\n]+/)
    .filter((x) => x.trim())
    .map((row) => {
      const words = row.match(/[:=]|[^\s:=]+/g) || [];
      let scores = { start: 0 };
      const back = [];
      for (const word of words) {
        const shape = /^[:=]$/.test(word)
          ? "sep"
          : /\d/.test(word)
            ? "digit"
            : "word";
        const next = {},
          prev = {};
        for (const y of tags) {
          next[y] = -Infinity;
          for (const [x, prefix] of Object.entries(scores)) {
            const score = prefix + w[x + y] + w[shape + y];
            if (score > next[y]) {
              next[y] = score;
              prev[y] = x;
            }
          }
        }
        scores = next;
        back.push(prev);
      }
      let state = tags.reduce((a, b) => (scores[a] >= scores[b] ? a : b));
      const path = [];
      for (let i = words.length - 1; i >= 0; i--) {
        path.push([words[i], state]);
        state = back[i][state];
      }
      return path.reverse();
    });
  return {
    ms: performance.now() - start,
    legend: "F field, S separator, V value",
    paths,
  };
};
// Mermaid supplies node coordinates and paths. Patch its static output with
// accessible controls and per-claim evidence, without evaluating user markup.
let selectedStage = "amounts";
window.diagram = function diagram(stages, costs, r, text) {
  const { nodes, paths, view } = window.flowLayout;
  const { trace, c, output } = r;
  const host = $("pipeline");
  host.replaceChildren();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", view);
  svg.setAttribute("aria-label", "Claim processing flow");
  svg.innerHTML =
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#55897e"/></marker></defs>';
  host.append(svg);
  const labelList = trace.map((t) => t.source);
  const seq = window.tagFields(text);
  const lines = c.lines.map((l) => ({ code: l.code, paid: l.paid ?? null }));
  const total =
    lines.length && lines.every((l) => Number.isInteger(l.paid))
      ? lines.reduce((a, x) => a + x.paid, 0)
      : null;
  const definition = {
    source: [
      "Portal text",
      1,
      "O(n)",
      text,
      { characters: text.length, lines: text.split("\n").length },
    ],
    clean: [
      "Label cleanup",
      1,
      "O(n)",
      labelList,
      trace.map((t) => [t.normalized, t.repaired]),
    ],
    split: [
      "Field boundaries",
      1,
      "O(n)",
      text,
      trace.map((t) => [t.segment, t.source, t.scope]),
    ],
    dice: [
      "Dice · trigrams",
      1,
      costs[1][1],
      labelList,
      trace.map((t) => [t.source, t.closest, t.percent]),
    ],
    edit: [
      "Levenshtein",
      1,
      "O(uDL²)",
      trace.filter((t) => t.percent < 100),
      trace
        .filter((t) => t.percent < 100)
        .map((t) => t.evidence || t.problem || "Unconfirmed"),
    ],
    crf: ["CRF · Viterbi", 1, "O(TK²)", text, seq],
    mapped: ["Field mapping", 1, "O(m)", trace, c],
    amounts: [
      "Reconcile cents",
      2,
      "O(p)",
      lines,
      {
        knownTotal: total,
        claim: c.paid,
        delta: total == null || c.paid == null ? null : c.paid - total,
      },
    ],
    status: ["Denial & status", 2, "O(p + n)", c, output.issues_found],
    scope: [
      "Exclude check",
      2,
      "O(m)",
      trace.filter((t) => t.field === "check"),
      "Payment check excluded from claim total",
    ],
    route: ["Route & note", 3],
    validate: [
      "Output checks",
      3,
      "O(n)",
      output,
      {
        noteLength: output.note.length,
        withinLimit: output.note.length <= 480,
        issues: Array.isArray(output.issues_found),
        routePresent: !!output.follow_up_reason,
      },
    ],
    result: ["Biller JSON", 3, "O(n)", c, output],
    review: [
      "Disposition",
      3,
      "O(1)",
      output.issues_found,
      output.follow_up_reason,
    ],
    lint: ["Text-lint", 0],
    kev: ["Kev · local", 4],
    jev: ["Jev · Gateway", 5],
    llm: ["LLM fallback", 6],
  };
  const edges = [];
  for (const [id, d] of paths) {
    const [, from, to] = id.split("_");
    const line = document.createElementNS(svg.namespaceURI, "path");
    line.setAttribute("d", d);
    line.setAttribute("marker-end", "url(#arrow)");
    line.classList.add("wire");
    if (
      ["kev", "jev", "llm", "lint", "crf"].includes(from) ||
      ["kev", "jev", "llm", "lint", "crf"].includes(to)
    )
      line.classList.add("optional");
    svg.append(line);
    edges.push({ from, to, line });
  }
  const controls = {};
  function emphasize(id) {
    const adjacent = new Set([id]);
    for (const { from, to, line } of edges) {
      const active = from === id || to === id;
      line.classList.toggle("lit", active);
      if (active) {
        adjacent.add(from);
        adjacent.add(to);
      }
    }
    for (const [key, b] of Object.entries(controls))
      b.classList.toggle("neighbor", adjacent.has(key));
  }
  for (const [id, x, y] of nodes) {
    const [name, i, complexity, input = stages[i][2], out = stages[i][3]] =
      definition[id];
    const b = document.createElement("button");
    controls[id] = b;
    const box = document.createElementNS(svg.namespaceURI, "foreignObject");
    for (const [key, value] of Object.entries({
      x: x - 116,
      y: y - 42,
      width: 232,
      height: 84,
    }))
      box.setAttribute(key, value);
    box.append(b);
    svg.append(box);
    b.dataset.node = id;
    b.setAttribute("aria-controls", "stage");
    const small = document.createElement("small");
    const time =
      id === "crf"
        ? seq.ms.toFixed(2) + " ms · advisory"
        : i === 1 && id !== "mapped"
          ? "In parse"
          : i === 2 && id !== "amounts"
            ? "In rules"
            : i === 3 && id !== "route"
              ? "Local"
              : stages[i][1];
    b.textContent = name;
    small.textContent = time + " · " + (complexity || costs[i][1]);
    b.append(small);
    b.className =
      i === 0 || i >= 4
        ? i < 5 && stages[i][1].startsWith("Recorded")
          ? "recorded"
          : "skipped"
        : id === "crf"
          ? "recorded"
          : "local";
    if (id === "review" && output.issues_found.length)
      b.className = "attention";
    b.onmouseenter = b.onfocus = () => emphasize(id);
    b.onmouseleave = b.onblur = () => emphasize(selectedStage);
    b.onclick = () => {
      selectedStage = id;
      emphasize(id);
      for (const [key, node] of Object.entries(controls))
        node.setAttribute("aria-pressed", String(key === id));
      $("estimate").textContent =
        name +
        " · " +
        (complexity || costs[i][1]) +
        " · " +
        (id === "crf"
          ? "Separate boundary check. Trained on synthetic label/value pairs. Does not override routing."
          : costs[i][2]);
      $("stage").replaceChildren();
      for (const [key, value] of [
        ["Input", input],
        ["Output", out],
      ]) {
        const div = document.createElement("div"),
          pre = document.createElement("pre");
        const raw = typeof value === "string" ? value : JSON.stringify(value);
        div.textContent =
          key +
          " · " +
          (value == null ? 0 : new TextEncoder().encode(raw).length) +
          " B";
        pre.textContent =
          value == null
            ? "—"
            : typeof value === "string"
              ? value
              : JSON.stringify(value, null, 2);
        div.append(pre);
        $("stage").append(div);
      }
    };
  }
  controls[selectedStage].click();
};
