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
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "sync.js"), "utf8"), sandbox);
var FitSync = sandbox.FitSync;

assert.strictEqual(FitSync.normalizeUrl(" https://x.supabase.co/// "), "https://x.supabase.co");
var token = FitSync.makeToken();
assert.strictEqual(token.length, 32, "токен — 32 символа");
assert.notStrictEqual(token, FitSync.makeToken(), "токены не повторяются");

var cfg = { url: "https://x.supabase.co", apiKey: "sb_publishable_test", accessToken: token };
FitSync.saveConfig(cfg);
var loadedCfg = FitSync.loadConfig();
assert.ok(loadedCfg, "настройки облака читаются");
assert.strictEqual(loadedCfg.url, cfg.url, "адрес сохраняется");
assert.strictEqual(loadedCfg.apiKey, cfg.apiKey, "ключ сохраняется");
assert.strictEqual(loadedCfg.accessToken, cfg.accessToken, "токен сохраняется");
store[FitSync.CLOUD_KEY] = "{плохой json";
assert.strictEqual(FitSync.loadConfig(), null, "испорченные настройки не читаются");
FitSync.saveConfig(cfg);

var calls = [];
function fakeFetchOk(rows) {
  return function (url, opts) {
    calls.push({ url: url, opts: opts });
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () { return Promise.resolve(rows); },
      text: function () { return Promise.resolve(""); }
    });
  };
}

var state = { trainer: { id: "tr_demo" }, clients: [] };

FitSync.push(cfg, state, fakeFetchOk([{}])).then(function () {
  assert.strictEqual(calls.length, 1);
  var call = calls[0];
  assert.strictEqual(call.url, "https://x.supabase.co/rest/v1/trainer_states?on_conflict=trainer_id");
  assert.strictEqual(call.opts.method, "POST");
  assert.strictEqual(call.opts.headers.apikey, cfg.apiKey);
  assert.strictEqual(call.opts.headers["x-access-token"], token, "токен уходит в заголовке");
  assert.ok(call.opts.headers.Prefer.indexOf("merge-duplicates") !== -1, "повторная выгрузка обновляет строку");
  var body = JSON.parse(call.opts.body);
  assert.strictEqual(body[0].trainer_id, "tr_demo");
  assert.strictEqual(body[0].access_token, token);
  assert.deepStrictEqual(body[0].state, state);

  calls = [];
  return FitSync.pull(cfg, "tr_demo", fakeFetchOk([{ state: state, updated_at: "2026-12-04" }]));
}).then(function (row) {
  assert.ok(row && row.state, "скачивание возвращает строку с данными");
  assert.ok(calls[0].url.indexOf("trainer_id=eq.tr_demo") !== -1, "запрос фильтрует по тренеру");
  assert.strictEqual(calls[0].opts.headers["x-access-token"], token);

  calls = [];
  return FitSync.pull(cfg, "tr_demo", fakeFetchOk([]));
}).then(function (row) {
  assert.strictEqual(row, null, "пустое облако возвращает null");

  var failFetch = function () {
    return Promise.resolve({
      ok: false,
      status: 401,
      json: function () { return Promise.resolve([]); },
      text: function () { return Promise.resolve("invalid token"); }
    });
  };
  return FitSync.push(cfg, state, failFetch).then(function () {
    throw new Error("отказ облака должен приводить к ошибке");
  }, function (err) {
    assert.ok(err.message.indexOf("401") !== -1, "в ошибке виден код отказа");
  });
}).then(function () {
  console.log("sync.js: все проверки прошли");
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});