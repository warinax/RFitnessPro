"use strict";

var FitSync = (function () {
  var CLOUD_KEY = "fittracker_cloud_v1";

  function loadConfig() {
    try {
      var raw = localStorage.getItem(CLOUD_KEY);
      if (!raw) return null;
      var cfg = JSON.parse(raw);
      if (!cfg || !cfg.url || !cfg.apiKey || !cfg.accessToken) return null;
      return cfg;
    } catch (e) {
      return null;
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CLOUD_KEY, JSON.stringify(cfg));
  }

  function makeToken() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    var token = "";
    for (var i = 0; i < 32; i++) {
      token += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return token;
  }

  function normalizeUrl(url) {
    return String(url || "").trim().replace(/\/+$/, "");
  }

  function endpoint(cfg) {
    return normalizeUrl(cfg.url) + "/rest/v1/trainer_states";
  }

  function headers(cfg, extra) {
    var h = {
      "apikey": cfg.apiKey,
      "Authorization": "Bearer " + cfg.apiKey,
      "Content-Type": "application/json",
      "x-access-token": cfg.accessToken
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    }
    return h;
  }

  function fail(res) {
    return res.text().then(function (body) {
      throw new Error("облако ответило отказом (" + res.status + "): " + String(body).slice(0, 200));
    });
  }

  function push(cfg, state, fetchImpl) {
    var f = fetchImpl || fetch;
    var row = {
      trainer_id: state.trainer.id,
      access_token: cfg.accessToken,
      state: state,
      updated_at: new Date().toISOString()
    };
    return f(endpoint(cfg) + "?on_conflict=trainer_id", {
      method: "POST",
      headers: headers(cfg, { "Prefer": "resolution=merge-duplicates,return=representation" }),
      body: JSON.stringify([row])
    }).then(function (res) {
      if (!res.ok) return fail(res);
      return res.json();
    });
  }

  function pull(cfg, trainerId, fetchImpl) {
    var f = fetchImpl || fetch;
    var url = endpoint(cfg) + "?trainer_id=eq." + encodeURIComponent(trainerId) + "&select=state,updated_at";
    return f(url, { headers: headers(cfg) }).then(function (res) {
      if (!res.ok) return fail(res);
      return res.json();
    }).then(function (rows) {
      return rows && rows[0] ? rows[0] : null;
    });
  }

  return {
    CLOUD_KEY: CLOUD_KEY,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    makeToken: makeToken,
    normalizeUrl: normalizeUrl,
    push: push,
    pull: pull
  };
})();