# Browser-Radar (`browser-radar/`)

Live-Radar für Browser-Fähigkeiten aus Issue #31: Kandidaten stehen als
Daten in `kandidaten.json`, der Motor kennt keine Fähigkeit. Beim
Einschalten läuft jede Probe gegen den laufenden Browser — grüne Lampe
heißt „kann er jetzt“, rote „fehlt noch“, graue „ehrlich manuell“ oder
„bewusst verworfen“. Gruppen: Druck, Typografie, Struktur; Erledigte
und Verworfene getrennt darunter.

- Standard aus, lazy über die Registry (`radar`), Schalter
  „Browser-Radar“ unter Erweiterungen.
- Baseline Chromium 158+ (G10); die alte 150+-Zeile aus dem Issue ist
  im `_meta` der JSON korrigiert.
- Kein Polyfill, kein Flag, kein Netz außer der eigenen JSON-Datei.
- Neue Fähigkeit = eine Datenzeile in `kandidaten.json`, kein Code.
- Restlos löschbar: Ordner weg = Funktion weg (Registry-Eintrag,
  Schalter und Settings-Key sind die einzigen Kern-Spuren).
