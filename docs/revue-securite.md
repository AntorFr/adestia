# Revue de sécurité du code existant — carnet de conception

Carnet de travail de la feature `adestia-revue-securite`. Il devient, en fin de conception,
la section sécurité de `ARCHITECTURE.md`. Menace d'abord, puis ce qui a été lu, puis le verdict.

## Surface 1 — la porte d'identité (passe 1 : `auth.ts`, `oidc.ts`, `routes/oidc.ts`)

Lu : `packages/server/src/auth.ts`, `oidc.ts`, `routes/oidc.ts`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S1-a | Une redirection ouverte via `returnTo` : `safeReturnTo` refuse `//x` mais accepte `/\x.example` ; un navigateur lit `\` comme `/`, donc `/auth/login?returnTo=/\evil.example` renvoie la personne connectée vers un site tiers. | **Faille confirmée à la lecture** → tâche de correction + test (échoue sur `main`). |
| S1-b | Cookies de session, de login et « refusé » signés par la même clé, sans marque de type : un cookie `refused` rejoué comme session donne une identité sans `groups` (`identity.groups.some` lève → 500). Pas d'accès obtenu, mais un défaut de robustesse. | À confirmer par test ; correctif possible : valider la forme de `SessionPayload` à la vérification. |
| S1-c | `POST /auth/logout` sans contrôle d'origine : déconnexion forcée depuis un autre site (cookies `lax` non envoyés en POST croisé, mais le `Set-Cookie` d'effacement n'a pas besoin d'eux). | Faible ; à décider (défaut connu ou correctif). |
| S1-d | Clé de session tirée au hasard si absente ou < 16 caractères : sain (documenté), mais deux instances derrière un répartiteur sans clé fixe se refusent les sessions. | Sain (comportement documenté). |
| S1-e | `GET /auth/callback` : l'erreur renvoyée l'est en JSON (`reply.send({error})`), pas en HTML. | Sain à la lecture ; le JSON n'est pas rendu comme page. |
| S1-f | Mode `proxy` : un en-tête double est refusé, l'absence d'en-tête donne 401. Le serveur fait confiance au proxy : un accès direct au port le contourne. | Défaut connu de posture (déploiement), à écrire. |

## Surfaces restantes (à relire aux tours suivants)

2. Routes publiques : `/mcp` (jeton comparé en temps constant : lu), `/callback`, manifeste, `sw.js`, icônes.
3. HTML ou script produit par le serveur à partir d'une entrée.
4. Actions déclenchables d'un autre site : aucune route d'écriture n'a de contrôle `Origin` ni de jeton anti-CSRF (grep `origin|csrf` : rien) ; les GET qui agissent restent à lister.
5. Étanchéité entre personnes (pages, conversations, jetons MCP, clés, planifications).
6. Fichiers : pièces jointes, `..`, liens symboliques, types servis, contenu écrit par l'agent.
7. Hôte des plugins, couche MCP (masquage des secrets).
8. Délégation entrante `ask_<nom>` et retour des pairs.
9. `npm audit --omit=dev`.
