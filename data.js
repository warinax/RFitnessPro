"use strict";

var FitData = (function () {
  var STORAGE_KEY = "fittracker_state_v1";
  var BACKUP_KEY = "fittracker_state_backup";
  var SCHEMA_VERSION = 1;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function demoState() {
    var trainerId = "tr_demo";
    var exercises = [
      { id: "ex_squat", trainer_id: trainerId, name: "Приседания со штангой", muscle: "Ноги" },
      { id: "ex_bench", trainer_id: trainerId, name: "Жим лёжа", muscle: "Грудь" },
      { id: "ex_pulldown", trainer_id: trainerId, name: "Тяга верхнего блока", muscle: "Спина" },
      { id: "ex_rdl", trainer_id: trainerId, name: "Румынская тяга", muscle: "Ноги" }
    ];
    var items = [
      { exercise_id: "ex_squat", sets: 3, reps: 10, weight: 40 },
      { exercise_id: "ex_bench", sets: 3, reps: 8, weight: 30 },
      { exercise_id: "ex_pulldown", sets: 3, reps: 12, weight: 25 }
    ];
    var snapshot = items.map(function (it) {
      var ex = exercises.filter(function (e) { return e.id === it.exercise_id; })[0];
      return { name: ex ? ex.name : "Упражнение", sets: it.sets, reps: it.reps, weight: it.weight };
    });
    return {
      schemaVersion: SCHEMA_VERSION,
      trainer: { id: trainerId, trainer_id: trainerId, name: "Рома (демо)" },
      clients: [
        { id: "cl_demo", trainer_id: trainerId, name: "Аня (демо)", code: "DEMO01" }
      ],
      exercises: exercises,
      templates: [
        { id: "tpl_fullbody_a", trainer_id: trainerId, name: "Фулбоди А", items: items }
      ],
      assignments: [
        {
          id: "as_demo",
          trainer_id: trainerId,
          client_id: "cl_demo",
          template_id: "tpl_fullbody_a",
          template_name: "Фулбоди А",
          date: todayISO(),
          status: "assigned",
          snapshot: snapshot
        }
      ],
      set_log: [],
      change_log: [
        { id: uid("log"), at: new Date().toISOString(), action: "Созданы демо-данные" }
      ],
      settings: { sound: true, restTimer: false }
    };
  }

  function validate(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (obj.schemaVersion !== SCHEMA_VERSION) return false;
    if (!obj.trainer || typeof obj.trainer !== "object") return false;
    var lists = ["clients", "exercises", "templates", "assignments", "set_log", "change_log"];
    for (var i = 0; i < lists.length; i++) {
      if (!Array.isArray(obj[lists[i]])) return false;
    }
    if (!obj.settings || typeof obj.settings !== "object") return false;
    return true;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return validate(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function logChange(state, action) {
    state.change_log.push({ id: uid("log"), at: new Date().toISOString(), action: action });
  }

  function assignmentById(state, assignmentId) {
    return state.assignments.filter(function (a) { return a.id === assignmentId; })[0] || null;
  }

  function findSet(state, assignmentId, exIdx, setIdx) {
    return state.set_log.filter(function (s) {
      return s.assignment_id === assignmentId && s.exercise_index === exIdx && s.set_index === setIdx;
    })[0] || null;
  }

  function plannedSets(assignment) {
    return (assignment.snapshot || []).reduce(function (sum, it) { return sum + (it.sets || 0); }, 0);
  }

  function recordedSets(state, assignmentId) {
    return state.set_log.filter(function (s) { return s.assignment_id === assignmentId; }).length;
  }

  function recordSet(state, assignmentId, exIdx, setIdx, actual) {
    var assignment = assignmentById(state, assignmentId);
    if (!assignment) return null;
    if (findSet(state, assignmentId, exIdx, setIdx)) return null;
    var entry = {
      id: uid("set"),
      trainer_id: assignment.trainer_id,
      assignment_id: assignmentId,
      client_id: assignment.client_id,
      exercise_index: exIdx,
      set_index: setIdx,
      weight: actual.weight,
      reps: actual.reps,
      rpe: actual.rpe,
      at: new Date().toISOString()
    };
    state.set_log.push(entry);
    var done = recordedSets(state, assignmentId) >= plannedSets(assignment);
    if (done) {
      assignment.status = "done";
      logChange(state, "Тренировка пройдена: " + (assignment.template_name || assignmentId));
    }
    return { entry: entry, done: done };
  }

  function clearSet(state, assignmentId, exIdx, setIdx) {
    var before = state.set_log.length;
    state.set_log = state.set_log.filter(function (s) {
      return !(s.assignment_id === assignmentId && s.exercise_index === exIdx && s.set_index === setIdx);
    });
    var assignment = assignmentById(state, assignmentId);
    if (assignment && assignment.status === "done") assignment.status = "assigned";
    return state.set_log.length < before;
  }

  var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  function generateClientCode(state) {
    var code;
    do {
      code = "";
      for (var i = 0; i < 6; i++) {
        code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
      }
    } while (state.clients.some(function (c) { return c.code === code; }));
    return code;
  }

  function addClient(state, name) {
    var trimmed = String(name || "").trim();
    if (!trimmed) return null;
    var client = {
      id: uid("cl"),
      trainer_id: state.trainer.id,
      name: trimmed,
      code: generateClientCode(state)
    };
    state.clients.push(client);
    logChange(state, "Добавлен клиент: " + trimmed);
    return client;
  }

  function addExercise(state, name, muscle) {
    var trimmed = String(name || "").trim();
    if (!trimmed) return null;
    var exercise = {
      id: uid("ex"),
      trainer_id: state.trainer.id,
      name: trimmed,
      muscle: String(muscle || "").trim()
    };
    state.exercises.push(exercise);
    logChange(state, "Добавлено упражнение: " + trimmed);
    return exercise;
  }

  function addTemplate(state, name, items) {
    var trimmed = String(name || "").trim();
    if (!trimmed || !Array.isArray(items) || items.length === 0) return null;
    var template = { id: uid("tpl"), trainer_id: state.trainer.id, name: trimmed, items: items };
    state.templates.push(template);
    logChange(state, "Создана заготовка: " + trimmed);
    return template;
  }

  function addAssignment(state, templateId, clientId, date) {
    var template = state.templates.filter(function (t) { return t.id === templateId; })[0];
    var client = state.clients.filter(function (c) { return c.id === clientId; })[0];
    if (!template || !client || !date) return null;
    var snapshot = template.items.map(function (it) {
      var ex = state.exercises.filter(function (e) { return e.id === it.exercise_id; })[0];
      return { name: ex ? ex.name : "Упражнение", sets: it.sets, reps: it.reps, weight: it.weight };
    });
    var assignment = {
      id: uid("as"),
      trainer_id: state.trainer.id,
      client_id: clientId,
      template_id: templateId,
      template_name: template.name,
      date: date,
      status: "assigned",
      snapshot: snapshot
    };
    state.assignments.push(assignment);
    logChange(state, "Назначена тренировка: " + template.name + " → " + client.name);
    return assignment;
  }

  function clientHistory(state, clientId) {
    var today = todayISO();
    return state.assignments.filter(function (a) {
      return a.client_id === clientId && (a.status === "done" || a.date < today);
    }).sort(function (x, y) { return x.date < y.date ? 1 : -1; });
  }

  function clientStats(state, clientId) {
    var logs = state.set_log.filter(function (s) { return s.client_id === clientId; });
    var done = state.assignments.filter(function (a) {
      return a.client_id === clientId && a.status === "done";
    });
    var avgRpe = null;
    if (logs.length > 0) {
      var sum = logs.reduce(function (acc, s) { return acc + s.rpe; }, 0);
      avgRpe = Math.round((sum / logs.length) * 10) / 10;
    }
    var lastDate = null;
    done.forEach(function (a) {
      if (!lastDate || a.date > lastDate) lastDate = a.date;
    });
    return { doneCount: done.length, setsRecorded: logs.length, avgRpe: avgRpe, lastDate: lastDate };
  }

  function exportJSON(state) {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "fittracker-" + todayISO() + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BACKUP_KEY: BACKUP_KEY,
    todayISO: todayISO,
    uid: uid,
    demoState: demoState,
    validate: validate,
    load: load,
    save: save,
    logChange: logChange,
    exportJSON: exportJSON,
    assignmentById: assignmentById,
    findSet: findSet,
    plannedSets: plannedSets,
    recordedSets: recordedSets,
    recordSet: recordSet,
    clearSet: clearSet,
    addTemplate: addTemplate,
    addAssignment: addAssignment,
    addClient: addClient,
    addExercise: addExercise,
    clientHistory: clientHistory,
    clientStats: clientStats
  };
})();