// Kessel-Puffer-Umwälzpumpe
// Host: Shelly 1 Gen3 + Addon, IP 192.168.178.134
// Pumpe: Shelly 1 Gen3, IP 192.168.178.196
// EIN wenn Brenner-Eingang aktiv UND T_Puffer >= T_Kessel + deltaC.
// AUS sobald T_Kessel >= T_Puffer oder Brenner aus. Fail-safe AUS.
// Wichtig: komplettes Script kopieren (bis letzte Zeile).

let CONFIG = {
  boilerTempId: 103,
  bufferTempId: 102,
  inputId: 0,
  inputActiveHigh: true,
  pumpIp: "192.168.178.196",
  pumpSwitchId: 0,
  deltaC: 2.0,
  intervalMs: 10000,
  keepAliveS: 45,
  minTempC: 0,
  maxTempC: 110,
  debug: true,
};

let busy = false;
let busyTimer = null;
let pumpWanted = false;
let pumpKnown = null;

function clearBusy() {
  busy = false;
  if (busyTimer !== null) {
    Timer.clear(busyTimer);
    busyTimer = null;
  }
}

function log(msg) {
  if (CONFIG.debug) print("Kessel-Puffer: " + msg);
}

function readTempC(id) {
  let st = Shelly.getComponentStatus("temperature:" + id);
  if (!st || typeof st.tC !== "number") return null;
  if (st.tC < CONFIG.minTempC || st.tC > CONFIG.maxTempC) return null;
  return st.tC;
}

function readBurnerOn() {
  let st = Shelly.getComponentStatus("input:" + CONFIG.inputId);
  if (!st || typeof st.state !== "boolean") return null;
  if (CONFIG.inputActiveHigh) return st.state;
  return !st.state;
}

function logAllTemps() {
  let parts = [];
  let id;
  let t;
  for (id = 100; id <= 104; id++) {
    t = readTempC(id);
    if (t !== null) parts.push("T" + id + "=" + t.toFixed(1));
  }
  if (parts.length) log("Fuehler " + parts.join(" "));
}

function pumpUrl(wantOn) {
  let url =
    "http://" +
    CONFIG.pumpIp +
    "/rpc/Switch.Set?id=" +
    CONFIG.pumpSwitchId +
    "&on=" +
    (wantOn ? "true" : "false");
  if (wantOn && CONFIG.keepAliveS > 0) {
    url = url + "&toggle_after=" + CONFIG.keepAliveS;
  }
  return url;
}

function setPump(wantOn, reason) {
  let changed = pumpKnown !== wantOn;
  pumpWanted = wantOn;
  Shelly.call(
    "HTTP.GET",
    { url: pumpUrl(wantOn), timeout: 5 },
    function (res, ec, em) {
      clearBusy();
      if (ec !== 0 || !res || res.code !== 200) {
        pumpKnown = null;
        log(
          "Pumpe " +
            CONFIG.pumpIp +
            " Fehler: " +
            (em || "HTTP " + (res ? res.code : "?")) +
            " (" +
            ec +
            ")"
        );
        return;
      }
      pumpKnown = wantOn;
      if (changed) {
        log(
          "Pumpe " +
            (wantOn ? "EIN" : "AUS") +
            (reason ? " (" + reason + ")" : "")
        );
      } else if (CONFIG.debug && wantOn) {
        log("Pumpe bleibt EIN, Keep-Alive " + CONFIG.keepAliveS + "s");
      }
    }
  );
}

function decide(tBoiler, tBuffer, burnerOn) {
  let diff = tBuffer - tBoiler;
  if (!burnerOn) {
    return { on: false, reason: "Brenner aus" };
  }
  if (!pumpWanted) {
    if (tBuffer >= tBoiler + CONFIG.deltaC) {
      return {
        on: true,
        reason:
          "Puffer " +
          diff.toFixed(1) +
          "C ueber Kessel, Schwelle " +
          CONFIG.deltaC +
          "C",
      };
    }
    return {
      on: false,
      reason:
        "Puffer nur " +
        diff.toFixed(1) +
        "C ueber Kessel, braucht " +
        CONFIG.deltaC +
        "C",
    };
  }
  if (tBoiler >= tBuffer) {
    return {
      on: false,
      reason: "Kessel " + tBoiler.toFixed(1) + "C >= Puffer " + tBuffer.toFixed(1) + "C",
    };
  }
  return {
    on: true,
    reason: "Puffer weiter waermer (" + diff.toFixed(1) + "C)",
  };
}

function failSafe(reason) {
  log(reason);
  setPump(false, reason);
}

function onTick() {
  let burnerOn;
  let tBoiler;
  let tBuffer;
  let decision;

  if (busy) {
    log("vorheriger Schaltbefehl laeuft noch");
    return;
  }
  busy = true;
  busyTimer = Timer.set(8000, false, function () {
    busy = false;
    busyTimer = null;
    pumpKnown = null;
    log("Schaltbefehl Timeout");
  });

  burnerOn = readBurnerOn();
  tBoiler = readTempC(CONFIG.boilerTempId);
  tBuffer = readTempC(CONFIG.bufferTempId);
  logAllTemps();

  if (burnerOn === null) {
    failSafe("Eingang id=" + CONFIG.inputId + " nicht lesbar");
    return;
  }
  if (tBoiler === null) {
    failSafe("Kesselfuehler id=" + CONFIG.boilerTempId + " ungueltig");
    return;
  }
  if (tBuffer === null) {
    failSafe("Pufferfuehler id=" + CONFIG.bufferTempId + " ungueltig");
    return;
  }

  log(
    "Kessel T" +
      CONFIG.boilerTempId +
      "=" +
      tBoiler.toFixed(1) +
      "C, Puffer T" +
      CONFIG.bufferTempId +
      "=" +
      tBuffer.toFixed(1) +
      "C, Brenner " +
      (burnerOn ? "EIN" : "AUS")
  );

  decision = decide(tBoiler, tBuffer, burnerOn);
  setPump(decision.on, decision.reason);
}

Shelly.addStatusHandler(function (ev) {
  if (ev.component === "input:" + CONFIG.inputId) {
    onTick();
  }
});

Timer.set(CONFIG.intervalMs, true, onTick);
print(
  "Kessel-Puffer: alle " +
    CONFIG.intervalMs / 1000 +
    "s; EIN wenn Brenner an und T" +
    CONFIG.bufferTempId +
    " >= T" +
    CONFIG.boilerTempId +
    " + " +
    CONFIG.deltaC +
    "C; Pumpe " +
    CONFIG.pumpIp
);
onTick();
