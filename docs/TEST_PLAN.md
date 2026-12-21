# Testplan Wichteln

## 1. Werkzeuge

| Ebene | Tool | Zweck |
|---|---|---|
| Unit | `bun test` (built-in) | Reine Logik: `server/utils/draw.ts`, `app/utils/assignments.ts`, `app/utils/pairings.ts` |
| API | Playwright `request` fixture | Gegen den echten Server (echte DB, Migrationen, Auth) |
| E2E | Playwright + Chromium | Wichtige Abläufe im echten Browser |

### Infrastruktur
- Dev-Dependency `@playwright/test`; Browser: `bunx playwright install chromium`.
- `playwright.config.ts`:
  - `webServer` #1 (Port 3100): `bun server/database/migrate.ts && bun .output/server/index.mjs` mit
    `SQLITE_DB_PATH=test-results/e2e.db` (vorher gelöscht, z. B. per `rm -f` im Command),
    `NUXT_ADMIN_PASSWORD=e2e-admin-password`, `NUXT_APP_SECRET=<fester 32+ Zeichen String>`, `PORT=3100`.
  - `webServer` #2 (Port 3101): gleiche App, eigene DB `test-results/e2e-noadmin.db`, **ohne** Admin-Passwort (testet "Admin deaktiviert").
  - Voraussetzung: vorher `bun run build` (Skript `test:e2e` baut zuerst).
  - `locale: "en-US"`, nur Chromium-Projekt. `workers` klein halten (SQLite).
  - Die App läuft unter **Bun** (`bun:sqlite`), der Playwright-Runner unter Node – das ist ok.
- Unit-Tests unter `tests/unit/*.test.ts` (bun test), Playwright unter `tests/e2e/*.spec.ts` und `tests/api/*.spec.ts`.
  `bun test` darf die Playwright-Dateien NICHT einsammeln (z. B. `bun test tests/unit`).
- Jeder Test legt eigene Gruppen an (Helfer in `tests/helpers.ts`: `createGroup`, `addMember`, `draw`, `adminLogin` …, per API).
- Login-Lockout ist pro IP in-memory und nutzt `X-Forwarded-For` → jeder Admin-Test setzt eine eigene, zufällige `X-Forwarded-For`-IP (`extraHTTPHeaders` / `request.newContext`), damit sich Tests nicht aussperren.
- Wo Selektoren fragil sind, minimal `data-testid` in den Vue-Seiten ergänzen (Reveal-Karte, Ergebnisliste, Admin-Tabellenzeilen). Sonst Rollen/Text bevorzugen.
- `package.json` Skripte: `test` (unit), `test:unit`, `test:e2e` (build + playwright test).
- `.gitignore`: `test-results/`, `playwright-report/`.
- CI (`.github/workflows/ci.yml`): neuer Job `e2e`: Bun setup, `bun install --frozen-lockfile`, `bun run test:unit`, `bunx playwright install --with-deps chromium`, `bun run test:e2e`, bei Fehler `playwright-report` als Artefakt hochladen.

## 2. E2E-Flows (Browser)

1. **Gruppe erstellen**: Startseite → Name → Redirect `/groups/:id?token=…`, Admin-Bereich + Admin-Link sichtbar. Leerer Name → keine Navigation.
2. **Teilnehmer verwalten**: hinzufügen; entfernen mit Bestätigungsdialog (Abbrechen behält, Bestätigen entfernt). Auslosen-Button erst ab 2 Personen.
3. **Auslosung**: Bestätigen → Status "Drawn"; Ergebnisliste per Switch ein-/ausblenden; jede Person genau ein Ziel, keine Selbstzuweisung.
4. **Teilnehmer-Seite `/m/:id`**: vor Auslosung "Warten"; danach Ziel verdeckt, Klick deckt auf; ungültige ID → Fehleranzeige.
5. **Neu auslosen** (force) funktioniert, solange keine Folgerunde existiert.
6. **Öffentliche Ansicht ohne Token**: kein Admin-Bereich; API-Antwort ohne Member-IDs/Ziele.
7. **Nächste Runde**: starten → Redirect auf neue Runde, gleiche Teilnehmer, neue Links; Link zurück zur vorherigen Runde, alte Runde zeigt "Go to round 2" statt Neu-Auslosen; ehemalige Teilnehmer wieder hinzufügbar; Auslosung vermeidet Paare früherer Runden; bei unvermeidbaren Wiederholungen (z. B. 3 Personen, mehrere Runden) erscheint das Wiederholungs-Badge.
8. **Globaler Admin – Login**: deaktiviert ohne Passwort (Server #2); falsches Passwort → Fehlermeldung; 5 Fehlversuche → "too many"; Login → Gruppenliste + Suche; Logout; `/admin/groups/:id` ohne Session → Redirect `/admin`.
9. **Admin – Auslosung bearbeiten**: Empfänger per Select tauschen; Selbstzuweisung sperrt Speichern; Zurücksetzen; Speichern persistiert (Reload); Drag & Drop tauscht; Runde mit Nachfolger nicht editierbar.
10. **Admin – offene Runde verwalten**: hinzufügen, entfernen, ehemalige wieder hinzufügen, auslosen, nächste Runde starten aus `/admin/groups/:id`.
11. **i18n**: Sprache auf Deutsch → Texte deutsch, bleibt nach Reload.

## 3. API-Tests (Playwright `request`)

- **Auth-Matrix** pro Endpunkt (ohne Token / falscher Token / Gruppen-Token / Admin-Session):
  `POST /api/groups/:id/draw`, `POST /api/groups/:id/next-round`, `DELETE /api/groups/:id/members/:memberId`,
  `POST /api/groups/:id/members` mit `personId`, `GET/PUT /api/admin/groups/...`, `GET /api/admin/groups`.
- **Statusregeln**: 403 beim Hinzufügen/Entfernen in ausgeloster Gruppe; 400 bei Doppel-Auslosung ohne `force`; 409 bei draw/assignments wenn Folgerunde existiert; `next-round` zweimal → gleiche Runde (`existing: true`); 400 bei Auslosung mit < 2 Mitgliedern; 404 für unbekannte Gruppe/Member.
- **Validierung `PUT /api/admin/groups/:id/assignments`**: unbekannte ID, Selbstzuweisung, unvollständig, doppelter Empfänger, Array statt Objekt, offene Gruppe → 400.
- `personId` nur für echte ehemalige Teilnehmer der Serie akzeptiert.
- `GET /api/groups/:id` ohne Token leakt keine IDs/Ziele/Admin-Token.

## 4. Unit-Tests (`bun test`)

- `drawAssignments` (`server/utils/draw.ts` – reine Funktion, importierbar): n<2 → null; Ergebnis immer Permutation ohne Selbstzuweisung (viele Seeds mit deterministischem RNG); 0 Wiederholungen wenn möglich; sonst minimal viele und die ältesten.
- `swapReceivers`, `assignReceiver`, `selfAssigned` (`app/utils/assignments.ts`).
- `toChainedPairings` (`app/utils/pairings.ts`): Kettenreihenfolge, mehrere Kreise, Mitglieder ohne Ziel/ID.

## 5. Bekannte Lücken (als `test.fixme` dokumentieren, nicht fixen)

1. `POST /api/groups/:id/members` mit `{name}` hat keine Auth – jeder mit Gruppen-ID kann Leute in offene Gruppen eintragen. Test: ohne Token → 401 erwartet (`test.fixme`).
2. Login-Lockout umgehbar über gespooften `X-Forwarded-For`. Test: nach 5 Fehlversuchen auch mit anderer XFF-IP gesperrt (`test.fixme`).
