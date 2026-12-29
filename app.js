const $ = (id) => document.getElementById(id);
const catalog = buildCatalog(fixtures);
let index = 0,
  visible = [],
  mode = 1,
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
function hideTip() {
  $("tooltip").hidden = true;
}
window.addEventListener("scroll", hideTip);
document.addEventListener("pointerdown", hideTip);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideTip();
});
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
  if (!p && mode === 0) mode = 1;
  const options = {};
  if (p?.field === "paid" && f.label) options[f.label.toLowerCase()] = "paid";
  const runs = [
    p ? analyze(text, options) : null,
    analyze(text),
    analyze(text, { exactOnly: true }),
  ];
  const r = runs[mode],
    c = r.c,
    o = r.output;
  $("case").textContent =
    custom === null
      ? f.name + " · " + ["Kev-assisted", "Trigrams", "Exact labels"][mode]
      : "Edited text · local analysis";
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
    if (/payment|line total/.test(issue)) return ["status", ...money];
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
  const amounts = c.lines.map((x) => x.paid);
  $("math").textContent =
    c.paid != null && amounts.length && amounts.every((x) => x != null)
      ? "Claim " +
        usd(c.paid) +
        " · Lines " +
        amounts.map(usd).join(" + ") +
        " = " +
        usd(amounts.reduce((a, b) => a + b, 0))
      : "";
  $("explain").textContent = {
    "TO BE PAID":
      "Rule 2.a assigns “TO BE PAID” to paid or finalized claims with no issues. It schedules a four-week follow-up. The source status stays unchanged. Confirm this potentially confusing label with the billing team.",
    "IN PROCESS": "Routine pending reason. Check again in four weeks.",
    "REFERRAL/AUTH": "The claim was denied for authorization. Review now.",
    "NEEDS ATTENTION": "Review now. See issues_found for the reason.",
  }[o.follow_up_reason];
  $("expected").textContent =
    custom === null
      ? "Expected route: " +
        f.route +
        ". Select a method to update all three panels."
      : "Edited text has no reference route.";
  $("methods").replaceChildren();
  ["Kev-assisted", "Trigrams", "Exact labels"].forEach((name, i) => {
    const b = document.createElement("button"),
      result = runs[i]?.output.follow_up_reason;
    b.textContent = name;
    b.classList.toggle("active", i === mode);
    b.disabled = !runs[i];
    const sub = document.createElement("small");
    sub.textContent = result
      ? result +
        (custom !== null
          ? ""
          : result === f.route
            ? " · matches"
            : " · differs")
      : "No recorded prediction";
    b.append(sub);
    b.onclick = () => {
      mode = i;
      draw();
    };
    $("methods").append(b);
  });
  $("details").textContent = p
    ? "Independent Kev route: " +
      p.independent +
      (p.independent === o.follow_up_reason
        ? " · matches selection. "
        : " · disagrees with selection. ") +
      "Earlier yes/no audit of trigrams: " +
      (p.contextAudit === "yes" ? "agrees" : "disagrees") +
      ". " +
      (f.label
        ? "Candidate label: " + f.label + " → " + p.field + ". "
        : "No label override requested. ") +
      (o.issues_found.length > 0 ||
      p.independent !== o.follow_up_reason ||
      p.valid !== "yes" ||
      r.trace.some((t) => t.problem || t.field === "unknown")
        ? "Next step: send disputed evidence for contextual review. No text sent. "
        : "No additional review signal. ") +
      "Text-lint: " +
      p.lint +
      " writing flags, excluded from billing rules."
    : "Local methods only. No model prediction was recorded for this input.";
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
