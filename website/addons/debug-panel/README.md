# Debug-Panel-Addon

Füllt das statische Debug-Panel (`#debug-panel` in `website/index.html`,
CSS in `website/css/sidebar.css`) mit Messwerten und verdrahtet seine
Knöpfe/Regler. Geladen nur bei eingeschaltetem Schalter „Debug-Panel“
(`#toggle-debug`, `data-addon-toggle="debug"`, Persistenz
`settings.debugPanel`); Sichtbarkeit bleibt reine CSS-Ableitung
(`:root:has(#toggle-debug:checked)` plus `data-debug-bereit`-FOUC-Guard).

Markup und CSS bleiben bewusst im Kern: Der Guard hängt daran, dass das
Panel vor dem dynamischen Import existiert, aber erst nach dem ersten
Wertschreiben sichtbar wird. Ordner löschen = Funktion weg, Panel bleibt
dauerhaft unsichtbar (kein `data-debug-bereit`).
