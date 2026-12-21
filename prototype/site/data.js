// Made-up sample conflicts, the same on the phone and on the web.
window.ALD = (() => {
  const left = `# Feiertage 2026

Alles für die drei Tage an einem Ort.

## Heiligabend
- Ankunft ab 15 Uhr
- Kartoffelsalat am Vormittag machen
- Würstchen vom Metzger abholen
- Baum bis Mittag schmücken
- Bescherung nach dem Essen

## Erster Feiertag
- Gans um 9 Uhr in den Ofen
- Rotkohl schon am Vortag kochen
- Klöße: zwei Packungen
- Nachtisch: Mousse au Chocolat
- Tisch für acht Personen decken

## Zweiter Feiertag
- Spaziergang am See, Start 11 Uhr
- Reste vom Vortag
- Abends Spieleabend

## Einkaufsliste
- Kartoffeln, 3 kg
- Würstchen, 16 Stück
- Rotkohl, 2 Köpfe
- Äpfel, 1 kg
- Sahne, 4 Becher
- Zartbitterschokolade, 400 g
- Eier, 10 Stück
- Kerzen für den Adventskranz
- Geschenkpapier

## Noch klären
- Wer holt Oma ab?
- Reicht der große Topf?
- Klappstühle beim Nachbarn leihen`;

  const right = `# Feiertage 2026

Alles für die drei Tage an einem Ort.

## Heiligabend
- Ankunft ab 16 Uhr
- Kartoffelsalat am Vormittag machen
- Würstchen vom Metzger abholen
- Baum bis Mittag schmücken
- Bescherung nach dem Essen

## Erster Feiertag
- Gans um 8 Uhr in den Ofen
- Rotkohl schon am Vortag kochen
- Klöße: zwei Packungen
- Nachtisch: Bratäpfel mit Vanillesoße
- Tisch für acht Personen decken
- Kindertisch extra decken

## Zweiter Feiertag
- Spaziergang am See, Start 11 Uhr
- Reste vom Vortag
- Abends Spieleabend

## Einkaufsliste
- Kartoffeln, 3 kg
- Würstchen, 16 Stück
- Rotkohl, 2 Köpfe
- Äpfel, 2 kg
- Sahne, 2 Becher
- Vanillesoße, 2 Packungen
- Eier, 10 Stück
- Kerzen für den Adventskranz
- Geschenkpapier

## Noch klären
- Wer holt Oma ab?
- Reicht der große Topf?
- Klappstühle beim Nachbarn leihen
- Parkplatz für Gäste freihalten`;

  const WHY = {
    changedBoth: 'Beide Seiten haben diese Datei seit dem letzten Abgleich geändert, deshalb konnte keine der beiden Änderungen hinüber.',
    appearedDiffer: 'Die Datei ist auf beiden Seiten mit unterschiedlichem Inhalt aufgetaucht, bevor die beiden je abgeglichen wurden.',
  };

  // by: the device that last wrote the file, per platform, where it is known.
  const conflicts = [
    {
      key: 'text', label: 'Textdatei', kind: 'text', job: 'Dokumente', folder: 'Haushalt', file: 'Feiertage.md', why: 'changedBoth', found: 'heute', newer: 'left',
      places: { left: '/data/Dokumente', right: 'Wolke: Dokumente', phone: '/storage/emulated/0/Documents' },
      left: { size: '1,1 KB', mod: 'Montag, 21. Dezember um 08:14', short: '21.12., 08:14', name: 'Feiertage.md', sum: '9f3c 81d2', by: { phone: 'Dieses Telefon', web: 'Laptop im Arbeitszimmer' } },
      right: { size: '1,2 KB', mod: 'Sonntag, 20. Dezember um 22:41', short: '20.12., 22:41', name: 'Feiertage.conflict.md', sum: '51b0 e7a4', by: { phone: 'Küchentablet', web: 'Küchentablet' } },
      text: { left, right },
    },
    {
      key: 'bild', label: 'Bild', kind: 'picture', job: 'Fotos', folder: 'Ausflüge', file: 'Weihnachtsmarkt.jpg', why: 'changedBoth', found: 'heute', newer: 'right',
      places: { left: '/data/Fotos', right: 'Wolke: Fotos', phone: '/storage/emulated/0/DCIM/Camera' },
      left: { size: '4,2 MB', mod: 'Samstag, 19. Dezember um 18:32', short: '19.12., 18:32', name: 'Weihnachtsmarkt.jpg', sum: 'c41e 0b77', dims: '4032 × 3024', pic: 'pics/markt-links.svg', by: { phone: 'Dieses Telefon', web: 'Handy im Flur' } },
      right: { size: '3,1 MB', mod: 'Sonntag, 20. Dezember um 10:05', short: '20.12., 10:05', name: 'Weihnachtsmarkt.conflict.jpg', sum: '7d92 f310', dims: '3024 × 3024', pic: 'pics/markt-rechts.svg', by: { phone: 'Laptop im Arbeitszimmer', web: 'Laptop im Arbeitszimmer' } },
    },
    {
      key: 'pdf', label: 'PDF', kind: 'binary', job: 'Dokumente', folder: 'Belege', file: 'Nebenkosten 2026.pdf', why: 'appearedDiffer', found: 'gestern', newer: 'left',
      places: { left: '/data/Dokumente', right: 'Wolke: Dokumente', phone: '/storage/emulated/0/Documents' },
      left: { size: '284 KB', mod: 'Freitag, 18. Dezember um 17:20', short: '18.12., 17:20', name: 'Nebenkosten 2026.pdf', sum: '2a6d 94c0', by: { phone: 'Dieses Telefon', web: 'Laptop im Arbeitszimmer' } },
      right: { size: '291 KB', mod: 'Freitag, 18. Dezember um 09:47', short: '18.12., 09:47', name: 'Nebenkosten 2026.conflict.pdf', sum: 'e815 3bd9', by: { phone: 'Küchentablet', web: 'Küchentablet' } },
    },
    {
      key: 'gross', label: 'Zu groß', kind: 'large', job: 'Dokumente', folder: 'Archiv', file: 'Wetterstation.csv', why: 'changedBoth', found: 'gestern', newer: 'right',
      places: { left: '/data/Dokumente', right: 'Wolke: Dokumente', phone: '/storage/emulated/0/Documents' },
      left: { size: '806 MB', mod: 'Donnerstag, 17. Dezember um 23:59', short: '17.12., 23:59', name: 'Wetterstation.csv', sum: '60fa 1c2e', by: { phone: '', web: '' } },
      right: { size: '812 MB', mod: 'Sonntag, 20. Dezember um 23:59', short: '20.12., 23:59', name: 'Wetterstation.conflict.csv', sum: 'b3c7 5e08', by: { phone: 'Wetterstation im Garten', web: 'Wetterstation im Garten' } },
    },
  ];
  return { conflicts, WHY, LIMIT: '20 MB' };
})();
