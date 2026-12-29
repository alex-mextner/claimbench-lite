const $ = (id) => document.getElementById(id);
const catalog = buildCatalog(fixtures);
let index = 0,
  visible = [],
  custom = null,
  pinned = null;
const hint = $("hint").textContent;
// A path identifies a specific occurrence, not just its spelling.
function pathOf(t) {
  return t.scope.startsWith("Line")
    ? "lines." + (Number(t.scope.split(" ")[1]) - 1) + "." + t.field
    : t.field;
}
function mark(parent, text, ids, style = "", tip = "") {
  const span = document.createElement("span");
  span.textContent = text;
  span.dataset.ids = ids.filter(Boolean).join(" ");
  span.className = style;
  span.dataset.tip = tip || ids.join(" · ");
  parent.append(span);
  return span;
}
function highlight(node) {
  const ids = new Set(node?.dataset.ids.split(" ").filter(Boolean) || []);
  document
    .querySelectorAll("[data-ids]")
    .forEach((s) =>
      s.classList.toggle(
        "hit",
        s === node || s.dataset.ids.split(" ").some((id) => ids.has(id)),
      ),
    );
  $("hint").textContent = hint;
}
const panels = document.querySelector("main");
panels.onmouseover = (e) => {
  if (!pinned) highlight(e.target.closest("[data-ids]"));
};
panels.onmouseleave = () => highlight(pinned);
panels.onclick = (e) => {
  const s = e.target.closest("[data-ids]");
  pinned = pinned === s ? null : s;
  highlight(pinned);
};
for (const event of ["onmouseover", "onmouseleave", "onclick"])
  $("math")[event] = panels[event];
function hideTip() {
  $("tooltip").hidden = true;
}
window.addEventListener("scroll", hideTip);
document.addEventListener("pointerdown", hideTip);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideTip();
});
// Backtrack edit distance on the label only. Missing letters occupy no text
// in the source so copying it never inserts a guessed character.
function annotateLabel(span, chunk, t) {
  if (t.percent === 100 || !t.closest) return;
  const offset = chunk.search(/\S/),
    end = chunk.search(/[:=]/);
  const a = chunk.slice(offset, end).trimEnd().toLowerCase(),
    b = t.closest;
  if (end < 0 || a.length > 64 || Math.abs(a.length - b.length) > 2) return;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  rows[0] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
  let i = a.length,
    j = b.length;
  if (rows[i][j] > 2) return;
  const pieces = [];
  while (i || j) {
    const cost = rows[i][j];
    let type = "",
      letter = "";
    if (i && j && cost === rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1])) {
      type = a[--i] === b[--j] ? "" : "Different character";
      letter = chunk[offset + i];
    } else if (i && cost === rows[i - 1][j] + 1) {
      type = "Extra character";
      letter = chunk[offset + --i];
    } else {
      type = "Missing character";
      j--;
    }
    if (!type) {
      pieces.push(letter);
      continue;
    }
    const part = document.createElement("i");
    part.className = letter ? "wrong" : "missing";
    part.textContent = letter;
    part.title = type;
    part.setAttribute("aria-label", type);
    pieces.push(part);
  }
  span.replaceChildren(
    chunk.slice(0, offset),
    ...pieces.reverse(),
    chunk.slice(offset + a.length),
  );
}
function renderSource(text, r) {
  const container = $("src");
  container.replaceChildren();
  const matches = new Map(r.trace.map((t) => [t.segment, t]));
  text.split(/([\n|;\t])/).forEach((chunk, i) => {
    if (i % 2 || !chunk.trim()) {
      container.append(chunk);
      return;
    }
    const t = matches.get(i / 2);
    if (!t) {
      mark(
        container,
        chunk,
        ["invalid"],
        "error",
        "No readable label and value",
      );
      return;
    }
    const key = pathOf(t),
      error = t.problem || t.field === "unknown";
    const tip =
      t.problem ||
      (t.field === "check"
        ? "Bulk check excluded"
        : t.scope +
          " → " +
          t.field +
          (t.closest ? " · closest label: " + t.closest : ""));
    const s = mark(
      container,
      chunk,
      [error ? "invalid" : key],
      error ? "error" : t.evidence ? "checked" : t.percent < 100 ? "warn" : "",
      tip,
    );
    annotateLabel(s, chunk, t);
    const badge = document.createElement("em");
    badge.textContent =
      t.percent +
      "% " +
      (t.problem ||
        (t.field === "unknown"
          ? "unmatched"
          : t.field === "check"
            ? "excluded"
            : t.field)) +
      (t.assisted ? " · Kev" : "");
    if (t.evidence) badge.textContent += " · ✓ totals agree";
    const help =
      (t.percent === 100
        ? "Exact normalized label."
        : t.percent +
          "% spelling similarity" +
          (t.closest ? " to “" + t.closest + "”" : "") +
          ".") +
      " " +
      (t.problem || t.evidence || tip) +
      ". This is not a probability.";
    s.dataset.tip = help;
    badge.tabIndex = 0;
    badge.setAttribute("aria-label", help);
    function showTip() {
      const rect = badge.getBoundingClientRect(),
        box = $("tooltip");
      box.textContent = help;
      box.hidden = false;
      box.style.left =
        Math.max(6, Math.min(rect.left, innerWidth - box.offsetWidth - 6)) +
        "px";
      box.style.top =
        (rect.top > box.offsetHeight + 12
          ? rect.top - box.offsetHeight - 7
          : rect.bottom + 6) + "px";
    }
    badge.onmouseenter = badge.onfocus = badge.onclick = showTip;
    badge.onmouseleave = badge.onblur = hideTip;
    s.append(badge);
  });
}
// Render valid JSON with linked scalar rows. Keep separate IDs for each line.
function renderJson(box, obj, links, broken, current) {
  box.replaceChildren();
  function visit(v, path, level, label = "") {
    const indent = "  ".repeat(level);
    if (path === "note") {
      box.append(label + '"');
      const parts = [
        ["Claim#", []],
        [current.claim, ["claim"]],
        [current.status, ["status"]],
        ["J3590 denial ignored.", links("follow_up_reason")],
        ...obj.issues_found.map((issue, i) => [
          issue,
          links("issues_found." + i, issue),
        ]),
        [current.paid != null ? "Paid " + usd(current.paid) : "", ["paid"]],
        ...current.lines.flatMap((line, i) => [
          [line.code, ["lines." + i + ".code"]],
          [line.paid == null ? "" : usd(line.paid), ["lines." + i + ".paid"]],
        ]),
      ];
      let rest = v;
      for (const [raw, ids] of parts) {
        const word = (raw || "")
          .replace(/[^a-zA-Z0-9 #$.,:()/-]/g, " ")
          .replace(/ +/g, " ")
          .trim();
        if (!word || !rest.startsWith(word)) continue;
        mark(box, word, ids);
        rest = rest.slice(word.length);
        if (rest.startsWith(" ")) {
          box.append(" ");
          rest = rest.slice(1);
        }
      }
      box.append(rest + '"');
      return;
    }
    if (v === null || typeof v !== "object") {
      mark(
        box,
        label + JSON.stringify(v),
        links(path, v),
        broken.has(path) ? "error" : "",
        path + " · " + String(v),
      );
      return;
    }
    const array = Array.isArray(v),
      entries = Object.entries(v);
    box.append(label + (array ? "[" : "{"));
    entries.forEach(([key, value], i) => {
      box.append((i ? "," : "") + "\n" + indent + "  ");
      visit(
        value,
        path ? path + "." + key : key,
        level + 1,
        array ? "" : JSON.stringify(key) + ": ",
      );
    });
    if (entries.length) box.append("\n" + indent);
    box.append(array ? "]" : "}");
  }
  visit(obj, "", 0);
}
function draw() {
  hideTip();
  pinned = null;
  highlight(null);
  const f = catalog[index],
    text = custom ?? f.text,
    p = custom === null ? snapshot[f.name] : null;
  const start = performance.now();
  const options = {};
  if (p?.field === "paid" && f.label) options[f.label.toLowerCase()] = "paid";
  const r = analyze(text, options),
    ms = performance.now() - start,
    c = r.c,
    o = r.output;
  $("case").textContent = custom === null ? f.name : "Edited claim";
  renderSource(text, r);
  const paths = r.trace
    .filter((t) => t.field !== "check" && t.field !== "unknown")
    .map(pathOf);
  const money = paths.filter((x) => x.endsWith("paid"));
  const statuses = paths.filter((x) => /status|reason|code/.test(x));
  const broken = new Set(
    r.trace
      .filter((t) => t.problem || (t.percent < 100 && !t.evidence))
      .map(pathOf),
  );
  function dependencies(issue) {
    if (/Invalid money/.test(issue)) return ["invalid", ...broken];
    if (/field|input/.test(issue)) return ["invalid"];
    if (/responsibility/.test(issue)) return ["paid", "patient", "allowed"];
    if (/payment|line total/.test(issue))
      return ["status", ...money, ...paths.filter((x) => x.endsWith(".code"))];
    if (/claim ID/.test(issue)) return ["claim"];
    return statuses;
  }
  const route = [
    "status",
    ...o.issues_found.flatMap(dependencies),
    ...(o.issues_found.length ? [] : paths.filter((x) => x !== "claim")),
  ];
  renderJson($("middle"), c, (key) => [key], broken);
  renderJson(
    $("out"),
    o,
    (key, value) =>
      key === "note"
        ? paths
        : key.startsWith("issues_found")
          ? dependencies(value)
          : route,
    new Set(o.issues_found.map((_, i) => "issues_found." + i)),
    c,
  );
  reconciliation(c, o);
  pipeline(text, r, p, f, ms);
}
// Never fill in an absent amount from the residual. A residual may cover several missing rows.
function reconciliation(c, o) {
  const box = $("math");
  box.replaceChildren();
  const missing = [],
    ids = ["paid"];
  let sum = 0,
    known = 0;
  c.lines.forEach((line, i) => {
    const path = "lines." + i + ".",
      label = line.code || "Line " + (i + 1);
    if (i) box.append(" + ");
    ids.push(path + "paid", path + "code");
    if (line.paid == null) missing.push(label);
    else {
      sum += line.paid;
      known++;
    }
    mark(
      box,
      label + " · " + (line.paid == null ? "?" : usd(line.paid)),
      [path + "code", path + "paid"],
      line.paid == null ? "error" : "",
    );
  });
  if (!c.lines.length) box.append("No service lines supplied.");
  const row = document.createElement("strong");
  box.append(row);
  const gap = c.paid == null ? null : c.paid - sum;
  mark(
    row,
    c.paid == null ? "Claim total unavailable" : "Claim " + usd(c.paid),
    ["paid"],
  );
  if (known) {
    row.append(" − ");
    mark(
      row,
      (missing.length ? "Known lines " : "Lines ") + usd(sum),
      ids.slice(1),
    );
    if (gap !== null) {
      row.append(" = ");
      mark(
        row,
        (gap < 0 ? "−" : "") +
          usd(Math.abs(gap)) +
          (missing.length
            ? " unexplained"
            : gap
              ? " difference"
              : " · balanced"),
        ids,
        gap || missing.length ? "error" : "",
      );
    }
  }
  if (c.paid === 0) {
    box.append(document.createElement("br"));
    mark(box, "Allowed " + (c.allowed == null ? "?" : usd(c.allowed)), [
      "allowed",
    ]);
    box.append(" vs ");
    mark(
      box,
      "Patient responsibility " + (c.patient == null ? "?" : usd(c.patient)),
      ["patient"],
    );
  }
  if (c.paid == null || !known)
    box.append(" · A difference cannot be calculated.");
  const check = $("src").querySelector('[data-ids="check"]');
  if (check) {
    box.append(document.createElement("br"));
    mark(box, "Check excluded · one check may cover multiple claims", [
      "check",
    ]);
  }
  const issues = o.issues_found;
  let why = issues.join(". ");
  if (missing.length)
    why =
      "Verify the paid amount for " +
      missing.join(", ") +
      ". The remaining balance cannot be assigned to a procedure without source evidence. " +
      issues.filter((x) => !x.startsWith("Cannot verify")).join(". ");
  else if (issues.some((x) => x.includes("differs")))
    why += ". Compare the line entries with the remittance before posting.";
  else if (o.follow_up_reason === "IN PROCESS")
    why =
      "The payer is still processing this claim. Check again in four weeks.";
  else if (o.follow_up_reason === "TO BE PAID")
    why =
      "Paid and finalized claims with no unresolved issues enter a four-week follow-up queue. Its name does not change the payer status.";
  else if (o.follow_up_reason === "REFERRAL/AUTH")
    why += ". Verify authorization before resubmitting.";
  else if (issues.length)
    why += ". Confirm the source details before routing automatically.";
  $("explain").textContent =
    "Routing rule · " + o.follow_up_reason + " — " + why;
}
const duration = (ms) => (ms < 0.01 ? "<0.01 ms" : ms.toFixed(2) + " ms");
let selectedStage = 2;
// Display workload counts separately from observed wall time.
function workload(text, r) {
  const n = text.length,
    m = r.trace.length,
    p = r.c.lines.length;
  const variants = Object.values(labels).flat();
  const d = variants.length,
    l = Math.max(...variants.map((x) => x.length));
  const inferred = r.trace.filter(
    (t) => t.field !== "unknown" && t.percent < 100,
  );
  const cells = inferred.reduce(
    (sum, t) =>
      sum + t.normalized.length * variants.reduce((s, x) => s + x.length, 0),
    0,
  );
  const rows = [
    [
      "Text-lint",
      "Offline",
      "No local process launched. Offline cost depends on the enabled checks.",
    ],
    [
      "Label matching",
      "O(n + mDL + u(DL² + F log F))",
      m +
        " labels × " +
        d +
        " dictionary variants = " +
        m * d +
        " base Dice comparisons. Lookalike checks can add a second pass. Approx. " +
        cells +
        " edit-distance cells across " +
        inferred.length +
        " inferred labels. n = input length, m = labels, D = aliases, L = maximum label length, u = inferred labels, F = field classes (" +
        Object.keys(labels).length +
        ").",
    ],
    [
      "Business rules",
      "O(p + m)",
      p + " procedures, 2 rule groups. Payment checks sum integer cents.",
    ],
    [
      "Routing & note",
      "O(n + p)",
      r.output.issues_found.length +
        " distinct issues, " +
        r.output.note.length +
        " / 480 note characters.",
    ],
    [
      "Kev",
      "O(kC)",
      "k = 0 live calls. A stored prediction is a lookup. C assumes fixed model, batch and context.",
    ],
    [
      "Jev",
      "O(kC)",
      "k = 0. An online call adds network, queue and inference time.",
    ],
    [
      "LLM",
      "Skipped",
      "No request or generated tokens. Variable-length decoding has no fixed latency guarantee.",
    ],
  ];
  $("cost").textContent =
    "Expected local work O(n) with a fixed dictionary, capped label lengths and fixed rules · O(n) memory. " +
    n +
    " input characters · " +
    m +
    " labels · " +
    p +
    " procedures · " +
    d +
    " aliases (longest " +
    l +
    "). Select a step for its estimate.";
  return rows;
}
function pipeline(text, r, p, f, ms) {
  const { c, trace, output, timing } = r;
  const review =
    output.issues_found.length ||
    (p && p.independent !== output.follow_up_reason);
  const costs = workload(text, r);
  const stages = [
    [
      "Text-lint",
      p ? "Recorded · 1 call" : "0 calls",
      text,
      p
        ? { writingFlags: p.lint, scope: "Writing only. Timing not recorded." }
        : "No stored run. Local Unicode cleanup still runs.",
    ],
    [
      "Parse",
      "1 run · " + duration(timing.parse),
      {
        text,
        recordedAliases: p?.field === "paid" && f.label ? [f.label] : [],
      },
      { fields: trace, claimInCents: c },
    ],
    [
      "Payment & status",
      "2 rules · " + duration(timing.rules),
      c,
      { issues: output.issues_found },
    ],
    [
      "Route & note",
      "1 run · " + duration(timing.format),
      { claim: c, issues: output.issues_found },
      output,
    ],
    [
      "Kev",
      p ? "Recorded · 3 calls" : "0 calls",
      p
        ? {
            source: text,
            candidate: f.label || null,
            context:
              "Two audits of the local proposal and one independent decision with the proposal withheld. Recorded for the original parser.",
          }
        : "No stored model run for this text.",
      p
        ? {
            field: p.field,
            firstAudit: p.audit,
            firstCallMs: p.ms,
            contextAudit: p.contextAudit,
            independent: p.independent,
          }
        : "Local checks only",
    ],
    [
      "Jev",
      "0 calls",
      null,
      "No remote request in this run. The optional endpoint accepts the first 40 synthetic case IDs only.",
    ],
    [
      "LLM",
      "0 calls",
      null,
      review
        ? "Review flagged. No automatic submission."
        : "No generative call configured.",
    ],
  ];
  $("summary").textContent =
    duration(ms) +
    " in browser · 1 local analysis · 0 network calls · " +
    (p
      ? "Historical checks shown separately"
      : "All steps on this claim ran locally");
  $("pipeline").replaceChildren();
  stages.forEach(([name, time, input, output], i) => {
    const b = document.createElement("button"),
      small = document.createElement("small");
    b.setAttribute("aria-controls", "stage");
    b.textContent = i + 1 + " · " + name;
    small.textContent = time + " · " + costs[i][1];
    b.append(small);
    $("pipeline").append(b);
    b.onclick = () => {
      selectedStage = i;
      $("estimate").textContent =
        costs[i][0] + " · " + costs[i][1] + " · " + costs[i][2];
      Array.from($("pipeline").children).forEach((x) => {
        x.classList.toggle("active", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
      $("stage").replaceChildren();
      for (const [label, value] of [
        ["Input", input],
        ["Output", output],
      ]) {
        const div = document.createElement("div"),
          code = document.createElement("pre");
        div.textContent = name + " · " + label;
        if (value != null) {
          const info = document.createElement("small");
          info.textContent =
            " · " +
            new TextEncoder().encode(
              typeof value === "string" ? value : JSON.stringify(value),
            ).length +
            " B";
          div.append(info);
        }
        code.textContent =
          value == null
            ? "—"
            : typeof value === "string"
              ? value
              : JSON.stringify(value, null, 2);
        div.append(code);
        $("stage").append(div);
      }
    };
    if (i === selectedStage) b.click();
  });
  $("details").textContent = p
    ? "Independent Kev route: " +
      p.independent +
      (p.independent === output.follow_up_reason
        ? " · agrees with the combined result."
        : " · disagreement requires review.")
    : "";
}
function selectCase(i) {
  index = i;
  custom = null;
  $("pick").value = String(i);
  $("raw").hidden = true;
  $("src").hidden = false;
  $("edit").textContent = "Edit text";
  history.replaceState(null, "", "#" + (i + 1));
  draw();
}
function filter() {
  const q = $("q").value.toLowerCase().trim(),
    g = $("group").value;
  visible = [];
  const list = document.createDocumentFragment();
  catalog.forEach((f, i) => {
    if (
      (!g || g === f.group) &&
      (!q || (f.name + " " + f.text + " " + f.route).toLowerCase().includes(q))
    ) {
      visible.push(i);
      list.append(new Option(i + 1 + " · " + f.name, i));
    }
  });
  $("count").textContent =
    visible.length +
    " matches" +
    (!visible.length ? " · showing previous claim" : "");
  $("pick").replaceChildren(list);
  for (const id of ["next", "prev", "random", "pick"])
    $(id).disabled = !visible.length;
  if (visible.length) selectCase(visible.includes(index) ? index : visible[0]);
}
for (const group of new Set(catalog.map((f) => f.group)))
  $("group").add(new Option(group));
$("pick").onchange = () => selectCase(Number($("pick").value));
$("next").onclick = () =>
  selectCase(visible[(visible.indexOf(index) + 1) % visible.length]);
$("prev").onclick = () =>
  selectCase(
    visible[(visible.indexOf(index) + visible.length - 1) % visible.length],
  );
$("random").onclick = () =>
  selectCase(visible[Math.floor(Math.random() * visible.length)]);
$("q").oninput = filter;
$("group").onchange = filter;
$("edit").onclick = () => {
  const editing = $("raw").hidden;
  $("raw").hidden = !editing;
  $("src").hidden = editing;
  $("edit").textContent = editing ? "Show matches" : "Edit text";
  if (editing) {
    $("raw").value = custom ?? catalog[index].text;
    $("raw").focus();
  }
};
$("raw").oninput = () => {
  custom = $("raw").value;
  draw();
};
// A shared link can point directly to any scenario, including within the same tab.
window.onhashchange = () => {
  const target = Number(location.hash.slice(1)) - 1;
  if (catalog[target]) {
    index = target;
    $("q").value = "";
    $("group").value = "";
    filter();
  }
};
const initial = Number(location.hash.slice(1)) - 1;
if (catalog[initial]) index = initial;
filter();
