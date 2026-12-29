# Addon `verlauf` — Adressbuch, Absender-Profile, Brief-Verlauf (#50 + #28)

Schalter „Adressbuch & Verlauf“ unter Erweiterungen (Plugins). Das Addon
wird nur über die Registry geladen, nie im Boot-Pfad. Ordner löschen =
Funktion vollständig weg; gespeicherte Daten bleiben liegen, bis der
Nutzer sie selbst löscht (kein stiller Datenverlust).

## Was es tut

- **Absender-Profile:** mehrere eigene Absender (Privat/Firma getrennt)
  per Klick merken und wieder laden.
- **Empfänger-Adressbuch:** häufige Empfänger per Klick merken; Laden
  füllt nur die Empfängerfelder, der Rest des Briefs bleibt unverändert.
- **Brief-Verlauf:** letzte 10 Briefe, nur per ausdrücklichem Knopf
  gespeichert (kein Autosave, kein Druck-Automatismus), mit einem Klick
  über den geprüften Import-Pfad wiederherstellbar.
- **Export/Import:** eigene JSON-Datei (`verlauf-export`), Import
  führt zusammen statt zu ersetzen.

## Entscheidungen

- Einträge entstehen nur auf ausdrücklichen Klick, nie still.
- „Brief zurücksetzen“ löscht weder Bücher noch Verlauf; eigener
  Löschweg im Panel, Verlauf-Leeren mit Zwei-Schritt-Bestätigung.
- Alles lokal in eigenen Storage-Keys (`din_addressbook_sender`,
  `din_addressbook_recipient`, `din_history`), kein Kern-Schema,
  kein Netz, kein Base64 im localStorage.
- Ein Verlaufs-Eintrag ist ein Export-Payload (`buildDinLetterPayload`);
  kein zweites Briefformat. Signaturbilder bleiben in IndexedDB und
  werden nicht kopiert.
- Panel fest positioniert mit eigener Überlauf-Regel: die Seitenleiste
  bekommt keinen neuen Inhalt (G2 Pattex).

Datenschicht übernommen aus `parked/addon-verlauf/` (dort bleibt die
Vorarbeit als Herkunft stehen).
