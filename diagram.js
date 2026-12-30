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
    paths,
  };
};
// Mermaid supplies node coordinates and paths. Patch its static output with
// accessible controls and per-claim evidence, without evaluating user markup.
let selectedStage = "amounts";
window.diagram = function diagram(
  stages,
  costs,
  r,
  text,
  seq,
  review,
  independentVote,
  aliases,
) {
  const { nodes, paths, view } = window.flowLayout;
  const { trace, c, output } = r;
  const host = $("pipeline");
  host.replaceChildren();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", view);
  svg.setAttribute("aria-label", "Claim processing flow");
  svg.innerHTML =
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#55897e"/></marker></defs>';
  host.append(svg);
  const {
    source,
    parts,
    labels: cleaned,
    parseIssues,
    rules: ruleCalls,
    validation,
  } = r.calls;
  const checks = trace.filter((t) => t.field === "check");
  // Rule functions append to an issue list. Preserve the pre-call state and
  // distinguish the appended issues from the inspector's explanatory math.
  const inputs = (rule) => ({ claim: c, previousIssues: rule.previousIssues });
  const definition = {
    source: ["Portal text", 1, "O(n)", text, source],
    split: ["Field boundaries", 1, "O(n)", source.text, parts],
    clean: [
      "Label cleanup",
      1,
      "O(n)",
      parts
        .filter((x) => x.label)
        .map(({ segment, label }) => ({ segment, label })),
      cleaned,
    ],
    dice: ["Dice · trigrams", 1, "O(a + b)"],
    edit: ["Levenshtein", 1, "O(a × b)"],
    crf: ["CRF · Viterbi", 1, "O(TK²)", text, seq.paths],
    mapped: [
      "Field mapping",
      1,
      costs[1][1],
      { parts, labels: cleaned, aliases },
      { decisions: trace, claimInCents: c, issues: parseIssues },
    ],
    amounts: [
      "Reconcile cents",
      2,
      "O(p + e)",
      inputs(ruleCalls.money),
      {
        addedIssues: ruleCalls.money.issues,
        explanation: ruleCalls.money.evidence,
      },
    ],
    status: [
      "Denial & status",
      2,
      "O(p + n)",
      inputs(ruleCalls.status),
      { addedIssues: ruleCalls.status.issues },
    ],
    scope: [
      "Exclude check",
      2,
      "O(m)",
      trace.map(({ field, rawValue, segment }) => ({
        field,
        rawValue,
        segment,
      })),
      { excludedSegments: checks.map((x) => x.segment) },
    ],
    route: ["Route & note", 3, "O(n)", r.calls.routeInput, output],
    validate: ["Output checks", 3, "O(n)", output, validation],
    result: [
      "Biller JSON",
      3,
      "O(n)",
      { output, validation },
      JSON.stringify(output, null, 2),
    ],
    review: [
      "Disposition",
      3,
      "O(1)",
      {
        reason: output.follow_up_reason,
        date: output.follow_up_date,
        issueCount: output.issues_found.length,
        independentVote,
      },
      {
        reviewNow: Boolean(review),
        queue: output.follow_up_reason,
        date: output.follow_up_date,
      },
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
      id === "edit" || id === "dice"
        ? r.calls[id].length + " calls"
        : id === "status" || id === "amounts"
          ? duration(r.calls.rules[id === "status" ? "status" : "money"].ms)
          : id === "crf"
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
      (id === "edit" || id === "dice") && !r.calls[id].length
        ? "skipped"
        : i === 0 || i >= 4
          ? i < 5 && stages[i][1].startsWith("Recorded")
            ? "recorded"
            : "skipped"
          : id === "crf"
            ? "recorded"
            : "local";
    if (id === "review" && review) b.className = "attention";
    b.onmouseenter = b.onfocus = () => emphasize(id);
    b.onmouseleave = b.onblur = () => emphasize(selectedStage);
    b.onclick = () => {
      selectedStage = id;
      $("execution").textContent = small.textContent;
      emphasize(id);
      for (const [key, node] of Object.entries(controls))
        node.setAttribute("aria-pressed", String(key === id));
      $("stage").replaceChildren();
      if (id === "edit" || id === "dice") return inspectPairs(id, r.calls);
      const notes = {
        source:
          "Normalize Unicode, limit input to 32,000 code units and report damaged text.",
        clean: "Normalize spelling and spaces in each field label.",
        split: "Split into label and value. Preserve unreadable segments.",
        crf:
          "Predict F field, S separator, V value tags for " +
          seq.paths.reduce((n, x) => n + x.length, 0) +
          " tokens and 3 tags. This advisory prediction cannot change the result.",
        mapped:
          "Map " +
          trace.length +
          " fields to a claim and procedures. Review uncertain labels against independent totals.",
        amounts:
          "Only paid and finalized claims qualify. Missing values or ambiguous fields can block comparison. e counts earlier issues.",
        status:
          "Read statuses and denial reasons. Ignore only denied J3590 procedures.",
        scope: "Exclude bulk checks from the single-claim total.",
        route: "Apply routing policy and build the biller note.",
        validate: "Check the issue strings, queue, follow-up date and note.",
        result: "Format the final JSON for the biller.",
        review: "Show the destination and follow-up date.",
        lint: "Offline writing check. Flags do not determine payment status.",
        kev: out?.batch
          ? "Kev " +
            (out.batch.routeAudit === "yes" ? "accepted" : "challenged") +
            " the original proposal. Its route " +
            (out.batch.routeMatchesReference ? "matches" : "differs from") +
            " the synthetic reference. The vote also covers the date. It cannot prove an arithmetic error."
          : independentVote
            ? "Historical independent route only. No batch audit recorded."
            : "No stored vote for edited text.",
        jev: "Optional remote audit in the local runner. The browser sends nothing.",
        llm: "Optional explanation when judges disagree in the local runner.",
      };
      $("estimate").textContent =
        name + " · " + (complexity || costs[i][1]) + " · " + notes[id];
      if ((i === 0 || i >= 4) && typeof out === "string") {
        $("stage").textContent = "No call · no input or output. " + out;
        return;
      }
      for (const [key, value] of [
        ["Input", input],
        ["Output", out],
      ]) {
        const div = document.createElement("div"),
          pre = document.createElement("pre");
        const raw = typeof value === "string" ? value : JSON.stringify(value);
        const recorded = ["kev", "lint"].includes(id) && out?.batch;
        div.textContent = recorded
          ? (key === "Input" ? "Reconstructed input" : "Recorded summary") +
            " · " +
            (key === "Input" ? out.requestBytes : out.responseBytes) +
            " B on original call"
          : value == null
            ? key + " · no call"
            : key +
              " · displayed " +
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

// One row per actual comparison; display the closest pair first for convenience.
function inspectPairs(id, calls) {
  const edit = id === "edit";
  const host = $("stage");
  const op = edit ? "Levenshtein" : "Dice";
  const pairs = calls[id]
    .slice()
    .sort((x, y) => (edit ? x.distance - y.distance : y.score - x.score));
  if (!pairs.length) {
    $("estimate").textContent = op + " · 0 calls";
    host.textContent = edit
      ? "No inferred label needed a spelling check. Try example 6."
      : "No field labels were parsed.";
    return;
  }
  const picker = document.createElement("select");
  picker.setAttribute("aria-label", "Compared strings");
  const detail = document.createElement("div");
  const label = document.createElement("label");
  label.textContent =
    op + " · " + pairs.length + (edit ? " calls" : " Dice comparisons");
  pairs.forEach(({ a, b, distance, score }, i) => {
    picker.add(
      new Option(
        a +
          " ↔ " +
          b +
          "  ·  " +
          (edit ? distance : (100 * score).toFixed(2) + "%"),
        i,
      ),
    );
  });
  const focus = calls.edit[0]?.a;
  if (focus)
    picker.selectedIndex = Math.max(
      0,
      pairs.findIndex((p) => p.a === focus),
    );
  function paint() {
    const { a, b, shared, left, right, score, distance } =
      pairs[picker.selectedIndex];
    const cells = a.length * b.length;
    $("estimate").textContent = edit
      ? "Levenshtein · Minimum single-character edits"
      : "Dice · Shared three-character groups";
    detail.replaceChildren();
    for (const [title, value] of [
      ["String A", a],
      ["String B", b],
      [
        edit ? "Distance" : "Similarity",
        edit ? distance : (score * 100).toFixed(2) + "%",
      ],
    ]) {
      const dl = document.createElement("div"),
        data = document.createElement("strong");
      dl.className = "operand";
      data.textContent = String(value);
      dl.append(title, data);
      detail.append(dl);
    }
    const info = document.createElement("p");
    info.textContent = edit
      ? "One call: " +
        a.length +
        " × " +
        b.length +
        " = " +
        cells +
        " matrix cells. Time O(a × b), memory O(b), where a and b are the two string lengths. Each insertion, deletion or substitution costs 1."
      : "2 × " +
        shared +
        " shared groups / (" +
        left +
        " + " +
        right +
        ") = " +
        score.toFixed(4) +
        ". One call takes O(a + b) for strings of lengths a and b with hash sets.";
    detail.append(info);
    const total = document.createElement("small");
    total.textContent = edit
      ? "All calls: " +
        pairs.reduce((n, x) => n + x.a.length * x.b.length, 0) +
        " matrix cells. Field checks are separate."
      : "The matching step ranks labels by this score. It does not assign a probability.";
    detail.append(total);
    if (edit) detail.append(explainDistance(a, b));
    else {
      const groups = document.createElement("p"),
        other = grams(b);
      groups.textContent =
        "Shared trigrams (· marks a space) " +
        ([...grams(a)]
          .filter((g) => other.has(g))
          .map((g) => g.replaceAll(" ", "·"))
          .join("  /  ") || "none");
      detail.append(groups);
    }
  }
  picker.onchange = paint;
  host.append(label, picker, detail);
  paint();
}
// Replay one minimum-cost alignment. The displayed steps are a reconstruction,
// not a second tool call and not a mutation of the user's text.
function explainDistance(a, b) {
  const grid = editGrid(a, b),
    steps = [];
  let i = a.length,
    j = b.length;
  while (i || j) {
    const cost = grid[i][j];
    if (i && j && cost === grid[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1])) {
      i--;
      j--;
      if (a[i] !== b[j]) steps.push({ i, j, drop: 1, add: 1, verb: "Replace" });
    } else if (i && cost === grid[i - 1][j] + 1) {
      i--;
      steps.push({ i, j, drop: 1, add: 0, verb: "Delete" });
    } else {
      j--;
      steps.push({ i, j, drop: 0, add: 1, verb: "Insert" });
    }
  }
  const box = document.createElement("div");
  box.className = "walk";
  if (!steps.length) {
    box.textContent = "Identical strings. No edits.";
    return box;
  }
  steps.reverse();
  const heading = document.createElement("span"),
    before = document.createElement("code"),
    after = document.createElement("code");
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = 1;
  slider.max = steps.length;
  slider.value = 1;
  slider.setAttribute("aria-label", "Edit step");
  function paint() {
    const { i, j, drop, add, verb } = steps[slider.value - 1];
    const left = b.slice(0, j),
      right = a.slice(i + drop);
    const old = a.slice(i, i + drop),
      next = b.slice(j, j + add);
    const quote = (t) => "“" + t.replaceAll(" ", "·") + "”";
    heading.textContent =
      slider.value +
      " / " +
      steps.length +
      " · " +
      verb +
      " " +
      (drop ? quote(old) : "") +
      (drop && add ? " with " : "") +
      (add ? quote(next) : "") +
      " at position " +
      (j + 1);
    for (const [node, s] of [
      [before, old],
      [after, next],
    ]) {
      const mark = document.createElement("mark");
      mark.textContent = s || "│";
      node.replaceChildren(left, mark, right);
    }
  }
  slider.oninput = paint;
  box.append(heading, before, after);
  if (steps.length > 1) box.append(slider);
  const key = document.createElement("small");
  key.textContent =
    "One shortest edit sequence. │ marks a gap. · denotes a space in the instruction.";
  box.append(key);
  paint();
  return box;
}
