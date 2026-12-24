const KEY = "orbita_os_v1";

const defaults = {
  name: "Explorer",
  tasks: [],
  habits: [
    { id: 1, name: "Read for 15 minutes", checks: [] },
    { id: 2, name: "Move or stretch", checks: [] },
    { id: 3, name: "Plan tomorrow", checks: [] }
  ],
  study: [],
  notes: ""
};

let state = loadState();
let currentFilter = "all";
let timerSeconds = 25 * 60;
let timerInterval = null;
let timerRunning = false;

const $ = id => document.getElementById(id);

function loadState() {
  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem(KEY) || "{}")
    };
  } catch {
    return structuredClone(defaults);
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    toast("Storage is full. Export a backup or remove some data.");
  }
}

function uid() {
  return Date.now() + Math.floor(Math.random() * 1000);
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2200);
}

function safeText(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function setHeader(view) {
  const names = {
    dashboard: ["Overview", "YOUR PERSONAL WORKSPACE", "A clear space to think, plan and make progress."],
    tasks: ["Tasks", "TASK MANAGEMENT", "Capture your tasks and decide what matters next."],
    study: ["Study planner", "LEARNING WORKSPACE", "Make a realistic plan for your learning."],
    habits: ["Habits", "DAILY CONSISTENCY", "Build routines one check-in at a time."],
    focus: ["Focus timer", "FOCUS MODE", "Give one meaningful task your attention."],
    notes: ["Quick notes", "YOUR THOUGHT SPACE", "Keep useful ideas close at hand."],
    settings: ["Settings", "PERSONALISE YOUR SPACE", "Manage your workspace and local data."]
  };

  const [title, eyebrow, sub] = names[view];

  $("pageCrumb").textContent = title;
  $("pageTitle").innerHTML = view === "dashboard"
    ? `Good day, <span id="greetingName">${safeText(state.name || "Explorer")}</span>.`
    : title;

  $("eyebrow").textContent = eyebrow;
  $("pageSubtitle").textContent = sub;

  document.querySelectorAll(".view").forEach(v =>
    v.classList.toggle("active", v.id === `view-${view}`)
  );

  document.querySelectorAll(".nav-item[data-view]").forEach(b =>
    b.classList.toggle("active", b.dataset.view === view)
  );

  $("sidebar").classList.remove("open");
}

function navigate(view) {
  setHeader(view);
  if (view === "dashboard") renderDashboard();
  if (view === "tasks") renderTasks();
  if (view === "study") renderStudy();
  if (view === "habits") renderHabits();
  if (view === "notes") renderNotes();
}

function renderDashboard() {
  const completed = state.tasks.filter(t => t.done).length;
  const remaining = state.tasks.length - completed;
  const checked = state.habits.filter(h => h.checks.includes(todayKey())).length;
  const planned = state.study.filter(s => s.date === todayKey()).length;
  const pct = state.tasks.length
    ? Math.round(completed / state.tasks.length * 100)
    : 0;

  $("statCompleted").textContent = completed;
  $("statRemaining").textContent = remaining;
  $("statTaskHint").textContent =
    `${state.tasks.length} task${state.tasks.length === 1 ? "" : "s"} in your list`;

  $("statHabits").textContent = `${checked}/${state.habits.length}`;
  $("statStudy").textContent = planned;
  $("progressPercent").textContent = pct + "%";

  $("progressRing").style.background =
    `conic-gradient(var(--cyan) ${pct * 3.6}deg,#24354c 0deg)`;

  $("progressCaption").textContent = state.tasks.length
    ? `${completed} of ${state.tasks.length} tasks completed.`
    : "Add a task to begin your progress.";

  const list = state.tasks.filter(t => !t.done).slice(0, 4);

  $("dashboardTasks").innerHTML = list.length
    ? list.map(t => `
      <div class="compact-row">
        <input class="check" type="checkbox"
          data-task-check="${t.id}" aria-label="Complete task">
        <span class="row-title">${safeText(t.title)}</span>
        <span class="priority ${t.priority}">${t.priority}</span>
      </div>
    `).join("")
    : `<div class="empty-state">You're all clear. Add a task when you're ready.</div>`;

  $("dashboardHabits").innerHTML = state.habits.length
    ? state.habits.map(h => {
        const done = h.checks.includes(todayKey());
        return `
          <div class="habit-mini">
            <span>${safeText(h.name)}</span>
            <button class="habit-check ${done ? "done" : ""}"
              data-habit-check="${h.id}" aria-label="Check habit">
              ${done ? "✓" : "＋"}
            </button>
          </div>
        `;
      }).join("")
    : `<div class="empty-state">Add your first habit.</div>`;
}

function renderTasks() {
  const arr = state.tasks.filter(t =>
    currentFilter === "all" ||
    (currentFilter === "open" ? !t.done : t.done)
  );

  $("taskList").innerHTML = arr.length
    ? arr.map(t => `
      <div class="task-row ${t.done ? "is-done" : ""}">
        <input class="check" type="checkbox"
          data-task-check="${t.id}" ${t.done ? "checked" : ""}
          aria-label="Complete task">
        <span class="row-title">${safeText(t.title)}</span>
        <span class="priority ${t.priority}">${t.priority}</span>
        <button class="icon-btn" data-delete-task="${t.id}"
          aria-label="Delete task">×</button>
      </div>
    `).join("")
    : `<div class="empty-state">No tasks here yet. Add one small next step.</div>`;

  document.querySelectorAll(".filter").forEach(b =>
    b.classList.toggle("active", b.dataset.filter === currentFilter)
  );
}

function renderStudy() {
  const arr = [...state.study].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time)
  );

  $("studyList").innerHTML = arr.length
    ? arr.map(s => `
      <div class="study-row">
        <span class="study-time">${safeText(s.time)}</span>
        <div class="study-meta">
          <strong>${safeText(s.subject)}</strong>
          <small>${s.date === todayKey() ? "Today" : safeText(s.date)} · ${s.duration} minutes</small>
        </div>
        <button class="icon-btn" data-delete-study="${s.id}"
          aria-label="Delete session">×</button>
      </div>
    `).join("")
    : `<div class="empty-state">Your study plan is waiting. Add a session above.</div>`;
}

function renderHabits() {
  const today = todayKey();

  $("habitList").innerHTML = state.habits.length
    ? state.habits.map(h => {
        const done = h.checks.includes(today);
        return `
          <div class="habit-row">
            <span class="habit-emoji">◈</span>
            <span class="row-title">${safeText(h.name)}</span>
            <button class="habit-check ${done ? "done" : ""}"
              data-habit-check="${h.id}">
              ${done ? "✓ Done" : "Check in"}
            </button>
            <button class="icon-btn" data-delete-habit="${h.id}"
              aria-label="Delete habit">×</button>
          </div>
        `;
      }).join("")
    : `<div class="empty-state">Add one habit you would like to practise.</div>`;
}

function renderNotes() {
  $("notesArea").value = state.notes || "";
  $("noteCount").textContent = `${(state.notes || "").length} / 10000`;
}

function renderAll() {
  renderDashboard();
  renderTasks();
  renderStudy();
  renderHabits();
  renderNotes();

  $("nameInput").value = state.name || "";
  $("greetingName")?.replaceChildren(
    document.createTextNode(state.name || "Explorer")
  );

  $("avatar").textContent =
    (state.name || "A").trim().charAt(0).toUpperCase() || "A";
}

function addTask(title, priority) {
  state.tasks.unshift({
    id: uid(),
    title,
    priority,
    done: false,
    created: Date.now()
  });

  save();
  renderAll();
  toast("Task added.");
}

document.addEventListener("click", e => {
  const nav = e.target.closest("[data-view]");
  if (nav) navigate(nav.dataset.view);

  const go = e.target.closest("[data-go]");
  if (go) navigate(go.dataset.go);

  const check = e.target.closest("[data-task-check]");
  if (check) {
    const t = state.tasks.find(x => x.id == check.dataset.taskCheck);
    if (t) t.done = check.checked;
    save();
    renderAll();
  }

  const del = e.target.closest("[data-delete-task]");
  if (del) {
    state.tasks = state.tasks.filter(t => t.id != del.dataset.deleteTask);
    save();
    renderAll();
    toast("Task deleted.");
  }

  const hc = e.target.closest("[data-habit-check]");
  if (hc) {
    const h = state.habits.find(x => x.id == hc.dataset.habitCheck);
    if (h) {
      const k = todayKey();
      h.checks = h.checks.includes(k)
        ? h.checks.filter(x => x !== k)
        : [...h.checks, k];
      save();
      renderAll();
    }
  }

  const dh = e.target.closest("[data-delete-habit]");
  if (dh) {
    state.habits = state.habits.filter(h => h.id != dh.dataset.deleteHabit);
    save();
    renderAll();
  }

  const ds = e.target.closest("[data-delete-study]");
  if (ds) {
    state.study = state.study.filter(s => s.id != ds.dataset.deleteStudy);
    save();
    renderStudy();
    renderDashboard();
  }

  const filter = e.target.closest("[data-filter]");
  if (filter) {
    currentFilter = filter.dataset.filter;
    renderTasks();
  }

  const preset = e.target.closest("[data-minutes]");
  if (preset && !timerRunning) {
    timerSeconds = Number(preset.dataset.minutes) * 60;
    updateTimer();
    document.querySelectorAll(".preset").forEach(b =>
      b.classList.toggle("active", b === preset)
    );
  }
});

$("taskForm").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("taskInput").value.trim();

  if (v) {
    addTask(v, $("taskPriority").value);
    $("taskInput").value = "";
  }
});

function openTaskForm() {
  navigate("tasks");
  $("taskInput").focus();
}

$("quickAddBtn").addEventListener("click", openTaskForm);
$("addTaskBtn").addEventListener("click", () => $("taskInput").focus());

$("studyForm").addEventListener("submit", e => {
  e.preventDefault();
  const subject = $("studySubject").value.trim();
  if (!subject) return;

  state.study.push({
    id: uid(),
    subject,
    time: $("studyTime").value,
    duration: Math.max(5, Math.min(240, Number($("studyDuration").value) || 30)),
    date: todayKey()
  });

  save();
  $("studySubject").value = "";
  renderStudy();
  renderDashboard();
  toast("Study session planned.");
});

$("habitForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("habitInput").value.trim();
  if (!name) return;

  state.habits.push({ id: uid(), name, checks: [] });
  save();
  $("habitInput").value = "";
  renderAll();
  toast("Habit added.");
});

$("notesArea").addEventListener("input", e => {
  state.notes = e.target.value;
  save();
  $("noteCount").textContent = `${state.notes.length} / 10000`;
  $("noteSaved").textContent = "Saved locally";
});

$("saveName").addEventListener("click", () => {
  state.name = $("nameInput").value.trim().slice(0, 30) || "Explorer";
  save();
  renderAll();
  setHeader("settings");
  toast("Display name saved.");
});

$("exportData").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "orbita-backup.json";
  a.click();
  URL.revokeObjectURL(url);
  toast("Backup exported.");
});

$("importFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const data = JSON.parse(await file.text());

    if (
      !data ||
      !Array.isArray(data.tasks) ||
      !Array.isArray(data.habits) ||
      !Array.isArray(data.study)
    ) throw Error();

    state = { ...defaults, ...data };
    save();
    renderAll();
    toast("Backup imported.");
  } catch {
    toast("That backup file could not be read.");
  }

  e.target.value = "";
});

$("clearData").addEventListener("click", () => {
  if (confirm("Clear all ORBITA data saved in this browser? Export a backup first if you want to keep it.")) {
    state = structuredClone(defaults);
    save();
    renderAll();
    toast("Local workspace cleared.");
  }
});

function updateTimer() {
  const m = Math.floor(timerSeconds / 60);
  const s = timerSeconds % 60;

  $("timerDisplay").textContent =
    `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

$("timerStart").addEventListener("click", () => {
  if (timerRunning) {
    clearInterval(timerInterval);
    timerRunning = false;
    $("timerStart").textContent = "Resume focus";
    $("timerMessage").textContent = "Paused. Resume when you're ready.";
    return;
  }

  timerRunning = true;
  $("timerStart").textContent = "Pause";
  $("timerMessage").textContent = "Stay with one task. You've got this.";

  timerInterval = setInterval(() => {
    timerSeconds--;
    updateTimer();

    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      $("timerStart").textContent = "Start focus";
      $("timerMessage").textContent = "Session complete. Take a short break.";
      toast("Focus session complete!");
    }
  }, 1000);
});

$("timerReset").addEventListener("click", () => {
  clearInterval(timerInterval);
  timerRunning = false;
  timerSeconds = 25 * 60;
  updateTimer();

  $("timerStart").textContent = "Start focus";
  $("timerMessage").textContent = "Timer reset. Ready when you are.";

  document.querySelectorAll(".preset").forEach(b =>
    b.classList.toggle("active", b.dataset.minutes === "25")
  );
});

$("menuBtn").addEventListener("click", () =>
  $("sidebar").classList.toggle("open")
);

$("todayLabel").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric"
});

$("year").textContent = new Date().getFullYear();

setHeader("dashboard");
renderAll();
updateTimer();
