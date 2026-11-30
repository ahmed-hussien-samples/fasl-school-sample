# fasl-school-sample  (Fasl school)
Static browser-only demo. Nothing is published. Fictional data only.
- Repo name: fasl-school-sample
- Vite base: /fasl-school-sample/   (hash routing, no 404 fallback needed)
- Build output folder: dist/   (deploy workflow in .github/workflows/deploy.yml, Pages)
- Pages: /login, /students, /classes, /attendance, /grades, /fees, /reports, /settings
- Demo logins: admin@fasl.demo/admin1234, teacher@fasl.demo/teacher1234, teacher2@fasl.demo/teacher1234, accounts@fasl.demo/accounts1234
- How it works: the original Express API code runs inside the page (in-page router + sql.js). Data is saved in this browser's localStorage only; clearing site data resets it.
- Not functional in demo mode: No real payments, no guardian email/SMS, no student information system link, no server, no cross-device sync, fake password hashing
- A SAMPLE / DEMO banner is shown on every page. EN/AR and light/dark work.
