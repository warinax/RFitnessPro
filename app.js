"use strict";

(function () {
  var state = FitData.load();
  if (!state) {
    state = FitData.demoState();
    FitData.save(state);
  }

  var role = "trainer";
  var trainerTab = "clients";
  var clientSession = null;
  var dataMessage = "";

  var root = document.getElementById("app");

  var TABS = [
    ["clients", "Клиенты"],
    ["exercises", "Упражнения"],
    ["templates", "Заготовки"],
    ["assignments", "Назначения"],
    ["data", "Данные"]
  ];

  var STATUS_LABELS = { assigned: "назначено", done: "пройдено" };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function formatDate(iso) {
    var parts = String(iso).split("-");
    if (parts.length !== 3) return String(iso);
    return parts[2] + "." + parts[1] + "." + parts[0];
  }

  function setsLabel(item) {
    var label = item.sets + " × " + item.reps;
    if (item.weight) label += " · " + item.weight + " кг";
    return label;
  }

  function clientById(id) {
    return state.clients.filter(function (c) { return c.id === id; })[0] || null;
  }

  function exerciseById(id) {
    return state.exercises.filter(function (e) { return e.id === id; })[0] || null;
  }

  function render() {
    root.textContent = "";
    root.appendChild(renderHeader());
    root.appendChild(role === "trainer" ? renderTrainer() : renderClient());
  }

  function renderHeader() {
    var header = el("header", "topbar");
    header.appendChild(el("h1", "logo", "Фитнес-трекер"));
    var switcher = el("div", "role-switch");
    [["trainer", "Тренер"], ["client", "Клиент"]].forEach(function (pair) {
      var btn = el("button", "role-btn" + (role === pair[0] ? " active" : ""), pair[1]);
      btn.type = "button";
      btn.addEventListener("click", function () {
        role = pair[0];
        render();
      });
      switcher.appendChild(btn);
    });
    header.appendChild(switcher);
    return header;
  }

  function renderTrainer() {
    var wrap = el("main", "content");
    var tabs = el("nav", "tabs");
    TABS.forEach(function (pair) {
      var btn = el("button", "tab" + (trainerTab === pair[0] ? " active" : ""), pair[1]);
      btn.type = "button";
      btn.addEventListener("click", function () {
        trainerTab = pair[0];
        render();
      });
      tabs.appendChild(btn);
    });
    wrap.appendChild(tabs);

    if (trainerTab === "clients") wrap.appendChild(clientsPanel());
    if (trainerTab === "exercises") wrap.appendChild(exercisesPanel());
    if (trainerTab === "templates") wrap.appendChild(templatesPanel());
    if (trainerTab === "assignments") wrap.appendChild(assignmentsPanel());
    if (trainerTab === "data") wrap.appendChild(dataPanel());
    return wrap;
  }

  function clientsPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Клиенты (" + state.clients.length + ")"));
    if (state.clients.length === 0) panel.appendChild(el("p", "muted", "Пока нет клиентов."));
    state.clients.forEach(function (c) {
      var card = el("div", "card");
      card.appendChild(el("h3", null, c.name));
      var codeLine = el("p", null, "Код входа: ");
      codeLine.appendChild(el("span", "code-badge", c.code));
      card.appendChild(codeLine);
      var count = state.assignments.filter(function (a) { return a.client_id === c.id; }).length;
      card.appendChild(el("p", "muted", "Назначений: " + count));
      panel.appendChild(card);
    });
    return panel;
  }

  function exercisesPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Упражнения (" + state.exercises.length + ")"));
    var card = el("div", "card");
    state.exercises.forEach(function (ex) {
      var row = el("div", "row");
      var name = el("span", "row-name", ex.name);
      if (ex.muscle) name.appendChild(el("span", "tag", ex.muscle));
      row.appendChild(name);
      card.appendChild(row);
    });
    panel.appendChild(card);
    return panel;
  }

  function templatesPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Заготовки (" + state.templates.length + ")"));
    state.templates.forEach(function (t) {
      var card = el("div", "card");
      card.appendChild(el("h3", null, t.name));
      t.items.forEach(function (it) {
        var ex = exerciseById(it.exercise_id);
        var row = el("div", "row");
        row.appendChild(el("span", "row-name", ex ? ex.name : "Упражнение удалено"));
        row.appendChild(el("span", "num", setsLabel(it)));
        card.appendChild(row);
      });
      panel.appendChild(card);
    });
    return panel;
  }

  function assignmentsPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Назначения (" + state.assignments.length + ")"));
    if (state.assignments.length === 0) panel.appendChild(el("p", "muted", "Пока нет назначений."));
    state.assignments.forEach(function (a) {
      var client = clientById(a.client_id);
      var card = el("div", "card");
      card.appendChild(el("h3", null, client ? client.name : "Клиент удалён"));
      card.appendChild(el("p", null, a.template_name || "Тренировка"));
      var meta = el("p", "muted");
      meta.appendChild(el("span", "num", formatDate(a.date)));
      meta.appendChild(document.createTextNode(" · " + (STATUS_LABELS[a.status] || a.status)));
      card.appendChild(meta);
      panel.appendChild(card);
    });
    return panel;
  }

  function dataPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Данные"));
    var card = el("div", "card");
    card.appendChild(el("p", "muted", "Данные хранятся в памяти этого браузера и сохраняются автоматически после каждого действия."));
    card.appendChild(el("p", "num",
      "Клиентов: " + state.clients.length +
      " · Упражнений: " + state.exercises.length +
      " · Заготовок: " + state.templates.length +
      " · Назначений: " + state.assignments.length));

    var exportBtn = el("button", "btn btn-lime", "Скачать JSON (экспорт)");
    exportBtn.type = "button";
    exportBtn.addEventListener("click", function () {
      FitData.logChange(state, "Экспорт JSON");
      FitData.save(state);
      FitData.exportJSON(state);
      dataMessage = "Файл выгрузки скачан. Проверь папку «Загрузки».";
      render();
    });
    card.appendChild(exportBtn);

    var fileInput = el("input", "hidden-file");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var parsed = null;
        try {
          parsed = JSON.parse(String(reader.result));
        } catch (e) {
          parsed = null;
        }
        if (!FitData.validate(parsed)) {
          dataMessage = "Не удалось прочитать файл: это не выгрузка трекера.";
          render();
          return;
        }
        localStorage.setItem(FitData.BACKUP_KEY, JSON.stringify(state));
        state = parsed;
        FitData.logChange(state, "Импорт JSON");
        FitData.save(state);
        clientSession = null;
        dataMessage = "Данные загружены из файла. Прежние данные сохранены как резервная копия в браузере.";
        render();
      };
      reader.readAsText(file);
    });
    card.appendChild(fileInput);

    var importBtn = el("button", "btn btn-electric", "Загрузить JSON (импорт)");
    importBtn.type = "button";
    importBtn.addEventListener("click", function () {
      fileInput.click();
    });
    card.appendChild(importBtn);

    card.appendChild(el("p", "data-message", dataMessage));
    panel.appendChild(card);
    panel.appendChild(el("p", "muted", "Конструктор тренировок, плеер клиента и синхронизация — следующие шаги."));
    return panel;
  }

  function renderClient() {
    var wrap = el("main", "content");
    if (!clientSession) {
      wrap.appendChild(loginCard());
      return wrap;
    }

    var hello = el("section", "card");
    hello.appendChild(el("h2", null, "Привет, " + clientSession.name));
    hello.appendChild(el("p", "muted", "Сегодня: " + formatDate(FitData.todayISO())));
    wrap.appendChild(hello);

    var todays = state.assignments.filter(function (a) {
      return a.client_id === clientSession.id && a.date === FitData.todayISO();
    });
    if (todays.length === 0) {
      wrap.appendChild(el("p", "muted", "На сегодня тренировок нет."));
    }
    todays.forEach(function (a) {
      var card = el("section", "card");
      card.appendChild(el("h3", null, a.template_name || "Тренировка"));
      (a.snapshot || []).forEach(function (item) {
        var row = el("div", "row");
        row.appendChild(el("span", "row-name", item.name));
        row.appendChild(el("span", "num", setsLabel(item)));
        card.appendChild(row);
      });
      wrap.appendChild(card);
    });

    wrap.appendChild(el("p", "muted", "Отметка подходов, RPE и таймер отдыха появятся на следующем шаге."));

    var logoutBtn = el("button", "btn", "Выйти");
    logoutBtn.type = "button";
    logoutBtn.addEventListener("click", function () {
      clientSession = null;
      render();
    });
    wrap.appendChild(logoutBtn);
    return wrap;
  }

  function loginCard() {
    var card = el("section", "card login-card");
    card.appendChild(el("h2", null, "Вход по коду"));
    card.appendChild(el("p", "muted", "Введи код из 6 символов, который дал тренер."));

    var input = el("input", "code-input");
    input.type = "text";
    input.maxLength = 6;
    input.placeholder = "ABC123";
    input.autocapitalize = "characters";
    input.autocomplete = "off";
    input.spellcheck = false;

    var err = el("p", "error", "");

    var btn = el("button", "btn btn-lime btn-big", "Показать тренировку");
    btn.type = "button";

    function tryLogin() {
      var code = input.value.trim().toUpperCase();
      var found = null;
      state.clients.forEach(function (c) {
        if (String(c.code).toUpperCase() === code) found = c;
      });
      if (!found) {
        err.textContent = "Код не найден. Проверь символы или спроси тренера.";
        return;
      }
      clientSession = found;
      render();
    }

    btn.addEventListener("click", tryLogin);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") tryLogin();
    });

    card.appendChild(input);
    card.appendChild(err);
    card.appendChild(btn);
    card.appendChild(el("p", "muted demo-hint", "Демо-код для проверки: DEMO01"));
    return card;
  }

  render();
})();