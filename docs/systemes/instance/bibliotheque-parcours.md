# Library — needs and journeys (`adestia-bibliotheque`)

Page of the instance subsystem: needs B-42 to B-53 and journeys P-25 to P-29 of the library. Screens: `docs/systemes/instance/bibliotheque-ecrans.md`.

### What `adestia-bibliotheque` adds

The library: what the instance takes from instruction catalogues arrives, is kept up to date and leaves **as components** (a plugin, a skill, an agent, a lone instruction or rule), read the way the engines read them. Needs from the owner's brief of 2026-12-17, revised after his review session the same day (the epic's discussion holds his list). They change visible behaviour (an import lands more than one file, a restart no longer applies an upstream change), so `B-1` does not bind them. Catalogues are named generically here: this repository is public. Vocabulary on screen: *catalogue*, *component*, *plugin*, *skill*, *agent*, *instruction*, *règle*; never « package ».

- **B-42** — A catalogue is read the way the engines read it: by its **manifests** — plugins in the Agent Plugins format (`plugin.json` at a plugin's root), the Claude format (`.claude-plugin/plugin.json`), the Copilot format (`.github/plugin/plugin.json`, `plugin.json`) and the Codex format (`.codex-plugin/plugin.json`), and the marketplaces that list them (`.claude-plugin/marketplace.json`, `.github/plugin/marketplace.json`, `.agents/plugins/marketplace.json`) — then by **file shape** for what no manifest covers (a `SKILL.md`, an agent file). What the scan finds is a list of **components**: a plugin (its skills, agents and rules), an agent with its companion files, a skill, and a lone instruction or rule (kind `instruction`, as today: a root `CLAUDE.md`/`AGENTS.md`, a rule file; « isolated », not « only » — the owner kept it). One plugin published in several formats is **one** component, never several homonymous items. *(P-25, P-26)*
- **B-43** — Importing a component is **one gesture**, and it lands every member the active engine can read: a plugin's twenty skills and its agent together, an agent with the files its body links to. Once landed, every relative link inside a member leads to a file that exists in the workspace — links to a plugin's shared files (`${CLAUDE_PLUGIN_ROOT}/scripts/x.sh`) included. Companion files never appear where the engine would take them for agents, skills or instructions. A skill's scripts arrive with it, without a question. *(P-25, P-26)*
- **B-44** — The **dependencies** are the links the files declare: a plugin's `dependencies`, an agent's `skills:`, a skill's `agent:`. Nothing else counts, never prose. They are **not stored**: they are read in the landed files and in the owner's own files. Importing a component brings what it needs *(a departure from the brief's « proposed »: the owner chose the package-manager model, and the tree is shown before the gesture)* and a declared catalogue offers; each arrives as an `auto` component, shown as a tree (Arrive, Déjà là, Conflit, À vous, Introuvable) on the import sheet, in the list (« N dépendances · K conflits », unfolding) and on the component's page. What the owner's files name protects it from removal but installs nothing. A link is read in the landed files; for an agent or a plugin that is **not landed** (an agent on Codex, a plugin whose manifest the engine does not land) it is read in the clone at the pinned commit, so its dependencies still show. *(P-25, P-26)*
- **B-45** — **Removing** a component opens a sheet with three answers: *Retirer avec ses N dépendances*, *Retirer X, garder ses dépendances* (they become imports the owner asked for), *Annuler*. A component cannot be removed while a declared link of another component, or of one of the owner's files, names it (« X s'en sert : retirez-le d'abord »), a dependency alone included. What was already there, or imported on purpose, stays. After the removal nothing orphan is left (no companion, no member nobody needs, no link to a removed file), and no one else's import breaks. The same **pass** settles it after every gesture and at boot (AD-48); it reads the disk, never the network, so a catalogue that does not answer removes nothing. *(P-28)*
- **B-46** — Each import is **pinned to a commit** of its repository, with the fingerprint of every file it landed. A restart re-lands the pinned commit, never the head of the ref; the only changes that reach the agent without a gesture are the automatic update of a catalogue whose owner switched it on (B-47) and a declared dependency that has become findable (the pass of B-44, at start). An import with no known pin is pinned at the first look (the files it landed are compared with the fetched head by their fingerprints; a difference shows as *Mise à jour disponible*). *(P-27)*
- **B-47** — **Upstream updates are looked for by Adestia itself**, at start and once a day, and a component whose ref moved shows **Mise à jour disponible**; nothing applies without the owner unless the catalogue has its setting **Installer les mises à jour d'office** (off by default, set when the catalogue is added, changeable in the Catalogues window). The component's page shows what changes before **Mettre à jour**: members added, changed (text difference), removed; dependencies **« + arrive / − part »**; programs gained or changed (B-49). An update installed by the setting shows the pill **Mis à jour** until the page is opened, and the page says what changed. *(P-27)*
- **B-48** — The engines' zones are up to date for the three engines: skills where each engine reads them (Codex: `.agents/skills`), agents for Claude and Copilot, rules targeted by path for the engines that have them (Claude `.claude/rules/*.md` with `paths:`, Copilot `.github/instructions/*.instructions.md` with `applyTo`) as members of a plugin. An agent is **never translated**: on Codex it is marked **« non compatible avec Codex »** and its skills arrive anyway. A member the active engine cannot read is shown with the reason and is not landed. *(P-25, P-29)*
- **B-49** — What gives the agent **power**: **scripts** of a skill arrive with it; a **program** (an MCP server) stays **off** until someone authorises it: at the import, in the sheet under **Avant d'importer** (a switch, off by default — the person, or the agent through the import tool), or later on the component's page (**Autoriser**, **Retirer l'autorisation**); without that accord the component is imported without the program. An update that **adds** a program leaves it off; one that **changes the command** of an authorised program switches that program (only it) off again, even an update installed by itself; an authorised program whose declaration is unchanged stays on. **Hooks are not installed** and are listed « non installé ». The sheet that asks reads: « Lancer le programme suivi-tickets ? Le plugin l'apporte pour que l'agent s'en serve comme d'un outil… ». *(P-25, P-27)*
- **B-50** — **Instructions** (E-11) is redone and sorts everything by origin: **Les vôtres** (files written by hand), **Importés** (from a catalogue: plugins, skills, agents, lone instructions and rules, with their dependencies and state pills *À jour*, *Mise à jour disponible*, *Mis à jour*, *Disparu en amont*, *Partiel sur ce moteur*, *Conflit*, *Pin inconnu*), **Fournies par Adestia** (Todo, Planif, Journal…, without the word « plugin »). A component opens its **page** (E-40): what it brings to the agent, its dependencies, its access, its text, its update. **Importer** is a short sheet (E-41): browse a catalogue, a component's detail, its dependency tree, Importer. **Catalogues** live in a window of their own (E-42: add, remove, the automatic-update setting), never mixed with the components. The page *Plugins* of Adestia (E-37) gains the line « Les plugins importés d'un catalogue sont dans Instructions ». *(P-25 to P-29)*
- **B-51** — An import never overwrites a file a person wrote. A component whose name is held by one of the owner's files **is not imported**: the sheet says « renommez le vôtre pour importer », **Importer** is disabled, and the sheet **« Renommer votre agent »** (or **skill**, **règle**, **instruction**) shows the owner's files that name it (`CLAUDE.md`…) and never rewrites them. The imported component is never renamed. A *dependency* in that case is shown **Conflit** and its parent is imported anyway. *(P-26)*
- **B-52** — The agent has **a tool for every button**: list catalogues and components, import, look for updates, apply, remove with or without dependencies, read the tree and the conflicts, authorise or withdraw a program, add or remove a catalogue and set its automatic-update setting. No gesture is reserved to the person; the tools follow the posture `open`/`ask`. *(P-25 to P-28)*
- **B-53** — A marketplace entry that lives in **another repository** is listed greyed « dans un autre dépôt » with **Ajouter ce dépôt comme catalogue** (prefilled; the owner confirms); only relative sources are followed. *(P-25)*


### P-25 — Import a plugin from a company catalogue
*(`adestia-bibliotheque`)* The owner wants the agent to have a company's code-review plugin — an agent and its skills — as the company publishes it.

1. From **Instructions** (E-11, a tile of E-9), the owner presses **Importer** (E-41). A catalogue is already declared, or **Gérer les catalogues…** opens E-42 (**Ajouter un catalogue**: address, branch, optional token, **Installer les mises à jour d'office**, off).
2. E-41 lists the components of the catalogue(s), read from manifests (B-42), each plugin once; a search field; one catalogue or all. A marketplace entry that lives in another repository is greyed « dans un autre dépôt » with **Ajouter ce dépôt comme catalogue** (B-53): the owner confirms, E-42 opens prefilled, and the entry's components then list like any other.
3. The owner opens the plugin: what it brings (1 agent, 4 skills), its dependencies as a tree (**Arrive** / **Déjà là** / **Conflit** / **À vous** / **Introuvable**, B-44), what the engine cannot land and why (B-48), and, **Avant d'importer**, the program it carries (« Lancer le programme suivi-tickets ? … », B-49): a switch, off; the owner can authorise it here.
4. **Importer** lands the component and what it brings, in one go; E-11 lists it under **Importés** with its dependencies unfolding (« 1 dépendance »). The owner asks the agent to review a change: it opens its skills without a broken link (B-43).
5. If the switch stayed off, the plugin is imported without the program: on the component's page (E-40), **Accès** shows it **Pas autorisé** and **Autoriser**, which opens the same question (**Autoriser** / **Pas maintenant**). If it was on, **Accès** shows it **Autorisé** with **Retirer l'autorisation**. The owner (or the agent, B-52, at the import or later) authorises it: the server appears on E-10 as « from <component> ». Declining leaves the plugin working without it.

6. Everything above can be asked of the agent in a conversation (B-52): it lists the catalogues and their components, imports, authorises the program, with the posture `open`/`ask` deciding whether it asks first.

Needs: B-42, B-43, B-44, B-46, B-48, B-49, B-50, B-52, B-53

**What the tranche `adestia-bibliotheque-programmes` plays of these journeys.** P-25 steps 3 (« Avant d'importer ») and 5, P-8 step 7, step 6 for its gestures. Its own steps, numbered for a tester:

1. In E-41, opening `suivi` shows « Avant d'importer »: the card « Lancer le programme suivi-tickets ? », its switch off, **Voir la commande**, and « Hook PreToolUse (Bash) — non installé … ».
2. **Importer** with the switch off: the plugin is imported; E-10 lists no `suivi-tickets`; on E-40, **Accès** reads « Pas autorisé … » with **Autoriser**.
3. **Autoriser** › the sheet › **Autoriser**: the row reads « Autorisé … »; E-10 lists `suivi-tickets` « venu de suivi », whose link opens E-40. *Failure*: a server of that name already exists — the sheet says so and links to E-10.
4. **Retirer l'autorisation**: the row reads « Pas autorisé … » and E-10 no longer lists it.
5. Removed and imported again with the switch on, `suivi` arrives with « Autorisé … » in the same gesture.
6. On E-10, the page of `suivi-tickets` reads « Venu de suivi. L'enregistrer modifié en fait le vôtre … »; editing and saving: it loses « venu de suivi », E-40 reads « Pas autorisé ». Removing it there: E-33 shows the extra line; E-40 reads « Pas autorisé ».
7. Removing `suivi` (E-40): the sheet says « … et l'accès à suivi-tickets »; E-10 no longer lists it.
8. The agent imports with the program authorised, authorises and withdraws by its tools (B-52).
9. Opening `casse`: its card reads « Déclaration illisible : … » with no switch; imported, E-40 shows the same line and no **Autoriser**.
10. With a server `suivi-tickets` already added on E-10, importing `suivi` with the switch on: « Importé sans le programme suivi-tickets : un serveur de ce nom existe déjà dans vos serveurs MCP. »; on E-40, **Autoriser** gives the same refusal with the link **Serveurs MCP**.


**What the tranche `adestia-bibliotheque-plugin` plays of these journeys.** P-25 steps 1, 2 (without the « autre dépôt » entry) and 4 (without dependencies), step 6 for its gestures; P-9 as rewritten; P-29 step 2 for skills and agents. Steps that name **Renommer le vôtre…** (P-26 step 2), dependencies, programs or updates are not played by it. Its own steps, numbered so a tester can follow them:

1. On E-11, **⋯** › **Gérer les catalogues…** opens E-42; **Ajouter un catalogue** with an address, a branch, the switch off; the row reads « Mises à jour signalées, installées quand vous voulez ». *Failure*: an address refused shows its sentence under the field; a repository that does not answer marks the row « Impossible de joindre le dépôt » — the owner corrects or removes it.
2. **Importer** opens E-41: the catalogue's components, each plugin once; opening one shows « Ce qu'il apporte » with members that do not land greyed and their reason. *Failure*: a clone that fails shows its reason and **Réessayer**.
3. **Importer** in the detail: the row reads « Importé »; closing the sheet, E-11 lists it under « Importés » with its pill. *Failure*: an import that fails says why, nothing landed; a name taken shows the notice and **Importer** stays disabled.
4. Opening the row: E-40 shows its heading, « Ce qu'il apporte à l'agent » (each member opens its read-only file page) or « Son texte ». *Failure*: a read that fails shows its reason and **Réessayer**; a refused read (401/403) its message; a component removed meanwhile, « Ce composant n'est plus importé. ».
5. **Retirer** › « Retirer <nom> ? » › **Retirer**: the page reads « Ce composant n'est plus importé. »; back on E-11 the row is gone and its files are no longer in the engine's zones. *Failure*: the sheet stays open with « Le retrait a échoué : <raison>. » and the component stays.
6. From E-37 (Plugins), the line « Les plugins importés d'un catalogue sont dans Instructions » leads to E-11; E-9's Instructions tile counts the imported components.

### P-26 — Import an agent and its companions from a team catalogue
*(`adestia-bibliotheque`)* The team's agents are eleven-line files pointing at a long definition and `steps/`, `templates/`, `tools/` folders.

1. In E-41, the team catalogue lists each agent as a component of kind agent.
2. The owner already wrote an agent of the same name: the detail says « Vous avez déjà un agent nommé … Renommez le vôtre pour importer », **Importer** is disabled, **Renommer le vôtre…** opens the sheet showing the owner's files that name it (`CLAUDE.md`…); the owner renames his agent (its file name and its `name`; for a skill its folder, for a rule its file), and the sheet never rewrites the other files that name it (B-51).
3. **Importer**: the agent lands in the engine's agent zone, its companions in `.adestia/library` outside every zone, its links rewritten (B-43). The owner's agent is untouched.
4. The owner asks for a task that walks the agent's `steps/`: it reads each one. On Copilot the companions do not appear in the list of agents.

Needs: B-42, B-43, B-44, B-50, B-51

### P-27 — See an upstream update, then apply it
*(`adestia-bibliotheque`)* The catalogue has published a new version of a style plugin.

1. At start and once a day Adestia looks; E-11 shows **Mise à jour disponible** on the component. A restart changed nothing: the agent still reads the pinned commit (B-46).
2. On its page (E-40) the update lists **+ arrive / − part**: a skill changed (text difference on demand), another leaves, a new dependency (« + conventions-git arrive ») with its tree, a program gained (off until authorised, B-49).
3. **Mettre à jour**: the pin moves, the pass settles the dependencies (B-45), the page says **Mis à jour à l'instant**; the pill reads **À jour**.
4. The agent can look, read the update and apply it by its tools (B-52).
5. For a catalogue with **Installer les mises à jour d'office**, the same happens without the owner: E-11 shows **Mis à jour** until the page is opened, and the page says what changed. A program the update added is off; one whose command changed is off again; the others stay as they were.

Needs: B-44, B-45, B-46, B-47, B-49, B-50, B-52

### P-28 — Remove a component without breaking another
*(`adestia-bibliotheque`)* The owner no longer wants a plugin that brought two dependencies.

1. On its page, **Retirer** opens the sheet « Retirer X ? »: each dependency with « Part avec lui » or « Reste : <who needs it> » (a component, or one of the owner's files that names it), and three buttons: **Retirer avec ses 2 dépendances**, **Retirer X, garder ses dépendances**, **Annuler**.
2. Keeping them: they now stand as imports the owner asked for. Removing with them: those another component or an owner's file still names stay.
3. On a dependency's own page, **Retirer** is refused while its parent — or a skill or agent of the owner that names it in its header — is there (« X s'en sert : retirez-le d'abord », **Ouvrir X**). A skill of a plugin that another component names (an agent's `skills:`) protects its plugin the same way.
4. Nothing orphan is left, no other component broke (B-45); the program the component had authorised leaves E-10 with it.
5. The agent can read the tree and remove with or without dependencies by its tools (B-52).

Needs: B-44, B-45, B-50, B-52

### P-29 — The same library on each engine
*(`adestia-bibliotheque`)* The owner runs three instances, one per engine, from the same catalogues.

1. On `claude-code`: `.claude/skills`, `.claude/agents`, `.claude/rules` with `paths:`. On `copilot-cli`: `.github/skills`, `.github/agents`, `.github/instructions/*.instructions.md` with `applyTo`.
2. On `codex-cli`: skills in `.agents/skills`; an agent is shown **« non compatible avec Codex »** and not landed, its skills arrive; a path-targeted rule is shown « Codex n'a pas de règle ciblée ».
3. In each case the component's page says where each member landed or why not; the epic's criterion is played on each driver, on the files, with no engine running (owner, 2026-12-18): a plugin of about twenty skills and an agent with companions land where each engine's documentation says it reads them (on Codex, the agent marked not compatible and its skills landed), every rewritten link leads to a file that exists, then one update and one removal.

Needs: B-48, B-50

- **`adestia-bibliotheque` does not build**: a public registry or index of components; running a component's code on the server (Adestia extensions stay the door for code); publishing to a catalogue; Gemini CLI, Cursor; a semver resolver over tags; **converting an agent for Codex** (a feature for later); **a switch for hooks** (a feature for later); prompt files or commands as a kind of their own; editing a landed member from the interface (it is delivered, as today).
