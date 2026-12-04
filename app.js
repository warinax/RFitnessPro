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
  var clientTab = "today";
  var dataMessage = "";
  var drafts = {};
  var rest = { active: false, end: 0 };
  var builder = { name: "", exerciseId: "", sets: "3", reps: "10", weight: "", items: [] };
  var assignDraft = null;
  var templatesMessage = "";
  var clientDraft = { name: "" };
  var exerciseDraft = { name: "", muscle: "" };
  var clientsMessage = "";
  var exercisesMessage = "";
  var cloudDraft = FitSync.loadConfig() || { url: "", apiKey: "", accessToken: "" };
  var cloudMessage = "";

  var root = document.getElementById("app");

  setInterval(function () {
    var node = document.getElementById("rest-seconds");
    if (!node || !rest.active) return;
    var left = Math.max(0, Math.ceil((rest.end - Date.now()) / 1000));
    node.textContent = left > 0 ? left + " сек" : "Отдых закончен — следующий подход";
  }, 1000);

  var TABS = [
    ["clients", "Клиенты"],
    ["exercises", "Упражнения"],
    ["templates", "Заготовки"],
    ["assignments", "Назначения"],
    ["progress", "Прогресс"],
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
        templatesMessage = "";
        clientsMessage = "";
        exercisesMessage = "";
        render();
      });
      tabs.appendChild(btn);
    });
    wrap.appendChild(tabs);

    if (trainerTab === "clients") wrap.appendChild(clientsPanel());
    if (trainerTab === "exercises") wrap.appendChild(exercisesPanel());
    if (trainerTab === "templates") wrap.appendChild(templatesPanel());
    if (trainerTab === "assignments") wrap.appendChild(assignmentsPanel());
    if (trainerTab === "progress") wrap.appendChild(progressPanel());
    if (trainerTab === "data") wrap.appendChild(dataPanel());
    return wrap;
  }

  function clientsPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Клиенты (" + state.clients.length + ")"));
    if (clientsMessage) panel.appendChild(el("p", "data-message", clientsMessage));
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
    panel.appendChild(clientFormCard());
    return panel;
  }

  function clientFormCard() {
    var card = el("div", "card");
    card.appendChild(el("h3", null, "Новый клиент"));
    var nameField = el("label", "field");
    nameField.appendChild(el("span", "field-label", "Имя клиента"));
    var nameInput = el("input", "text-input");
    nameInput.type = "text";
    nameInput.placeholder = "Например «Мария»";
    nameInput.value = clientDraft.name;
    nameInput.addEventListener("input", function () { clientDraft.name = nameInput.value; });
    nameField.appendChild(nameInput);
    card.appendChild(nameField);

    var err = el("p", "error", "");
    function addClient() {
      var created = FitData.addClient(state, clientDraft.name);
      if (!created) {
        err.textContent = "Впиши имя клиента.";
        return;
      }
      FitData.save(state);
      clientDraft.name = "";
      clientsMessage = "Клиент добавлен. Код входа: " + created.code + " — передай его клиенту.";
      render();
    }
    nameInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") addClient();
    });
    var btn = el("button", "btn btn-lime", "Добавить клиента");
    btn.type = "button";
    btn.addEventListener("click", addClient);
    card.appendChild(err);
    card.appendChild(btn);
    card.appendChild(el("p", "muted", "Код из 6 символов создаётся автоматически. Клиент вводит его в окне «Клиент»."));
    return card;
  }

  function exercisesPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Упражнения (" + state.exercises.length + ")"));
    if (exercisesMessage) panel.appendChild(el("p", "data-message", exercisesMessage));
    var card = el("div", "card");
    state.exercises.forEach(function (ex) {
      var row = el("div", "row");
      var name = el("span", "row-name", ex.name);
      if (ex.muscle) name.appendChild(el("span", "tag", ex.muscle));
      row.appendChild(name);
      card.appendChild(row);
    });
    panel.appendChild(card);
    panel.appendChild(exerciseFormCard());
    return panel;
  }

  function exerciseFormCard() {
    var card = el("div", "card");
    card.appendChild(el("h3", null, "Новое упражнение"));
    var nameField = el("label", "field");
    nameField.appendChild(el("span", "field-label", "Название"));
    var nameInput = el("input", "text-input");
    nameInput.type = "text";
    nameInput.placeholder = "Например «Выпады с гантелями»";
    nameInput.value = exerciseDraft.name;
    nameInput.addEventListener("input", function () { exerciseDraft.name = nameInput.value; });
    nameField.appendChild(nameInput);
    card.appendChild(nameField);

    var muscleField = el("label", "field");
    muscleField.appendChild(el("span", "field-label", "Группа мышц (необязательно)"));
    var muscleInput = el("input", "text-input");
    muscleInput.type = "text";
    muscleInput.placeholder = "Например «Ноги»";
    muscleInput.value = exerciseDraft.muscle;
    muscleInput.addEventListener("input", function () { exerciseDraft.muscle = muscleInput.value; });
    muscleField.appendChild(muscleInput);
    card.appendChild(muscleField);

    var err = el("p", "error", "");
    function addExercise() {
      var created = FitData.addExercise(state, exerciseDraft.name, exerciseDraft.muscle);
      if (!created) {
        err.textContent = "Впиши название упражнения.";
        return;
      }
      FitData.save(state);
      exerciseDraft.name = "";
      exerciseDraft.muscle = "";
      exercisesMessage = "Упражнение добавлено в библиотеку — оно доступно в конструкторе заготовок.";
      render();
    }
    nameInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") addExercise();
    });
    var btn = el("button", "btn btn-lime", "Добавить упражнение");
    btn.type = "button";
    btn.addEventListener("click", addExercise);
    card.appendChild(err);
    card.appendChild(btn);
    return card;
  }

  function templatesPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Заготовки (" + state.templates.length + ")"));
    if (templatesMessage) panel.appendChild(el("p", "data-message", templatesMessage));
    if (assignDraft) panel.appendChild(assignCard());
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
      var assignBtn = el("button", "btn btn-electric", "Назначить клиенту");
      assignBtn.type = "button";
      assignBtn.addEventListener("click", function () {
        assignDraft = {
          templateId: t.id,
          clientId: state.clients[0] ? state.clients[0].id : "",
          date: FitData.todayISO()
        };
        templatesMessage = "";
        render();
      });
      card.appendChild(assignBtn);
      panel.appendChild(card);
    });
    panel.appendChild(builderCard());
    return panel;
  }

  function assignCard() {
    var template = state.templates.filter(function (t) { return t.id === assignDraft.templateId; })[0];
    var card = el("div", "card assign-card");
    card.appendChild(el("h3", null, "Назначить: " + (template ? template.name : "")));
    if (state.clients.length === 0) {
      card.appendChild(el("p", "error", "Сначала добавь клиента во вкладке «Клиенты»."));
    }

    var clientField = el("label", "field");
    clientField.appendChild(el("span", "field-label", "Клиент"));
    var clientSelect = el("select", "select-input");
    state.clients.forEach(function (c) {
      var opt = el("option", null, c.name + " · " + c.code);
      opt.value = c.id;
      if (c.id === assignDraft.clientId) opt.selected = true;
      clientSelect.appendChild(opt);
    });
    clientSelect.addEventListener("change", function () { assignDraft.clientId = clientSelect.value; });
    clientField.appendChild(clientSelect);
    card.appendChild(clientField);

    var dateField = el("label", "field");
    dateField.appendChild(el("span", "field-label", "Дата тренировки"));
    var dateInput = el("input", "num-input date-input");
    dateInput.type = "date";
    dateInput.value = assignDraft.date;
    dateInput.addEventListener("change", function () { assignDraft.date = dateInput.value; });
    dateField.appendChild(dateInput);
    card.appendChild(dateField);

    var err = el("p", "error", "");
    var okBtn = el("button", "btn btn-lime", "Назначить");
    okBtn.type = "button";
    okBtn.addEventListener("click", function () {
      if (!assignDraft.clientId) { err.textContent = "Выбери клиента."; return; }
      if (!assignDraft.date) { err.textContent = "Выбери дату."; return; }
      var created = FitData.addAssignment(state, assignDraft.templateId, assignDraft.clientId, assignDraft.date);
      if (!created) { err.textContent = "Не удалось назначить: заготовка или клиент не найдены."; return; }
      FitData.save(state);
      assignDraft = null;
      templatesMessage = "Тренировка назначена. Клиент увидит её в своём окне в указанную дату.";
      trainerTab = "assignments";
      render();
    });
    var cancelBtn = el("button", "btn", "Отмена");
    cancelBtn.type = "button";
    cancelBtn.addEventListener("click", function () {
      assignDraft = null;
      render();
    });
    card.appendChild(err);
    card.appendChild(okBtn);
    card.appendChild(cancelBtn);
    return card;
  }

  function labeledInput(labelText, value, inputMode, onChange) {
    var field = el("label", "field");
    field.appendChild(el("span", "field-label", labelText));
    var input = el("input", "num-input");
    input.type = "text";
    input.inputMode = inputMode;
    input.value = value;
    input.addEventListener("input", function () { onChange(input.value); });
    field.appendChild(input);
    return field;
  }

  function builderCard() {
    var card = el("div", "card");
    card.appendChild(el("h3", null, "Новая заготовка"));

    var nameField = el("label", "field");
    nameField.appendChild(el("span", "field-label", "Название тренировки"));
    var nameInput = el("input", "text-input");
    nameInput.type = "text";
    nameInput.placeholder = "Например «Фулбоди Б»";
    nameInput.value = builder.name;
    nameInput.addEventListener("input", function () { builder.name = nameInput.value; });
    nameField.appendChild(nameInput);
    card.appendChild(nameField);

    builder.items.forEach(function (it, idx) {
      var ex = exerciseById(it.exercise_id);
      var row = el("div", "row");
      row.appendChild(el("span", "row-name", ex ? ex.name : "Упражнение"));
      row.appendChild(el("span", "num", setsLabel(it)));
      var remove = el("button", "btn btn-small", "Убрать");
      remove.type = "button";
      remove.addEventListener("click", function () {
        builder.items.splice(idx, 1);
        render();
      });
      row.appendChild(remove);
      card.appendChild(row);
    });

    if (!builder.exerciseId && state.exercises[0]) builder.exerciseId = state.exercises[0].id;
    var addRow = el("div", "builder-row");
    var exSelect = el("select", "select-input");
    state.exercises.forEach(function (ex) {
      var opt = el("option", null, ex.name);
      opt.value = ex.id;
      if (ex.id === builder.exerciseId) opt.selected = true;
      exSelect.appendChild(opt);
    });
    exSelect.addEventListener("change", function () { builder.exerciseId = exSelect.value; });
    addRow.appendChild(exSelect);
    addRow.appendChild(labeledInput("Подходы", builder.sets, "numeric", function (v) { builder.sets = v; }));
    addRow.appendChild(labeledInput("Повторы", builder.reps, "numeric", function (v) { builder.reps = v; }));
    addRow.appendChild(labeledInput("Вес, кг", builder.weight, "decimal", function (v) { builder.weight = v; }));
    card.appendChild(addRow);

    var builderErr = el("p", "error", "");
    var addBtn = el("button", "btn", "Добавить упражнение");
    addBtn.type = "button";
    addBtn.addEventListener("click", function () {
      var sets = parseInt(builder.sets, 10);
      var reps = parseInt(builder.reps, 10);
      var weightRaw = String(builder.weight).trim();
      var weight = weightRaw === "" ? null : parseFloat(weightRaw.replace(",", "."));
      if (!builder.exerciseId || !(sets >= 1) || !(reps >= 1) || (weight !== null && !(weight >= 0))) {
        builderErr.textContent = "Проверь: подходы и повторы от 1, вес — число или пусто.";
        return;
      }
      builder.items.push({ exercise_id: builder.exerciseId, sets: sets, reps: reps, weight: weight });
      builderErr.textContent = "";
      render();
    });
    card.appendChild(addBtn);

    var saveBtn = el("button", "btn btn-lime", "Сохранить заготовку");
    saveBtn.type = "button";
    saveBtn.addEventListener("click", function () {
      var created = FitData.addTemplate(state, builder.name, builder.items);
      if (!created) {
        builderErr.textContent = "Впиши название и добавь хотя бы одно упражнение.";
        return;
      }
      FitData.save(state);
      builder.name = "";
      builder.items = [];
      templatesMessage = "Заготовка «" + created.name + "» сохранена. Назначь её клиенту.";
      render();
    });
    card.appendChild(saveBtn);
    card.appendChild(builderErr);
    return card;
  }

  function assignmentsPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Назначения (" + state.assignments.length + ")"));
    if (templatesMessage) panel.appendChild(el("p", "data-message", templatesMessage));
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
      var total = FitData.plannedSets(a);
      var recorded = FitData.recordedSets(state, a.id);
      if (total > 0) {
        card.appendChild(el("p", "num progress-line", "Подходы: " + recorded + " / " + total));
      }
      if (recorded > 0) appendFacts(card, a);
      panel.appendChild(card);
    });
    return panel;
  }

  function appendFacts(card, a) {
    (a.snapshot || []).forEach(function (item, exIdx) {
      var logs = state.set_log.filter(function (s) {
        return s.assignment_id === a.id && s.exercise_index === exIdx;
      }).sort(function (x, y) { return x.set_index - y.set_index; });
      if (logs.length === 0) return;
      card.appendChild(el("p", "ex-title-small", item.name));
      logs.forEach(function (s) {
        var row = el("div", "row");
        row.appendChild(el("span", "row-name", "Подход " + (s.set_index + 1)));
        row.appendChild(el("span", "num", s.weight + " кг × " + s.reps + " · RPE " + s.rpe));
        card.appendChild(row);
      });
    });
  }

  function progressPanel() {
    var panel = el("section");
    panel.appendChild(el("h2", "section-title", "Прогресс"));
    if (state.clients.length === 0) {
      panel.appendChild(el("p", "muted", "Добавь клиентов во вкладке «Клиенты»."));
      return panel;
    }
    state.clients.forEach(function (c) {
      var stats = FitData.clientStats(state, c.id);
      var card = el("div", "card");
      card.appendChild(el("h3", null, c.name));
      var rows = [
        ["Тренировок пройдено", String(stats.doneCount)],
        ["Подходов записано", String(stats.setsRecorded)],
        ["Среднее усилие (RPE)", stats.avgRpe === null ? "—" : String(stats.avgRpe)],
        ["Последняя тренировка", stats.lastDate ? formatDate(stats.lastDate) : "—"]
      ];
      rows.forEach(function (pair) {
        var row = el("div", "row");
        row.appendChild(el("span", "row-name", pair[0]));
        row.appendChild(el("span", "num", pair[1]));
        card.appendChild(row);
      });
      panel.appendChild(card);
    });
    panel.appendChild(el("p", "muted", "Считается по записанным подходам в этом браузере."));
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
    panel.appendChild(cloudCard());
    return panel;
  }

  function cloudCard() {
    var card = el("div", "card cloud-card");
    card.appendChild(el("h3", null, "Облако (экспериментально)"));
    card.appendChild(el("p", "muted", "Синхронизация через Supabase. Код написан, но на живой облаке ещё не проверен — подключение твоего проекта и будет проверкой."));

    var urlField = el("label", "field");
    urlField.appendChild(el("span", "field-label", "Адрес проекта (Project URL)"));
    var urlInput = el("input", "text-input");
    urlInput.type = "text";
    urlInput.placeholder = "https://xxxx.supabase.co";
    urlInput.value = cloudDraft.url;
    urlInput.addEventListener("input", function () { cloudDraft.url = urlInput.value; });
    urlField.appendChild(urlInput);
    card.appendChild(urlField);

    var keyField = el("label", "field");
    keyField.appendChild(el("span", "field-label", "Publishable-ключ (публичный ключ проекта)"));
    var keyInput = el("input", "text-input");
    keyInput.type = "text";
    keyInput.placeholder = "sb_publishable_...";
    keyInput.value = cloudDraft.apiKey;
    keyInput.addEventListener("input", function () { cloudDraft.apiKey = keyInput.value; });
    keyField.appendChild(keyInput);
    card.appendChild(keyField);

    if (cloudDraft.accessToken) {
      card.appendChild(el("p", "muted", "Токен доступа создан и хранится только в этом браузере:"));
      card.appendChild(el("p", "num token-line", cloudDraft.accessToken));
    }

    var pushBtn = el("button", "btn btn-lime", "Выгрузить в облако");
    pushBtn.type = "button";
    pushBtn.addEventListener("click", function () {
      var cfg = {
        url: cloudDraft.url.trim(),
        apiKey: cloudDraft.apiKey.trim(),
        accessToken: cloudDraft.accessToken || FitSync.makeToken()
      };
      if (!cfg.url || !cfg.apiKey) {
        cloudMessage = "Впиши адрес проекта и publishable-ключ.";
        render();
        return;
      }
      FitSync.saveConfig(cfg);
      cloudDraft = cfg;
      cloudMessage = "Выгружаю…";
      render();
      FitSync.push(cfg, state).then(function () {
        FitData.logChange(state, "Выгрузка в облако");
        FitData.save(state);
        cloudMessage = "Выгружено в облако: " + new Date().toLocaleTimeString();
        render();
      }).catch(function (err) {
        cloudMessage = "Выгрузка не удалась: " + err.message;
        render();
      });
    });
    card.appendChild(pushBtn);

    var pullBtn = el("button", "btn btn-electric", "Скачать из облака");
    pullBtn.type = "button";
    pullBtn.addEventListener("click", function () {
      var cfg = FitSync.loadConfig();
      if (!cfg) {
        cloudMessage = "Сначала заполни адрес и ключ и нажми «Выгрузить в облако».";
        render();
        return;
      }
      if (!window.confirm("Скачивание заменит данные этого браузера данными из облака. Резервная копия будет создана. Продолжить?")) {
        return;
      }
      cloudMessage = "Скачиваю…";
      render();
      FitSync.pull(cfg, state.trainer.id).then(function (row) {
        if (!row || !FitData.validate(row.state)) {
          cloudMessage = "В облаке нет данных этого тренера (или они повреждены).";
          render();
          return;
        }
        localStorage.setItem(FitData.BACKUP_KEY, JSON.stringify(state));
        state = row.state;
        FitData.logChange(state, "Скачано из облака");
        FitData.save(state);
        clientSession = null;
        cloudMessage = "Данные скачаны из облака. Прежние сохранены как резервная копия в браузере.";
        render();
      }).catch(function (err) {
        cloudMessage = "Скачивание не удалось: " + err.message;
        render();
      });
    });
    card.appendChild(pullBtn);

    card.appendChild(el("p", "data-message", cloudMessage));
    card.appendChild(el("p", "muted", "Пока облако подключает только тренер. Окно клиента на телефоне начнёт видеть данные на следующем шаге."));
    return card;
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

    var clientTabs = el("nav", "tabs");
    [["today", "Сегодня"], ["history", "История"]].forEach(function (pair) {
      var btn = el("button", "tab" + (clientTab === pair[0] ? " active" : ""), pair[1]);
      btn.type = "button";
      btn.addEventListener("click", function () {
        clientTab = pair[0];
        render();
      });
      clientTabs.appendChild(btn);
    });
    wrap.appendChild(clientTabs);

    if (clientTab === "history") {
      wrap.appendChild(historyPanel());
    } else {
      var todays = state.assignments.filter(function (a) {
        return a.client_id === clientSession.id && a.date === FitData.todayISO();
      });
      if (todays.length === 0) {
        wrap.appendChild(el("p", "muted", "На сегодня тренировок нет."));
      }
      var timerBtn = el("button", "btn" + (state.settings.restTimer ? " btn-electric" : ""), state.settings.restTimer ? "Таймер отдыха: включён" : "Таймер отдыха: выключен");
      timerBtn.type = "button";
      timerBtn.setAttribute("aria-pressed", state.settings.restTimer ? "true" : "false");
      timerBtn.addEventListener("click", function () {
        state.settings.restTimer = !state.settings.restTimer;
        if (!state.settings.restTimer) rest.active = false;
        FitData.save(state);
        render();
      });
      wrap.appendChild(timerBtn);

      if (rest.active) wrap.appendChild(restCard());

      if (todays.length > 0) {
        wrap.appendChild(el("p", "muted rpe-legend", "RPE — усилие: 10 — отказ, 9 — остался 1 повтор, 8 — 2, 7 — 3, 6 — 4 и больше. Нажми кнопку усилия, чтобы записать подход."));
      }
      todays.forEach(function (a) {
        wrap.appendChild(playerCard(a));
      });

      wrap.appendChild(el("p", "muted", "Новые тренировки тренер собирает и назначает в окне «Тренер» → «Заготовки»."));
    }

    var logoutBtn = el("button", "btn", "Выйти");
    logoutBtn.type = "button";
    logoutBtn.addEventListener("click", function () {
      clientSession = null;
      clientTab = "today";
      drafts = {};
      rest.active = false;
      render();
    });
    wrap.appendChild(logoutBtn);
    return wrap;
  }

  function historyPanel() {
    var panel = el("section");
    var items = FitData.clientHistory(state, clientSession.id);
    if (items.length === 0) {
      panel.appendChild(el("p", "muted", "История пуста — пройди первую тренировку, и она появится здесь."));
      return panel;
    }
    items.forEach(function (a) {
      var card = el("div", "card");
      card.appendChild(el("h3", null, a.template_name || "Тренировка"));
      var meta = el("p", "muted");
      meta.appendChild(el("span", "num", formatDate(a.date)));
      meta.appendChild(document.createTextNode(" · " + (STATUS_LABELS[a.status] || a.status)));
      card.appendChild(meta);
      var total = FitData.plannedSets(a);
      var recorded = FitData.recordedSets(state, a.id);
      if (total > 0) {
        card.appendChild(el("p", "num progress-line", "Подходы: " + recorded + " / " + total));
      }
      appendFacts(card, a);
      panel.appendChild(card);
    });
    return panel;
  }

  function restCard() {
    var card = el("section", "card rest-card");
    card.appendChild(el("h3", null, "Отдых"));
    var left = Math.max(0, Math.ceil((rest.end - Date.now()) / 1000));
    var seconds = el("p", "num rest-seconds", left > 0 ? left + " сек" : "Отдых закончен — следующий подход");
    seconds.id = "rest-seconds";
    card.appendChild(seconds);
    var skip = el("button", "btn", "Пропустить отдых");
    skip.type = "button";
    skip.addEventListener("click", function () {
      rest.active = false;
      render();
    });
    card.appendChild(skip);
    return card;
  }

  function playerCard(a) {
    var card = el("section", "card player");
    card.appendChild(el("h3", null, a.template_name || "Тренировка"));
    var total = FitData.plannedSets(a);
    var recorded = FitData.recordedSets(state, a.id);
    card.appendChild(el("p", "muted num", "Записано подходов: " + recorded + " / " + total));
    if (a.status === "done") {
      card.appendChild(el("p", "done-banner", "Тренировка пройдена — тренер видит результат."));
    }
    (a.snapshot || []).forEach(function (item, exIdx) {
      card.appendChild(el("h4", "ex-title", item.name));
      card.appendChild(el("p", "muted", "План: " + setsLabel(item)));
      for (var s = 0; s < item.sets; s++) {
        card.appendChild(setBox(a, item, exIdx, s));
      }
    });
    return card;
  }

  function setBox(a, item, exIdx, setIdx) {
    var logged = FitData.findSet(state, a.id, exIdx, setIdx);
    var box = el("div", "set-box" + (logged ? " set-done" : ""));
    var head = el("div", "row");
    head.appendChild(el("span", "row-name", "Подход " + (setIdx + 1)));

    if (logged) {
      head.appendChild(el("span", "num", logged.weight + " кг × " + logged.reps + " · RPE " + logged.rpe));
      box.appendChild(head);
      var undo = el("button", "btn btn-small", "Сбросить");
      undo.type = "button";
      undo.addEventListener("click", function () {
        FitData.clearSet(state, a.id, exIdx, setIdx);
        FitData.save(state);
        render();
      });
      box.appendChild(undo);
      return box;
    }

    head.appendChild(el("span", "num muted", "план " + item.reps + " повт" + (item.weight ? " · " + item.weight + " кг" : "")));
    box.appendChild(head);

    var key = a.id + ":" + exIdx + ":" + setIdx;
    if (!drafts[key]) {
      drafts[key] = {
        weight: item.weight != null ? String(item.weight) : "",
        reps: String(item.reps)
      };
    }

    var fields = el("div", "set-fields");
    var weightField = el("label", "field");
    weightField.appendChild(el("span", "field-label", "Вес, кг"));
    var weightInput = el("input", "num-input");
    weightInput.type = "text";
    weightInput.inputMode = "decimal";
    weightInput.value = drafts[key].weight;
    weightInput.addEventListener("input", function () { drafts[key].weight = weightInput.value; });
    weightField.appendChild(weightInput);
    var repsField = el("label", "field");
    repsField.appendChild(el("span", "field-label", "Повторы"));
    var repsInput = el("input", "num-input");
    repsInput.type = "text";
    repsInput.inputMode = "numeric";
    repsInput.value = drafts[key].reps;
    repsInput.addEventListener("input", function () { drafts[key].reps = repsInput.value; });
    repsField.appendChild(repsInput);
    fields.appendChild(weightField);
    fields.appendChild(repsField);
    box.appendChild(fields);

    var setErr = el("p", "error", "");
    box.appendChild(el("span", "field-label rpe-caption", "Усилие (RPE):"));
    var rpeRow = el("div", "rpe-row");
    [6, 7, 8, 9, 10].forEach(function (r) {
      var btn = el("button", "rpe-btn", String(r));
      btn.type = "button";
      btn.setAttribute("aria-label", "RPE " + r);
      btn.addEventListener("click", function () {
        var weight = parseFloat(String(drafts[key].weight).replace(",", "."));
        var reps = parseInt(drafts[key].reps, 10);
        if (!(weight >= 0) || !(reps >= 1)) {
          setErr.textContent = "Впиши вес (можно 0) и повторы (от 1), затем нажми усилие.";
          return;
        }
        var result = FitData.recordSet(state, a.id, exIdx, setIdx, { weight: weight, reps: reps, rpe: r });
        if (!result) return;
        FitData.save(state);
        delete drafts[key];
        if (!result.done && state.settings.restTimer) {
          rest.active = true;
          rest.end = Date.now() + 90000;
        }
        render();
      });
      rpeRow.appendChild(btn);
    });
    box.appendChild(rpeRow);
    box.appendChild(setErr);
    return box;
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
      clientTab = "today";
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