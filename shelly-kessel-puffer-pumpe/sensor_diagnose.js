// Fuehler-Diagnose fuer Shelly 1 Gen3 + Addon
// Zeigt alle Temperaturfuehler 100-104 und die Eingaenge 0 und 100.
// Damit laesst sich finden, welcher Fuehler auf Hoehe der Entnahmeleitung sitzt.
// Wichtig: komplettes Script kopieren (bis letzte Zeile).

let CONFIG = {
  intervalMs: 5000,
};

function readTempC(id) {
  let st = Shelly.getComponentStatus("temperature:" + id);
  if (!st || typeof st.tC !== "number") return null;
  return st.tC;
}

function readInput(id) {
  let st = Shelly.getComponentStatus("input:" + id);
  if (!st || typeof st.state !== "boolean") return null;
  return st.state;
}

function onTick() {
  let parts = [];
  let id;
  let t;
  let in0;
  let in100;

  for (id = 100; id <= 104; id++) {
    t = readTempC(id);
    if (t !== null) {
      parts.push("T" + id + "=" + t.toFixed(2) + "C");
    } else {
      parts.push("T" + id + "=--");
    }
  }

  in0 = readInput(0);
  in100 = readInput(100);

  print(
    "Diagnose: " +
      parts.join(" ") +
      " | Eingang0=" +
      (in0 === null ? "--" : in0 ? "EIN" : "AUS") +
      " | Eingang100=" +
      (in100 === null ? "--" : in100 ? "EIN" : "AUS")
  );
}

Timer.set(CONFIG.intervalMs, true, onTick);
print("Fuehler-Diagnose gestartet, alle " + CONFIG.intervalMs / 1000 + "s");
onTick();
