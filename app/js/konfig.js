// Alles, was vor dem Veröffentlichen angepasst werden muss, steht hier.
export const KONFIG = {
  version: '1.0.0',
  stand: '2026-12-29',
  // Adresse der adiutor-Startseite. Leer = der rote Knopf führt zur Heute-Seite.
  startseite: '',
  // Nur nötig, falls du die App doch einmal für andere freigibst. Ganz leer = der Abschnitt entfällt.
  impressum: { name: '', anschrift: '', email: '' },
  api: '/api',
  // Vorschau ohne Server, Download und Offline-Start (wird von werkzeug/vorschau.mjs gesetzt)
  vorschau: false,
};
