# Kessel-Puffer-Umwälzpumpe (Shelly 1 Gen3 + Add-on)

Shelly-Script für den **Shelly 1 Gen3 mit Sensor-Add-on** unter **192.168.178.134**. Es schaltet die Umwälzpumpe am zweiten **Shelly 1 Gen3** unter **192.168.178.196**.

Ziel: Warmes Pufferwasser nur dann in den Kessel pumpen, wenn der Puffer an der Entnahme wirklich wärmer ist als das Kesselwasser. Die feste Schwelle (bisher z. B. 55 °C) entfällt. Weil der Kessel die Vorlauftemperatur über den Außenfühler führt, kann die Pumpe an milderen Stunden auch die restlichen 15–20 °C im Puffer nutzen.

## Geräte und Fühler

| Rolle | Gerät / Komponente | Standard |
|-------|--------------------|----------|
| Messung, Brennerkontakt, Script | Shelly 1 Gen3 + Add-on | `192.168.178.134` |
| Umwälzpumpe | Shelly 1 Gen3, Relais 0 | `192.168.178.196` |
| Kesseltemperatur | Fühler **103** | `boilerTempId` |
| Puffer / Entnahme | Fühler **102** | `bufferTempId` |
| Brenner läuft | Schalteingang am Mess-Shelly | `inputId: 0` |

Der Schalteingang kommt vom externen Relais, das anzieht, wenn der Brenner startet. Der Schaltausgang am Mess-Shelly steuert die Pumpe **nicht**. Die Pumpe hängt am Shelly `192.168.178.196`.

## Regelung

Die Pumpe geht **EIN**, wenn beide Bedingungen gelten:

1. Der Brenner-Eingang ist aktiv.
2. Die Puffertemperatur ist mindestens **`deltaC`** (Wert **x** in °C) höher als die Kesseltemperatur:

   \(T_{\text{Puffer}} \ge T_{\text{Kessel}} + x\)

Die Pumpe geht **AUS**, sobald eine dieser Bedingungen gilt:

- Die Kesseltemperatur hat die Puffertemperatur erreicht oder überschritten: \(T_{\text{Kessel}} \ge T_{\text{Puffer}}\)
- Der Brenner-Eingang ist aus
- Ein Fühler oder der Eingang liefert keinen gültigen Wert (Fail-safe)

`deltaC` ist die frei wählbare Sicherheitsspanne. Mit `deltaC: 2.0` startet die Pumpe erst, wenn der Puffer 2 °C wärmer ist. Sie läuft weiter, bis der Kessel den Puffer eingeholt hat. So bleibt die Restwärme nutzbar, und es wird kein kühleres Wasser in den wärmeren Kessel geschoben.

Beispiel bei `deltaC = 2`:

- Kessel 38 °C, Puffer 47 °C, Brenner an → Pumpe **EIN**
- Kessel 46 °C, Puffer 46 °C → Pumpe **AUS**
- Kessel 52 °C, Puffer 58 °C, Brenner aus → Pumpe **AUS**

## Welcher Fühler sitzt an der Entnahmeleitung?

Auf dem neuen Shelly können die IDs von der erwarteten Belegung abweichen. Für den Vergleich zählt der Fühler **auf Höhe der Entnahmeleitung zum Kessel**, nicht der wärmste Fühler oben im Puffer.

So finden Sie die ID:

1. Im Browser `http://192.168.178.134/rpc/Shelly.GetStatus` öffnen. Dort stehen `temperature:100` bis `temperature:104` mit den aktuellen Werten.
2. Alternativ `sensor_diagnose.js` als Script starten. Die Konsole zeigt alle 5 Sekunden `T100` … `T104` sowie Eingang 0 und Eingang 100.
3. Die Werte mit den bekannten Stellen vergleichen: Kessel, Puffer oben, Puffer Mitte, Entnahmehöhe, ggf. Rücklauf.
4. Der Entnahmefühler liegt temperaturmäßig zwischen Puffer oben und Puffer unten. Beim laufenden Brenner und stehender Pumpe bleibt er nah an der Schicht, aus der später entnommen wird.
5. Wenn die Entnahme **nicht** Fühler 102 ist, im Steuer-Script `bufferTempId` auf die gefundene ID setzen, z. B. `100`.

Fühler-IDs bleiben erhalten, solange die Fühler in der Shelly-Oberfläche nicht gelöscht und neu angelegt werden.

## Installation

1. Am Mess-Shelly `http://192.168.178.134` das Add-on aktivieren und alle DS18B20-Fühler hinzufügen.
2. Den Brennerkontakt als **Schalter** (`switch`) einrichten, nicht als Taster. Standard ist der SW-Eingang (`inputId: 0`). Liegt das Brenner-Relais am Add-on-Eingang, `inputId` auf `100` setzen.
3. Den SW-Eingang auf **Detached** stellen, damit das Brenner-Relais nur den Zustand meldet und das lokale Relais von `192.168.178.134` nicht mitzieht.
4. Unter **Scripts** ein neues Script anlegen, den Inhalt von `kessel_puffer_pumpe.js` **vollständig** einfügen, speichern und starten.
5. **Beim Start ausführen** aktivieren, damit die Regelung nach Stromausfall wieder anläuft.
6. Zuerst `sensor_diagnose.js` nutzen, falls die Fühlerzuordnung noch unklar ist. Danach das Diagnose-Script stoppen und das Steuer-Script starten. Es soll immer nur eines der beiden Scripts laufen.

**Fehler `Got EOF expected '}'`:** Beim Einfügen wurde das Script abgeschnitten. Nochmal vollständig aus der Datei kopieren und prüfen, ob die letzte Zeile `onTick();` noch da ist.

## Konfiguration

Oben im `CONFIG`-Objekt:

| Feld | Standard | Bedeutung |
|------|----------|-----------|
| `boilerTempId` | `103` | Kesseltemperatur |
| `bufferTempId` | `102` | Puffer an der Entnahme; ggf. `100` |
| `inputId` | `0` | Brenner-Eingang; Add-on-Eingang ist `100` |
| `inputActiveHigh` | `true` | `true` = Eingang EIN bedeutet Brenner läuft |
| `pumpIp` | `192.168.178.196` | Shelly der Umwälzpumpe |
| `pumpSwitchId` | `0` | Relais der Pumpe |
| `deltaC` | `2.0` | Sicherheitsspanne **x** in °C |
| `intervalMs` | `10000` | Messintervall in ms |
| `keepAliveS` | `45` | Pumpe fällt nach dieser Zeit ab, wenn das Script ausbleibt; `0` schaltet Keep-Alive ab |
| `debug` | `true` | Log in der Script-Konsole, inkl. aller Fühler |

`deltaC` einfach auf den gewünschten Wert setzen, z. B. `1.0`, `2.0` oder `3.0`.

Wirkt der Brenner-Eingang verdreht (Pumpe nur bei Brenner-Aus), `inputActiveHigh` auf `false` setzen.

## Sicherheit

- Relais und Pumpe elektrisch absichern (zulässige Last, Schutzleiter, Motorschutz).
- Das Script ersetzt keine Kessel- oder Pufferspeicher-Sicherheitseinrichtungen.
- Bei Fühlerfehler, unlesbarem Eingang oder Script-Stopp soll die Pumpe ausgehen. Keep-Alive (`keepAliveS`) schaltet die Pumpe am entfernten Shelly ab, wenn `192.168.178.134` nicht mehr nachsetzt.
- Beide Shellys müssen im selben lokalen Netz sein. Wenn an den Geräten ein Passwort gesetzt ist, HTTP-Aufrufe vom Script aus entsprechend freigeben oder das Passwort in der URL berücksichtigen.

## Dateien

- `kessel_puffer_pumpe.js` – Steuer-Script für `192.168.178.134`
- `sensor_diagnose.js` – zeigt alle Fühler und Eingänge zur Zuordnung der Entnahmeleitung
