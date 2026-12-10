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

## Surface 2 — routes publiques (passe 2 : `PUBLIC_ROUTES`, `/mcp`, `/callback`, manifeste, `sw.js`, icônes)

Lu : `auth.ts` (liste), `app.ts` (garde `onRequest`), `mcp-in.ts`, `routes/mcp.ts`, `callback.ts`, `routes/callback.ts`, `routes/static.ts`, `static.ts`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S2-a | Une route publique par accident (préfixe, casse, slash, `?x`) : la liste est exacte (`Set.has` sur le chemin sans requête), pas de préfixe ; `/mcp/x` reste derrière la porte. | Sain. |
| S2-b | Jeton `/mcp` deviné ou rejoué : comparaison `timingSafeEqual` après contrôle de longueur (la longueur du jeton fuit, sans conséquence), pas de jeton configuré = refus. Pas de limite de tentatives. | Sain ; l'absence de limite d'essais est un défaut connu (jeton long attendu). |
| S2-c | `/callback` forgé sans session : `from` borné à la grammaire et à un serveur MCP déclaré, `job_id` borné, le réveil exige que le pair confirme ; l'invite de réveil est un gabarit local. Un coup forgé coûte au plus une interrogation du pair déclaré. | Sain ; amplification d'interrogations (une par `job_id` neuf, sans plafond) = défaut connu à décider. |
| S2-d | `/callback` : la table `seen` est indexée par `job_id` seul, vidée à la requête suivante ; (1) un coup forgé avec un `job_id` deviné ou rejoué rend le vrai rappel « doublon » et muet, le filet d'interrogation tient ; (2) croissance mémoire sans plafond sous un flot d'identifiants neufs, sans authentification. | **À décider** : clé `(from, job_id)` et plafond de taille — correctif petit, test facile ; je penche pour une tâche. |
| S2-e | `x-adestia-callback-url` : l'adresse fournie par le porteur du jeton est ensuite appelée par le serveur (SSRF vers le réseau interne). Seul le porteur du jeton peut le faire, et il peut déjà déléguer du travail arbitraire. | Défaut connu laissé, raison écrite dans `callbackUrlOf` ; à reprendre dans le document final. |
| S2-f | Fichiers servis publiquement : manifeste, `sw.js`, icônes ne portent que le nom et la couleur de l'instance. `safeJoin` : `..` et `\0` refusés, mais `decodeURIComponent` lève sur `%` mal formé (500 au lieu de 403), et aucun contrôle de lien symbolique (`stat` les suit) — repris à la surface 6 et 7. | Robustesse : 500 sur `%` mal formé, à corriger avec la surface 6 ; liens symboliques renvoyés à la surface 6/7. |

Surface 2 : **pas de faille exploitable confirmée** ; S2-d (tâche probable) et le 500 de `safeJoin` (S2-f) à classer en fin de revue.

## Surface 3 — HTML ou script produit par le serveur à partir d'une entrée (passe 3)

Lu : recherche de `text/html`, `<html`, `<script`, `reply.type(` et des `send` de chaînes dans `packages/server/src` ; `app.ts` (redirection vers `/auth/login`), `routes/oidc.ts` (logout, callback), `routes/mcp-servers.ts`, `routes/files.ts`, `routes/mcp.ts`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S3-a | Page de fin de flux MCP (`signinPage`) : `error`, titre et détail recopiés sans échappement (XSS réfléchie). | Hors de cette revue : déjà posée dans `adestia-connexion-mcp-surete`. C'est la seule page HTML construite à la main par le serveur. |
| S3-b | Erreurs, refus et pages d'`/auth/*` : toutes en JSON ou en redirection, aucune page HTML. Le message d'erreur d'un appel MCP recopie le nom de méthode, mais en JSON (`application/json`), donc non rendu comme page. | Sain. |
| S3-c | Redirection de document vers `/auth/login?returnTo=<request.url>` : la valeur est encodée, puis filtrée par `safeReturnTo`. | Sain, sauf le contournement `/\x` (S1-a, déjà une tâche). |
| S3-d | Fichiers de l'espace servis par `routes/files.ts` : seuls des types inertes sont affichés en ligne, le reste est en `octet-stream` avec `attachment`. En-têtes `nosniff` et `CSP default-src 'none'; sandbox`. Le nom de fichier est échappé (`"` et `\`). | Sain (reprise à la surface 6 pour la liste des types inline, en particulier SVG). |
| S3-e | Fichiers du shell servis par `routes/static.ts` : contenu du build, pas d'entrée. | Sain ; les fichiers web de plugins sont repris à la surface 7. |

Surface 3 : **aucune faille nouvelle** ; la seule page HTML construite à la main appartient à la feature exclue.

## Surface 4 — actions déclenchables d'un autre site (passe 4)

Lu : toutes les routes `app.get|post|put|patch|delete` de `packages/server/src/routes`, `routes/oidc.ts` (cookies, analyseur `application/x-www-form-urlencoded`), `routes/restart.ts`, `routes/upload.ts`, `routes/arming.ts`, `routes/instruction-catalogues.ts`. Recherche de `origin|csrf|cors` : aucun contrôle.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S4-a | GET qui agissent : `/api/mcp/*`, `/api/auth/driver`, `/api/events`, `/auth/refused`, `/mcp` (405) ne font que lire. `/auth/login` démarre un flux mais ne change rien chez la personne. | Sain. |
| S4-b | Cookie de session `SameSite=Lax`, `httpOnly` : en mode `oidc`, un POST/PUT/DELETE d'un autre site n'emporte pas le cookie. DELETE/PUT/PATCH en JSON exigent un préambule CORS qui n'est jamais accordé. | Sain en `oidc` pour les requêtes d'un autre site (hors même site, ex. sous-domaine frère : défaut connu). |
| S4-c | Modes `none` et `proxy` : aucun contrôle `Origin` ni jeton. Une page d'un autre site peut poster un formulaire (requête « simple », sans préambule) vers une route qui n'exige ni corps ni type : `POST /api/restart` (corps facultatif, `force` absent : redémarre l'instance si aucun tour ne tourne), `POST /api/auth/driver/begin`, `POST /api/instruction-catalogues/:id/refresh`, `POST /api/conversations`, `POST /api/upload` (multipart : envoi de fichiers dans la boîte de la personne). En `proxy`, le cookie du proxy part avec la requête selon son propre réglage `SameSite`. | **Faille confirmée à la lecture** : CSRF sur les routes d'écriture. Correctif : refuser toute requête qui n'est pas en GET/HEAD quand `Origin` (à défaut `Sec-Fetch-Site`) désigne un autre site que l'hôte servi ; test : POST `/api/restart` avec `Origin` étranger → 403 et aucun redémarrage, échoue sur `main`. |
| S4-d | Fausse origine par rebond DNS (mode `none` sur un réseau local) : l'en-tête `Host` n'est pas vérifié. | À décider avec S4-c (même garde : `Host` attendu) ; sinon défaut connu de posture. |
| S4-e | `/auth/logout` accepte un formulaire (analyseur d'URL-encoded enregistré sur toute l'application, corps jeté) : déconnexion forcée depuis un autre site impossible en Lax (cookie absent), possible hors `oidc` sans effet. | Sain ; l'analyseur global élargit toutefois les routes atteignables par formulaire : S4-c le couvre. |

Surface 4 : **une faille confirmée (S4-c, avec S4-d)** ; une tâche de correction.

## Surface 5 — étanchéité entre personnes d'une même instance (passe 5)

Lu : `conversations.ts` (magasin) et `routes/conversations.ts`, `routes/turns.ts` (attache, arrêt, clé de tour), `attachments.ts` (`resolve`, boîtes), `routes/upload.ts`, `user-tokens.ts`, `mcp-signin.ts` (clés par personne), `shell-tools.ts` (jetons de tour, socket), `routes/watch.ts`, `routes/schedule.ts`, `routes/identity.ts`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S5-a | Lire, renommer, archiver, supprimer la conversation d'une autre personne par un identifiant forgé (`../`, `/`). | Sain : `isSafeId` garde `read`, `rename`, `archive`, `remove`, `append`, `setSession`, et le dossier est dérivé de l'identité (empreinte), jamais de la requête. |
| S5-b | Attacher ou arrêter le tour d'une autre personne. | Sain : la clé de tour est `<userId>/c:<conversation>`, composée côté serveur avec l'identité de la requête. |
| S5-c | Pièces jointes : un identifiant renvoyé par le navigateur nommerait la boîte d'une autre personne. | Sain : `resolve` est enraciné dans la boîte de l'appelant, `\0` et chemins absolus refusés, `..` sort de la racine donc refusé. Liens symboliques dans la boîte : repris à la surface 6. |
| S5-d | Jetons Microsoft 365 et clés MCP : `user-tokens.json` en 0600, clé par sujet ; clés MCP par empreinte de la personne ; le jeton d'un tour est lié au contexte (personne, conversation) et meurt avec le tour ; socket en 0600. | Sain. Réserve mineure : le magasin de jetons est un objet simple indexé par le sujet ; en mode `proxy`, un sujet `__proto__` en modifierait le prototype (en `oidc` le sujet est signé). Défaut connu, à fermer avec une `Map` si une tâche touche ce fichier. |
| S5-e | Pages, dossiers, planifications, événements `/api/events` : un seul espace de travail par instance, partagé par conception (ce n'est pas par personne) ; le flux d'événements ne porte que des chemins de pages. | Sain au regard du modèle : pas d'étanchéité promise sur les pages. À écrire dans le document final comme choix de l'instance. |
| S5-f | Retour à l'identité `local` quand aucune identité n'est posée : atteignable en `oidc` seulement si le hook d'identité est contourné ; les routes publiques (surface 2) ne l'utilisent pas. | Sain. |

Surface 5 : **aucune faille confirmée** ; une réserve mineure (S5-d) à classer en fin de revue.

## Surface 6 — fichiers (passe 6)

Lu : `files.ts`, `routes/files.ts`, `stores.ts` (`fileIn`, `inside`, `candidatesOf`), `attachments.ts` (`safeName`, `store`, `resolve`), `routes/upload.ts`. Recherche de `realpath|lstat|symlink` dans `packages/server/src` : aucune occurrence dans ces chemins.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S6-a | Lecture hors de l'espace par un lien symbolique : `fileIn` ne garde que le **lexical** (`resolve` + `relative`), puis `stat` et `createReadStream` suivent les liens. Un lien posé dans un dossier de l'espace (dépôt synchronisé qui en contient, ou écrit par l'agent hors posture `open`) vers un fichier de l'hôte, par exemple `user-tokens.json` du dossier de données, est servi par `GET /api/files/<lien>` avec le même contrôle que n'importe quel fichier (en `octet-stream` attaché, donc lisible). Même chemin pour les pages (`safePagePath` repose sur `fileIn`) et la liste `/api/files` (`stat` suit le lien : taille et date d'une cible extérieure). | **Faille confirmée à la lecture** (ARCHITECTURE.md › AD-7 la nommait comme défaut connu des parcours de catalogues ; elle est aussi ici, sur les routes servies à la personne). Correctif : résoudre par `realpath` et refuser (404) toute cible hors du `realpath` du dossier du magasin, pour fichiers et pages ; test : lien vers un fichier hors magasin → 404 et absent de la liste, échoue sur `main`. |
| S6-b | Types servis : liste fermée de types inertes (aucun HTML, SVG, XML, JS) ; le reste en `octet-stream` + `attachment` ; `nosniff`, CSP `default-src 'none'; sandbox`. `?download` ne fait que durcir. | Sain. Le SVG absent est voulu et reste à garder par un test s'il n'en a pas (à vérifier au carnet de tâche). |
| S6-c | Dossiers cachés (`.git`, `.claude`) lus par `/api/files` : refus de tout segment commençant par `.` sur le nom logique ; octets nuls refusés dans `fileIn`. | Sain (sauf S6-a : un lien non caché vers `.git/config` contourne la règle des points, même correctif). |
| S6-d | Pièces jointes, écriture : nom nettoyé (séparateurs, points de tête, contrôles), longueur bornée, dossier = boîte de la personne + UUID de lot ; taille et nombre bornés par `@fastify/multipart`. Pas de type contrôlé, mais les octets ne sont jamais servis en retour par une route. | Sain. |
| S6-e | Pièces jointes, lecture (`resolve`) : repris de S5-c ; le lien symbolique y est inoffensif car la boîte n'est écrite que par `store` (jamais de lien créé), sauf par l'agent, qui a déjà l'accès (posture, hors périmètre). | Sain. |
| S6-f | Contenu écrit par l'agent puis affiché : les pages sont rendues en markdown côté shell (désinfection : surface 7 pour les plugins, à reprendre au rendu des pages dans `packages/content` / `web`). | **À relire** : le rendu markdown (HTML brut, URL `javascript:`) n'est pas dans `packages/server` ; un tour dédié le lira. |

Surface 6 : **une faille confirmée (S6-a)** ; une tâche de correction ; S6-f reste à relire (rendu du markdown côté web).

## Surface 6b — rendu du contenu écrit par l'agent (passe 6b)

Lu : `packages/web/src/editor/reader/render.tsx` (liseur), `editor/links.ts` (`resolveHref`), `dangerouslySetInnerHTML` dans `web/src` (4 occurrences : `Composer`, `ChatHeader`, `Tile`, `icons.ts`), `Signatures.tsx`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S6-f1 | HTML brut dans une page markdown (script, gestionnaire d'événement). | Sain : le liseur est un rendu React nœud par nœud ; un nœud inconnu (dont `html`) tombe dans `default` et s'affiche en **texte** (`<p>{node.value}</p>`). Aucun `rehype-raw`, aucune injection de chaîne. |
| S6-f2 | URL `javascript:` dans un lien ou une image de page : `resolveHref` laisse tel quel tout schéma. | Sain par le cadre : React 19 (`^19.2.8`) neutralise les URL `javascript:` en `href` et `src`. Pas de filtre propre au dépôt : le contrôle repose sur la version de React. Défaut connu, à garder par un test si une tâche touche `links.ts`. |
| S6-f3 | `dangerouslySetInnerHTML` alimenté par une entrée. | Sain : les quatre usages reçoivent un jeu fermé du shell (`sendIcon`, `crest`, `glyphOf`, sprite), jamais un manifeste ni une page. |
| S6-f4 | Image externe d'une page (`![](https://…)`) : requête vers un tiers à l'ouverture de la page (trace de lecture). | Défaut connu, comportement voulu d'un liseur ; la CSP de la page n'est pas posée. Hors correctif. |
| S6-f5 | Iframe de signature : `signature.url` vient d'un événement serveur. | Voir surface 8 (provenance de l'URL) ; l'iframe n'est pas dans le contenu des pages. |

Surface 6b : **aucune faille confirmée**.

## Surface 7 — hôte des plugins et couche MCP écrite depuis l'écran (passe 7)

Lu : `plugin-host.ts`, `routes/plugin-host.ts`, `routes/static.ts`, `static.ts`, `routes/plugins.ts`, `secrets.ts`, `mcp-store.ts`, `routes/mcp-servers.ts`.

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S7-a | Un plugin inactif ou inconnu servi, ou une sortie du dossier du plugin par `/plugins/:id/*`. | Sain : seuls les plugins actifs sont dans la table, 404 identique pour inconnu et inactif, `safeJoin` refuse `..` après décodage (double décodage sans effet), `\0` refusé. |
| S7-b | Liens symboliques sous le dossier d'un plugin ou d'un habillage, suivis par `sendFile` (garde lexicale seulement). | Défaut connu : ces dossiers sont posés par l'exploitant de l'instance, pas par une personne ni par l'agent (contrairement à S6-a). Un `%` mal formé fait lever `decodeURIComponent` : 500 sans fuite, robustesse seulement. |
| S7-c | Secrets d'un plugin : un plugin lit-il une clé qu'il n'a pas déclarée ? | Sain : `secretsFor` ne transmet que les clés déclarées, la table entière est retirée du contexte. Un plugin reste du code de confiance dans le processus (accès à `dataDir`) : choix d'architecture, plugins hors dépôt hors périmètre. |
| S7-d | `setup` d'un plugin exécuté au démarrage. | Sain : seulement les plugins actifs, script du dossier du plugin, délai et tampon bornés ; la manifeste est validée contre la traversée. |
| S7-e | Masquage des secrets MCP : `env`, `headers`, `clientSecret`, `refreshToken` sont masqués à la sortie, restaurés à l'entrée. | Sain pour ces champs ; un masque sans valeur derrière est refusé. |
| S7-f | `url` et `args` d'un serveur MCP ne sont pas masqués : une URL `https://u:p@hôte` ou `?key=…`, un argument `--token …` sont lus par toute personne connectée via `GET /api/mcp/servers`, y compris pour les serveurs venus de la config ou d'un plugin. | **Faille confirmée à la lecture (mineure)** pour l'URL (userinfo et valeurs de requête) → tâche : masquer ces parties, les restaurer si rendues telles quelles. Les `args` restent visibles : défaut connu (le motif du code, « la clé est du câblage », vaut pour eux, un secret s'y passe par `env`). |
| S7-g | Une personne connectée ajoute un serveur MCP en `command` (stdio) : code lancé avec les droits du serveur, hors de ce que la posture `ask` demande. | Défaut connu, décision de Monsieur à lui signaler : l'écran MCP est un geste d'exploitant, partagé par toutes les personnes d'une instance ; le retirer ou le réserver à un rôle change une fonction. Hors périmètre de la lettre (posture `open`, choix de l'instance). |

Surface 7 : **une faille mineure confirmée (S7-f)** ; S7-g laissé comme défaut connu avec sa raison.

## Surface 8 — délégation entrante `ask_<nom>` et retour des pairs (passe 8)

Lu : `mcp-in.ts`, `routes/mcp.ts`, `callback.ts`, `routes/callback.ts`, `delegations.ts` (clé de conversation), `conversations.ts` (`read`, `isSafeId`).

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S8-a | Jeton `/mcp` : comparaison, absence de jeton, spelling des chemins. | Sain : `timingSafeEqual`, refus au montage sans jeton, `/mcp/anything` non servi, GET en 405. |
| S8-b | `x-adestia-caller` : nom injecté dans un chemin ou dans la vérification du rappel. | Sain : grammaire fermée `AGENT_NAME`, repli sur `agent`, `isSafeId` sur `task_id` avant tout accès disque. |
| S8-c | Cloisonnement entre appelants : un `task_id` ne se résout que sous le nom d'appelant déclaré, mais ce nom est déclaré par l'appelant lui-même, et `job_id` n'est lié à personne. | Défaut connu : un seul jeton partagé = un seul domaine de confiance ; qui le détient peut déjà déléguer n'importe quoi. Identifiants non devinables (UUID). Laissé, raison écrite. |
| S8-d | `/callback` : un coup forgé déclenche-t-il un tour ou un contenu lu par le modèle ? | Sain : ping sans contenu, `from` doit nommer un serveur sortant configuré, vérification par le statut du pair, texte de réveil gabarit local, `job_id` validé. Les erreurs JSON-RPC du pair ne passent pas pour « réglé ». |
| S8-e | `/callback` : chaque coup valide d'un nom connu coûte une requête authentifiée vers le pair (30 s de délai, sans plafond de simultanéité). | Défaut connu mineur : le pair est configuré par l'exploitant, la requête n'a rien de contrôlé par l'attaquant ; le plafond de S2-d borne aussi ce flot. |
| S8-f | `/callback` : table `seen` (S2-d) : clé `job_id` seul, sans plafond. | **Faille confirmée à la lecture (S2-d, reprise)** : relu ici, le code est tel que décrit ; une seule tâche : clé `(from, job_id)` et plafond de taille, avec test. |
| S8-g | Retour du pair : le texte rendu par `ask_<nom>_status` d'un pair est lu par l'agent. | Défaut connu par conception : un pair configuré est de confiance au même titre que ses outils ; injection de consigne par un pair compromis hors périmètre (posture `open`/`ask` de l'instance). |

Surface 8 : **une faille confirmée, S2-d/S8-f** (une tâche) ; le reste sain ou défaut connu avec sa raison.

## Surface 9 — dépendances de production (passe 9 : `npm audit --omit=dev`, lu contre `package-lock.json`)

Lu : la sortie de `npm audit --omit=dev` du 10/12/2026 (25 avis : 2 critiques, 11 hauts, 7 modérés, 5 bas), chaque paquet rapproché de ce que le code en fait (`grep` des usages dans `packages/*/src`, versions du verrou).

| Réf | Menace | Verdict provisoire |
|---|---|---|
| S9-a | `fastify` 5.12.1 (direct) : contournement d'authentification par URL malformée atteignant un gestionnaire 404 encapsulé, remplacement du corps par collision de validation asynchrone, contournements de validation (< 5.12.2), DoS HTTP/2 (< 5.12.5). | **Faille confirmée côté dépendance** : l'exposition réelle est faible (aucun `setNotFoundHandler`, garde d'identité posée en `onRequest` à la racine, pas de schéma asynchrone), mais c'est la porte d'identité elle-même ; correctif trivial. → tâche S9. |
| S9-b | `zod` 4.4.3 (épinglé, direct) : épuisement mémoire sur collections contraintes de grande taille (< 4.6.6) ; les schémas valident des corps de requêtes. | Faille confirmée, atteignable par toute personne connectée → tâche S9. |
| S9-c | `prosemirror-view` 1.42.2 (via milkdown, éditeur du web) : XSS au collage (< 1.42.3). | Faille confirmée, atteignable par le collage d'un contenu hostile dans l'éditeur → tâche S9. |
| S9-d | `dompurify` 3.4.14, `@vue/server-renderer`, `vue`, `katex`, `micromark-extension-math` : transitifs de l'éditeur ; aucun appel direct à DOMPurify, pas de rendu Vue. | Défaut connu : chemin non atteint par le code d'Adestia ; monte avec la mise à jour de milkdown/`npm audit fix` si elle est sans effet de bord, sinon laissé. |
| S9-e | `@modelcontextprotocol/sdk` 1.30.0 : pair de `claude-agent-sdk`. Adestia n'en importe rien : sa porte `/mcp` est écrite à la main (S8) et n'expose pas le transport du SDK. | Défaut connu : seuls des serveurs MCP internes au processus de l'agent l'utilisent, aucune surface réseau d'Adestia. Monte avec S9 si la mise à jour passe. |
| S9-f | `proxy-addr` (critique), `body-parser`, `qs`, `hono`, `@hono/node-server`, `ip-address` : transitifs du SDK MCP ou de l'agent. Adestia ne pose pas `trustProxy` et n'utilise ni Express ni Hono. | Défaut connu : non atteints. |
| S9-g | `cross-spawn` (critique), `glob`, `minimatch`, `brace-expansion`, `source-map-js`, `fast-uri` (transitif de fastify, monte avec S9-a), `@fastify/busboy` (CRLF dans le nom de fichier, via `@fastify/multipart`, monte avec S9-a). | `cross-spawn` : injection sous Windows seulement, l'instance tourne sous Linux : défaut connu. Les autres : DoS par motif ou chemin non alimentés par une entrée ; montent avec `npm audit fix` sans effet sur le code. |

Surface 9 : **trois failles confirmées (S9-a, S9-b, S9-c), une seule tâche** (mise à jour des versions ciblées, verrou régénéré par `npm ci`-compatible `npm update`, jamais `npm install` sur la fourche git). Preuve : un test sur `package-lock.json` qui exige, pour chaque paquet nommé, la version minimale corrigée ; rouge sur `main`, vert après.

## Surfaces restantes

Aucune : les neuf passes sont faites. Reste à écrire le plan des tâches de correction (S1-a, S2-d, S4-c/d, S6-a, S7-f, S9) puis à valider la conception.
