# Brief-Vorlagen (#48)

On-Demand-Addon: fünf Vorlagen (Kündigung, Mahnung, Angebot, Bewerbung,
Allgemein) als natives Popover-Dropdown.

## Aktivierung

Standard: **aus**. In den Einstellungen unter „Erweiterungen (Plugins)“
den Schalter **Brief-Vorlagen** einschalten.

## Was es tut

- Öffnen/Schließen/Esc/Light-Dismiss per `popover` + Invoker Commands
  (`commandfor`/`command="toggle-popover"`) — ohne JS.
- Inhalte stehen als `<template>` in `vorlagen.html`, nicht als
  JS-Strings. Neue Vorlage = neues `<template>`, kein Kern-Commit.
- JS nur für die Übernahme ins Blatt (Betreff/Anrede/Text/Gruß über
  `applyValue`, Origin `addon`); Datum und Adressen bleiben unangetastet.
- Vorhandener Inhalt wird nie still überschrieben: erst Bestätigung
  im selben Popover.
- Platzhalter `[so]` werden als `<mark>` erkennbar; im Druck ohne
  Markierung.

Ordner löschen = Funktion weg (Registry-/Schalter-Zeile im Kern ist der
generische Einhängepunkt wie bei allen Addons).
