/* 구암고등학교 정보보안·개인정보보호 업무 도우미 — 화면 로직 */
(() => {
  "use strict";
  const D = window.APP_DATA;
  const $ = s => document.querySelector(s);
  const main = $("#main");
  const MONTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2];
  const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  const ICONS = { consign: "📑", third: "🤝", safety: "🔐", destroy: "🗑️", breach: "🚨", incident: "⚠️", disposal: "💽", usb: "💾" };

  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const schoolYear = curMonth >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  // 학년도 = 3월 ~ 이듬해 2월. 선택 가능한 학년도 목록
  const YEARS = [...new Set([2026, 2027, schoolYear])].sort();
  let year = YEARS.includes(schoolYear) ? schoolYear : YEARS[0];
  const calYear = m => m >= 3 ? year : year + 1; // 1·2월은 다음 해

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const todo = s => esc(s).replace(/【([^】]*)】/g, '<mark class="todo">$1</mark>');

  // 업무 id → {item, cat}
  const ITEM = {};
  D.categories.forEach(c => c.items.forEach(i => ITEM[i.id] = { ...i, cat: c }));

  // ---------- 진행 상황 (브라우저 저장) ----------
  const lsKey = () => "guam-isb-progress-" + year;
  let progress = {};
  const load = () => { try { progress = JSON.parse(localStorage.getItem(lsKey()) || "{}"); } catch (e) { progress = {}; } };
  const save = () => { try { localStorage.setItem(lsKey(), JSON.stringify(progress)); } catch (e) { } };
  load();
  const monthTasks = m => [
    ...(D.schedule.months[m] || []).map((t, i) => ({ ...t, key: `m${m}-${i}` })),
    ...D.schedule.monthly.map((t, i) => ({ ...t, key: `r${m}-${i}`, rep: true }))
  ];
  const allKeys = () => MONTHS.flatMap(m => monthTasks(m).map(t => t.key));

  // ---------- 공통 ----------
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 1800);
  }
  function fmtDate(v) {
    if (!v) return "";
    const d = new Date(v + "T00:00:00");
    return isNaN(d) ? v : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${DAYS[d.getDay()]})`;
  }
  function download(bytes, name, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta);
      ta.select(); document.execCommand("copy"); ta.remove();
    }
    toast("복사했습니다");
  }
  const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);

  // ---------- 라우팅 (#dashboard, #guides, #guide/id/tab) ----------
  function route() {
    const [view, id, tab] = (location.hash.slice(1) || "dashboard").split("/");
    const cur = view === "guide" && ITEM[id] ? "#guide/" + id : view === "guides" ? "#guides" : "#dashboard";
    document.querySelectorAll(".side a.nav").forEach(a => a.getAttribute("href") === cur ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    const side = $("#side");
    if (side.hasAttribute("popover") && side.matches(":popover-open")) side.hidePopover();
    if (view === "guide" && ITEM[id]) renderDetail(id, tab || "guide");
    else if (view === "guides") renderGuides();
    else renderDashboard();
    window.scrollTo(0, 0);
  }
  // 사이드바: 업무 26개 바로가기
  $("#side-guides").innerHTML = D.categories.map(c => `<h2>${c.name}</h2><ul>${c.items.map(i =>
    `<li><a class="nav" href="#guide/${i.id}"><span class="dot" style="background:${c.color}"></span>${esc(i.title)}</a></li>`).join("")}</ul>`).join("");
  // 좁은 화면에서만 사이드바를 팝오버 메뉴로 (넓은 화면은 항상 펼침)
  const narrow = matchMedia("(max-width: 960px)");
  const syncSide = () => narrow.matches ? $("#side").setAttribute("popover", "auto") : $("#side").removeAttribute("popover");
  narrow.addEventListener("change", syncSide); syncSide();
  window.addEventListener("hashchange", route);

  // ---------- 대시보드 ----------
  let focus = year === schoolYear ? curMonth : 3;
  function chartHtml(done, total, pct) {
    // 완료 현황: 이번 달(선택한 달) + 학년도 전체, 두 가지만 표시
    const ts = monthTasks(focus), md = ts.filter(t => progress[t.key]).length, mp = Math.round(md / ts.length * 100);
    const isNow = year === schoolYear && focus === curMonth;
    const fi = MONTHS.indexOf(focus);
    return `<section class="card progress" aria-labelledby="prog-title">
      <h3 id="prog-title" class="prog-title">완료 현황</h3>
      <div class="stats">
        <div class="stat month-stat">
          <div class="stat-head">
            <button class="nav-m" data-step="-1" aria-label="이전 달" ${fi === 0 ? "disabled" : ""}>◀</button>
            <span class="stat-label">${isNow ? '<span class="badge-now">이번 달</span>' : ""}${calYear(focus)}년 ${focus}월</span>
            <button class="nav-m" data-step="1" aria-label="다음 달" ${fi === 11 ? "disabled" : ""}>▶</button>
          </div>
          <p class="stat-num"><b>${mp}%</b><span>${md} / ${ts.length} 완료</span></p>
          <progress max="${ts.length}" value="${md}" aria-label="${focus}월 완료율"></progress>
        </div>
        <div class="stat">
          <div class="stat-head"><span class="stat-label">${year}학년도 전체 <i>${year}.3 ~ ${year + 1}.2</i></span></div>
          <p class="stat-num"><b>${pct}%</b><span>${done} / ${total} 완료</span></p>
          <progress max="${total}" value="${done}" aria-label="${year}학년도 전체 완료율"></progress>
        </div>
      </div>
      <p class="hint">◀ ▶로 달을 옮기면 아래 체크리스트도 함께 바뀝니다 · 체크 상태는 이 브라우저에만 저장됩니다</p>
    </section>`;
  }
  function taskHtml(t) {
    const done = !!progress[t.key];
    return `<label class="task${done ? " done" : ""}"><input type="checkbox" data-k="${t.key}"${done ? " checked" : ""}>
      <span>${t.rep ? '<em class="rep">매월</em>' : ""}${esc(t.label)}</span>
      <a href="#guide/${t.item}" title="${esc(ITEM[t.item] ? ITEM[t.item].title : "")} 가이드">→</a></label>`;
  }
  function monthCard(m, isNow) {
    const ts = monthTasks(m), done = ts.filter(t => progress[t.key]).length;
    return `<section class="card month${isNow ? " now" : ""}">
      <h3>${m}월 <small class="yr">${calYear(m)}년</small> ${isNow ? '<span class="badge-now">이번 달</span>' : ""}<span class="count">${done}/${ts.length}</span></h3>
      ${ts.map(taskHtml).join("")}</section>`;
  }
  function renderDashboard() {
    const keys = allKeys(), done = keys.filter(k => progress[k]).length;
    const pct = keys.length ? Math.round(done / keys.length * 100) : 0;
    // 학년도 안에서만 3개월 표시 (3월이면 3·4·5월, 2월이면 12·1·2월)
    const i = Math.min(Math.max(MONTHS.indexOf(focus) - 1, 0), 9);
    const trio = MONTHS.slice(i, i + 3);
    const isNowYear = year === schoolYear;
    main.innerHTML = `
      <div class="yearbar"><h2 class="page">${year}학년도 업무 현황</h2>
        <div class="filter years">${YEARS.map(y => `<button data-y="${y}" class="${y === year ? "on" : ""}">${y}학년도</button>`).join("")}</div></div>
      <p class="lead"><b>${year}년 3월 ~ ${year + 1}년 2월</b> · 이번 달 할 일을 체크하고, 사안이 생기면 아래 수시 업무에서 바로 가이드를 여세요.</p>
      ${chartHtml(done, keys.length, pct)}
      <div class="months">${trio.map(m => monthCard(m, isNowYear && m === curMonth)).join("")}</div>
      <div class="sec-title">수시 업무 <span class="muted">사안이 생기면 바로 확인하세요</span></div>
      <div class="grid3">${D.schedule.asNeeded.map(a => {
        const [t, d] = a.label.split(" — ");
        return `<a class="card need" href="#guide/${a.item}"><span class="t">${ICONS[a.item] || "📌"} ${esc(t)}</span><span class="d">${esc(d || "")}</span><span class="go">가이드 열기 →</span></a>`;
      }).join("")}</div>`;
    main.querySelectorAll("input[data-k]").forEach(cb => cb.onchange = () => {
      progress[cb.dataset.k] = cb.checked; if (!cb.checked) delete progress[cb.dataset.k];
      save(); renderDashboard();
    });
    main.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { focus = MONTHS[MONTHS.indexOf(focus) + +b.dataset.step]; renderDashboard(); });
    main.querySelectorAll("[data-y]").forEach(b => b.onclick = () => {
      year = +b.dataset.y; load(); focus = year === schoolYear ? curMonth : 3;
      $("#year-badge").textContent = year + "학년도"; renderDashboard();
    });
  }

  // ---------- 업무 가이드 목록 ----------
  let q = "", catFilter = "all";
  function renderGuides() {
    main.innerHTML = `
      <h2 class="page">업무 가이드</h2>
      <p class="lead">개인정보보호 ${D.categories[0].items.length}개 · 정보보안 ${D.categories[1].items.length}개 업무의 절차, 기안문 생성기, 관련 서식</p>
      <div class="toolbar">
        <div class="search"><span aria-hidden="true">🔍</span><input id="q" placeholder="업무명·내용 검색 (예: 파기, CCTV, USB)" value="${esc(q)}"></div>
        <div class="filter">${[["all", "전체"], ...D.categories.map(c => [c.id, c.name])].map(([id, n]) => `<button data-c="${id}" class="${catFilter === id ? "on" : ""}">${n}</button>`).join("")}</div>
      </div>
      <div id="glist"></div>`;
    const list = () => {
      const kw = q.trim();
      $("#glist").innerHTML = D.categories.filter(c => catFilter === "all" || c.id === catFilter).map(c => {
        const items = c.items.filter(i => !kw || (i.title + i.summary + i.timing).includes(kw) ||
          (D.guides[i.id] && D.guides[i.id].sections.some(s => (s.title + s.html).includes(kw))));
        if (!items.length) return "";
        return `<div class="cat-h"><span class="dot" style="background:${c.color}"></span>${c.name} <span class="chip">${items.length}</span></div>
          <div class="grid3">${items.map(i => `<a class="gwrap" href="#guide/${i.id}"><article class="card gcard" style="--c:${c.color}">
            <h3>${esc(i.title)}</h3><p>${esc(i.summary)}</p>
            <footer><span>🗓 ${esc(i.timing)}</span>${D.generators[i.id] ? "<span>✍️ 기안문</span>" : ""}${D.forms[i.id] ? `<span>📄 서식 ${D.forms[i.id].length}</span>` : ""}</footer></article></a>`).join("")}</div>`;
      }).join("") || `<p class="empty">검색 결과가 없습니다.</p>`;
    };
    list();
    $("#q").oninput = e => { q = e.target.value; list(); };
    main.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { catFilter = b.dataset.c; renderGuides(); });
  }

  // ---------- 상세 ----------
  function renderDetail(id, tab) {
    const it = ITEM[id], g = D.guides[id] || { sections: [], basis: [], attachments: [] }, c = it.cat.color;
    const hasGen = !!D.generators[id], hasForm = !!D.forms[id];
    if ((tab === "gen" && !hasGen) || (tab === "forms" && !hasForm)) tab = "guide";
    main.innerHTML = `
      <button class="back" onclick="location.hash='guides'">← 업무 목록</button>
      <div class="card dhead" style="--c:${c}">
        <div class="cat">${it.cat.name}</div>
        <h2>${esc(it.title)}</h2>
        <dl class="kv"><dt>처리 시기</dt><dd>${todo(g.timing || it.timing)}</dd>
        <dt>근거</dt><dd><ul>${g.basis.map(b => `<li>${todo(b)}</li>`).join("")}</ul></dd></dl>
      </div>
      <div class="subtabs">
        <button data-t="guide" class="${tab === "guide" ? "on" : ""}">업무 가이드</button>
        <button data-t="gen" class="${tab === "gen" ? "on" : ""}" ${hasGen ? "" : "disabled"}>기안문 생성기${hasGen ? ` (${D.generators[id].length})` : ""}</button>
        <button data-t="forms" class="${tab === "forms" ? "on" : ""}" ${hasForm ? "" : "disabled"}>관련 서식${hasForm ? ` (${D.forms[id].length})` : ""}</button>
      </div>
      <div id="tabbody" style="--c:${c}"></div>`;
    main.querySelectorAll("[data-t]").forEach(b => b.onclick = () => !b.disabled && (location.hash = `guide/${id}/${b.dataset.t}`));
    const body = $("#tabbody");
    if (tab === "gen") return renderGenerator(body, D.generators[id]);
    if (tab === "forms") return renderForms(body, id);
    body.innerHTML = g.sections.map((s, i) => `<section class="card gsec"><h3><span class="n">${String(i + 1).padStart(2, "0")}</span>${esc(s.title)}</h3>
      <div class="prose">${s.html.replace(/<table>/g, `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(s.title)} 표"><table>`).replace(/<\/table>/g, "</table></div>")}</div></section>`).join("") +
      (g.attachments.length ? `<section class="card gsec"><h3>첨부 서식</h3><div class="prose"><ul>${g.attachments.map(a =>
        `<li>${todo(a.text)}${a.form != null && hasForm ? ` — <a href="#guide/${id}/forms">서식 받기</a>` : ""}</li>`).join("")}</ul></div></section>` : "");
  }

  // ---------- 서식 ----------
  function renderForms(body, id) {
    body.innerHTML = `<div class="card flist">${D.forms[id].map((f, i) => `
      <div><div class="fitem"><span class="ic">HWPX</span><span class="nm">${esc(f.name)}</span>
        <button class="btn line" data-p="${i}">미리보기</button>
        <button class="btn primary" data-d="${i}">한글 받기</button></div>
        <div class="fprev" id="fp${i}" hidden><div class="doc" style="white-space:normal">${HWPX.modelToHtml(f.blocks)}</div></div></div>`).join("")}</div>`;
    body.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const p = $("#fp" + b.dataset.p); p.hidden = !p.hidden; b.textContent = p.hidden ? "미리보기" : "접기"; });
    body.querySelectorAll("[data-d]").forEach(b => b.onclick = () => {
      const f = D.forms[id][+b.dataset.d];
      const wide = f.blocks.some(x => x.type === "table" && x.rows[0].length >= 7);
      download(HWPX.buildHwpx(f.blocks, f.name, { landscape: wide }), safeName(f.name) + ".hwpx", "application/hwp+zip");
    });
  }

  // ---------- 기안문 생성기 ----------
  // 템플릿의 〔라벨〕을 입력값으로 치환. 〔표: …〕는 표 입력, 표 열 라벨이 있는 줄은 행마다 반복.
  function fieldFor(g, ph) {
    return g.fields.find(f => f.label === ph) || g.fields.find(f => f.label.includes(ph));
  }
  function build(g, v, rows) {
    const cols = g.table ? g.table.columns : [];
    const fill = s => s.replace(/〔([^〕]*)〕/g, (m, ph) => {
      const f = fieldFor(g, ph);
      if (!f) return m;
      const val = v[f.key];
      return f.type === "date" ? (fmtDate(val) || m) : (val || m);
    });
    const blocks = [], text = [];
    const title = fill(g.title);
    g.template.split("\n").forEach(line => {
      if (line.includes("← attach")) {
        line = v.attach ? line.replace(/\s*← attach.*$/, "") : "끝.";
      }
      if (/〔표:/.test(line)) {
        const rs = rows.filter(r => r.some(x => x));
        const tr = [cols.map(c => ({ text: c.label, header: true })), ...rs.map(r => cols.map((_, i) => ({ text: r[i] || "" })))];
        blocks.push({ type: "table", rows: tr });
        text.push(...tr.map(r => "    " + r.map(c => c.text).join(" | ")));
        return;
      }
      const ci = cols.findIndex(c => line.includes(`〔${c.label}〕`));
      if (ci >= 0) {
        rows.filter(r => r.some(x => x)).forEach(r => {
          const l = fill(line.replace(/〔([^〕]*)〕/g, (m, ph) => { const k = cols.findIndex(c => c.label === ph); return k >= 0 ? (r[k] || "") : m; }));
          blocks.push({ type: "p", text: l }); text.push(l);
        });
        return;
      }
      const l = fill(line);
      blocks.push({ type: "p", text: l }); text.push(l);
    });
    return { title, blocks: [{ type: "title", text: title }, ...blocks], text: text.join("\n") };
  }

  function renderGenerator(body, gens) {
    let gi = 0;
    const state = gens.map(g => ({ v: Object.fromEntries(g.fields.map(f => [f.key, f.default || (f.type === "checkbox" ? false : "")])), rows: g.table ? [g.table.columns.map(() => "")] : [] }));
    const draw = () => {
      const g = gens[gi], st = state[gi], cols = g.table ? g.table.columns : [];
      body.innerHTML = `
        ${gens.length > 1 ? `<div class="pick">${gens.map((x, i) => `<button data-g="${i}" class="${i === gi ? "on" : ""}">${esc(x.name)}</button>`).join("")}</div>` : ""}
        <div class="gen">
          <div class="card panel"><h4>입력</h4>
            ${g.fields.map(f => f.type === "checkbox"
              ? `<label class="field check"><input type="checkbox" data-f="${f.key}" ${st.v[f.key] ? "checked" : ""}> <span>${esc(f.label)}</span><small>${esc(f.placeholder)}</small></label>`
              : `<div class="field"><label for="f_${f.key}">${esc(f.label)}</label>
                 <input id="f_${f.key}" type="${f.type === "date" ? "date" : "text"}" data-f="${f.key}" value="${esc(st.v[f.key])}" placeholder="${esc(f.type === "date" ? "" : f.placeholder)}">
                 ${f.type === "date" && f.placeholder ? `<small>${todo(f.placeholder)}</small>` : ""}</div>`).join("")}
            ${g.table ? `<div class="field"><label>${esc(g.table.label)}</label>
              <div class="rows">${st.rows.map((r, ri) => `<div class="row" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr)) 30px">
                ${cols.map((c, ci) => `<input data-r="${ri}" data-c="${ci}" value="${esc(r[ci])}" placeholder="${esc(c.placeholder || c.label)}" title="${esc(c.label)}">`).join("")}
                <button class="x" data-del="${ri}" title="행 삭제">✕</button></div>`).join("")}
              <button class="ghost" id="addrow">+ 행 추가</button></div></div>` : ""}
          </div>
          <div class="card panel"><h4>미리보기</h4>
            <div class="doc" id="out"></div>
            <div class="actions"><button class="btn primary" id="dl">한글(HWPX) 받기</button><button class="btn line" id="cp">본문 복사</button></div>
          </div>
        </div>`;
      const refresh = () => {
        const r = build(g, st.v, st.rows);
        $("#out").innerHTML = HWPX.modelToHtml(r.blocks).replace(/〔([^〕]*)〕/g, '<mark class="todo">$1</mark>');
        return r;
      };
      refresh();
      body.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { gi = +b.dataset.g; draw(); });
      body.querySelectorAll("[data-f]").forEach(el => el.oninput = el.onchange = () => { st.v[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value; refresh(); });
      body.querySelectorAll("[data-r]").forEach(el => el.oninput = () => { st.rows[+el.dataset.r][+el.dataset.c] = el.value; refresh(); });
      body.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { st.rows.splice(+b.dataset.del, 1); if (!st.rows.length) st.rows.push(cols.map(() => "")); draw(); });
      const add = $("#addrow"); if (add) add.onclick = () => { st.rows.push(cols.map(() => "")); draw(); };
      $("#cp").onclick = () => copy(refresh().text);
      $("#dl").onclick = () => { const r = refresh(); download(HWPX.buildHwpx(r.blocks, r.title), safeName(r.title) + ".hwpx", "application/hwp+zip"); };
    };
    draw();
  }

  // ---------- 시작 ----------
  $("#year-badge").textContent = year + "학년도";
  $("#data-date").textContent = "데이터 기준일 " + D.meta.dataDate;
  $("#official-links").innerHTML = D.meta.officialLinks.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗</a>`).join("");
  route();
})();
