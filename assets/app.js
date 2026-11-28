"use strict";

const months = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2];
const today = Object.fromEntries(new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Seoul", year: "numeric", month: "numeric",
}).formatToParts().map(({ type, value }) => [type, Number(value)]));
const schoolYear = today.month < 3 ? today.year - 1 : today.year;
const storageKey = "daegu-school-protection:v1:" + schoolYear;
const tasks = Object.fromEntries(months.map(month => [
  month,
  [...siteData.calendar[month], ...siteData.repeat].map((task, index) => ({
    ...task, id: month + "-" + index, recurring: index >= siteData.calendar[month].length,
  })),
]));
const allTasks = Object.values(tasks).flat();
const view = document.querySelector("#view");
const saved = new Set();
let storageAvailable = true;
let selectedMonth = today.month;
let selectedGuideTab = "guide";
let previousRoute = "";
let previousGuide = "";

function restore(raw) {
  const values = JSON.parse(raw || "[]");
  saved.clear();
  if (Array.isArray(values)) {
    allTasks.forEach(task => { if (values.includes(task.id)) saved.add(task.id); });
  }
}

try {
  restore(localStorage.getItem(storageKey));
} catch {
  storageAvailable = false;
}

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function link(label, href, className) {
  const node = element("a", className, label);
  node.href = href;
  return node;
}

function button(label, className, action) {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function progress(max, label) {
  const node = element("progress");
  node.max = max;
  node.setAttribute("aria-label", label);
  return node;
}

function updateDashboard() {
  const info = view.querySelector("#progress-text");
  if (!info) return;
  info.textContent = saved.size + " / " + allTasks.length + " 완료 (" +
    Math.round(saved.size * 100 / allTasks.length) + "%)";
  view.querySelector("#year-progress").value = saved.size;
  view.querySelector("#storage-note").textContent = storageAvailable
    ? "완료 상태는 현재 브라우저에 저장됩니다."
    : "브라우저 저장을 사용할 수 없습니다. 현재 페이지에서 완료 상태를 확인할 수 있습니다.";
  view.querySelectorAll("[data-month-count]").forEach(node => {
    const monthTasks = tasks[node.dataset.monthCount];
    node.textContent = monthTasks.filter(task => saved.has(task.id)).length + " / " + monthTasks.length;
  });
  view.querySelectorAll("progress[data-month]").forEach(node => {
    node.value = tasks[node.dataset.month].filter(task => saved.has(task.id)).length;
  });
  view.querySelectorAll("input[data-task]").forEach(node => {
    node.checked = saved.has(node.dataset.task);
  });
}

window.addEventListener("storage", event => {
  if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
  try {
    restore(event.newValue);
    updateDashboard();
  } catch {
    // Ignore malformed values from another tab.
  }
});

function chooseMonth(month) {
  selectedMonth = month;
  renderDashboard();
  document.querySelector("#month-" + month)?.focus({ preventScroll: true });
}

function monthCard(month, active) {
  const card = element("article", "month-card" + (active ? " selected" : ""));
  const title = element("h3", "", month + "월");
  title.id = "month-" + month;
  title.tabIndex = -1;
  const header = element("div", "month-head");
  const tally = element("span", "count");
  tally.dataset.monthCount = month;
  header.append(title);
  if (month === today.month) header.append(element("span", "pill current", "이번 달"));
  header.append(tally);
  card.append(header);
  const list = element("ul", "tasks");
  tasks[month].forEach(task => {
    const row = element("li");
    const label = element("label", "task-label");
    const check = element("input");
    check.type = "checkbox";
    check.dataset.task = task.id;
    check.addEventListener("change", () => {
      const checked = check.checked;
      if (storageAvailable) {
        try {
          restore(localStorage.getItem(storageKey));
        } catch {
          storageAvailable = false;
        }
      }
      if (checked) saved.add(task.id);
      else saved.delete(task.id);
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
        storageAvailable = true;
      } catch {
        storageAvailable = false;
      }
      updateDashboard();
    });
    const copy = element("span", "", task.label);
    if (task.recurring) copy.append(element("small", "repeat", "매월"));
    label.append(check, copy);
    const detail = link("가이드", "#guide/" + task.guide, "task-link");
    detail.setAttribute("aria-label", task.label + " 가이드");
    row.append(label, detail);
    list.append(row);
  });
  card.append(list);
  return card;
}

function renderDashboard() {
  const heading = element("div", "page-title");
  heading.append(element("p", "eyebrow", "학교 업무 일정"), element("h2", "", schoolYear + "학년도 연간 대시보드"));
  heading.append(element("p", "sub", "업무 시기는 대구광역시교육청 공문과 학교 계획을 확인하세요."));
  const overview = element("section", "overview");
  const overviewHead = element("div", "overview-head");
  const progressText = element("strong", "progress-text");
  progressText.id = "progress-text";
  progressText.setAttribute("aria-live", "polite");
  overviewHead.append(element("h3", "", "전체 진행도"), progressText);
  const bar = progress(allTasks.length, "연간 업무 진행도");
  bar.id = "year-progress";
  const note = element("p", "sub");
  note.id = "storage-note";
  overview.append(overviewHead, bar, note);

  const calendar = element("section", "calendar");
  calendar.setAttribute("aria-label", "월별 업무");
  const index = months.indexOf(selectedMonth);
  const visibleMonths = months.slice(Math.max(0, Math.min(index - 1, 9)), Math.max(0, Math.min(index - 1, 9)) + 3);
  visibleMonths.forEach(month => calendar.append(monthCard(month, month === selectedMonth)));

  const monthPicker = element("div", "month-picker");
  monthPicker.setAttribute("role", "group");
  monthPicker.setAttribute("aria-label", "월 선택");
  for (const month of months) {
    const item = button(month + "월", "month-button", () => chooseMonth(month));
    item.setAttribute("aria-pressed", String(month === selectedMonth));
    const tally = element("span", "count");
    tally.dataset.monthCount = month;
    const bar = progress(tasks[month].length, month + "월 진행도");
    bar.dataset.month = month;
    item.append(tally, bar);
    monthPicker.append(item);
  }
  const urgent = element("section", "lower");
  urgent.append(element("h3", "section-title", "수시 업무"));
  const grid = element("div", "grid");
  siteData.urgent.forEach(task => {
    const item = element("article", "tile");
    item.append(element("h4", "", task.title), element("p", "sub", task.summary), link("가이드 보기", "#guide/" + task.guide));
    grid.append(item);
  });
  urgent.append(grid);
  view.replaceChildren(heading, overview, monthPicker, calendar, urgent);
  updateDashboard();
}

function renderGuides() {
  const title = element("div", "page-title");
  title.append(element("p", "eyebrow", "절차 · 서식 · 기안문"), element("h2", "", "업무 가이드"));
  view.replaceChildren(title);
  for (const [prefix, name] of [["P", "개인정보보호"], ["S", "정보보안"]]) {
    const entries = Object.entries(siteData.guides).filter(([id]) => id.startsWith(prefix));
    const group = element("section", "guide-group");
    const heading = element("h3", "section-title", name);
    heading.append(element("span", "count", entries.length + "종"));
    const grid = element("div", "grid");
    for (const [id, guide] of entries) {
      const item = link("", "#guide/" + id, "tile guide-link");
      item.id = "guide-card-" + id;
      const meta = element("div", "tags");
      meta.append(element("span", "pill", guide.when));
      if (guide.draft) meta.append(element("span", "pill current", "기안문"));
      item.append(element("h4", "", guide.title), element("p", "sub", guide.body.split(/(?<=\.)\s+/)[0]), meta);
      grid.append(item);
    }
    group.append(heading, grid);
    view.append(group);
  }
}

function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  const weekday = "일월화수목금토"[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return year + ". " + month + ". " + day + ".(" + weekday + ")";
}

function renderDraft(guide, pane) {
  pane.append(element("h3", "", guide.draft.title));
  pane.append(element("p", "sub", "필수 항목을 입력하면 복사할 수 있는 기안문 초안이 생성됩니다."));
  const form = element("form", "draft-form");
  const fields = [
    ["관련 근거", "text"],
    ["기안 목적", "text"],
    ...guide.draft.fields.map(name => [name, /^(적용일|파기일|점검일|일자|교육 일시)$/.test(name) ? "date" : "text"]),
    ["붙임", "text"],
  ];
  const inputs = fields.map(([name, type], index) => {
    const label = element("label", "field", name);
    const input = element("input");
    input.type = type;
    input.id = "draft-field-" + index;
    input.required = name !== "붙임";
    label.append(input);
    form.append(label);
    return [name, input];
  });
  const submit = element("button", "primary", "기안문 생성");
  submit.type = "submit";
  form.append(submit);
  const output = element("section", "draft-result");
  output.hidden = true;
  const result = element("textarea");
  result.id = "draft-output";
  result.readOnly = true;
  result.rows = 13;
  result.setAttribute("aria-label", "생성된 기안문");
  const status = element("p", "sub");
  status.setAttribute("role", "status");
  const copy = button("복사", "secondary", async () => {
    try {
      await navigator.clipboard.writeText(result.value);
      status.textContent = "기안문을 복사했습니다.";
    } catch {
      result.focus();
      result.select();
      result.setSelectionRange(0, result.value.length);
      status.textContent = "선택된 기안문을 브라우저의 복사 메뉴나 키보드 단축키로 복사하세요.";
    }
  });
  output.append(element("h4", "", "생성된 기안문"), result, copy, status);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const values = inputs.map(([name, field]) => [name, field.type === "date" ? formatDate(field.value) : field.value.trim()]);
    const missing = inputs.find(([, field]) => field.required && !field.value.trim());
    if (missing) {
      missing[1].setCustomValidity("내용을 입력하세요.");
      missing[1].reportValidity();
      return;
    }
    const body = values.slice(2, -1).map(([name, value], index) =>
      "   " + (index + 1) + ") " + name + "  " + value);
    const attachment = values.at(-1)[1];
    result.value = [
      "제목  " + guide.draft.title,
      "1. 관련 근거  " + values[0][1],
      "2. 목적  " + values[1][1],
      "3. 주요 내용",
      ...body,
      ...(attachment ? ["붙임  " + attachment] : []),
      "끝.",
    ].join("\n");
    status.textContent = "";
    output.hidden = false;
    result.focus();
  });
  form.addEventListener("input", event => event.target.setCustomValidity(""));
  pane.append(form, output);
}

function renderGuide(id) {
  const guide = siteData.guides[id];
  const heading = element("div", "page-title");
  heading.append(link("업무 가이드 목록", "#guides", "back-link"),
    element("p", "eyebrow", id.startsWith("P") ? "개인정보보호" : "정보보안"),
    element("h2", "", guide.title), element("p", "sub", guide.when));

  const panel = element("section", "detail");
  const controls = element("div", "detail-nav");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "가이드 메뉴");
  const labels = [["guide", "업무 가이드"]];
  if (guide.draft) labels.push(["draft", "기안문 생성기"]);
  labels.push(["forms", "관련 서식"]);
  const panes = {};
  const buttons = {};
  function selectTab(key) {
    selectedGuideTab = key;
    for (const [name] of labels) {
      buttons[name].setAttribute("aria-pressed", String(name === key));
      panes[name].hidden = name !== key;
    }
  }
  for (const [key, label] of labels) {
    const pane = element("div", "pane");
    pane.id = "pane-" + key;
    const control = button(label, "", () => selectTab(key));
    control.setAttribute("aria-controls", pane.id);
    buttons[key] = control;
    panes[key] = pane;
    controls.append(control);
  }
  const guidePane = panes.guide;
  const steps = element("ol", "steps");
  for (const sentence of guide.body.match(/[^.]+(?:\.|$)/g) || [guide.body]) {
    steps.append(element("li", "", sentence.trim()));
  }
  guidePane.append(element("h3", "", "처리 순서"), steps);
  const formsList = element("ul", "steps");
  guide.forms.forEach(name => formsList.append(element("li", "", name)));
  panes.forms.append(element("h3", "", "확인할 서식과 기록"), formsList,
    element("p", "sub", "적용 서식은 대구광역시교육청 공문과 학교 내부 문서에서 확인하세요."),
    link("대구광역시교육청 누리집", "https://www.dge.go.kr/"));
  if (guide.draft) renderDraft(guide, panes.draft);
  panel.append(controls, ...Object.values(panes));
  view.replaceChildren(heading, panel);
  selectTab(panes[selectedGuideTab] ? selectedGuideTab : "guide");
}

function route() {
  const hash = location.hash.slice(1);
  if (hash === "content") return;
  const match = /^guide\/([PS]\d{2})$/.exec(hash);
  const id = match && Object.hasOwn(siteData.guides, match[1]) ? match[1] : "";
  const guidesActive = Boolean(id) || hash === "guides";
  document.querySelector("#nav-dashboard").setAttribute("aria-current", guidesActive ? "false" : "page");
  document.querySelector("#nav-guides").setAttribute("aria-current", guidesActive ? "page" : "false");
  if (id) {
    selectedGuideTab = "guide";
    renderGuide(id);
  } else if (guidesActive) {
    renderGuides();
  } else {
    renderDashboard();
  }
  const restoredCard = hash === "guides" && document.getElementById("guide-card-" + previousGuide);
  if (restoredCard) {
    restoredCard.focus();
  } else if (previousRoute) {
    window.scrollTo(0, 0);
    document.querySelector("#content").focus({ preventScroll: true });
  }
  previousGuide = id;
  previousRoute = hash || "dashboard";
}

document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  document.querySelector("#content").focus();
});
window.addEventListener("hashchange", route);
route();
