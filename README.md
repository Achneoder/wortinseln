# Wortinseln

Eine Inselwelt, in der Sprachen entstehen, sich verändern, aufspalten und verstummen. Siedler beginnen mit einer erfundenen Ursprache. 2400 Jahre später spricht jede Insel anders, und jedes Wort kann seine ganze Geschichte erzählen.

**Das Versprechen:** Die Oberfläche zeigt nur, was die Simulation protokolliert hat. Jede Etymologie ist nachrechenbar, und die Tests rechnen sie nach.

## Starten

```sh
npm start        # http://localhost:8080, braucht nur Python 3
npm test         # Node 22 oder neuer
```

Kein Build, keine Abhängigkeiten. Der Name einer Welt steht hinter dem `#` in der Adresse, etwa `#nebelriff-1`. Gleicher Name, gleiche Welt.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `src/rng.js` | Zufall aus dem Weltnamen, nur mit Ganzzahlen, damit er auf jedem Gerät gleich ist |
| `src/sounds.js` | Laute, Umschrift und Lautgesetze; ein Laut ist ein Zeichen, ein Gesetz ein regulärer Ausdruck |
| `src/concepts.js` | Bedeutungen, ihre möglichen Umschreibungen und Wege des Bedeutungswandels |
| `src/sim.js` | die Simulation, Jahr für Jahr, mit vollständigem Protokoll |
| `src/history.js` | liest das Protokoll: Wortgeschichte, Verwandte, Chronik |
| `src/grammar.js` | zweiter Durchgang: Hilfswörter, Endungen, Satzbau, gebeugte Formen |
| `src/german.js` | der deutsche Satz zum Satzbaukasten |
| `src/map.js` | Karte, Schiffe, Hütten, Vulkane |
| `src/voice.js` | Sprachsynthese: Stimme und Rauschen durch Resonanzen, ohne Aufnahmen |
| `src/panels.js`, `src/main.js` | Seiten und Bedienung |

## Was simuliert wird

- **Lautwandel:** Ein Gesetz trifft immer alle passenden Wörter einer Insel. Nachbarn, die einander noch verstehen, können es übernehmen.
- **Neubildung:** Klingen zwei Wörter gleich, wird eines zu kurz, mehrdeutig oder tabu, ersetzt die Sprache es durch eine Zusammensetzung, eine Verdopplung, ein Lehnwort oder ein umgedeutetes Wort.
- **Entlehnung:** Wörter reisen mit dem Handel. Fremde Laute werden durch die ähnlichsten eigenen ersetzt.
- **Aussterben:** Vulkan, Dürre oder der Wechsel zur Sprache der Nachbarn. Einzelne Wörter überleben.

## Eingriffe und Vergleich

Ein Eingriff steht hinter dem Weltnamen: `#nebelriff-1--u801-0` lässt im Jahr 801 ein Unglück auf Insel 0 geschehen (`s` Schiff, `u` Unglück, `t` Trennung).

Der ursprüngliche Lauf schneidet seinen Zufall mit, geordnet nach Ort und Jahr. Der veränderte Lauf spielt dieselben Würfe wieder ab. Deshalb zeigt der Vergleich Folgen des Eingriffs und kein neues Würfelglück: Ein Eingriff ohne Wirkung ergibt exakt dieselbe Welt, auch das prüfen die Tests.

## Grammatik

Hilfswörter entstehen aus gewöhnlichen Wörtern und verschmelzen später zu Endungen oder Vorsilben. Danach treffen die Lautgesetze das ganze gebeugte Wort, so entstehen unregelmäßige Formen von selbst. Die Grammatik liest das Protokoll der Wörter, verändert es aber nicht.

Wer an der Simulation etwas ändert, ändert alle bestehenden Welten. Dann `VERSION` in `src/sim.js` erhöhen und den Fingerabdruck in `test/sim.test.js` erneuern.
