export const de = {
  appName: "SpinPlan",
  tagline: "Spieltermine für die Halbserie planen",
  loading: "Wird geladen",
  loadFailed: "Die Daten konnten nicht geladen werden.",
  retry: "Erneut versuchen",
  logout: "Abmelden",
  logoutFailed: "Abmelden hat nicht geklappt. Bitte versuche es erneut.",
  nav: {
    label: "Bereiche",
    responses: "Rückmeldungen",
    strength: "Spieltage",
    setup: "Mannschaft",
  },
  login: {
    title: "Anmelden",
    text: "Melde dich als Trainer an, um deine Mannschaft zu verwalten.",
    email: "E-Mail",
    password: "Passwort",
    submit: "Anmelden",
    wrongCredentials: "E-Mail oder Passwort ist falsch.",
    tooManyAttempts:
      "Zu viele Versuche. Bitte warte eine Viertelstunde und versuche es dann erneut.",
    failed: "Die Anmeldung hat nicht geklappt. Bitte versuche es erneut.",
  },
  form: {
    save: "Speichern",
    saving: "Wird gespeichert",
    saved: "Gespeichert",
    failed: "Speichern hat nicht geklappt. Bitte versuche es erneut.",
    invalid: "Bitte prüfe deine Eingaben.",
  },
  setup: {
    title: "Mannschaft einrichten",
    text: "Aus diesen Angaben entstehen die möglichen Spieltage und die Stärke deiner Mannschaft.",
    teamFirst:
      "Speichere zuerst die Mannschaft. Danach trägst du Spieler und Halbserie ein.",
  },
  team: {
    title: "Mannschaft",
    name: "Name",
    league: "Liga (optional)",
    lineupSize: "Spieler pro Spiel",
    lineupHint: "So viele Spieler zählen für die Stärke eines Spieltags.",
  },
  players: {
    title: "Spieler",
    text: "Die Reihenfolge entspricht der Position in der Mannschaft. Wer entfernt wird, verliert auch seine Rückmeldung.",
    empty: "Noch keine Spieler eingetragen.",
    player: (position: number) => `Spieler ${position}`,
    name: "Name",
    ttr: "TTR",
    moveUp: (name: string) => `${name} nach oben schieben`,
    moveDown: (name: string) => `${name} nach unten schieben`,
    remove: (name: string) => `${name} entfernen`,
    add: "Spieler hinzufügen",
  },
  halfSeason: {
    title: "Halbserie",
    name: "Bezeichnung",
    namePlaceholder: "z. B. Rückrunde 2026/27",
    startsOn: "Erster Tag",
    endsOn: "Letzter Tag",
    endBeforeStart: "Der letzte Tag liegt vor dem ersten.",
    weekdays: "Mögliche Wochentage",
    weekdayRequired: "Wähle mindestens einen Wochentag.",
    weekdayNames: [
      "Montag",
      "Dienstag",
      "Mittwoch",
      "Donnerstag",
      "Freitag",
      "Samstag",
      "Sonntag",
    ],
    weekdayShort: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    blockedPeriods: "Ferien und Sperrzeiten",
    noBlockedPeriods: "Keine Sperrzeiten eingetragen.",
    blockedPeriod: (number: number) => `Sperrzeit ${number}`,
    blockedName: "Anlass",
    addBlockedPeriod: "Sperrzeit hinzufügen",
    removeBlockedPeriod: (name: string) => `${name} entfernen`,
    matchDays: (count: number) =>
      count === 1 ? "1 möglicher Spieltag" : `${count} mögliche Spieltage`,
  },
  incomplete: {
    text: "Trage zuerst deine Spieler und die Halbserie ein. Danach sammelst du die Abwesenheiten und siehst hier die Spieltage.",
    goToSetup: "Mannschaft einrichten",
  },
  strength: {
    title: "Spieltage nach Stärke",
    text: (lineupSize: number) =>
      lineupSize === 1
        ? "Die Stärke ist der TTR-Wert des besten verfügbaren Spielers."
        : `Die Stärke ist der TTR-Durchschnitt der ${lineupSize} besten verfügbaren Spieler.`,
    unconfirmedPlayers: (names: string) =>
      `Noch nicht bestätigt: ${names}. Wer nicht geantwortet hat, zählt als verfügbar.`,
    summary: "Zusammenfassung",
    category: {
      full: "Alle dabei",
      reduced: "Mit Ausfällen",
      unplayable: "Nicht spielbar",
    },
    days: (count: number) => (count === 1 ? "1 Tag" : `${count} Tage`),
    best: (ttr: string) => `Stärke ${ttr}`,
    weakest: (ttr: string) => `Mindestens ${ttr}`,
    tooFew: (lineupSize: number) => `Weniger als ${lineupSize} Spieler`,
    filter: "Besetzung",
    all: "Alle Spieltage",
    month: "Monat",
    allMonths: "Alle Monate",
    sort: "Sortierung",
    byStrength: "Stärkste zuerst",
    byDate: "Nach Datum",
    list: (count: number) =>
      count === 1 ? "1 Spieltag" : `${count} Spieltage`,
    noMatch: "Zu dieser Auswahl gibt es keinen Spieltag.",
    missing: (names: string) => `Es fehlt: ${names}`,
    missingMany: (names: string) => `Es fehlen: ${names}`,
    unconfirmed: "Unbestätigt",
    available: (available: number, total: number) =>
      `${available} von ${total} Spielern verfügbar`,
    strength: "Stärke (TTR)",
    availableLabel: "Verfügbar",
    lineup: "Aufstellung",
    select: "Wähle einen Spieltag, um die Aufstellung zu sehen.",
    role: {
      plays: "Spielt",
      // On days with too few players, nobody is in a lineup.
      available: "Verfügbar",
      substitute: "Ersatz",
      unavailable: "Fehlt",
    },
  },
  responses: {
    title: "Rückmeldungen",
    answered: (count: number, total: number) =>
      `${count} von ${total} Spielern haben geantwortet`,
    status: {
      missing: "Offen",
      outdated: "Erneut fragen",
      answered: "Beantwortet",
    },
    unavailable: (count: number, total: number) => {
      if (count === 0) return "Kann an allen Spieltagen";
      return `Fehlt an ${count} von ${total} Spieltagen`;
    },
    enteredBy: {
      player: (date: string) => `vom Spieler am ${date}`,
      coach: (date: string) => `von dir am ${date}`,
    },
    outdatedHint: "Seitdem sind Spieltage dazugekommen.",
    edit: "Termine eintragen",
    createLink: "Link erstellen",
    renewLink: "Neuen Link erstellen",
    renewWarning:
      "Der bisherige Link funktioniert dann nicht mehr. Die Rückmeldung bleibt erhalten.",
    cancel: "Abbrechen",
    linkLabel: (name: string) => `Persönlicher Link für ${name}`,
    linkHint:
      "Schicke den Link nur an diesen Spieler. Er wird hier nur jetzt angezeigt.",
    copy: "Kopieren",
    copied: "Kopiert",
    linkFailed: "Der Link konnte nicht erstellt werden.",
    back: "Zurück zu den Rückmeldungen",
    editTitle: (name: string) => `Termine von ${name}`,
    editText: "Markiere die Tage, an denen der Spieler nicht kann.",
    unknownPlayer: "Diesen Spieler gibt es nicht mehr.",
  },
  sheet: {
    greeting: (name: string) => `Hallo ${name}`,
    text: "Tippe auf die Tage, an denen du nicht spielen kannst. Alle anderen gelten als möglich.",
    alwaysSave:
      "Speichere bitte auch, wenn du immer kannst. Dann weiß dein Trainer Bescheid.",
    unknownLink:
      "Dieser Link ist nicht mehr gültig. Bitte frage deinen Trainer nach einem neuen.",
    noMatchDays:
      "Noch stehen keine Spieltage fest. Bitte schau später wieder vorbei.",
  },
  editor: {
    outdated:
      "Seit der letzten Rückmeldung sind Spieltage dazugekommen. Bitte prüfe die Termine und speichere erneut.",
    presets: "Schnellauswahl",
    allOf: (weekday: string) => `Alle ${weekday}e`,
    clear: "Auswahl aufheben",
    list: "Spieltage",
    week: (number: number) => `KW ${number}`,
    dragHint: "Klicken oder ziehen",
    calendar: "Überblick",
    available: "Möglich",
    unavailable: "Nicht möglich",
    note: "Notiz für den Trainer (optional)",
    notePlaceholder: "z. B. freitags erst ab 20 Uhr",
    count: (available: number, total: number) =>
      `An ${available} von ${total} Tagen dabei`,
    save: "Speichern",
    unsaved: "Noch nicht gespeichert",
  },
};
