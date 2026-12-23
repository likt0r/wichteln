# Testplan Wichteln

## 1. Werkzeuge

| Ebene | Tool | Zweck |
|---|---|---|
| Unit | `bun test` (built-in) | Reine Logik: `server/utils/draw.ts`, `server/utils/clientIp.ts`, `server/utils/loginLimiter.ts`, `app/utils/assignments.ts`, `app/utils/pairings.ts` |
| API | Playwright `request` fixture | Gegen den echten Server (echte DB, Migrationen, Auth, Validierung) |
| E2E (Desktop & Mobile) | Playwright + Chromium | Kern-Abläufe im echten Browser (Desktop Chrome & Pixel 5 Mobile Viewport) |

### Infrastruktur
- Dev-Dependency `@playwright/test`; Browser: `bunx playwright install chromium`.
- `playwright.config.ts`:
  - Projekte: `chromium` (Desktop Chrome, alle API- & Desktop-E2E-Tests) und `mobile` (Pixel 5 Viewport, `tests/e2e/mobile.spec.ts`).
  - Lokaler Modus (ohne `E2E_BASE_URL`): startet 3 Produktionsserver (`bun server/database/migrate.ts && bun .output/server/index.mjs`):
    - Port 3100 (`test-results/e2e.db`, `NUXT_ADMIN_PASSWORD=e2e-admin-password`, `NUXT_TRUST_PROXY_HOPS=1`).
    - Port 3101 (`test-results/e2e-noadmin.db`, ohne Admin-Passwort).
    - Port 3102 (`test-results/e2e-lockout.db`, `NUXT_TRUST_PROXY_HOPS=0` für Lockout-Spoofing-Tests).
  - Container-/Remote-Modus (mit `E2E_BASE_URL`, z. B. Docker-Smoke-Test): startet keine lokalen `webServer`s; schnelle Kern-Prüfungen laufen gezielt mit `E2E_BASE_URL=http://127.0.0.1:3100 bunx playwright test --grep @smoke`.
- Unit-Tests unter `tests/unit/*.test.ts` (`bun test tests/unit`), Playwright unter `tests/e2e/*.spec.ts` und `tests/api/*.spec.ts`.
- Jeder Test legt eigene Gruppen mit eindeutigen Namen an; Admin-Tests nutzen zufällige `X-Forwarded-For`-IPs (`tests/helpers.ts`), um sich im Lockout nicht zu beeinflussen.
- Selektoren nutzen bevorzugt Rollen (`getByRole`) und gezielte `data-testid`-Attribute an stabilen Wurzel- und Zeilenelementen ohne `.first()` oder feste Timeouts.

## 2. E2E-Flows (Browser)

1. **Gruppe erstellen (`@smoke`)**: Startseite → Name → Redirect `/groups/:id?token=…`, Admin-Bereich sichtbar, Persistenz nach `page.reload()`. Leerer oder reiner Whitespace-Name → keine Navigation.
2. **Teilnehmer verwalten**: hinzufügen; entfernen mit Bestätigungsdialog (Abbrechen, Escape-Taste, Bestätigen) inkl. Persistenz nach Reload. Auslosen-Button erst ab 2 Personen.
3. **Auslosung (`@smoke`)**: Bestätigen → Status "Drawn"; Ergebnisliste per Switch ein-/ausblenden; jede Person genau ein Ziel, keine Selbstzuweisung; Persistenz nach Reload.
4. **Teilnehmer-Seite `/m/:id` (`@smoke`)**: vor Auslosung "Warten"; danach Ziel verdeckt, Klick deckt auf und wieder zu; nach Reload wieder verdeckt und erneut aufdeckbar; ungültige ID → Fehleranzeige.
5. **Neu auslosen** (`force`) funktioniert, solange keine Folgerunde existiert.
6. **Öffentliche Ansicht ohne Token & unbekannte Gruppe**: kein Admin-Bereich, keine Member-IDs/Links; unbekannte Gruppen-ID → Fehleranzeige.
7. **Nächste Runde**: starten → Redirect auf neue Runde, gleiche Teilnehmer, Persistenz nach Reload; Rücklink zur vorherigen Runde, alte Runde zeigt "Go to round 2" statt Neu-Auslosen; ehemalige Teilnehmer wieder hinzufügbar; Auslosung vermeidet Paare früherer Runden; bei unvermeidbaren Wiederholungen erscheinen Repeat-Badge und Toast.
8. **Globaler Admin – Login (`@smoke`)**: deaktiviert ohne Passwort (Server #2); falsches Passwort → Fehler; Login → Gruppenliste + Suche + Session-Persistenz nach Reload; Logout; `/admin/groups/:id` ohne Session → Redirect `/admin`.
9. **Admin – Auslosung bearbeiten**: Empfänger per Select tauschen; Selbstzuweisung sperrt Speichern; Zurücksetzen; Speichern persistiert (Reload); Drag & Drop tauscht; Runde mit Nachfolger nicht editierbar.
10. **Admin – offene Runde verwalten**: hinzufügen, entfernen, ehemalige wieder hinzufügen, Persistenz nach Reload, auslosen, nächste Runde starten aus `/admin/groups/:id`.
11. **i18n (`@smoke`)**: Sprache auf Deutsch → Texte deutsch, bleibt nach Reload.
12. **Mobile Viewport (`@smoke`)**: Gruppe anlegen, Teilnehmer inkl. langem Namen hinzufügen, auslosen, Ergebnisse & Teilnehmer-Reveal auf 393px-Viewport ohne horizontalen Overflow; Sprachwechsel mobil.

## 3. API-Tests (Playwright `request`)

- **Auth-Matrix** pro Endpunkt (ohne Token / falscher Token / Gruppen-Token / Admin-Session):
  `POST /api/groups/:id/members`, `DELETE /api/groups/:id/members/:memberId`, `POST /api/groups/:id/draw`, `POST /api/groups/:id/next-round`, `GET/PUT /api/admin/groups/...`, `GET /api/admin/groups`.
- **Teilnehmer-Abruf (`@smoke`)**: `GET /api/members/:id` vor Auslosung (`target: null`), nach Auslosung (`target.name`), `404` bei unbekannter ID.
- **Eingabe- & Statusregeln**: leere/Whitespace-/fehlende Namen → `400`; `403` beim Hinzufügen/Entfernen in ausgeloster Gruppe; `400` bei Doppel-Auslosung ohne `force`; `409` bei draw/assignments wenn Folgerunde existiert; `next-round` zweimal → gleiche Runde (`existing: true`); `400` bei Auslosung mit < 2 Mitgliedern; `404` für unbekannte Gruppe/Member.
- **Validierung `PUT /api/admin/groups/:id/assignments`**: unbekannte ID, Selbstzuweisung, unvollständig, doppelter Empfänger, Array statt Objekt, offene Gruppe → `400`.
- **Login-Lockout**: 5 Fehlversuche sperren die IP (`429`); bei `NUXT_TRUST_PROXY_HOPS=0` umgeht XFF-Spoofing die Sperre nicht.
- `GET /api/groups/:id` ohne Token (`@smoke`) leakt keine IDs, Ziele oder Admin-Tokens.

## 4. Unit-Tests (`bun test`)

- `drawAssignments` (`server/utils/draw.ts`), `clientIp` (`server/utils/clientIp.ts`), `LoginLimiter` (`server/utils/loginLimiter.ts`), `swapReceivers`/`assignReceiver`/`selfAssigned` (`app/utils/assignments.ts`), `toChainedPairings` (`app/utils/pairings.ts`).
