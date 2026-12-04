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

console.log("data.js: все проверки прошли");