"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");
var assert = require("assert");

var store = {};
var sandbox = {
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  },
  console: console
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8"), sandbox);
var FitData = sandbox.FitData;

var demo = FitData.demoState();
assert.strictEqual(FitData.validate(demo), true, "демо-данные должны проходить проверку");

FitData.save(demo);
assert.deepStrictEqual(FitData.load(), demo, "сохранение и чтение должны совпадать");

store[FitData.STORAGE_KEY] = "{испорченный json";
assert.strictEqual(FitData.load(), null, "испорченные данные не должны читаться");

store[FitData.STORAGE_KEY] = JSON.stringify({ schemaVersion: 999 });
assert.strictEqual(FitData.load(), null, "чужая версия данных не должна читаться");

assert.strictEqual(FitData.validate(null), false);
assert.strictEqual(FitData.validate({}), false);
assert.strictEqual(FitData.validate([]), false);

assert.strictEqual(demo.clients[0].code.length, 6, "код клиента — 6 символов");
assert.strictEqual(demo.settings.restTimer, false, "таймер отдыха по умолчанию выключен");
assert.strictEqual(demo.assignments[0].snapshot.length, demo.templates[0].items.length, "снимок назначения совпадает с заготовкой");
assert.strictEqual(demo.assignments[0].date, FitData.todayISO(), "демо-назначение датировано сегодня");

FitData.logChange(demo, "тест");
assert.strictEqual(demo.change_log[demo.change_log.length - 1].action, "тест");

var a = demo.assignments[0];
assert.strictEqual(FitData.plannedSets(a), 9, "в демо-назначении 9 подходов");
assert.strictEqual(FitData.recordedSets(demo, a.id), 0);

var first = FitData.recordSet(demo, a.id, 0, 0, { weight: 40, reps: 10, rpe: 8 });
assert.ok(first && !first.done, "первый подход записан, тренировка ещё не пройдена");
assert.ok(FitData.findSet(demo, a.id, 0, 0), "записанный подход находится");
assert.strictEqual(FitData.recordSet(demo, a.id, 0, 0, { weight: 40, reps: 10, rpe: 8 }), null, "повторная запись того же подхода запрещена");
assert.strictEqual(a.status, "assigned");

for (var ex = 0; ex < a.snapshot.length; ex++) {
  for (var s = 0; s < a.snapshot[ex].sets; s++) {
    FitData.recordSet(demo, a.id, ex, s, { weight: 40, reps: 10, rpe: 8 });
  }
}
assert.strictEqual(FitData.recordedSets(demo, a.id), 9);
assert.strictEqual(a.status, "done", "после всех подходов тренировка пройдена");

assert.strictEqual(FitData.clearSet(demo, a.id, 0, 0), true, "сброс подхода удаляет запись");
assert.strictEqual(FitData.recordedSets(demo, a.id), 8);
assert.strictEqual(a.status, "assigned", "после сброса статус возвращается к назначено");
assert.strictEqual(FitData.clearSet(demo, a.id, 0, 0), false, "сброс незаписанного подхода ничего не делает");

var tpl = FitData.addTemplate(demo, "Тестовая", [{ exercise_id: "ex_squat", sets: 2, reps: 8, weight: 50 }]);
assert.ok(tpl, "заготовка создаётся");
assert.strictEqual(demo.templates.length, 2);
assert.strictEqual(FitData.addTemplate(demo, "", [{ exercise_id: "ex_squat", sets: 1, reps: 1 }]), null, "без названия заготовка не создаётся");
assert.strictEqual(FitData.addTemplate(demo, "Пустая", []), null, "без упражнений заготовка не создаётся");

var asg = FitData.addAssignment(demo, tpl.id, "cl_demo", FitData.todayISO());
assert.ok(asg, "назначение создаётся");
assert.strictEqual(asg.snapshot[0].name, "Приседания со штангой", "снимок содержит названия упражнений");
assert.strictEqual(asg.status, "assigned");
assert.strictEqual(FitData.addAssignment(demo, "нет_такой", "cl_demo", FitData.todayISO()), null, "несуществующая заготовка не назначается");
assert.strictEqual(FitData.addAssignment(demo, tpl.id, "нет_такого", FitData.todayISO()), null, "несуществующий клиент не получает назначение");

var newClient = FitData.addClient(demo, "Тест Клиент");
assert.ok(newClient, "клиент создаётся");
assert.strictEqual(newClient.code.length, 6, "код нового клиента — 6 символов");
assert.strictEqual(FitData.addClient(demo, "   "), null, "без имени клиент не создаётся");

var codes = {};
for (var ci = 0; ci < 50; ci++) {
  var c = FitData.addClient(demo, "Клиент " + ci);
  assert.ok(!codes[c.code], "коды клиентов не повторяются");
  codes[c.code] = true;
}

var newExercise = FitData.addExercise(demo, "Выпады", "Ноги");
assert.ok(newExercise, "упражнение создаётся");
assert.strictEqual(newExercise.muscle, "Ноги");
assert.strictEqual(FitData.addExercise(demo, "", "Ноги"), null, "без названия упражнение не создаётся");
assert.strictEqual(FitData.addExercise(demo, "Без группы", "").muscle, "", "группа мышц необязательна");

var fresh = FitData.demoState();
var fa = fresh.assignments[0];
assert.strictEqual(FitData.clientHistory(fresh, "cl_demo").length, 0, "сегодняшнее непройденное назначение не попадает в историю");
var st0 = FitData.clientStats(fresh, "cl_demo");
assert.strictEqual(st0.doneCount, 0);
assert.strictEqual(st0.setsRecorded, 0);
assert.strictEqual(st0.avgRpe, null, "без записей среднего RPE нет");
assert.strictEqual(st0.lastDate, null);

FitData.recordSet(fresh, fa.id, 0, 0, { weight: 40, reps: 10, rpe: 8 });
FitData.recordSet(fresh, fa.id, 0, 1, { weight: 40, reps: 10, rpe: 9 });
var st1 = FitData.clientStats(fresh, "cl_demo");
assert.strictEqual(st1.setsRecorded, 2);
assert.strictEqual(st1.avgRpe, 8.5, "среднее RPE считается с одним знаком");

for (var ex2 = 0; ex2 < fa.snapshot.length; ex2++) {
  for (var s2 = 0; s2 < fa.snapshot[ex2].sets; s2++) {
    FitData.recordSet(fresh, fa.id, ex2, s2, { weight: 40, reps: 10, rpe: 8 });
  }
}
assert.strictEqual(FitData.clientStats(fresh, "cl_demo").doneCount, 1);
assert.strictEqual(FitData.clientStats(fresh, "cl_demo").lastDate, FitData.todayISO());
var hist = FitData.clientHistory(fresh, "cl_demo");
assert.strictEqual(hist.length, 1, "пройденная тренировка попадает в историю");
assert.strictEqual(hist[0].id, fa.id);

console.log("data.js: все проверки прошли");