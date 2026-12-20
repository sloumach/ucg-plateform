# UCG · Que se passe-t-il après un push sur main ?

**Configuration du 20 décembre 2026 · [GitHub Actions](https://github.com/sloumach/ucg-plateform/actions) · [Site DEV](https://ucgorg.abdessalem.tn) · [Bilan et futur serveur PROD](bilan-deploiement-ucg.md)**

**Aujourd’hui, pousser sur `main` met à jour le VPS DEV.** Pour une modification ordinaire, aucune commande sur le serveur n’est nécessaire. Même un push de documentation peut déclencher le déploiement. Un push sur `staging` lance des contrôles sans modifier le site.

## 1. Faire et suivre la mise à jour

Dans VS Code, vérifie que tu es sur `main`, relis les fichiers à inclure, fais ton commit puis ton push. Dans **GitHub → Actions**, repère l’identifiant court du commit, par exemple `d91a0a41`. Suis ce même identifiant jusqu’à la fin.

| Étape | Ce qui se passe |
| --- | --- |
| Tests | **Backend quality**, **Frontend quality** et **Dependency security follow-up** doivent réussir sur le même commit. |
| Préparation | **Release candidate** attend ces résultats, construit les images PHP et Nginx et teste l’application avec une base PostgreSQL temporaire. |
| Transfert | **VPS DEV - Transfert des images** vérifie que le commit est toujours le dernier de `main`, puis envoie les images par SSH. |
| Vérifications du VPS | Le serveur vérifie l’archive auprès de GitHub, l’espace, les migrations et la version en service. Il reconnaît une version déjà active et évite de la redémarrer. |
| Sauvegarde et mise en ligne | Pour une nouvelle version, le VPS sauvegarde la base et les fichiers, teste leur restauration, puis remplace les cinq services applicatifs. Une brève interruption est possible. |
| Résultat | Le VPS contrôle les services, l’API et le frontend. Si la bascule échoue, il tente de remettre l’ancienne version en service. |

**Comment confirmer la mise en ligne ?** Ouvre le [workflow de transfert](https://github.com/sloumach/ucg-plateform/actions/workflows/vps-dev-transfer.yml), puis le dernier job et l’étape **Send to the restricted receiver and check its receipt**.

- `UCG transfer verified for …` confirme la réception des images.
- `UCG DEV deployment verified for …` confirme que le VPS a validé cette version comme active.

Compare l’identifiant avec ton commit. Vérifie ensuite [l’état de l’API](https://ucgorg.abdessalem.tn/api/v1/system/status) et la fonctionnalité que tu viens de modifier.

## 2. Si quelque chose ne va pas

| Situation | Que faire en premier |
| --- | --- |
| Un contrôle est rouge | Ouvrir la première étape en échec. Corriger le problème et pousser la correction. Une préparation bloquée ne livre pas les nouvelles images. |
| Une préparation est annulée | Vérifier si un push plus récent l’a remplacée. Suivre le dernier commit. |
| Le transfert ne démarre pas | Vérifier le succès de **Release candidate** sur le push de `main` et les deux variables ci-dessous. |
| SSH échoue | Lancer [VPS DEV - Test SSH](https://github.com/sloumach/ucg-plateform/actions/workflows/vps-dev-ssh-test.yml) sur `main`. Si l’empreinte a changé, confirmer l’identité du VPS avant toute modification. |
| Sauvegarde, restauration ou espace insuffisant | Lire le journal du VPS. Vérifier Drive et la place libre. Corriger la cause avant de relancer. Ne pas supprimer les volumes Docker. |
| Migrations ou configuration refusées | Préparer et tester séparément l’évolution du schéma ou de la configuration. Faire valider les nouvelles empreintes sur le serveur. Les migrations automatiques ne s’exécutent que sur la base de test. |
| GitHub indique un échec après le transfert | Vérifier la version réellement active avant de relancer. Une coupure SSH peut laisser le service continuer sur le VPS. |

### Suspendre ou réactiver les prochaines mises à jour

Dans [Settings → Secrets and variables → Actions → Variables](https://github.com/sloumach/ucg-plateform/settings/variables/actions), modifier les **Repository variables**.

| Résultat souhaité pour les prochains push | `UCG_DEV_AUTO_TRANSFER` | `UCG_DEV_AUTO_DEPLOY` |
| --- | --- | --- |
| Transfert et mise en ligne | `true` | `true` |
| Envoi des images seulement | `true` | `false` |
| Pause des deux automatismes | `false` | `false` |

Une pause ne coupe pas une opération déjà lancée. Réactiver les variables ne rejoue pas un ancien push.

### Contrôler le VPS sans redémarrer le site

À exécuter dans le terminal du VPS avec le compte administrateur habituel.

```bash
sudo systemctl show ucg-dev-deploy.service -p ActiveState -p Result
sudo journalctl -u ucg-dev-deploy.service -n 80 --no-pager -o cat
sudo docker ps --filter "name=ucg-vps-dev" --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"
df -h /
```

Si le service est encore en cours, attendre sa fin. Pour cette unité ponctuelle, `inactive` avec `Result=success` est normal après exécution. Une fois terminée, vérifier la version enregistrée et l’état de l’application.

```bash
sudo cat /opt/ucg-dev/automation/versions.json
sudo python3 -I /opt/ucg-dev/automation/deploy.py check
```

`active` désigne la version attendue et `previous` le point de retour éventuel. Le contrôle doit afficher `UCG PRECHECK OK`. Un HTTP `401` sur `/api/v1/auth/me` est attendu pendant ce test sans connexion.

En cas de souci de sauvegarde, ces deux commandes listent les points disponibles puis relisent le dépôt et vérifient le dernier dump. La seconde peut prendre du temps.

```bash
sudo /usr/local/sbin/ucg-restic-backup list
sudo /usr/local/sbin/ucg-restic-backup verify
```

## 3. Relancer après correction

1. Vérifier que le dernier push sur `main` a une préparation réussie. Les images et leur preuve sont disponibles pendant un jour.
2. Ouvrir **VPS DEV - Transfert des images → Run workflow** et choisir `main`.
3. Pour mettre en ligne, vérifier que `UCG_DEV_AUTO_DEPLOY=true` et cocher **Also activate this release on DEV**. Laisser la case vide pour un simple transfert.
4. Cliquer une fois sur **Run workflow** et contrôler la confirmation de déploiement.

Si les images ont expiré, il faut une nouvelle préparation issue d’un push sur `main`. Un lancement manuel de **Release candidate** seul ne publie pas l’archive DEV attendue.

## 4. Revenir à la version précédente

Si le journal indique `UCG ROLLBACK OK`, le retour automatique a déjà réussi. Vérifier le site et corriger la cause avant le prochain push.

Si un défaut fonctionnel apparaît malgré des contrôles verts, suspendre les deux automatismes. Vérifier que la bascule est terminée, que `check` réussit et que `previous` contient la version voulue. La commande suivante effectue une sauvegarde, teste sa restauration et remet cette version en ligne. **Ne la lancer qu’une seule fois sur le VPS.**

```bash
sudo python3 -I /opt/ucg-dev/automation/deploy.py rollback
```

Relancer `check`, contrôler le site et corriger `main` avant de réactiver les automatismes. Répéter la commande peut réinstaller la version défectueuse.

**Le retour arrière change le code et conserve les données actuelles.** Si `previous` est vide, si le contrôle échoue ou si des données sont endommagées, garder la pause et examiner le journal. Pour récupérer des données, tester le snapshot dans un environnement isolé avant toute décision de remplacement. Ne jamais lancer `docker compose down -v` ni `--remove-orphans` sur ce projet. PostgreSQL est géré séparément.
