# Doctor (#58)

On-Demand-Addon, schmal: **nur Observe/Bericht**, keine Änderung an
Brief, Storage oder Einstellungen (Plan/Apply aus dem mediNix-Muster
bewusst verworfen — hier gibt es nichts zu reparieren, nur zu melden).

## Aktivierung

Standard: **aus**. Einstellungen → „Erweiterungen (Plugins)“ →
**Doctor (Bericht)**.

## Bericht

- Browser: Temporal + Popover (Chromium-158-Baseline)
- Storage-Quota: belegt/gesamt über `navigator.storage.estimate()`
- Addon-Status: welche Addon-Schalter an sind
- Druckhinweis: Drucken/PDF + Kalibrierung
- Export-Verify: Betreff/Text vorhanden, keine Platzhalter-Reste
  (`.vorlage-platzhalter` aus dem Vorlagen-Addon)

Ordner löschen = Funktion weg.
