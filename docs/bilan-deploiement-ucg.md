# UCG · Bilan du déploiement et passage à deux serveurs

**20 décembre 2026 · Version [`d91a0a41`](https://github.com/sloumach/ucg-plateform/commit/d91a0a41bf542e87e37c954a2a4b33b96f465195) · [Site DEV](https://ucgorg.abdessalem.tn)**

**La mise en place sur le VPS DEV est terminée.** Les deux automatismes sont activés. Le prochain push qui change la version permettra de confirmer en une seule exécution le parcours complet, du push à la mise en ligne. La production reste à préparer.

Pour une mise à jour ou une panne, ouvrir le [guide du push sur main et des interventions](guide-push-main.md).

## Ce qui fonctionne aujourd’hui

| Point | Résultat |
| --- | --- |
| Code et tests | GitHub conserve le code. Les contrôles backend, frontend et dépendances ont réussi sur le même commit. La [préparation des images](https://github.com/sloumach/ucg-plateform/actions/runs/50625787498) a aussi réussi. |
| Site et HTTPS | Nginx dans aaPanel termine la connexion HTTPS et transmet les requêtes à Docker sur `127.0.0.1:18081`. Le frontend, l’API et les WebSockets utilisent le domaine `ucgorg.abdessalem.tn`, sans point final. |
| Application | Deux images versionnées, PHP 8.5 et Nginx, servent cinq conteneurs. `web` sert le frontend, `app` exécute Laravel, `reverb` gère le temps réel, `worker` traite les files et `scheduler` lance les tâches planifiées. |
| Données | PostgreSQL 17 tourne dans Docker, séparément des cinq services. La base `ucg_platform` et les fichiers persistent dans les volumes `ucg-vps-dev_pgdata` et `ucg-vps-dev_storage`. La mise à jour laisse PostgreSQL en place. |
| Administration | PostgreSQL reste sur le réseau privé Docker. Adminer est accessible par tunnel SSH avec le lanceur local `UCG-Adminer.bat` à l’adresse `http://127.0.0.1:18082/` pendant la connexion. |
| Accès GitHub | L’environnement `vps-dev` autorise `main`. Le compte SSH `ucg-deploy` accepte le test, la réception et la demande d’activation. Seul le service système dédié réalise la bascule avec les privilèges nécessaires. |
| Sauvegardes | La tâche aaPanel de 03 h 30 UTC et chaque changement de version sauvegardent PostgreSQL et les fichiers de `/app/storage/app`. Le script utilise Restic et rclone, indépendamment de la tâche MySQL d’aaPanel. Une restauration isolée est testée avant la bascule. |
| Retour arrière | Le service vérifie l’état du site après la bascule. En cas d’échec, il tente de relancer les anciennes images. La rotation ne cible que les images UCG gérées. Si la place manque, elle peut retirer la version antérieure à celle en service avant l’import. |

### Ce que les tests ont démontré

- Le [transfert automatique nº 5](https://github.com/sloumach/ucg-plateform/actions/runs/50627761111) a livré les images du push sur `main`. L’activation automatique était encore désactivée.
- La commande restreinte lancée sur le VPS a ensuite effectué la vraie bascule de `179eefa3` à `d91a0a41`. La restauration isolée du snapshot `beeeba47` a réussi. L’accueil, le JavaScript et l’API ont répondu en HTTPS.
- Après activation des deux variables GitHub, le [test manuel nº 6](https://github.com/sloumach/ucg-plateform/actions/runs/50655150159/job/156305293040) a confirmé que GitHub pouvait transférer les images et demander l’activation. Le VPS a reconnu la version déjà active et évité une nouvelle bascule.
- Le retour automatique a été testé en simulation locale. Aucune panne n’a été provoquée sur le VPS pour le tester. Les migrations du serveur restent soumises à une intervention préparée.

### Que retrouve-t-on dans Google Drive ?

Dans `UCG-DEV/restic-v1`, Restic conserve des sauvegardes chiffrées et réutilise les blocs déjà présents. Chaque point de restauration contient le dump PostgreSQL, les fichiers envoyés et leurs contrôles d’intégrité. La règle conserve **le dernier point de chacune des trois dernières journées sauvegardées**. Un déploiement peut donc remplacer le point du matin.

Le dépôt Restic ne couvre ni le code Git, ni les secrets, ni toute la configuration du VPS. Conserver séparément, hors du serveur et hors du dépôt public, le mot de passe Restic, les accès de récupération Drive, les clés applicatives, les configurations privées et les scripts d’exploitation. Le snapshot cité ci-dessus est une preuve historique et sortira de la rotation.

### Points à surveiller

- **Capacité.** Le dernier relevé après la bascule indiquait 2,6 Gio libres sur 20 Gio. La place nécessaire varie avec les images et les fichiers. Le test de restauration DEV utilise un espace PostgreSQL temporaire de 256 Mio en mémoire. Il faudra le redimensionner quand la base grandira.
- **Configuration du serveur.** Les fichiers privés `runtime.conf` et `realtime.conf` sont dans `/home/ubuntu/.config/ucg-vps-dev/`. Les scripts installés sous `/opt/ucg-dev/automation/` sont administrés séparément. Modifier leur source dans Git ne met pas automatiquement à jour la copie du VPS.

## Comment installer UCG sur un autre serveur

**Ce plan reste à exécuter.** L’[installateur actuel](../deploy/vps-dev/install-automation.sh) vérifie l’identité du VPS DEV et attend deux versions déjà présentes. Il ne convient pas à un serveur vierge.

1. **Choisir la cible.** Pour remplacer le VPS, prévoir la reprise de ses données et une fenêtre de transition. Pour une production indépendante, préparer son domaine, ses propres secrets et une base distincte. Décider quelles données métier peuvent être reprises et exclure les comptes et données de test.
2. **Préparer l’hôte.** Installer Docker avec Compose, Python 3, SSH, systemd, Restic et rclone. Prévoir assez de place pour les images en service, la version précédente, l’import et une restauration de contrôle. Configurer le DNS, HTTPS et le proxy WebSocket. Garder la base et Adminer privés.
3. **Créer les services persistants.** Préparer le réseau, PostgreSQL 17, le rôle applicatif et les volumes de stockage. Le [Compose applicatif](../deploy/vps-dev/compose.yaml) suppose une base déjà accessible sous le nom `db` et un volume de stockage existant. Initialiser le schéma lors d’une opération contrôlée.
4. **Reprendre les données si nécessaire.** Restaurer un même snapshot dans une base et un stockage isolés. Vérifier les migrations, les organisations, les comptes et les fichiers. Préserver la capacité de déchiffrer les données existantes avec la clé d’origine ou prévoir leur rechiffrement. Pour un remplacement, suspendre les écritures et les traitements avant la copie finale afin d’éviter les pertes et les tâches en double.
5. **Adapter l’application.** Revoir les [paramètres Laravel et Docker](../deploy/vps-dev/compose.yaml), le [Nginx interne](../deploy/vps-dev/web.conf), les URL du frontend, les cookies, Reverb et l’envoi des courriels. Le DEV utilise `APP_ENV=staging` et `MAIL_MAILER=array`. Le profil de production exige aussi de valider les domaines API et WebSocket dans le [constructeur frontend](../front/release.mjs).
6. **Installer la première version sous contrôle.** Créer un compte et une clé SSH dédiés, vérifier l’empreinte de l’hôte et installer les scripts de sauvegarde et de restauration adaptés. Déployer manuellement une version validée, contrôler les cinq services et enregistrer leurs vrais identifiants d’images dans l’état initial. Prévoir un point de retour avant d’activer l’automatisation.
7. **Valider avant ouverture.** Tester la connexion, l’API, le temps réel, un envoi de fichier, les tâches de fond, la restauration et le retour arrière. Pour un remplacement, basculer le trafic après validation et garder l’ancien serveur disponible sans écritures concurrentes. Pour une nouvelle production, ouvrir le trafic après accord de mise en service.

## Si le VPS actuel devient la recette et le nouveau serveur la production

| Branche | Aujourd’hui | Organisation proposée |
| --- | --- | --- |
| `staging` | Tests et préparation, sans envoi au VPS | Déploiement sur le VPS actuel pour la recette |
| `main` | Déploiement sur le VPS DEV actuel | Déploiement sur le nouveau VPS PROD après validation |

**Ordre recommandé pour changer de cible**

1. Suspendre les envois et activations automatiques et attendre la fin des opérations en cours. Comparer les branches avant de synchroniser `staging` avec la version validée de `main`. Au 20 décembre, `staging` avait 16 commits de retard et aucun commit exclusif. La branche distincte `stagging` n’est pas celle utilisée par les workflows.
2. Séparer les environnements GitHub, par exemple `vps-dev` et `vps-prod`. Prévoir pour chacun ses restrictions, ses clés SSH, son hôte vérifié, ses variables d’activation, ses volumes et son dépôt de sauvegarde. Prévoir une validation humaine pour les premières mises en production.
3. Adapter [Release candidate](../.github/workflows/release-candidate.yml) et [les tests Docker](../deploy/vps-dev/smoke.sh) pour construire, tester et publier les images et preuves du bon profil sur chaque branche. Aujourd’hui, les push utilisent le profil `staging` et seule `main` publie les images transférables.
4. Adapter [le transfert](../.github/workflows/vps-dev-transfer.yml), [le test SSH](../.github/workflows/vps-dev-ssh-test.yml) et [la vérification sur chaque serveur](../deploy/vps-dev/deploy.py). Contrôler le dépôt, la branche source, le commit, la tentative et la cible. Avec [`workflow_run` dans GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run), la référence du workflow lancé est celle de la branche par défaut. Utiliser `github.event.workflow_run.head_branch` et `head_sha` pour identifier la préparation, puis vérifier la tête de la branche correspondante. Tester aussi les restrictions d’environnement et les lancements manuels.
5. Tester d’abord `staging` vers le VPS actuel. Vérifier qu’il est impossible d’envoyer une version de recette vers PROD. Valider ensuite un premier passage contrôlé de `main` vers PROD avant d’activer les automatismes de chaque cible.

Au quotidien, on poussera sur `staging` pour tester sur le VPS actuel. Après validation, on fusionnera les changements approuvés dans `main` pour livrer la production. **La fusion transporte le code.** Chaque serveur garde sa propre base et ses propres fichiers.
