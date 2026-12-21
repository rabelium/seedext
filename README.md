# Seedext — Suivre les décisions et les actions d’une réunion à l’autre

L’équipe avait prévu deux livraisons. Deux semaines plus tard, elle s’engage sur un rapport unique. Quelle décision fait foi ? Qui doit revoir le planning ? L’application relie les décisions et les actions aux passages qui les justifient et permet de suivre ce qui change au fil des réunions.

## Démarrer en local

Avec Docker et une version de Docker Compose qui prend en charge `--wait`, lancer la commande suivante à la racine du dépôt. Le premier démarrage nécessite un accès à Internet pour télécharger les images et les dépendances.

```sh
docker compose up --build --wait
```

Ouvrir [l’application](http://127.0.0.1:3100) ou [la page de santé](http://127.0.0.1:3100/health). Si le port est occupé, préfixer la commande par `WEB_PORT=3102` et ouvrir le port choisi.

La démo fonctionne sans fichier `.env`, sans clé SSH et sans compte OpenAI. Au premier démarrage, l’application exécute les migrations et charge les 12 réunions synthétiques avec les [résultats d’une extraction déjà réalisée](src/infrastructure/fixtures/demo.json). Les 67 actions, 41 décisions et 41 liens sont donc consultables sans appel au modèle.

Pour arrêter l’application, lancer `docker compose down`. Les volumes conservent les corrections et les partages pour le prochain démarrage.

## Essayer la démo

1. Choisir **Cabinet Tilleul**, puis **Hugo Lemaire** (`u-102`). Dans les décisions de la réunion `m-003`, ouvrir celle du rapport unique. Vérifier les passages cités et retrouver la décision qu’elle remplace dans `m-001`.
2. Dans les actions de `m-003`, partager avec **Sophie Garnier** (`u-105`) l’action de Théo Marchand sur la refonte du planning.
3. Sélectionner Sophie. Elle peut corriger cette action sans accéder à la transcription de `m-003`. Revenir au profil d’Hugo pour consulter l’historique de la correction.

Le sélecteur simule l’identité de l’utilisateur. Le serveur contrôle les droits à chaque requête. Seul le serveur web est publié sur l’interface locale. Les mots de passe par défaut de Compose sont réservés à cette démo.

## Vérifier la qualité de l’extraction

```sh
docker compose exec -T app node dist/main.js evaluate
```

La commande compare les résultats d’origine, avant correction humaine, aux [cas de référence](src/infrastructure/evaluation/references/) sans interroger le modèle. Sur les 24 résultats ciblés, 22 sont identifiés séparément. Le rapport indique `passed: false` car le modèle a fusionné deux engagements dans `m-007` et proposé un prérequis sans preuve dans `m-012`. Les 9 relations attendues sont retrouvées et les 374 citations renvoient à des tours de parole existants.

## Relancer l’extraction avec OpenAI

Pour conserver la démo intacte, utiliser un projet Compose distinct avec des volumes vierges. Exporter `OPENAI_API_KEY` dans le terminal et, si besoin, définir `OPENAI_MODEL` (par défaut `gpt-4.1-mini`). Cette commande envoie les transcriptions, les noms et le contexte autorisé à OpenAI et entraîne des frais d’API.

```sh
EXTRACTION_PROVIDER=openai WEB_PORT=3110 docker compose -p seedext-openai up --build --wait
```

Les transcriptions sont disponibles sur [le port 3110](http://127.0.0.1:3110) pendant le traitement en arrière-plan. Pour évaluer cette nouvelle extraction une fois terminée, ajouter `-p seedext-openai` après `docker compose` dans la commande d’évaluation.

## Pour la revue de code

- [Choix d’architecture, compromis et mesures](DECISIONS.md)
- [Utilisation de Codex pendant le développement](AI_USAGE.md)
- [Prochaine étape produit](NEXT.md)
