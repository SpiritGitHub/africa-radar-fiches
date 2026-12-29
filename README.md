# Fiches du Radar

Page statique qui affiche dans Telegram les fiches d'opportunités envoyées par un Radar
personnel : une carte à la fois, Précédente / Suivante, et un sommaire.

- **Aucune donnée dans ce dépôt.** Les fiches arrivent dans le lien d'ouverture, après `#d=`
  (JSON compressé puis encodé en base64url). Le navigateur n'envoie jamais cette partie du lien
  au serveur.
- **Aucune requête depuis la page** (`Content-Security-Policy: default-src 'none'`), hormis le
  script officiel `telegram-web-app.js`. Tout texte est inséré sans balisage ; seuls les liens
  `http(s)` s'ouvrent.
- Le code et ses tests vivent dans le dépôt du Radar (`web/fiches/`) ; ce dépôt n'en est que la
  copie publiée par GitHub Pages.
