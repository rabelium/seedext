# Seedext — Choix produit et architecture

Le 5 octobre, l’équipe prévoit deux livraisons. Le 19, elle opte pour un rapport unique. Inès, elle, reparle deux fois du compte rendu promis. Je conserve **les deux décisions et le lien de remplacement**, mais **une seule action avec deux points d’avancement**.

## Qui peut agir et sur quelles preuves ?

J’ai réuni actions et décisions dans une même table pour simplifier le partage et le suivi des révisions. Seules les actions ont des responsables et une échéance éventuelle. Le modèle cite ses sources et peut proposer une clôture. Le propriétaire ou un responsable autorisé la confirme après avoir pris connaissance des éventuels prérequis ouverts.

Une réunion peut être partagée nominativement entre organisations. Le partage d’un seul élément reste interne et permet de le corriger sans ouvrir la transcription. Pour empêcher une écriture après révocation, la transaction [revérifie les droits et la version](src/infrastructure/persistence/services/item.service.ts#L159) sous verrou avant d’enregistrer la correction et son historique.

## Comment maîtriser la qualité et le coût de l’extraction ?

Sur ma référence manuelle de 108 éléments, le même modèle gagne 6,09 points de F1 en passant d’un effort de raisonnement moyen à élevé. Sans l’atelier de deux heures, le classement s’inverse. J’ai donc préféré travailler sur le contexte fourni au modèle avant de généraliser ce réglage.

Masquer un lien arrive trop tard si le résumé révèle déjà une information confidentielle. Je [limite l’historique](src/infrastructure/extraction/retrieval.service.ts) aux éléments de la même organisation accessibles à tous les lecteurs de la réunion. Le classement lexical en retient au plus 20 dans une limite de 12 Kio. Je regroupe extraction et détection des liens en un appel uniquement si la transcription tient en un segment et si tout l’historique est commun.

Sur les douze réunions, le nombre d’appels avec consommation déclarée passe de 28 à 19. Le volume baisse de 329 005 à 277 425 tokens (**−15,7 %**), mais la durée cumulée augmente de 318 à 341 secondes. Le modèle et les consignes ont changé en même temps que le contexte.

Après deux reprises, l’[évaluation](src/infrastructure/evaluation/references/) retrouve séparément 22 des 24 résultats ciblés. Le modèle fusionne encore deux engagements et propose un prérequis sans preuve.

## Que faut-il isoler pour résister aux pannes ?

Je déploie les six workspaces dans un seul conteneur pour faire évoluer l’interface et l’API dans une même livraison. TanStack Start relaie les appels vers l’API privée NestJS. Redis transporte les messages CQRS. Dans ce processus unique, le transport en mémoire éviterait ces allers-retours réseau.

PostgreSQL conserve les droits, les révisions, les liens et la file d’extraction. Si le fournisseur est indisponible, la transcription reste lisible. Le [traitement asynchrone](src/infrastructure/extraction/extraction-worker.service.ts#L94) peut reprendre une tâche interrompue sans qu’une réponse tardive écrase le résultat.

Neo4j facilite l’exploration des dépendances et des décisions successives. La reconstruction complète du graphe simplifie la reprise, mais son coût augmente avec l’historique. Si la projection est en retard ou indisponible, la [lecture des relations](src/infrastructure/handlers/relationship.handler.ts#L74) revient à PostgreSQL.
