/**
 * The shell's words, in the reader's language.
 *
 * Keyed by the ENGLISH STRING rather than by an identifier, deliberately.
 * `t('Nothing matches.')` reads as what it renders, so the code stays
 * legible and a reviewer sees the actual sentence; and a key with no
 * translation degrades to the key itself, which is a correct English
 * interface rather than a screen of `home.empty.title`.
 *
 * The cost of that choice is real and worth stating: rewording a sentence
 * orphans its translations. At this surface — a few dozen strings — that is
 * a smaller tax than making every label unreadable at its call site.
 *
 * WHO OWNS WHAT: the shell translates the shell. A plugin ships its own
 * words the same way it ships its own skills, and is handed the active
 * locale to do it. A SKIN does not translate the shell: it says its own
 * persona's few words (greetings, placeholder), in the language the shell
 * hands its factory, so the interface never changes language when you change
 * its colours.
 *
 * Where that line is not enough, and what `plugins/words.ts` answers: some of
 * a plugin's words are DECLARED, not said — a field's label, a tile's name, a
 * block's description all live in a manifest the shell draws itself. The
 * plugin hands its table over when it loads, and the shell says those words
 * from it, falling back to THIS table and then to the English key. A plugin's
 * table never reaches the shell's own sentences.
 */

export type Locale = 'en' | 'fr'

/**
 * Only what differs from the key. A sentence absent here is served in
 * English, which is the honest failure: visibly untranslated beats
 * mistranslated, and beats a raw identifier by a mile.
 */
const FR: Readonly<Record<string, string>> = {
  'The engine no longer remembers the earlier messages.': 'Le moteur ne se souvient plus des messages précédents.',
  'Unknown block ":::%block". The vocabulary is closed; extending it is a coded change.':
    'Bloc inconnu « :::%block ». Le vocabulaire est fermé ; l’étendre nécessite une modification du code.',
  'Block ":::%block" takes no content — its attributes are its whole meaning.':
    'Le bloc « :::%block » n’accepte pas de contenu — ses attributs portent tout son sens.',
  'Block ":::%block" holds a body only some of its definitions accept — it is kept, and drawn only where its definition takes one.':
    'Le bloc « :::%block » contient un corps que seules certaines de ses définitions acceptent — il est conservé et affiché uniquement là où sa définition l’accepte.',
  'Block ":::%block" needs content.':
    'Le bloc « :::%block » a besoin de contenu.',
  'Block ":::%block" is empty, which only some of its definitions allow.':
    'Le bloc « :::%block » est vide, ce que seules certaines de ses définitions autorisent.',
  'Block ":::%block" requires the attribute "%key".':
    'Le bloc « :::%block » exige l’attribut « %key ».',
  '":::%block" attribute "%key" is "%value"; accepted: %accepted.':
    'L’attribut « %key » de « :::%block » vaut « %value » ; valeurs acceptées : %accepted.',
  '":::%block" has no attribute "%key"; it will be ignored.':
    "« :::%block » n'a pas d'attribut « %key » ; il sera ignoré.",
  Idle: 'Au repos',
  Waiting: 'En attente',
  Unread: 'Non lu',
  Working: 'En cours',
  'Turn limit reached (%n at a time) — try again in a moment.':
    'Limite de tours atteinte (%n à la fois) — réessayez dans un instant.',
  'Turn limit reached — try again in a moment.':
    'Limite de tours atteinte — réessayez dans un instant.',
  Failed: 'Échec',
  'Weight of the context your next message re-pays': 'Poids du contexte repris par votre prochain message',
  '%n tool call': '%n appel d’outil',
  '%n tool calls': '%n appels d’outil',

  Highlights: 'À la une',
  'Refresh my highlights': 'Rafraîchis ma une',
  'Open “%label”': 'Ouvre « %label »',
  Breadcrumb: 'Fil d’Ariane',
  Chat: 'Chat',
  'This plugin ships no screen': 'Ce plugin ne fournit pas d’écran',
  // The landing canvas
  // One mosaic now: a plugin's tile and a folder's are both doors on a domain.
  Domains: 'Domaines',
  Pages: 'Fiches',
  'Nothing to show yet.': 'Rien à afficher pour l’instant.',
  Arrange: 'Ranger',
  'Move earlier': 'Déplacer avant',
  'Move later': 'Déplacer après',
  'Turn a plugin on in': 'Activez un plugin dans',
  'or turn a plugin on in': 'ou activez un plugin dans les',
  'or write a page — a folder holding one becomes a section on its own.':
    'ou écrivez une fiche — un dossier qui en contient devient un domaine tout seul.',
  'Good morning.': 'Bonjour.',
  'Good evening.': 'Bonsoir.',
  'Ask…': 'Demander…',
  'chosen by': 'choisi par',
  'the agent': 'l’agent',
  'Ask for a fresh brief': 'Demander une nouvelle une',
  'just now': 'à l’instant',
  '%n h ago': 'il y a %n h',
  '%n d ago': 'il y a %n j',
  page: 'fiche',
  pages: 'fiches',

  // Section screens
  Inside: 'À l’intérieur',
  'Rooms lead to pages.': 'Les sous-domaines mènent aux fiches.',
  'Split across several stores': 'Réparti entre plusieurs magasins',
  'Cards open a page.': 'Chaque carte ouvre une fiche.',
  Finished: 'Terminé',
  'This section holds nothing yet.': 'Ce domaine ne contient rien pour l’instant.',
  'Search…': 'Rechercher…',
  'Search this section': 'Rechercher dans ce domaine',
  All: 'Tout',
  'Nothing matches.': 'Aucun résultat.',

  // The project summary, drawn by the core
  '1 project': '1 projet',
  '%n projects': '%n projets',
  '%n of %m projects': '%n projets sur %m',
  Filter: 'Filtrer',
  'Clear filters': 'Effacer les filtres',
  'Filter on a column': 'Filtrer une colonne',
  'Remove filter': 'Retirer le filtre',
  'No project here.': 'Aucun projet ici.',
  'No project in this space.': 'Aucun projet dans cet espace.',
  'No project matches.': 'Aucun projet ne correspond.',
  'Direct children': 'Enfants directs',
  // Table settings (E-synthese-2)
  'Table settings': 'Réglages du tableau',
  Scope: 'Portée',
  'Only the projects directly under this page': 'Seulement les projets directement sous cette page',
  'Every project under this page, at any depth': 'Tous les projets sous cette page, à toute profondeur',
  'Every project of the space': 'Tous les projets de l’espace',
  'Add column': 'Ajouter une colonne',
  'Remove column': 'Retirer la colonne',
  Column: 'Colonne',
  Field: 'Champ',
  Type: 'Type',
  Values: 'Valeurs',
  Editable: 'Modifiable',
  Text: 'Texte',
  Number: 'Nombre',
  List: 'Liste',
  'Two columns on one field': 'Deux colonnes sur un même champ',
  'A name is needed': 'Il faut un nom',
  'A field is needed': 'Il faut un champ',
  'Add at least one value': 'Ajoutez au moins une valeur',
  '« | » cannot be used here': '« | » est interdit ici',
  'Already in the list': 'Déjà dans la liste',
  'Whole depth': 'Toute profondeur',
  'Whole space': 'Tout l’espace',
  'outside the list': 'hors liste',
  'Not a number': 'Pas un nombre',
  'Not a date (YYYY-MM-DD)': 'Pas une date (AAAA-MM-JJ)',
  'Not in the list': 'Hors de la liste',
  'YYYY-MM-DD': 'AAAA-MM-JJ',
  'Write refused': 'Écriture refusée',
  'This page changed. Reload': 'Cette page a changé. Rechargez',
  contains: 'contient',
  from: 'de',
  to: 'à',
  Other: 'Autre',
  Empty: 'Vide',
  Start: 'Début',
  Due: 'Échéance',
  Status: 'Statut',
  Name: 'Nom',
  'Unknown scope « %s »: showing direct children': 'Portée « %s » inconnue : enfants directs affichés',
  'Column line %n is unreadable and is left out: %line':
    'La ligne de colonne %n est illisible et laissée de côté : %line',

  // A collection page, drawn by the core
  'nothing live': 'rien en cours',
  Uncategorised: 'Sans catégorie',
  '1 archived': '1 archivée',
  '%n archived': '%n archivées',
  'Everything here is finished.': 'Tout est terminé ici.',
  'This collection declares no `of:` and collects nothing.':
    'Cette collection ne déclare pas de `of:` et ne rassemble rien.',
  'Ask for a new page': 'Demander une nouvelle fiche',
  'Create a new page of type “%type” in %into, for this collection.':
    'Crée une nouvelle fiche de type « %type » dans %into, pour cette collection.',

  // Chrome
  Home: 'Accueil',
  Settings: 'Réglages',
  Theme: 'Thème',
  Conversations: 'Conversations',
  'Permission required': 'Autorisation demandée',
  Refuse: 'Refuser',
  'Just this once': 'Cette fois',
  Always: 'Toujours',
  'No lasting rule for this one — the engine proposed none.':
    "Pas d'autorisation durable ici — le moteur n'a proposé aucune règle.",
  'New conversation': 'Nouvelle conversation',
  'Close tab': 'Fermer l’onglet',
  'Open apps': 'Ouvrir les apps',
  'There is no page at this address.': 'Il n’y a aucune page à cette adresse.',
  'This page is out of reach — the session may have expired.':
    'Cette page est hors de portée — la session a peut-être expiré.',
  'The server could not serve this page.': 'Le serveur n’a pas pu servir cette page.',
  'Open the folder above': 'Ouvrir le dossier au-dessus',
  'Back to the chat': 'Revenir au chat',
  'Sign in': 'Se connecter',
  'Sign out': 'Se déconnecter',
  'No conversation yet.': 'Aucune conversation.',
  Archive: 'Archiver',
  'Archived conversations': 'Conversations archivées',
  Unarchive: 'Désarchiver',
  'No archived conversation.': 'Aucune conversation archivée.',
  'Extensions refused': 'Extensions refusées',
  'Invalid plugin manifest': 'Manifeste de plugin invalide',
  'Invalid skin manifest': 'Manifeste d’habillage invalide',
  'Invalid plugin manifest for "%name"': 'Manifeste de plugin invalide pour "%name"',
  'Invalid skin manifest for "%name"': 'Manifeste d’habillage invalide pour "%name"',
  'Running with something missing': 'Actives, sans tout ce qu’elles savent faire',
  Save: 'Enregistrer',

  'runs without the secret %name, which this instance does not provide':
    'tourne sans le secret %name, que cette instance ne fournit pas',
  'uses the MCP server %name, which this instance does not have':
    'utilise le serveur MCP %name, que cette instance n’a pas',
  'uses the MCP server %name, which has no OAuth sign-in to act as the caller':
    'utilise le serveur MCP %name, qui n’a pas de connexion OAuth pour agir au nom de l’appelant',
  'could not be fetched at %ref, and nothing is cached — what it brings is absent':
    'n’a pas pu être récupéré sur %ref, et rien n’est en cache — ce qu’il apporte est absent',
  'could not be refreshed at %ref — running on the cached copy (%head)':
    'n’a pas pu être rafraîchi sur %ref — on tourne sur la copie en cache (%head)',
  'is declared as an extension source but is not a directory on this instance':
    'est déclaré comme source d’extensions mais n’est pas un dossier sur cette instance',

  // The background reach's banner
  'Background reading interrupted': 'Lecture en fond interrompue',
  since: 'depuis',
  'background reading of %servers has no key to act with — this instance keeps no user keys at all':
    'la lecture en fond de %servers n’a aucune clé pour agir — cette instance ne garde aucune clé d’utilisateur',
  'background reading of %servers waits for a first sign-in — there is no key to act with yet':
    'la lecture en fond de %servers attend une première connexion — aucune clé pour agir',
  'two people are signed in here, and background reading of %servers refuses to choose whose data to read':
    'deux personnes sont connectées ici, et la lecture en fond de %servers refuse de choisir quelles données lire',
  'the key behind background reading of %servers stopped working — signing in again renews it':
    'la clé de la lecture en fond de %servers ne marche plus — se reconnecter la renouvelle',

  // Folder settings (E-39)
  'Folder settings': 'Réglages du dossier',
  'Name shown': 'Nom affiché',
  'Empty shows the folder’s own name.': 'Vide : le nom du dossier.',
  None: 'Aucune',
  'Show attachments': 'Afficher les pièces jointes',
  'Replacement page': 'Page de remplacement',
  'None — the classic view': 'Aucune — la vue classique',
  'Opening the folder shows this page. The classic view stays one link away.':
    'Ouvrir le dossier montre cette page. La vue classique reste à un lien.',
  'It is behind that screen.': 'Elle passe après cet écran.',
  'Opens as the %app screen': 'S’ouvre comme l’écran %app',
  '(missing)': '(introuvable)',
  'This folder holds no page yet.': 'Ce dossier ne contient encore aucune page.',
  'The settings could not be written. Try again.': 'Les réglages n’ont pas pu être écrits. Réessayez.',
  'You can no longer change this folder.': 'Vous ne pouvez plus modifier ce dossier.',
  'You are offline.': 'Vous avez perdu la connexion.',
  'The folder settings changed.': 'Les réglages du dossier ont changé.',
  Red: 'Rouge', Orange: 'Orange', Amber: 'Ambre', Green: 'Vert', Emerald: 'Émeraude', Turquoise: 'Turquoise',
  Blue: 'Bleu', Indigo: 'Indigo', Violet: 'Violet', Pink: 'Rose', Grey: 'Gris', Slate: 'Ardoise',

  // The instruction zone
  Catalogues: 'Catalogues',
  'A name': 'Un nom',
  Create: 'Créer',
  'New folder': 'Nouveau dossier',
  'New page': 'Nouvelle page',
  'An empty page, with just a title.': 'Une page vide, avec seulement un titre.',
  'An empty folder to group pages.': 'Un dossier vide pour regrouper des pages.',
  'New…': 'Nouveau…',
  'Folder name': 'Nom du dossier',
  Rename: 'Renommer',
  'Rename folder': 'Renommer le dossier',
  'in %folder': 'dans %folder',
  'this folder cannot be written': 'ce dossier ne peut pas être modifié',
  'this folder no longer exists': 'ce dossier n’existe plus',
  'Something went wrong. Try again.': 'Une erreur est survenue. Réessayez.',
  '1 page still points to the old name': '1 page pointe encore vers l’ancien nom',
  '%n pages still point to the old name': '%n pages pointent encore vers l’ancien nom',
  Details: 'Détails',
  'Looking for them…': 'Recherche en cours…',
  'These pages could not be listed.': 'Ces pages n’ont pas pu être listées.',
  'name already taken': 'ce nom est déjà pris',
  'Could not write the name. Try again.': 'Impossible d’écrire le nom. Réessayez.',
  'Remove catalogue': 'Retirer le catalogue',
  'Remove this catalogue and its imported instructions':
    'Retirer ce catalogue et ses instructions importées',
  'No catalogue yet — add a repository of instructions.':
    'Aucun catalogue — ajoutez un dépôt d’instructions.',
  imported: 'importé(s)',
  'Repository address': 'Adresse du dépôt',
  Ref: 'Réf',
  'Token (optional)': 'Jeton (facultatif)',
  Add: 'Ajouter',
  'Reading the repository…': 'Lecture du dépôt…',
  'Nothing importable found here.': 'Rien d’importable ici.',
  'The active engine has no place for this kind.': 'Le moteur actif n’a pas d’emplacement pour ce type.',
  Import: 'Importer',
  Refresh: 'Rafraîchir',
  'No longer offered upstream, left as is:': 'Plus proposé en amont, laissé tel quel :',
  Instructions: 'Instructions',
  'Read and correct what you told the agent': 'Relire et corriger ce que vous avez dit à l’agent',
  'What you have told the agent, in your words. Saved exactly as typed.':
    'Ce que vous avez dit à l’agent, dans vos mots. Enregistré tel que tapé.',
  'Nothing here yet — write one, or ask the agent to.':
    'Rien ici pour l’instant — écrivez-en une, ou demandez à l’agent de le faire.',
  'What is this instruction about?': 'De quoi parle cette instruction ?',
  'What is this skill for?': 'À quoi sert cette skill ?',
  'What is this agent for?': 'À quoi sert cet agent ?',
  // The three kinds of prose, and when each is read.
  //
  // `Skills` and `Agent` are NOT translated, and that is the choice rather
  // than an omission: the word is on the folder (`.claude/skills`) and in the
  // file the reader is about to open (`SKILL.md`), so a heading reading
  // « Compétences » over a path reading `skills` is one more thing to
  // reconcile. The sentence under it carries the meaning, and that is what is
  // said in French.
  'Read at the start of every turn, whatever it is about.':
    'Lues au début de chaque tour, quel que soit le sujet.',
  'Read only when a task matches the description — free until one does.':
    'Lue seulement quand une tâche correspond à sa description — gratuite tant qu’aucune ne correspond.',
  'A named helper the agent hands a job to, working from its own brief.':
    'Un assistant nommé à qui l’agent confie un travail, avec ses propres consignes.',
  'This engine keeps its instructions elsewhere.':
    'Ce moteur garde ses instructions ailleurs.',
  'Search instructions': 'Rechercher une instruction',
  'Nothing matches that.': 'Aucun résultat.',
  // The library: E-11 sorted by origin, E-40, E-41, E-42 (`adestia-bibliotheque`).
  'What the agent knows, and where it comes from.':
    'Ce que l’agent sait, et d’où ça vient.',
  'Manage catalogues…':
    'Gérer les catalogues…',
  'Yours':
    'Les vôtres',
  'Written by hand or by the agent. Saved exactly as typed.':
    'Écrites à la main ou par l’agent. Enregistrées telles que saisies.',
  'You have not written any instruction yet.':
    'Vous n’avez encore écrit aucune instruction.',
  'Nothing matches “%q”.':
    'Rien ne correspond à « %q ».',
  'Imported components':
    'Importés',
  'Came from a catalogue, with what they need. At start, Adestia puts back what is missing.':
    'Venus d’un catalogue, avec ce dont ils ont besoin. Au démarrage, Adestia remet ce qui manque.',
  'No component imported. “Import” shows what your catalogues offer.':
    'Aucun composant importé. « Importer » montre ce que proposent vos catalogues.',
  "Run the program %s?":
    "Lancer le programme %s ?",
  "The plugin brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the plugin is imported without it.":
    "Le plugin l’apporte pour que l’agent s’en serve comme d’un outil. Il tournerait sur cette machine, avec vos droits. Sans votre accord, il n’est pas lancé et le reste du plugin est importé sans lui.",
  "The skill brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the skill is imported without it.":
    "La skill l’apporte pour que l’agent s’en serve comme d’un outil. Il tournerait sur cette machine, avec vos droits. Sans votre accord, il n’est pas lancé et le reste de la skill est importé sans lui.",
  "The agent brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the agent is imported without it.":
    "L’agent l’apporte pour que l’agent s’en serve comme d’un outil. Il tournerait sur cette machine, avec vos droits. Sans votre accord, il n’est pas lancé et le reste de l’agent est importé sans lui.",
  "See the command":
    "Voir la commande",
  "Authorise %s":
    "Autoriser %s",
  "Unreadable declaration: %m. This program cannot be authorised.":
    "Déclaration illisible : %m. Ce programme ne pourra pas être autorisé.",
  "Hook %e%m — not installed: Adestia does not run a component’s hooks.":
    "Hook %e%m — non installé : Adestia ne lance pas les hooks d’un composant.",
  "Imported without the program %s: a server of that name already exists among your MCP servers.":
    "Importé sans le programme %s : un serveur de ce nom existe déjà dans vos serveurs MCP.",
  "A server named %s already exists among your MCP servers. Rename or remove it on the MCP servers page.":
    "Un serveur nommé %s existe déjà dans vos serveurs MCP. Renommez-le ou retirez-le sur la page des serveurs MCP.",
  "You do not have access to this action: %m.":
    "Vous n’avez pas accès à ce geste : %m.",
  "Authorisation failed: %r.":
    "L’autorisation a échoué : %r.",
  "Withdrawing the authorisation failed: %r.":
    "Le retrait de l’autorisation a échoué : %r.",
  "Access":
    "Accès",
  "Program %s":
    "Programme %s",
  "Authorised: it runs on this machine and the agent uses it as a tool.":
    "Autorisé : il tourne sur cette machine et l’agent s’en sert comme d’un outil.",
  "Not authorised: it is not started, the plugin is there without it.":
    "Pas autorisé : il n’est pas lancé, le plugin est là sans lui.",
  "Withdraw authorisation":
    "Retirer l’autorisation",
  "Authorise":
    "Autoriser",
  ", and access to %s":
    ", et l’accès à %s",
  "from %c":
    "venu de %c",
  "From %c. Saving it changed makes it yours: %c will no longer keep it.":
    "Venu de %c. L’enregistrer modifié en fait le vôtre : %c ne le tiendra plus.",
  "The component %c had authorised it; it stays imported, without this program.":
    "Le composant %c l’avait autorisé ; il reste importé, sans ce programme.",
  'Take out':
    'Retirer',
  'Provided by Adestia':
    'Fournies par Adestia',
  'Delivered with Adestia and its plugins. Read-only.':
    'Livrées avec Adestia et ses plugins. En lecture seule.',
  '%n files the agent reads, nothing to set':
    '%n fichiers que l’agent lit, sans rien à régler',
  'Show':
    'Afficher',
  'Hide':
    'Masquer',
  'Up to date':
    'À jour',
  'Partial on this engine':
    'Partiel sur ce moteur',
  'Unknown pin':
    'Pin inconnu',
  'Update available':
    'Mise à jour disponible',
  'Updated':
    'Mis à jour',
  'Gone upstream':
    'Disparu en amont',
  '1 update available':
    '1 mise à jour disponible',
  '%n updates available':
    '%n mises à jour disponibles',
  'Never checked':
    'Jamais vérifié',
  'Checked just now':
    'Vérifié à l’instant',
  'Checked %d ago':
    'Vérifié il y a %d',
  'Checked yesterday':
    'Vérifié hier',
  'Checked on %d':
    'Vérifié le %d',
  'this morning':
    'ce matin',
  'yesterday':
    'hier',
  'on %d':
    'le %d',
  '%s: added':
    '%s : ajoutée',
  '%s: removed':
    '%s : retirée',
  '%s: changed':
    '%s : modifiée',
  '%s: new dependency':
    '%s : nouvelle dépendance',
  '%s: new dependency, comes with the update':
    '%s : nouvelle dépendance : arrive avec la mise à jour',
  '%s: no longer a dependency':
    '%s : n’est plus une dépendance',
  'Program %s: arrived off, to authorise':
    'Programme %s : arrivé éteint, à autoriser',
  'Program %s: will arrive off, to authorise':
    'Programme %s : arrivera éteint, à autoriser',
  'Program %s: switched off, its command changed':
    'Programme %s : éteint, sa commande a changé',
  'Program %s: its command changes, it stays off until you authorise it again':
    'Programme %s : sa commande change, il sera éteint jusqu’à ce que vous l’autorisiez de nouveau',
  'Changes':
    'Changements',
  'Binary file changed':
    'Fichier binaire modifié',
  'Binary file added':
    'Fichier binaire ajouté',
  'File added':
    'Fichier ajouté',
  'File removed':
    'Fichier retiré',
  '… and %n more lines':
    '… et %n lignes de plus',
  'the repository does not answer':
    'le dépôt ne répond pas',
  'writing failed':
    'l’écriture a échoué',
  'the server does not answer':
    'le serveur ne répond pas',
  'The update failed: %r. The old version stays in place.':
    'La mise à jour a échoué : %r. L’ancienne version reste en place.',
  'You already have an agent named %n: rename yours to update.':
    'Vous avez déjà un agent nommé %n : renommez le vôtre pour mettre à jour.',
  'You already have a rule named %n: rename yours to update.':
    'Vous avez déjà une règle nommée %n : renommez la vôtre pour mettre à jour.',
  'You already have a skill named %n: rename yours to update.':
    'Vous avez déjà une skill nommée %n : renommez la vôtre pour mettre à jour.',
  '%x shares %m with this component, in another version: remove %x first, or wait for its update.':
    '%x partage %m avec ce composant, dans une autre version : retirez %x d’abord, ou attendez sa mise à jour.',
  'The automatic update waits for this to be settled.':
    'La mise à jour d’office attend que ce soit réglé.',
  'Open %n':
    'Ouvrir %n',
  'Hide the changes':
    'Masquer les changements',
  'See the changes':
    'Voir les changements',
  'Updating…':
    'Mise à jour…',
  'Update':
    'Mettre à jour',
  'Updated just now.':
    'Mis à jour à l’instant.',
  'Followed version unknown: the next look will settle it.':
    'Version suivie inconnue : la prochaine vérification la fixera.',
  'The catalogue no longer offers it. Its files stay as they are; you may remove it.':
    'Le catalogue ne le propose plus. Ses fichiers restent tels quels ; vous pouvez le retirer.',
  'New version in %c':
    'Nouvelle version dans %c',
  'First version followed: %c':
    'Première version suivie : %c',
  'Updated by itself %w':
    'Mis à jour d’office %w',
  '%c installs its updates without waiting.':
    '%c installe ses mises à jour sans attendre.',
  'The check failed.':
    'La vérification a échoué.',
  '1 catalogue unreachable':
    '1 catalogue injoignable',
  '%n catalogues unreachable':
    '%n catalogues injoignables',
  'Check for updates':
    'Vérifier les mises à jour',
  'Rule':
    'Règle',
  'Rules':
    'Règles',
  '%n rule':
    '%n règle',
  '%n rules':
    '%n règles',
  'not compatible with Codex':
    'non compatible avec Codex',
  'Codex has no targeted rule':
    'Codex n’a pas de règle ciblée',
  'No rules zone on this engine':
    'Pas de zone de règles sur ce moteur',
  'a file of yours has this name':
    'un de vos fichiers porte ce nom',
  'No component imported':
    'Aucun composant importé',
  '1 component imported':
    '1 composant importé',
  '%n components imported':
    '%n composants importés',
  'You already have your own %f, and this catalogue brings one. Rename or remove yours to import.':
    'Vous avez déjà votre propre %f, et ce catalogue en apporte un. Renommez ou retirez le vôtre pour importer.',
  'You already have an agent named %n, and this %k brings one of the same name. Two agents cannot share a name: rename yours to import.':
    'Vous avez déjà un agent nommé %n, et ce %k en apporte un du même nom. Deux agents ne peuvent pas porter le même nom : renommez le vôtre pour importer.',
  'You already have a skill named %n, and this %k brings one of the same name. Two skills cannot share a name: rename yours to import.':
    'Vous avez déjà une skill nommée %n, et ce %k en apporte une du même nom. Deux skills ne peuvent pas porter le même nom : renommez le vôtre pour importer.',
  'You already have a rule named %n, and this %k brings one of the same name. Two rules cannot share a name: rename yours to import.':
    'Vous avez déjà une règle nommée %n, et ce %k en apporte une du même nom. Deux règles ne peuvent pas porter le même nom : renommez la vôtre pour importer.',
  'plugin':
    'plugin',
  'component':
    'composant',
  'Rename yours…': 'Renommer le vôtre…',
  'Rename your agent %n': 'Renommer votre agent %n',
  'Rename your skill %n': 'Renommer votre skill %n',
  'Rename your agent %n first.': 'Renommez d’abord votre agent %n.',
  'Rename your skill %n first.': 'Renommez d’abord votre skill %n.',
  'New name': 'Nouveau nom',
  'for example: %n-pages': 'par exemple : %n-pages',
  'A name is required.': 'Il faut un nom.',
  'This name is already taken.': 'Ce nom est déjà pris.',
  'Could not read your files.': 'Impossible de lire vos fichiers.',
  'None of your other files names it.': 'Aucun de vos autres fichiers ne le nomme.',
  'names it': 'le nomme',
  'name it': 'le nomment',
  'and %n others': 'et %n autres',
  'After the rename, this text will mean the imported agent.': 'Après le renommage, ce texte désignera l’agent importé.',
  'After the rename, this text will mean the imported skill.': 'Après le renommage, ce texte désignera la skill importée.',
  'Change the name there if it is yours you mean.': 'Changez-y le nom si c’est le vôtre que vous visez.',
  'Yours is now called %n.': 'Le vôtre s’appelle maintenant %n.',
  'Yours (a rule) is now called %n.': 'La vôtre s’appelle maintenant %n.',
  'You already have a rule named %n, and this one has the same name. Two rules cannot share a name: rename yours to import.': 'Vous avez déjà une règle nommée %n, et celle-ci porte le même nom. Deux règles ne peuvent pas porter le même nom : renommez la vôtre pour importer.',
  'Rename yours (a rule)…': 'Renommer la vôtre…',
  'Rename your rule %n': 'Renommer votre règle %n',
  'Rename your rule %n first.': 'Renommez d’abord votre règle %n.',
  'After the rename, this text will mean the imported rule.': 'Après le renommage, ce texte désignera la règle importée.',
  'applyTo written from paths': 'applyTo écrit depuis paths',
  'paths written from applyTo': 'paths écrit depuis applyTo',
  'Codex has no targeted rule: this rule is not put down.': 'Codex n’a pas de règle ciblée : cette règle n’est pas posée.',
  'Read when the files they target are at hand.': 'Lues quand les fichiers qu’elles ciblent sont sous la main.',
  '%h already brings %n, in another version: remove %h first.': '%h apporte déjà %n, dans une autre version : retirez %h d’abord.',
  'Open %h': 'Ouvrir %h',
  'This component reaches too many files (over 1,000 or over 50 MB): it cannot be imported.': 'Ce composant atteint trop de fichiers (plus de 1 000 ou plus de 50 Mo) : il n’est pas importable.',
  'Companion files': 'Fichiers compagnons',
  'shared with': 'partagé avec',
  'Companion file of %c. Read-only: it changes with its update.': 'Fichier compagnon de %c. En lecture seule : il change avec sa mise à jour.',
  'Search components':
    'Rechercher un composant',
  'All catalogues':
    'Tous les catalogues',
  'No component found in this repository.':
    'Aucun composant trouvé dans ce dépôt.',
  'No component matches.':
    'Aucun composant ne correspond.',
  'No catalogue':
    'Aucun catalogue',
  'Add a catalogue':
    'Ajouter un catalogue',
  'What it brings':
    'Ce qu’il apporte',
  'Before importing':
    'Avant d’importer',
  'Back':
    'Retour',
  'Imported':
    'Importé',
  'You already have a skill of this name: %p uses yours.':
    'Vous avez déjà une skill de ce nom : %p se sert de la vôtre.',
  'You already have an agent of this name: %p uses yours.':
    'Vous avez déjà un agent de ce nom : %p se sert du vôtre.',
  'You already have a plugin of this name: %p uses yours.':
    'Vous avez déjà un plugin de ce nom : %p se sert du vôtre.',
  'in %p':
    'dans %p',
  'Arriving':
    'Arrive',
  'Already there':
    'Déjà là',
  'Your own':
    'À vous',
  'Conflict':
    'Conflit',
  'Not found':
    'Introuvable',
  'Not put down yet: at the next start.':
    'Pas encore posé : au prochain démarrage.',
  'In none of your catalogues.':
    'Dans aucun de vos catalogues.',
  'Could not be put down: %r.':
    'N’a pas pu être posé : %r.',
  'version %v':
    'version %v',
  'Your agent %y uses it':
    'Votre agent %y s’en sert',
  'Your skill %y uses it':
    'Votre skill %y s’en sert',
  'its header names this skill: remove it from its header first.':
    'son en-tête la nomme. Retirez-la de son en-tête d’abord.',
  'its header names this component: remove it from its header first.':
    'son en-tête le nomme. Retirez-le de son en-tête d’abord.',
  'Came with %x, which uses it: this skill leaves with it.':
    'Venue avec %x, qui s’en sert : elle partira avec lui.',
  'Came with %x, which uses it: it leaves with it.':
    'Venu avec %x, qui s’en sert : il partira avec lui.',
  '%x uses it: remove it first.':
    '%x s’en sert : retirez-le d’abord.',
  'Open %y':
    'Ouvrir %y',
  'and %n other':
    'et %n autre',
  'Removing %x takes it away from the agent, with the %n component that came with it. Your files are not touched.':
    'Retirer %x l’enlève à l’agent, avec le composant venu avec lui. Vos fichiers ne sont pas touchés.',
  'Removing %x takes it away from the agent, with the %n components that came with it. Your files are not touched.':
    'Retirer %x l’enlève à l’agent, avec les %n composants venus avec lui. Vos fichiers ne sont pas touchés.',
  'Removing %x takes it away from the agent. Your files are not touched.':
    'Retirer %x l’enlève à l’agent. Vos fichiers ne sont pas touchés.',
  'Remove %n':
    'Retirer %n',
  'stays: it was there before':
    'reste : était là avant',
  'stays: your agent %y uses it':
    'reste : votre agent %y s’en sert',
  'stays: your skill %y uses it':
    'reste : votre skill %y s’en sert',
  'stays: %y uses it':
    'reste : %y s’en sert',
  'Remove %n, keep its dependencies':
    'Retirer %n, garder ses dépendances',
  'Remove with its dependency':
    'Retirer avec sa dépendance',
  'Remove with its %n dependencies':
    'Retirer avec ses %n dépendances',
  '%n component came with it.':
    '%n composant est venu avec lui.',
  '%n components came with it.':
    '%n composants sont venus avec lui.',
  'They leave with it, except those another still uses. Kept, they become yours, as if you had imported them.':
    'Ils partent avec lui, sauf ceux dont un autre se sert encore. Gardés, ils deviennent les vôtres, comme si vous les aviez importés.',
  'Leaves with it':
    'Part avec lui',
  'with':
    'avec',
  'Dependencies':
    'Dépendances',
  'came with %x':
    'venu avec %x',
  '1 dependency':
    '1 dépendance',
  '%n dependencies':
    '%n dépendances',
  '1 conflict':
    '1 conflit',
  '%n conflicts':
    '%n conflits',
  'Its dependencies':
    'Ses dépendances',
  '%n: a name already taken by your files. It will not arrive; the import goes through, marked “conflict”, and is settled by renaming yours.':
    '%n : un nom déjà pris par vos fichiers. Il n’arrivera pas ; l’import se fait, marqué « conflit », et se règle en renommant le vôtre.',
  '%n: names already taken by your files. They will not arrive; the import goes through, marked “conflict”, and is settled by renaming yours.':
    '%n : des noms déjà pris par vos fichiers. Ils n’arriveront pas ; l’import se fait, marqué « conflit », et se règle en renommant les vôtres.',
  '%n: not found in your catalogues. The import goes through without it.':
    '%n : introuvable dans vos catalogues. L’import se fait sans.',
  '%n: not found in your catalogues. The import goes through without them.':
    '%n : introuvables dans vos catalogues. L’import se fait sans.',
  'Imported, with 1 dependency.':
    'Importé, avec 1 dépendance.',
  'Imported, with %n dependencies.':
    'Importé, avec %n dépendances.',
  'In another repository: %a':
    'Dans un autre dépôt : %a',
  'In another repository, already in your catalogues: %a':
    'Dans un autre dépôt, déjà dans vos catalogues : %a',
  'Add this repository as a catalogue':
    'Ajouter ce dépôt comme catalogue',
  'Importing…':
    'Import…',
  'The import failed: %r. Nothing was put down.':
    'L’import a échoué : %r. Rien n’a été posé.',
  'The repositories to look in for components to import.':
    'Les dépôts où chercher des composants à importer.',
  'No catalogue declared.':
    'Aucun catalogue déclaré.',
  'Access token':
    'Jeton d’accès',
  'Optional.':
    'Facultatif.',
  'Branch':
    'Branche',
  'Install updates by themselves':
    'Installer les mises à jour d’office',
  'Otherwise Adestia flags them, and you choose when to install them.':
    'Sinon Adestia les signale, et vous choisissez quand les installer.',
  'A repository address is needed, for example github.com/team/catalogue.':
    'Il faut l’adresse d’un dépôt, par exemple github.com/equipe/catalogue.',
  'Updates installed by themselves':
    'Mises à jour installées d’office',
  'Updates flagged, installed when you choose':
    'Mises à jour signalées, installées quand vous voulez',
  'Cannot reach the repository':
    'Impossible de joindre le dépôt',
  '1 imported component comes from it':
    '1 composant importé en vient',
  '%n imported components come from it':
    '%n composants importés en viennent',
  'Imported components come from it: %l. Remove them first.':
    'Des composants importés en viennent : %l. Retirez-les d’abord.',
  'This component is no longer imported.':
    'Ce composant n’est plus importé.',
  'Back to instructions':
    'Retour aux instructions',
  'Imported on %d':
    'Importé le %d',
  'Imported before versions were tracked: Adestia does not yet know which state of the repository it comes from. Its files stay as they are.':
    'Importé avant le suivi des versions : Adestia ne sait pas encore de quel état du dépôt il vient. Ses fichiers restent tels quels.',
  'What it brings to the agent':
    'Ce qu’il apporte à l’agent',
  'This plugin brings nothing this engine can read.':
    'Ce plugin n’apporte rien que ce moteur sache lire.',
  'Its text':
    'Son texte',
  'It changes with its updates.':
    'Il change avec ses mises à jour.',
  'Nothing landed on this engine.':
    'Rien n’a été posé sur ce moteur.',
  'Remove %n?':
    'Retirer %n ?',
  'The agent loses %c. Your own instructions stay as they are. You can import it again from %k.':
    'L’agent perd %c. Vos propres instructions restent telles quelles. Vous pourrez le réimporter depuis %k.',
  'The removal failed: %r.':
    'Le retrait a échoué : %r.',
  'Comes from %c. Read-only: it changes with its update.':
    'Vient de %c. En lecture seule : il change avec sa mise à jour.',
  'Plugins imported from a catalogue are in Instructions':
    'Les plugins importés d’un catalogue sont dans Instructions',
  delivered: 'fournie',
  'Delivered with the product and rewritten at every start — shown, not edited.':
    'Fournie avec le produit et réécrite à chaque démarrage — affichée, pas modifiable.',

  // The cog menu — what is settled without leaving the page
  Tokens: 'Jetons',
  Appearance: 'Apparence',
  'Follows this device': 'Suit cet appareil',
  System: 'Système',
  Light: 'Clair',
  Dark: 'Sombre',
  'Kept in this browser, like the model choice and the rail width.':
    'Conservé dans ce navigateur, comme le choix du modèle et la largeur du rail.',
  'This engine takes its credentials from the environment; there is nothing to arm here.':
    'Ce moteur prend ses identifiants dans l’environnement ; il n’y a rien à armer ici.',

  // The settings app — the half of settings that is content
  'What this instance reaches, and what it was told':
    'Ce que cette instance atteint, et ce qu’on lui a dit',
  file: 'fichier',
  files: 'fichiers',

  // Delegations, on their settings page
  Delegations: 'Délégations',
  'What other agents asked this one to do': 'Ce que les autres agents lui ont demandé',
  'Read-only — this conversation belongs to': 'Lecture seule — cette conversation appartient à',
  'No delegated task yet — the conversations other agents open here will appear by caller.':
    'Aucune tâche déléguée pour l’instant — les fils ouverts par les autres agents apparaîtront ici, par demandeur.',
  conversation: 'fil',
  conversations: 'fils',
  '%n running': '%n en cours',
  running: 'en cours',
  waiting: 'en attente',
  'the configuration file is not writable by this instance':
    'le fichier de configuration n’est pas modifiable par cette instance',
  'No setting to show.': 'Aucun réglage à afficher.',

  // Signing in to an MCP server (the chat card, and the server page's row)
  'asks you to connect before it can act for you.':
    'demande une connexion avant de pouvoir agir pour vous.',
  Connect: 'Se connecter',
  Reconnect: 'Se reconnecter',
  'Not now': 'Pas maintenant',
  'Connected for you — your turns reach it as you.':
    'Connecté pour vous — vos tours l’atteignent en votre nom.',
  'Not connected for you yet — this server signs each person in.':
    'Pas encore connecté pour vous — ce serveur connecte chaque personne séparément.',

  // The Plugins page (E-37): what the instance found, and which of it the file turns on.
  Plugins: 'Plugins',
  'See what this instance found and turn it on or off': 'Voir ce que l’instance a trouvé et l’activer ou la désactiver',
  '%n active of %m found': '%n actifs sur %m trouvés',
  Active: 'Actifs',
  'Found, not active': 'Trouvés, non actifs',
  Refused: 'Refusés',
  'found in the plugins folder': 'trouvé dans le dossier des plugins',
  'found in source %name': 'trouvé dans la source %name',
  'always on': 'toujours actif',
  'Active after restart': 'Actif après redémarrage',
  'Off after restart': 'Inactif après redémarrage',
  'The plugins could not be read.': 'Les plugins n’ont pas pu être lus.',
  'No plugin found.': 'Aucun plugin trouvé.',
  'Looked in': 'Dossier cherché :',
  'Nothing is installed here yet.': 'Rien n’est installé ici pour l’instant.',
  'The switches are inert; the plugins below are what it found.':
    'Les interrupteurs sont inertes ; les plugins ci-dessous sont ceux qu’elle a trouvés.',
  'The file changed since this page loaded.': 'Le fichier a changé depuis le chargement de cette page.',

  // The configuration screen: the instance's own settings, as a form.
  Configuration: 'Configuration',
  'Read and change this instance\u2019s own settings':
    'Lire et changer les r\u00e9glages de cette instance',
  'Written straight into': '\u00c9crit directement dans',
  default: 'par d\u00e9faut',
  'not saved yet': 'pas encore enregistr\u00e9',
  'applies after a restart': 'effectif apr\u00e8s red\u00e9marrage',
  'Read-only.': 'Lecture seule.',
  'this instance cannot write its configuration file':
    'cette instance ne peut pas \u00e9crire son fichier de configuration',
  'The values below are what it is running; changing them means changing the mount.':
    'Les valeurs ci-dessous sont celles qu\u2019elle applique ; les changer passe par le montage.',
  Discard: 'Annuler',
  // `Save` and `Saving…` are already in the editor block below, and mean the
  // same thing. Said twice, the second spelling silently won — and the two
  // were not even spelled alike, one escaping its ellipsis.
  'Written to the file': '\u00c9crit dans le fichier',
  'The settings could not be read.': 'Les r\u00e9glages n\u2019ont pas pu \u00eatre lus.',
  'The settings could not be saved.': 'Les r\u00e9glages n\u2019ont pas pu \u00eatre enregistr\u00e9s.',
  'This instance does not expose its configuration.':
    'Cette instance n\u2019expose pas sa configuration.',
  'The file changed on disk since this screen read it. Reload to see it.':
    'Le fichier a chang\u00e9 sur le disque depuis que cet \u00e9cran l\u2019a lu. Rechargez pour le voir.',
  // The restart bar, which only appears once something waits on one.
  'Saved, and waiting for a restart.': 'Enregistré, en attente d’un redémarrage.',
  'The instance is still running the values it booted with.':
    'L’instance applique encore les valeurs de son démarrage.',
  'Restart now': 'Redémarrer',
  'Restart anyway': 'Redémarrer quand même',
  'Coming back…': 'Retour en cours…',
  '%n turn(s) running — restarting now would lose that work.':
    '%n tour(s) en cours — redémarrer maintenant perdrait ce travail.',
  'The instance could not be restarted.': 'L’instance n’a pas pu être redémarrée.',
  'The instance did not come back. Check the logs where it runs.':
    'L’instance n’est pas revenue. Regardez les journaux là où elle tourne.',
  // Its catalogue: the group, then one line per setting.
  'Live refresh': 'Rafra\u00eechissement vivant',
  'The agent writes pages with its own file tools, so the server only learns of them by watching the disk. Native file events cannot cross some mounts \u2014 WSL\u2019s /mnt/c, NFS, SMB, some Docker bind mounts \u2014 and scanning is the way through.':
    'L\u2019agent \u00e9crit les fiches avec ses propres outils de fichiers : le serveur ne l\u2019apprend qu\u2019en surveillant le disque. Les \u00e9v\u00e9nements natifs ne traversent pas certains montages \u2014 le /mnt/c de WSL, NFS, SMB, certains bind mounts Docker \u2014 et le scan est le passage.',
  'Announce changes to open shells': 'Annoncer les changements aux \u00e9crans ouverts',
  'Off, a page the agent just wrote appears only after a reload.':
    'D\u00e9sactiv\u00e9, une fiche que l\u2019agent vient d\u2019\u00e9crire n\u2019appara\u00eet qu\u2019apr\u00e8s un rechargement.',
  'Scan instead of listening': 'Scanner au lieu d\u2019\u00e9couter',
  'Turn on when the pages tree sits on a mount native file events cannot cross. It costs a periodic scan of the tree.':
    '\u00c0 activer quand l\u2019arbre des fiches vit sur un montage que les \u00e9v\u00e9nements natifs ne traversent pas. Co\u00fbte un scan p\u00e9riodique de l\u2019arbre.',
  'Scan period': 'P\u00e9riode du scan',
  'How long between two scans. Ignored unless scanning is on.':
    'D\u00e9lai entre deux scans. Sans effet si le scan est d\u00e9sactiv\u00e9.',
  Turns: 'Tours',
  'How many conversations the agent may work on at once. Each running turn holds an engine process, roughly 300 MB.':
    'Combien de conversations l\u2019agent peut traiter \u00e0 la fois. Chaque tour en cours occupe un processus du moteur, environ 300 Mo.',
  'Simultaneous turns': 'Tours simultan\u00e9s',
  'Past this number a new turn is refused with a 429 and the chat says why. Raise it only if the instance has the memory.':
    'Au-del\u00e0 de ce nombre, un nouveau tour est refus\u00e9 par un 429 et le chat en dit la raison. Ne l\u2019augmentez que si l\u2019instance a la m\u00e9moire.',
  turns: 'tours',

  // MCP servers, on their settings page
  'MCP servers': 'Serveurs MCP',
  'The declaration is not valid JSON.': 'La déclaration n’est pas du JSON valide.',
  'What this instance reaches, and what it is doing about it':
    'Ce que cette instance atteint, et où chacun en est',
  server: 'serveur',
  servers: 'serveurs',
  '%n need attention': '%n à regarder',
  'Arm or renew the token this instance answers with':
    'Armer ou renouveler le jeton avec lequel cette instance répond',
  connected: 'connecté',
  failed: 'en échec',
  'needs a sign-in': 'connexion requise',
  starting: 'démarrage',
  disabled: 'désactivé',
  'not observed yet': 'pas encore observé',
  'Reported when a turn last ran — the CLI loads them with the session.':
    'Relevé au dernier tour — le CLI les charge avec la session.',
  'Add a server': 'Ajouter un serveur',
  'A new server': 'Un nouveau serveur',
  'stdio or HTTP': 'stdio ou HTTP',
  'over HTTP': 'en HTTP',
  'a local process': 'un processus local',
  'read-only': 'lecture seule',
  'Declared in the instance configuration': 'Déclaré dans la configuration de l’instance',
  'Brought by the plugin': 'Apporté par le plugin',
  'Added from here': 'Ajouté depuis ici',
  'Written here, kept beside the instance data — not in the configuration file.':
    'Écrit ici, conservé à côté des données de l’instance — pas dans le fichier de configuration.',
  'Read-only here: this one is declared elsewhere, and an edit would be undone at the next start.':
    'Lecture seule ici : celui-ci est déclaré ailleurs, et une modification serait défaite au prochain démarrage.',
  'The configuration file now declares this name too, and it wins — this one is not wired.':
    'Le fichier de configuration déclare aussi ce nom, et c’est lui qui gagne — celui-ci n’est pas branché.',
  'None wired yet — add one, or declare it in the configuration file.':
    'Aucun branché — ajoutez-en un, ou déclarez-le dans le fichier de configuration.',
  'Server declaration': 'Déclaration du serveur',
  Remove: 'Supprimer',
  'Remove server?': 'Supprimer le serveur ?',
  '“%name” will no longer be wired. Its declaration is deleted from this instance.':
    '« %name » ne sera plus branché. Sa déclaration est supprimée de cette instance.',

  // The composer
  Model: 'Modèle',
  Auto: 'Auto',
  'Attach files': 'Joindre des fichiers',
  More: 'Plus',
  'Remove %name': 'Retirer %name',
  Stop: 'Arrêter',
  Send: 'Envoyer',
  'Ask the agent…': 'Demandez à l’agent…',
  Edit: 'Modifier',
  Done: 'Terminé',
  Title: 'Titre',
  Untitled: 'Sans titre',
  'Saving…': 'Enregistrement…',
  Saved: 'Enregistré',
  'Loading…': 'Chargement…',
  'Retry': 'Réessayer',
  'Request failed (%n)': 'La requête a échoué (%n)',
  'The server is not responding': 'Le serveur ne répond pas',
  // The page's own properties — the frontmatter, as a form. Field names and
  // their one-line helps come from the catalogue in the content engine, which
  // writes them in English for exactly this.
  'Page properties': 'Propriétés de la fiche',
  properties: 'propriétés',
  'no properties': 'aucune propriété',
  Close: 'Fermer',
  'Remove tag': 'Retirer l’étiquette',
  'add…': 'ajouter…',
  'another value…': 'autre valeur…',
  none: 'aucun',
  'not found': 'introuvable',
  'This page’s frontmatter does not parse, so nothing here is editable — fixing it is a change to the file.':
    'Le frontmatter de cette fiche ne se lit pas : rien n’est modifiable ici, et le réparer passe par le fichier.',
  'This page': 'La fiche',
  Filing: 'Classement',
  'Nobody reads these': 'Personne ne lit ceci',
  'Kept as written': 'Gardé tel quel',
  'The editor does not model these, so it leaves them exactly as they are.':
    'L’éditeur ne sait pas les modéliser, donc il n’y touche pas.',
  '+ add a field…': '+ ajouter un champ…',
  Subject: 'Sujet',
  Icon: 'Icône',
  Identifier: 'Identifiant',
  Colour: 'Couleur',
  State: 'État',
  Domain: 'Domaine',
  Category: 'Catégorie',
  Tags: 'Étiquettes',
  Date: 'Date',
  'What this page is called everywhere it is cited. Without it, the first heading is used, then the file name.':
    'Le nom de la fiche partout où elle est citée. Sans lui, c’est le premier titre du texte, puis le nom du fichier.',
  'The busiest word in the system: it is what an app filters on, and it can decide which screen the page opens as.':
    'Le mot le plus chargé du système : c’est sur lui qu’une app filtre, et il peut décider de l’écran sur lequel la fiche s’ouvre.',
  'One glyph, drawn beside the name on tiles and in lists.':
    'Un seul signe, dessiné à côté du nom sur les tuiles et dans les listes.',
  'How another page links here. Set one and the link survives a move; without it, a link travels by path.':
    'Ce qui permet à une autre fiche de pointer ici. Avec, le lien survit à un déplacement ; sans, il voyage par le chemin.',
  'The hue of the tile this page dresses, when it is a folder’s index.':
    'La teinte de la tuile que cette fiche habille, quand elle est la fiche d’un dossier.',
  'A finished page leaves the live grid for the fold at the bottom — it is never dropped.':
    'Une fiche terminée quitte la grille des vivantes pour le repli du bas — elle n’est jamais perdue.',
  'The corner of the workspace this belongs to. Searched on, and the usual first grid of a collection.':
    'Le coin de l’espace de travail auquel ceci appartient. Cherché, et souvent la première grille d’une collection.',
  'A finer filing than the domain — the trade, the course, the person.':
    'Un classement plus fin que le domaine — le métier, le plat, la personne.',
  'Words this page can be found by. Searched as written.':
    'Les mots par lesquels on retrouve cette fiche. Cherchés tels qu’écrits.',
  'The day this page is about, when that is not the day it was written.':
    'Le jour dont parle la fiche, quand ce n’est pas celui où elle a été écrite.',
  'Attached files': 'Pièces jointes',
  Attachments: 'Pièces jointes',
  'Show all %n': 'Tout afficher (%n)',
  'Drop files to attach them to this page':
    'Déposez des fichiers pour les joindre à cette fiche',
  'File the attached files with the page “%title” (%path).':
    'Range les fichiers joints dans les pièces jointes de la fiche « %title » (%path).',

  // Failures, where clarity matters most
  'Not allowed': 'Accès refusé',
  'This instance requires you to sign in.': 'Cette instance demande une connexion.',
  'Adestia could not start': 'Adestia n’a pas pu démarrer',
  'You are signed in, but your account is not in a group this instance admits. Ask whoever runs it to add you.':
    'Votre session est ouverte, mais votre compte n’est dans aucun groupe admis par cette instance. Demandez à son responsable de vous y ajouter.',
  'Signed in as %name — this account does not have access to this instance.':
    'Connecté en tant que %name — ce compte n’a pas accès à cette instance.',
  'That app is not active on this instance.': 'Cette app n’est pas activée sur cette instance.',
  'Turn interrupted.': 'Tour interrompu.',
  // The copy box of a reply (AD-copie-1)
  'Copy': 'Copier',
  'Copied': 'Copié',
  'Copy failed': 'Échec de la copie',
  // Signatures asked for at the hub's façade
  'Signature requested': 'Signature demandée',
  'A held action waits for your signature.': 'Une action attend votre signature.',
  'A standing authorisation asks for your signature.':
    'Une autorisation à l’avance attend votre signature.',
  until: 'jusqu’à',
  'Action signed — the agent resumes it.': 'Action signée — l’agent la reprend.',
  'Authorisation signed.': 'Autorisation signée.',
  'Signature refused.': 'Signature refusée.',
  'Request lapsed unsigned.': 'Demande expirée sans signature.',
  Sign: 'Signer',
  'I signed it': 'C’est signé',
  Signature: 'Signature',
  'Signature ceremony': 'Cérémonie de signature',
  'Open in a tab': 'Ouvrir dans un onglet',
  'If the passkey does not open here, sign in a tab instead.':
    'Si la passkey ne s’ouvre pas ici, signez dans un onglet.',
  'Signed — resume the held call with': 'Signé — reprends l’appel suspendu avec',
  'The conversation could not be created.': 'La conversation n’a pas pu être créée.',
  'Agent credential': 'Jeton de l’agent',
  'Checking…': 'Vérification…',
  Armed: 'Armé',
  'Refused upstream': 'Refusé en amont',
  'Using the CLI’s own credentials': 'Utilise les identifiants propres du CLI',
  'No token stored here': 'Aucun jeton conservé ici',
  Unknown: 'Inconnu',
  'Arm a token': 'Armer un jeton',
  'Renew the token': 'Renouveler le jeton',
  'Forget it': 'L’oublier',
  Cancel: 'Annuler',
  'upload failed': 'l’envoi a échoué',
  'request failed (%n)': 'la requête a échoué (%n)',
  'Paste the code you were given': 'Collez le code qui vous a été donné',
  // The cog menu, the problems band and the settings mosaic
  'Open %link and enter the code %code': 'Ouvrez %link et saisissez le code %code',
  'the sign-in page': 'la page de connexion',
  'Open %link and approve the request': 'Ouvrez %link et approuvez la demande',
  'this authorisation link': 'ce lien d’autorisation',
  'I have approved — finish': 'J’ai approuvé — terminer',
  'Finishing…': 'Finalisation…',
  'Exchanging…': 'Échange…',
  Validate: 'Valider',
  '"app" is only read on a top-level folder': '« app » n’est lu que sur un dossier de premier niveau',
  'no active plugin is called "%name"': 'aucun plugin actif ne s’appelle « %name »',
  // The page, read and written: save line, block bar, block settings, toolbar
  // and slash menu, the reader's notes. French here is what the editor said
  // before it spoke the instance's language, word for word.
  'Saved, tidied to house style': 'Enregistré, remis au style de la maison',
  'The agent changed this page. Reload to see its version.':
    'L’agent a modifié cette fiche. Rechargez pour voir sa version.',
  'The page changed.': 'La page a changé.',
  Reload: 'Recharger',
  'Not saved: %reason': 'Non enregistré : %reason',
  'the page breaks the vocabulary': 'la fiche sort du vocabulaire',
  'line %n': 'ligne %n',
  'This page uses blocks Adestia does not know, so it is open read-only. Fixing it is a change to the code, not to the file.':
    'Cette fiche emploie des blocs qu’Adestia ne connaît pas : elle est ouverte en lecture seule. La corriger demande un changement du code, pas du fichier.',
  'The editor could not open this page: %reason': 'L’éditeur n’a pas pu ouvrir cette fiche : %reason',
  'Block settings': 'Réglages du bloc',
  'Block settings %name': 'Réglages du bloc %name',
  'Move block': 'Déplacer le bloc',
  'Add block': 'Ajouter un bloc',
  'New from template': 'Nouveau depuis un modèle',
  'Template': 'Modèle',
  'Give the page a title with at least one letter or digit.': "Donnez à la page un titre d'au moins une lettre ou un chiffre.",
  'A page named "%slug" already exists here. Choose another title.': 'Une page nommée "%slug" existe déjà ici. Choisissez un autre titre.',
  'A page named "%slug" already exists in %folder. Choose another title.': 'Une page nommée "%slug" existe déjà dans %folder. Choisissez un autre titre.',
  'The page could not be written in %folder. Try again.': "La page n'a pas pu être écrite dans %folder. Réessayez.",
  'This template cannot be read': 'Ce modèle ne peut pas être lu',
  'Root': 'Racine',
  'Folder': 'Dossier',
  'The page could not be written. Try again.': "La page n'a pas pu être écrite. Réessayez.",
  'The template "%name" could not be read.': 'Le modèle "%name" n’a pas pu être lu.',
  'Browse': 'Parcourir',
  'Search a block…': 'Rechercher un bloc…',
  'No block called "%q"': 'Aucun bloc nommé « %q »',
  'Try "timeline", or clear the search to browse everything.': 'Essayez « timeline », ou effacez la recherche pour tout parcourir.',
  'Move up': 'Monter',
  'Move down': 'Descendre',
  'Moved to position %n of %total': 'Déplacé en position %n sur %total',
  'Already first': 'Déjà en premier',
  'Already last': 'Déjà en dernier',
  'It cannot go there': 'Il ne peut pas aller là',
  'Already at the page level': 'Déjà au niveau de la page',
  'Too deep: a section or columns cannot go inside a column, nor a section inside a section':
    'Trop profond : une section ou des colonnes ne vont pas dans une colonne, ni une section dans une section',
  'Nothing after it can take the block': 'Rien après lui ne peut accueillir le bloc',
  'Move out of the container': 'Sortir du conteneur',
  'Move into the next container': 'Entrer dans le conteneur suivant',
  'Leave the parent block': 'Sortir du bloc parent',
  'Delete block': 'Supprimer le bloc',
  Preview: 'Aperçu',
  'This block': 'Ce bloc',
  required: 'obligatoire',
  'choose…': 'choisir…',
  'To fill in: %fields — the page is refused without.': 'À remplir : %fields — la page est refusée sans.',
  Presentation: 'Présentation',
  title: 'titre',
  icon: 'icône',
  'in a card': 'dans une carte',
  width: 'largeur',
  'the whole line': 'toute la ligne',
  'two thirds': 'deux tiers',
  'a half': 'la moitié',
  'a third': 'un tiers',
  'Unknown to this block': 'Inconnus de ce bloc',
  'Remove %key': 'Retirer %key',
  'Edit data': 'Modifier les données',
  // The settings window, E-6: groups, controls and the one line each attribute is given.
  Look: 'Apparence',
  Content: 'Contenu',
  Layout: 'Mise en page',
  'Title and icon': 'Titre et icône',
  'Other attributes': 'Autres attributs',
  Width: 'Largeur',
  Full: 'Pleine',
  'Show a box': 'Afficher un cadre',
  Yes: 'Oui',
  No: 'Non',
  'How much of the line the block takes.': 'La part de la ligne que prend le bloc.',
  'Draw the block inside a bordered card.': 'Dessine le bloc dans une carte à bordure.',
  'Shown above the block.': 'Affiché au-dessus du bloc.',
  'One glyph, drawn beside the title.': 'Un seul glyphe, dessiné à côté du titre.',
  tiles: 'Tuiles',
  inline: 'En ligne',
  rows: 'Lignes',
  cards: 'Cartes',
  chips: 'Pastilles',
  bars: 'Barres',
  list: 'Liste',
  note: 'note',
  tip: 'astuce',
  warning: 'avertissement',
  children: 'enfants',
  self: 'cette page',
  subtree: 'tout le sous-arbre',
  fold: 'replier',
  hide: 'masquer',
  show: 'afficher',
  Kind: 'Genre',
  'The tone of the aside.': 'La tonalité de l’encadré.',
  Project: 'Projet',
  'The project this module reads.': 'Le projet que lit ce module.',
  'What the passage is about; queries and configs address it.': 'De quoi parle le passage ; les configurations et les tirages l’adressent.',
  'Written by': 'Écrit par',
  'Who the passage is attributed to.': 'À qui le passage est attribué.',
  'The day the passage is about.': 'Le jour dont parle le passage.',
  'Tiles, or all the figures on one line.': 'Des tuiles, ou tous les chiffres sur une ligne.',
  Lists: 'Liste',
  'The pages below this one, or the files beside it.': 'Les fiches sous celle-ci, ou les fichiers à côté.',
  'How far': 'Jusqu’où',
  'Only this page, its children, or the whole subtree.': 'Seulement cette fiche, ses enfants, ou tout le sous-arbre.',
  'Kind of page': 'Genre de fiche',
  'Keep only pages of these types, comma-separated.': 'Ne garde que les fiches de ces types, séparés par des virgules.',
  'Fields shown': 'Champs affichés',
  'Header fields to show on each row, comma-separated.': 'Champs d’en-tête à montrer sur chaque ligne, séparés par des virgules.',
  Order: 'Ordre',
  'The field the rows are sorted by.': 'Le champ qui trie les lignes.',
  'Closed items': 'Éléments clos',
  'Folded at first': 'Replié au départ',
  'Fold the section when the page opens; the reader can unfold it.': 'Replie la section à l’ouverture de la page ; le lecteur peut la déplier.',
  'What a closed item does: fold, hide or show.': 'Ce que devient un élément clos : replié, masqué ou affiché.',
  'Rows, cards or chips.': 'Des lignes, des cartes ou des pastilles.',
  '%name — data': '%name — données',
  Raw: 'Brut',
  Apply: 'Appliquer',
  'Remove column %n': 'Retirer la colonne %n',
  'Remove row': 'Retirer la ligne',
  'Row %n': 'Ligne %n',
  'Column %n': 'Colonne %n',
  'Writes:': 'Écrit :',
  'Nothing here yet.': 'Rien ici pour l’instant.',
  'This block changed — reopen it': 'Ce bloc a changé — rouvre-le',
  'Fill this in': 'À remplir',
  'Write a number, with its unit if any': 'Écris un nombre, avec son unité s’il y en a une',
  'Write a date as 2026-03-01': 'Écris une date sous la forme 2026-03-01',
  'Due is before start': 'L’échéance précède le début',
  'A label cannot hold a colon': 'Un libellé ne peut pas contenir de deux-points',
  'A value cannot hold a spaced dash': 'Une valeur ne peut pas contenir de tiret entouré d’espaces',
  'Write it on one line': 'À écrire sur une seule ligne',
  'new line': 'nouvelle ligne',
  Columns: 'Colonnes',
  'Number of columns': 'Nombre de colonnes',
  'The last column holds blocks: empty it first. Nothing is deleted.':
    'La dernière colonne contient des blocs : videz-la d’abord. Rien n’est supprimé.',
  'Drop here': 'Déposer ici',
  'folded at opening': 'repliée à l’ouverture',
  'Text blocks': 'Blocs de texte',
  'Bullet list': 'Liste à puces',
  'Numbered list': 'Liste numérotée',
  Subtitle: 'Sous-titre',
  Quote: 'Citation',
  'Plain text': 'Texte simple',
  Blocks: 'Blocs',
  'This list needs the page whose files it shows.': 'Cette liste a besoin de la page dont elle montre les fichiers.',
  'This page’s files could not be listed.': 'Les fichiers de cette page n’ont pas pu être listés.',
  'No file here.': 'Aucun fichier ici.',
  'This list needs the pages index.': 'Cette liste a besoin de l’index des pages.',
  'Nothing under this page.': 'Rien sous cette page.',
  'nothing carries this name here': 'rien ne porte ce nom ici',
  'Untitled section': 'Section sans titre',
  'this block does not render yet': 'ce bloc ne s’affiche pas encore',
  'this page was not found': 'cette fiche est introuvable',
  '%n pages carry this id': '%n fiches portent cet identifiant',
  // What the core says about each of its blocks, in the settings window.
  'A highlighted aside: note, tip or warning.': 'Un encadré mis en valeur : note, astuce ou avertissement.',
  'Embeds a coded app module, addressed by id. NOT DRAWN YET.':
    'Intègre un module d’app codé, désigné par son id. PAS ENCORE DESSINÉ.',
  'A line break between blocks that share lines: the next block starts a new line.':
    'Un saut de ligne entre des blocs qui se partagent une ligne : le bloc suivant commence une nouvelle ligne.',
  'A group of images laid out as a gallery.': 'Un groupe d’images disposées en galerie.',
  'A titled passage of prose. Its subject is `type`.': 'Un passage de prose titré. Son sujet est `type`.',
  'Figures drawn as tiles, from a markdown list.': 'Des chiffres dessinés en tuiles, à partir d’une liste markdown.',
  'A markdown table, scrolling, with its first column emphasised.':
    'Un tableau markdown, défilant, dont la première colonne est mise en valeur.',
  'Rows: the pages under this one, the files beside it, or the lines written in the block.':
    'Des lignes : les fiches sous celle-ci, les fichiers à côté, ou les lignes écrites dans le bloc.',
}

const TABLES: Readonly<Record<Locale, Readonly<Record<string, string>>>> = {
  en: {
    'Invalid plugin manifest': 'Invalid plugin manifest',
    'Invalid skin manifest': 'Invalid skin manifest',
    'Invalid plugin manifest for "%name"': 'Invalid plugin manifest for "%name"',
    'Invalid skin manifest for "%name"': 'Invalid skin manifest for "%name"',
    'Turn limit reached (%n at a time) — try again in a moment.':
      'Turn limit reached (%n at a time) — try again in a moment.',
    'Turn limit reached — try again in a moment.':
      'Turn limit reached — try again in a moment.',
  },
  fr: FR,
}

export function translator(locale: Locale): (key: string) => string {
  const table = TABLES[locale] ?? {}
  return (key) => table[key] ?? key
}

/**
 * Which language to speak.
 *
 * The instance's configured locale wins — an operator who set one meant it.
 * Absent, the BROWSER decides, so a household in France gets French without
 * anybody configuring anything, and a visitor from elsewhere gets English on
 * the same instance. Anything unrecognised falls to English.
 */
export function resolveLocale(configured: string | undefined, navigatorLanguage?: string): Locale {
  const wanted = (configured ?? navigatorLanguage ?? 'en').slice(0, 2).toLowerCase()
  return wanted === 'fr' ? 'fr' : 'en'
}
