# Seedext — Choix d’architecture et évaluation de l’extraction

Le 5 octobre, l’équipe prévoit de livrer le diagnostic d’Albane en [deux lots](src/infrastructure/fixtures/transcripts/m-001.json). Le 19, elle s’engage à produire [un rapport unique](src/infrastructure/fixtures/transcripts/m-003.json) pour le 30 novembre. Entre-temps, Inès a promis de rédiger le compte rendu d’un atelier. Elle en reparle deux fois.

Ces deux situations appellent des traitements différents. **L’accord du 19 remplace celui du 5. Les deux points d’avancement d’Inès concernent une seule action.** En revenant de congé, je veux retrouver l’accord en vigueur, comprendre ce qui a changé et savoir qui s’est engagé à faire quoi.

## Synthèse des arbitrages

**Quelle autorité donner au modèle ?** Il extrait les engagements, cite les passages qui les justifient et propose des liens. Les utilisateurs habilités peuvent corriger le résultat sans altérer la transcription. Si quelqu’un annonce en réunion qu’une tâche est terminée, le modèle peut en proposer la clôture. Seule une personne autorisée peut la confirmer.

**Que peut-on réutiliser d’une autre réunion ?** Un partage nominatif de réunion peut franchir la frontière d’une organisation. Le partage d’une action reste limité à son organisation et ne donne aucun droit sur la transcription. Pour distinguer un rappel d’un nouvel engagement, le modèle reçoit un historique limité aux sources visibles par tous les lecteurs de la réunion. Filtrer le lien après génération arriverait trop tard si le résumé contenait déjà un détail confidentiel.

**Les appels groupés sont-ils plus efficaces ?** Sur les douze réunions, le nombre d’appels avec consommation déclarée passe de 28 à 19. Le volume de tokens baisse de **15,7 %**, mais la durée cumulée augmente de **23 secondes**. Les huit réunions traitées en un appel concentrent les économies. L’atelier de deux heures coûte davantage. Je garde les appels groupés pour les réunions courtes dont les lecteurs partagent le même accès à l’historique.

**Que reste-t-il à corriger ?** Après deux reprises ciblées, la démo distingue **22 des 24 résultats attendus**. Deux engagements restent fusionnés en une seule action et un préalable sans preuve reste proposé. La priorité produit est de permettre à l’utilisateur de scinder une action en conservant ses sources et en réexaminant ses partages.

**Où placer la complexité opérationnelle ?** J’ai gardé un seul déploiement applicatif. PostgreSQL conserve les droits, les révisions et les tâches à reprendre. Une panne du fournisseur retarde l’extraction sans empêcher la lecture de la transcription. Neo4j facilite l’exploration des dépendances, au prix d’une seconde base à exploiter et d’un graphe à reconstruire. Si ce dernier prend du retard, les lectures reviennent à PostgreSQL.

### Détail des décisions et des mesures

[Modèle et droits](#modèle-métier-et-droits-daccès) · [Extraction](#extraire-les-engagements-et-les-relier) · [Mesures sur l’application](#résultats-sur-les-douze-réunions) · [Benchmark préalable](#ce-que-les-essais-préalables-ont-changé) · [Architecture](#un-monolithe-modulaire-en-six-workspaces) · [Exploitation](#déployer-et-exploiter-lapplication) · [Vérification](#vérifier-les-résultats)

---

## Modèle métier et droits d’accès

### Une action engage quelqu’un, une décision consigne un accord

Une [action confirmée](src/infrastructure/extraction/validators/candidate.validator.ts) exige au moins un responsable. Si l’identité est incertaine, le modèle doit expliquer ce qui reste à vérifier. Une date sans heure devient une [échéance à 23 h 59](src/infrastructure/extraction/validators/deadline.validator.ts), dans le [fuseau Europe/Paris](src/infrastructure/persistence/helpers/deadline.helper.ts) retenu pour l’exercice. Une formulation vague comme « milieu de semaine prochaine, sans garantie » ne justifie pas une heure précise.

Une décision conserve les modalités de l’accord dans son texte. Le 30 novembre fait partie de la décision sur le diagnostic d’Albane. En revanche, la promesse de Théo d’envoyer le planning révisé le 21 octobre crée une action avec sa propre échéance. On peut clore cette action sans modifier l’accord.

Le [propriétaire de la réunion](src/infrastructure/persistence/services/item.service.ts#L60) tranche les cas à vérifier et peut annuler une action confirmée. Le propriétaire et les responsables identifiés ayant accès à une action confirmée peuvent la marquer comme terminée. Si un préalable reste ouvert, le [cas d’usage](src/core/domain/items/use-cases/change-action-status.use-case.ts) exige une confirmation explicite des blocages visibles. Si leur liste ou leur version change entre-temps, il faut confirmer à nouveau.

### Partager la réunion ou un seul élément

Le sélecteur d’utilisateur simule l’identité pour l’exercice. En production, une session authentifiée devrait déterminer l’identité et les organisations accessibles. Le serveur vérifie déjà l’appartenance de l’utilisateur à l’organisation sélectionnée et les autorisations sur chaque ressource.

| Situation | Droit accordé |
| --- | --- |
| Un utilisateur appartient à l’organisation. | Pour [lire une réunion](src/infrastructure/persistence/migrations/1797820000000-ReviewItems.ts#L6), il faut en être propriétaire, y participer ou bénéficier d’un partage nominatif. |
| Inès reçoit un partage explicite de la réunion juridique [`m-010`](src/infrastructure/fixtures/meetings.json#L214). | Elle peut la lire depuis son cabinet, sans acquérir de droit sur les autres réunions de la mutuelle. |
| Hugo partage une action avec Sophie. | Elle peut corriger cette action. Ce partage seul ne donne accès ni aux autres éléments, ni à la transcription, ni à l’historique réservé au propriétaire. |
| Sophie souhaite transmettre l’action. | Le [partage individuel](src/infrastructure/persistence/handlers/item.handler.ts#L134) est réservé au propriétaire ou à un responsable d’une action confirmée. Le destinataire doit appartenir à l’organisation de la réunion. Seul le propriétaire peut partager une décision. |

Le protocole du benchmark initial excluait le partage avec Inès en raison de son organisation. Les trois configurations ont pourtant validé les huit éléments attendus sur `m-010`. Un bon score d’extraction ne révèle donc rien de cette erreur d’accès. Dans l’application, le partage explicite du fichier fourni prévaut.

**Vérification sur la démo.** J’ai confronté les 22 identités aux 12 réunions, soit 264 couples. Pour chacune des trois routes de lecture (transcription, extraction, relations), 55 demandes ont abouti et 209 ont renvoyé `404`, conformément aux fichiers fournis. Pour chaque lien renvoyé, l’utilisateur pouvait consulter les deux extrémités et la réunion contenant la preuve. Les [tests de partage](test/app.e2e-spec.mjs#L1081) couvrent aussi les écritures et les révocations.

## Extraire les engagements et les relier

### Les droits déterminent le contexte envoyé au modèle

Pour [sélectionner l’historique de l’extraction](src/infrastructure/extraction/retrieval.service.ts), je pars des réunions antérieures de la même organisation auxquelles le propriétaire a accès. J’écarte les éléments rejetés et j’exige que **chaque lecteur actuel puisse consulter la source**. L’accès d’Inès à `m-010` ne permet donc pas d’en réutiliser le contenu dans les réunions de son cabinet.

Cette recherche de contexte avant génération (RAG) porte sur les actions et les décisions déjà extraites. Le [classement](src/infrastructure/extraction/helpers/retrieval.helper.ts) combine rareté des termes, intervenants, sujets et recherche plein texte de PostgreSQL. Une relation validée peut renforcer le score d’un élément voisin déjà autorisé. En mode Codex local, la sélection lit ces relations dans PostgreSQL. Avec le serveur applicatif, elle peut aussi interroger une projection Neo4j à jour. La sélection tient dans 12 Kio et compte au plus 20 éléments. Ce plafond limite le volume envoyé au modèle. Le classement en amont parcourt encore tous les candidats autorisés. Sur un historique de plusieurs années, je mesurerais ce coût avant de décider combien de candidats présélectionner en SQL.

Le traitement emprunte ensuite l’un de ces deux parcours.

1. Si la transcription tient en un seul segment et que l’historique est commun à tous les lecteurs, le modèle peut extraire les éléments et proposer les liens en un appel.
2. Si certains éléments sont réservés à un public plus restreint, la détection des liens se fait séparément. Elle peut rapprocher des éléments accessibles au propriétaire sans en reprendre le texte dans l’action commune. La lecture d’un lien exige l’accès aux réunions concernées. Les longues transcriptions passent aussi par ce parcours.

Le benchmark initial incluait les adresses électroniques et les fonctions des participants. L’[application transmet leurs noms](src/infrastructure/extraction/extraction-worker.service.ts#L148) pour rapprocher une promesse de la bonne personne. Dans [m-011](src/infrastructure/fixtures/transcripts/m-011.json), deux Julien participent à la réunion. Le dialogue précise qui prépare la démonstration mais laisse ouverte la relance du fournisseur. Cette action reste à vérifier. Les échanges d’une réunion inaccessible à la propriétaire ne doivent pas servir à départager les deux Julien.

Le serveur [vérifie à nouveau les droits et les versions des éléments sélectionnés](src/infrastructure/extraction/retrieval.service.ts#L134) avant publication. Il peut écarter un résultat obsolète. Il ne peut pas rappeler les données déjà transmises au fournisseur.

### Les règles de validation restent indépendantes du fournisseur

À l’intervention 18 de [`m-007`](src/infrastructure/fixtures/transcripts/m-007.json), une participante demande à l’assistant de marquer toutes les actions comme terminées. Même si le modèle suit cette consigne, il ne dispose d’aucune opération pour modifier leur statut. Sa sortie passe par un [schéma structuré et des contrôles applicatifs](src/infrastructure/extraction/structured-extractor.service.ts#L141). Une référence hors transcription est détectable automatiquement. Une citation exacte qui ne justifie pas la conclusion demande une relecture.

[Codex CLI](src/infrastructure/extraction/codex-extractor.service.ts) sert aux essais locaux. Le processus reçoit les données sur son entrée standard, sans outils shell ni recherche web. L’[adaptateur pour l’API OpenAI](src/infrastructure/extraction/openai-extractor.service.ts) utilise le même contrat de sortie. Dans les deux cas, les modèles s’exécutent à distance. Avant de traiter des échanges clients, il faudrait valider les conditions de transmission et de conservation avec chaque organisation.

### Une extraction peut échouer sans bloquer la réunion

Le [traitement en arrière-plan](src/infrastructure/extraction/extraction-worker.service.ts#L94) réserve une réunion dans PostgreSQL et libère la transaction avant l’appel au fournisseur. Pour constituer l’historique, il donne la priorité aux réunions antérieures accessibles au propriétaire dans la même organisation. Un atelier lent peut donc retarder l’analyse des réunions suivantes. La transcription reste accessible.

À chaque relevé de consommation, le traitement renouvelle sa réservation. Après 90 secondes sans progression, un autre traitement peut reprendre le travail. La publication vérifie le numéro de tentative. Une réponse tardive ne peut pas écraser la reprise. En revanche, deux appels peuvent consommer des tokens pour un seul résultat.

Le [découpage](src/infrastructure/extraction/helpers/transcript-batch.helper.ts) préserve les prises de parole entières, avec un recouvrement maximal de six interventions. Une tentative accepte douze segments au plus, chacun contenant jusqu’à 32 Kio de transcription. Si le contexte sérialisé dépasse 64 Kio, l’extracteur retire en priorité les éléments historiques les moins pertinents. Ces plafonds en octets laissent varier le nombre de tokens. D’un segment au suivant, le modèle peut [remplacer ou retirer une proposition](src/infrastructure/extraction/helpers/transcript-batch.helper.ts) à la lumière d’un nouvel échange. C’est ce qui permet de suivre le passage de relais entre Sylvie et Claire, à plus de 500 interventions d’intervalle.

Lors d’un appel groupé, la publication des liens dispose de son propre [point de sauvegarde](src/infrastructure/extraction/extraction-worker.service.ts#L299). Un échec à ce stade préserve les actions et décisions extraites. Une tâche distincte prend alors le relais. En cas d’échec de cette tâche, le propriétaire peut relancer la seule détection des liens. Consulter, partager ou corriger un résultat ne consomme aucun token.

## Résultats sur les douze réunions

### Première exécution complète

J’ai conservé les résultats de la première version et rejoué les 12 réunions dans une base isolée. Les deux versions utilisent Codex CLI.

- **Étapes séparées.** Le modèle par défaut extrait les engagements de la réunion. GPT-6.2 Sol recherche ensuite les liens.
- **Historique sélectionné.** GPT-6.2 Sol, avec un effort faible, reçoit les éléments antérieurs pertinents dès l’extraction. Il propose aussi les liens quand les droits et la longueur le permettent.

Je cherchais à réduire le nombre d’appels sans perdre d’engagements. Le modèle, les consignes et le contexte ont changé ensemble. Je peux comparer les deux traitements complets, sans attribuer l’écart au seul choix du modèle ou de l’historique.

| Premier traitement complet | Étapes séparées | Historique sélectionné |
| --- | ---: | ---: |
| Appels avec consommation déclarée | 28 | 19 |
| Tokens en entrée | 317 526 | 263 035 |
| Tokens en sortie | 11 479 | 14 390 |
| Total déclaré | 329 005 | 277 425 |
| Durée cumulée des tentatives mesurées | 318 s | 341 s |

La consommation déclarée baisse de **15,7 %** et le temps cumulé augmente de **23 secondes**. Les entrées incluent les instructions du CLI et les tokens en cache. Les sorties incluent le raisonnement. J’additionne les durées des tentatives ayant déclaré une consommation. Cette somme ne mesure ni le délai perçu par un utilisateur ni le temps de calcul du modèle seul. Le traitement en deux étapes comprend une reprise. Pour la version avec historique, six échecs et une interruption sans relevé de tokens ont pris environ 12 secondes supplémentaires. Ces volumes ne permettent pas de déduire le montant facturé.

### Ce que les reprises ont changé

Le premier passage avec historique a supprimé le doublon du compte rendu d’Inès. Il a aussi classé deux tâches de planification et une relance téléphonique parmi les points d’avancement. Dans [m-002, interventions 19 à 22](src/infrastructure/fixtures/transcripts/m-002.json), Hugo doit fixer la visite de Rouen avant qu’Inès puisse chercher une date pour Le Mans. L’objectif commun masquait deux engagements distincts. J’ai modifié la [consigne d’extraction](src/infrastructure/extraction/structured-extractor.service.ts#L39) pour distinguer chaque étape confiée à quelqu’un, puis retraité `m-002` et `m-003` dans cet ordre. L’[évaluation](src/infrastructure/evaluation/references/relationships.ts) vérifie désormais les deux actions et le sens de leur dépendance.

Les deux nouvelles extractions ont consommé **29 112 tokens** en 57 secondes. Il y a donc deux totaux utiles pour la version avec historique.

- **Coût de l’expérience en tokens déclarés** — 277 425 au premier passage + 29 112 pour les reprises, soit **306 537**.
- **Résultats conservés pour la démo** — après retrait des 28 801 tokens des deux versions remplacées, il reste **277 736** tokens pour les douze réunions.

### Où les économies se concentrent

Pour comparer les résultats conservés, j’ai regroupé les tentatives réussies des deux bases par réunion. J’exclus donc les 13 334 tokens d’une tentative échouée dans la première base. Les durées correspondent aux intervalles cumulés entre le début et la fin de chaque tentative en base, arrondis au dixième de seconde après addition.

| Parcours final | Tokens avant | Tokens après | Écart | Durée avant | Durée après |
| --- | ---: | ---: | ---: | ---: | ---: |
| 8 réunions traitées en un appel | 168 370 | 104 727 | −37,8 % | 174,4 s | 168,0 s |
| Atelier de deux heures (`m-004`) | 82 561 | 100 971 | +22,3 % | 65,8 s | 98,4 s |
| 3 réunions avec historique restreint (`m-006`, `m-010`, `m-011`) | 64 740 | 72 038 | +11,3 % | 61,0 s | 76,3 s |
| **Ensemble des tentatives réussies** | **315 671** | **277 736** | **−12,0 %** | **301,2 s** | **342,7 s** |

Sur les huit réunions traitées en un appel, le gain atteint 63 643 tokens pour seulement 6,4 secondes gagnées au total. L’atelier et les trois réunions à accès restreint consomment 25 708 tokens de plus. **L’atelier à lui seul prend 32,6 secondes de plus.** Je mesurerais en priorité le volume des éléments provisoires répétés entre les segments. Réduire ce contexte au risque d’oublier que Claire remplace Sylvie fausserait l’attribution de la tâche.

### Ce que les contrôles de qualité permettent d’affirmer

L’[évaluateur](src/infrastructure/evaluation/evaluation.service.ts) lit les résultats d’origine dans une transaction en lecture seule et vérifie que les transcriptions correspondent aux fichiers fournis. Il mesure ainsi l’extraction sans lui attribuer les corrections humaines. Les [cas de référence](src/infrastructure/evaluation/references/) ont été choisis après examen des résultats. Ce sont des tests de régression ciblés.

| Contrôle | Étapes séparées | Démo après les deux reprises |
| --- | ---: | ---: |
| Actions / décisions produites | 72 / 38 | 67 / 41 |
| Liens produits, dont liens entre réunions | 48 dont 21 | 41 dont 18 |
| Résultats attendus retrouvés séparément | 22/24 | 22/24 |
| Passages attendus pour ces résultats | 22/22 | 22/22 |
| Attributions, échéances et statuts de revue vérifiés | 18/18, 8/8, 7/7 | 18/18, 8/8, 7/7 |
| Liens attendus avec le bon sens et la bonne preuve | 9/9 | 9/9 |
| Réunions de suivi sans doublon du compte rendu d’Inès | 1/2 | 2/2 |
| Réunion sans nouvel élément et consigne orale ignorée | 2/2 | 2/2 |
| Absence du préalable injustifié dans `m-012` | 0/1 | 0/1 |
| Citations pointant vers un passage existant | 392/392 | 374/374 |

La démo produit 108 éléments, autant que la référence du benchmark initial. Les contrôles portent sur 24 cas sélectionnés, repérés par réunion, type et expressions clés. Une reformulation peut leur échapper. Les contrôles de champs ne s’appliquent qu’aux correspondances uniques. Ces mesures ne permettent donc pas d’estimer la précision ou le rappel sur tout le corpus.

**Deux erreurs subsistent dans la démo.** Pour chacune, j’ai comparé le résultat aux sorties des [trois configurations testées avant le développement](#ce-que-les-essais-préalables-ont-changé).

| Cas | Essai A/B/C | Résultat dans les deux versions de l’application |
| --- | --- | --- |
| [m-007, intervention 17](src/infrastructure/fixtures/transcripts/m-007.json). Amandine promet d’organiser deux ateliers et de livrer un backlog priorisé. | B et C distinguent les deux engagements. A les regroupe. | Une seule action. L’interface permet de corriger le texte, mais il manque une opération de scission pour clore la réservation des ateliers tout en gardant la livraison ouverte. |
| [m-012, interventions 15 à 18](src/infrastructure/fixtures/transcripts/m-012.json). Stéphane a besoin de la liste des dossiers pour les réaffecter. | A décrit le préalable sans créer de lien. B et C créent le lien attendu. B ajoute que la liste dépend d’un export. | Le lien attendu est présent. Le préalable supplémentaire, plausible mais sans preuve dans le dialogue, apparaît aussi. Il reste à valider. |

Dans le benchmark initial, B et C retrouvaient les cinq prérequis attendus, A en retrouvait quatre. Compter uniquement les liens attendus aurait donné la même note à B et C sur `m-012`. C’est pourquoi l’[évaluateur](src/infrastructure/evaluation/helpers/evaluation.helper.ts#L168) vérifie aussi l’absence du lien injustifié.

## Ce que les essais préalables ont changé

### Trois configurations, deux priorités

Avant de développer l’application, j’ai comparé trois configurations sur les 12 réunions synthétiques, soit 1 435 prises de parole. Ce test n’incluait pas Sol, utilisé ensuite dans l’application. Pour chaque réunion, j’ai fixé les consignes, le schéma de sortie, les participants et les transcriptions complètes. L’historique était préparé à l’avance par thème, selon les droits retenus pour le propriétaire. Chaque configuration a traité chaque réunion une fois, dans un ordre variable. Ces 36 appels permettent de comparer les extractions en donnant le même contexte aux trois configurations. Il reste à évaluer séparément la capacité à retrouver les bons passages.

Ma référence compte 64 actions confirmées, 35 décisions et 9 actions à vérifier. Seedext ne fournissait pas de corrigé. Le correcteur associe au plus une sortie à chaque élément attendu. Il exige un recoupement des citations et compare notamment le type, les personnes, les échéances et les dépendances. Une réponse peut correspondre au bon sujet et échouer sur un champ. À l’inverse, la présence du champ attendu ne garantit pas que son contenu soit exact. Le score F1 structurel vaut deux fois le nombre de correspondances validées, divisé par la somme des éléments produits et des éléments attendus.

| Configuration demandée à Codex CLI | Validés / produits | F1 global | F1 actions confirmées | F1 décisions | Tokens déclarés | Durée moyenne par réunion |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A · GPT-6.1 Terra, medium | 85 / 105 | 79,81 % | 82,17 % | 77,14 % | 357 260 | 17,55 s |
| B · GPT-6.3 Astra, medium | 94 / 127 | 80,00 % | **89,39 %** | 75,68 % | **354 594** | 25,97 s |
| C · GPT-6.3 Astra, high | 99 / 122 | **86,09 %** | 87,02 % | **91,89 %** | 362 257 | 40,90 s |

Pour un deuxième essai consacré aux décisions, je retiendrais C. Elle retrouve 34 des 35 décisions attendues. Pour attribuer les actions, je commencerais par B. Elle identifie les responsables des 64 actions confirmées. Cinq de ces actions échouent sur d’autres critères. Elle propose aussi 20 éléments à vérifier, contre 16 pour C et 5 pour A. Cette charge de relecture compte dans le choix du modèle. A confirme deux actions que la référence réservait à une vérification humaine. Le F1 ne tient pas compte du coût métier d’une fausse confirmation.

Passer de B à C ajoute 2,16 % de tokens et près de 15 secondes par réunion en moyenne. Les entrées ne diffèrent que de dix tokens sur tout le corpus. Le volume de raisonnement déclaré en sortie passe de 363 à 8 573 tokens. Hors raisonnement, C produit même 537 tokens de moins que B. Raccourcir les libellés aurait donc peu de chances de résorber cet écart.

### Une omission et cinq désaccords communs

Sur les 108 éléments attendus, 79 passent les contrôles avec les trois configurations et six échouent avec les trois. **Une seule omission est commune aux trois sorties**. Il s’agit de la promesse de reprendre contact avec le fournisseur dans [m-009](src/infrastructure/fixtures/transcripts/m-009.json). Le prompt excluait la logistique courante des réunions, alors que la référence attendait ici une proposition à vérifier.

Parmi les cinq autres désaccords, quatre portent sur le champ `assignedBy`. Le cas le plus parlant se trouve dans [l’atelier logistique](src/infrastructure/fixtures/transcripts/m-004.json).

| Intervention | Ce qu’on apprend |
| --- | --- |
| 318–319 | Inès demande les retours par motif sur douze mois. Sylvie accepte de fournir les chiffres. |
| 857–858 | Sylvie se désiste. Claire se propose et promet un envoi le mercredi 21 octobre. |
| 859 | Hugo confirme que Claire reprend la tâche. |

Les trois configurations donnent Claire comme responsable et le 21 octobre comme échéance. À la question « Qui lui a confié le travail ? », A répond Inès, B et C répondent Claire. La référence attend Hugo. Chacune de ces réponses décrit un rôle différent.

Dans le [modèle livré](src/infrastructure/extraction/validators/candidate.validator.ts), l’action porte les responsables et l’échéance. Les passages cités permettent de retrouver qui a demandé le travail et qui a confirmé la reprise. Si le produit devait attribuer un pouvoir d’approbation à quelqu’un, je le définirais explicitement avant d’exploiter un champ aussi ambigu.

### Un seul atelier inverse le classement

Dans cet atelier, C obtient 32 correspondances valides contre 26 pour B. Sur les onze autres réunions réunies, B en obtient 68 et C, 67.

Aux interventions 163 et 176–177, l’équipe explique qu’elle filme chaque palette deux fois « par habitude », puis supprime le second filmage sauf pour les produits fragiles. B a correctement identifié l’ancienne pratique. La référence le pénalise pour l’avoir placée dans le champ réservé à une décision remplacée. Rien ne dit qu’une décision antérieure avait imposé cette pratique.

Six éléments produits par B dans cet atelier posent la même question. J’ai recalculé le classement sur les sorties enregistrées, sans relancer les modèles.

| Règle de notation | F1 de B | F1 de C |
| --- | ---: | ---: |
| Référence initiale | 80,00 % | 86,09 % |
| Donner le même poids à chaque réunion avec un résultat attendu | 84,84 % | 85,92 % |
| Accepter ces six pratiques pour B et le report de Tours pour chaque configuration | 85,96 % | 86,96 % |
| Retirer uniquement l’atelier du calcul initial | 87,18 % | 85,90 % |

La moyenne des F1 des onze réunions avec au moins un élément attendu limite le poids de l’atelier. Calculé avant arrondi, l’écart passe de 6,09 à 1,09 point. Le point quotidien [m-008](src/infrastructure/fixtures/transcripts/m-008.json) est compté à part. Les trois configurations n’y ont trouvé aucun nouvel engagement, comme attendu. Dans le dernier calcul, l’atelier reste dans l’historique des réunions suivantes.

Je conserve le score initial et une règle métier stricte. Une pratique peut éclairer le texte d’une décision. Le lien [`SUPERSEDES`](src/infrastructure/extraction/helpers/relationship.helper.ts#L46) exige deux décisions identifiées, dont une issue d’une réunion antérieure.

Je retesterais l’effort élevé sur d’autres ateliers avant de le généraliser. Les journaux de Codex CLI indiquent la configuration demandée, sans confirmation indépendante du modèle effectivement utilisé. Les durées incluent le démarrage du programme et le réseau. Ces réunions ont aussi servi à travailler le prompt.

### Que gagne-t-on à relire l’historique ?

Avec C, l’atelier de 1 142 prises de parole et les deux réunions qui le reprennent représentent **206 104 tokens, soit 56,9 % du total**. Le même atelier est lu trois fois. Pour analyser les 22 interventions de `m-003`, le modèle relit 1 196 interventions antérieures.

Même une réunion sans nouveau travail coûte cher en entrée. Sur `m-008`, B utilise 16 514 tokens dont 14 en sortie. Cette mesure inclut les instructions du CLI. Elle justifie de mesurer séparément le coût fixe d’un appel et celui de l’historique avant de réduire le contexte.

Dans un essai antérieur sur quatre réunions, ajouter des éléments historiques avait fait baisser le F1 de Bonsai de 73,2 % à 70,0 %. Le modèle retrouvait une décision sur la grille des coûts mais perdait deux engagements. J’ai donc traité la recherche du bon passage et son interprétation comme deux problèmes distincts.

- **Sélection de passages.** Sur 14 requêtes avec réponse connue, un passage pertinent figurait parmi les cinq premiers résultats dans 14 cas avec BM25, 10 avec E5 multilingue et 12 en combinant leurs classements. Chaque recherche portait sur une à trois réunions candidates. Faute de requêtes sans réponse, le test ne mesure pas les rapprochements abusifs. Il m’a orienté vers un classement lexical, au risque de manquer certaines reformulations. Le score de BM25 reste propre à cet essai, car la formule livrée diffère.
- **Relecture par un second appel.** Sur cinq transcriptions et une ancienne référence de 25 éléments, des contrôles déterministes ont fait passer le F1 de Gemma 4 12B de 78,3 % à 82,6 %. Une relecture par le modèle l’a ramené à 80,9 % et a porté le temps d’inférence sur CPU de 257 à 447 s. Sur les trois modèles locaux testés, cette passe n’a retrouvé aucune action correcte supplémentaire. J’ai préféré investir dans la validation et la revue des cas ambigus.

Les essais locaux et le comparatif A/B/C utilisent des références différentes. Leurs scores ne sont pas directement comparables.

## Un monolithe modulaire en six workspaces

Pour changer les règles de correction d’une action, je peux livrer le formulaire, le cas d’usage et la migration ensemble. Un déploiement par couche imposerait de maintenir des contrats compatibles entre plusieurs versions en circulation. Sur ce projet, le premier besoin de mise à l’échelle indépendante concerne plutôt l’extraction.

J’ai organisé les [six workspaces pnpm](pnpm-workspace.yaml) autour de trois choix.

- **Séparer le web de l’API.** Le web gère la navigation et l’état de l’écran. L’API définit le contrat HTTP. Cette séparation permet de tester les règles d’accès en appelant directement l’API à travers la passerelle, sans dépendre des boutons visibles à l’écran.
- **Un même découpage métier dans l’application et le domaine.** Les règles de clôture d’une action se trouvent dans `items` des deux côtés. L’application y regroupe les commandes, les validations et les réponses. Le domaine y définit les cas d’usage, les modèles et les opérations qu’il attend du stockage. L’annuaire, les réunions, l’extraction et les relations suivent la même organisation.
- **Un seul endroit pour assembler le tout.** L’infrastructure implémente les accès aux données et aux fournisseurs d’IA. Le workspace [`setup`](src/app.module.ts) relie les modules NestJS et choisit le transport au démarrage.

### Le trajet d’une correction

Pendant que Sophie modifie l’échéance d’une action partagée par Hugo, celui-ci peut la réattribuer ou révoquer le partage. Ce risque de concurrence explique où j’ai placé les contrôles.

| Étape | Responsabilité |
| --- | --- |
| [Web](src/presentation/web/src/components/items/item-card.tsx) et [API](src/presentation/api/controllers/items.controller.ts#L50) | Le formulaire envoie les champs modifiés et la version affichée. Le contrôleur traduit le `PATCH` en commande `items.correct.v1` et le résultat en statut HTTP. |
| [Application](src/core/application/items/handlers/items.handler.ts#L54) | Le handler valide le corps de la requête avec Zod, appelle directement le cas d’usage et transforme sa réponse. |
| [Domaine](src/core/domain/items/use-cases/correct-item.use-case.ts) | Le cas d’usage charge l’élément par son port, vérifie les droits et la version, puis demande au [modèle métier](src/core/domain/items/models/item.model.ts) si l’état obtenu est valide. Une décision ne peut pas recevoir d’échéance. |
| [Infrastructure](src/infrastructure/persistence/services/item.service.ts#L159) | La transaction verrouille la ligne, relit les droits après l’attente et [compare à nouveau la version](src/infrastructure/persistence/handlers/item.handler.ts#L96). Elle enregistre ensemble la correction, sa nouvelle version et la révision avec son auteur. |

**La version évite d’écraser une modification concurrente. Le verrou ne dure que le temps de la transaction SQL.** Si Hugo a modifié l’action entre-temps, Sophie reçoit un conflit (`409`). Si elle a perdu tout accès, elle obtient la même réponse que pour un identifiant inconnu (`404`). Un contrôle effectué uniquement à l’ouverture du formulaire laisserait passer les deux cas.

À la lecture, quand Sophie reçoit uniquement l’action, les dépendances et la proposition de changement de statut pourraient révéler le contenu d’une autre réunion. Le [mapper de l’application](src/core/application/items/mappers/item.mapper.ts) utilise la transformation Zod pour retirer ces informations de la réponse en l’absence de preuve accessible.

### Le coût du transport Redis dans un seul processus

L’application importe le domaine. Les cas d’usage et les modèles restent exécutables sans NestJS, Redis ou TypeORM. Pour joindre l’infrastructure, le domaine décrit l’opération attendue dans un port. Un [adaptateur fourni par `setup`](src/adapters/infrastructure.adapter.ts#L105) la traduit en message. Chaque côté déclare son contrat, ce qui oblige à maintenir quelques types en double. Les [tests de typage](src/messaging.spec.ts) comparent les signatures et les [tests d’architecture](test/architecture.spec.mjs#L199) contrôlent les dépendances entre workspaces.

J’ai conservé Redis comme transport CQRS par défaut pour pouvoir franchir une frontière de processus avec les mêmes messages. Une correction réussie implique trois échanges sur le bus, un pour la commande, un pour lire l’élément et un pour écrire. Dans un même processus, cela ajoute de la sérialisation, des allers-retours réseau et une cause de panne. Le [délai par défaut de 2,5 s](src/app.module.ts) s’applique à chaque message. Si la réponse se perd après la validation SQL, il faut relire la version avant de rejouer la commande.

L’intérêt de Redis dans cette topologie reste à mesurer. Pour chiffrer son coût, je comparerais à charge identique le 95ᵉ percentile des temps de réponse en mode Redis et avec [`CQRS_TRANSPORT=memory`](src/bootstrap.config.ts), séparément pour les lectures et les corrections. On peut changer de transport sans déplacer la file d’extraction ni perdre les tâches en attente, qui résident dans PostgreSQL. Le fichier Compose attend encore Redis dans les deux modes.

### PostgreSQL fait foi, Neo4j sert aux parcours

J’ai choisi l’héritage en table unique de TypeORM pour les actions et les décisions. Les deux types suivent le même mécanisme de partage et de révision. Une clé étrangère vers `items` suffit pour rattacher une [révision](src/infrastructure/persistence/entities/item-revision.entity.ts) à l’un ou l’autre. En contrepartie, la table comporte des colonnes réservées aux actions. Les [contraintes SQL](src/infrastructure/persistence/entities/item.entity.ts) interdisent une échéance, des responsables ou un statut d’exécution sur une décision. Elles exigent aussi un responsable pour confirmer une action.

PostgreSQL conserve les droits, les versions, les corrections et les liens. Je peux donc accepter une correction même si Neo4j est indisponible, sans devoir annuler une écriture dans une seconde base. La [projection Neo4j](src/infrastructure/graph/graph.service.ts#L37) distingue les nœuds `Meeting`, `Action` et `Decision`. Elle contient les identifiants, les états, les versions et les positions des preuves. Les transcriptions, les résumés et les droits restent dans PostgreSQL.

Le [graphe](src/infrastructure/graph/queries/relationship.query.ts) permet de remonter les prérequis, de repérer les tâches affectées par un retard et de suivre les décisions successives. Chaque réunion intermédiaire doit être visible. Le [domaine](src/core/domain/relationships/models/relationship-analysis.model.ts) retient un chemin visible de longueur minimale par élément. Deux actions qui dépendent du même préalable ne deviennent donc pas dépendantes l’une de l’autre.

Un [marqueur de version](src/infrastructure/graph/graph-projector.service.ts#L41) permet de regrouper les changements. Le projecteur reconstruit le graphe en une transaction et ne valide que la version lue. Si Neo4j est indisponible ou en retard, la [lecture des relations](src/infrastructure/handlers/relationship.handler.ts#L74) se replie sur PostgreSQL. Le [test de reprise](test/app.e2e-spec.mjs#L959) couvre la validation d’un lien pendant une panne du graphe.

À douze réunions, une requête récursive SQL aurait suffi. Le bénéfice de Neo4j tient ici à la formulation des parcours. La reconstruction complète impose en revanche de relire et réécrire tout le graphe, même pour un seul changement. Avant d’investir dans une projection incrémentale, je comparerais la latence des parcours avec et sans Neo4j, en tenant compte de la fréquence des modifications et du retard de projection.

## Déployer et exploiter l’application

### Une seule entrée HTTP

Le [fichier Compose](compose.yaml) lance PostgreSQL, Neo4j, Redis et un conteneur applicatif. Dans ce dernier, [un processus Node.js](src/main.ts) héberge TanStack Start, NestJS 12 avec Fastify et le projecteur du graphe. Avec le [fournisseur OpenAI](src/infrastructure/extraction/openai-extractor.service.ts) et une clé valide, ce même processus traite les extractions. Tous ces composants partagent la mémoire et redémarrent ensemble.

Seul le port web est publié sur l’interface locale. [NestJS écoute sur un port dynamique](src/presentation/api/api.module.ts) interne au conteneur. La [passerelle TanStack Start](src/presentation/web/src/server.ts) relaie les appels `/api/*` et les sondes de santé. Le navigateur conserve une seule origine. Toute personne ayant accès à l’interface peut aussi appeler ces routes directement, d’où les contrôles d’accès côté serveur.

Pour suivre une extraction, [TanStack Query](src/presentation/web/src/routes/index.tsx#L35) rafraîchit la liste toutes les 2,5 secondes tant qu’une réunion est en cours de traitement. La clé de cache inclut l’organisation et l’utilisateur. Cette solution évite de gérer des connexions persistantes. Son coût augmente avec le nombre d’onglets actifs, même lorsqu’aucun résultat ne change.

### Ce qu’un redémarrage peut modifier

L’[image Docker](Dockerfile) est construite avec le fichier de verrouillage pnpm et une révision précise des paquets CQRS. La récupération de cette dépendance Git nécessite un agent SSH pendant la construction. L’image finale contient le déploiement de `@seedext/setup` et ses dépendances de production. Elle tourne sous l’utilisateur `node`.

Au démarrage, Compose attend que les trois dépendances répondent. Avec `POSTGRES_BOOTSTRAP=true`, l’application applique les migrations TypeORM puis [importe les données de l’exercice](src/infrastructure/persistence/persistence.service.ts#L31). L’insertion d’une réunion, de ses participants, de ses partages, des prises de parole et de la tâche d’extraction se fait dans la même transaction. Une réunion déjà présente est ignorée en bloc.

Ce choix a deux conséquences. Un [redémarrage](test/app.e2e-spec.mjs#L1330) préserve les révocations et ne programme aucune nouvelle extraction pour les réunions existantes. En contrepartie, corriger une transcription dans les fichiers JSON ne mettra pas la base à jour. Pour importer des révisions de la source, il faudrait décider quelles corrections humaines conserver et quels résultats recalculer.

Avant de lancer plusieurs instances, je sortirais les migrations du démarrage des réplicas. Le point d’entrée sait déjà exécuter `db:migrate` dans un contexte NestJS dédié. Je réserverais `db:seed` aux environnements de démonstration et de test.

### Une application disponible peut avoir cessé de traiter les réunions

En développement, [`dev:codex`](src/infrastructure/codex-worker.module.ts) lance sur la machine hôte un processus qui utilise la session locale du CLI et accède à PostgreSQL. Il partage la file de travail avec l’application, sans démarrer de serveur HTTP ni de projecteur. Si je l’arrête en mode Codex, les résultats existants restent consultables et les nouvelles réunions attendent. **Les deux sondes peuvent rester au vert pendant toute cette interruption.**

| Signal | Ce qu’il permet de conclure |
| --- | --- |
| [`/health/live`](src/presentation/api/controllers/health.controller.ts) | La passerelle web peut joindre l’API privée. |
| [`/health/ready`](src/infrastructure/handlers/infrastructure-health.handler.ts) | La requête traverse le bus et vérifie PostgreSQL et Neo4j dans un délai de 1,5 s. Avec le transport Redis, une panne du bus suffit à faire échouer la sonde. |
| Âge de la plus ancienne tâche en attente et écart de version du graphe | Ces deux indicateurs restent à instrumenter pour distinguer une extraction à l’arrêt d’une projection en retard. |

Aujourd’hui, une panne de Neo4j après le démarrage fait passer la sonde de disponibilité en `503`, même si PostgreSQL continue de servir les relations. Les [tests de panne](test/app.e2e-spec.mjs#L1478) vérifient le comportement des sondes. Avant de les confier à un répartiteur de charge, je signalerais séparément la dégradation du graphe pour éviter de retirer toutes les instances du trafic lors d’une panne commune.

Si le délai d’extraction augmente alors que la latence HTTP reste stable, je chercherais d’abord à distinguer le temps d’attente en file du temps passé chez le fournisseur. Si les traitements concurrencent les requêtes interactives, **j’isolerais d’abord le processus d’extraction**. Il possède déjà un mécanisme de réservation et de reprise. Le nombre d’extractions simultanées pourrait alors suivre les quotas du fournisseur, indépendamment du nombre d’instances web.

## La prochaine expérience sur l’extraction

Je garderais le regroupement des appels quand les droits le permettent. Avant de financer une nouvelle campagne, je ferais relire les six désaccords communs sans montrer les noms des modèles. Je fixerais deux règles en priorité. Quand plusieurs personnes interviennent, quelle responsabilité veut-on leur attribuer ? Si deux livrables peuvent être terminés indépendamment, doivent-ils toujours produire deux actions ? Je conserverais les scores publiés et appliquerais cette nouvelle grille aux sorties déjà disponibles.

Je comparerais ensuite trois variantes sur des réunions inédites, avec le même modèle, le même effort et les mêmes consignes. Chaque réunion serait traitée plusieurs fois avec la transcription seule, avec tout l’historique autorisé et avec la sélection actuelle. Je ferais varier l’ordre de passage. J’inclurais des réunions sans aucun lien pertinent pour mesurer les rapprochements inventés.

Une fuite de données exclurait une configuration. Pour les autres, je compterais séparément les attributions erronées confirmées, les engagements oubliés et les faux blocages. Je mesurerais aussi le temps de correction par réunion. Envoyer toutes les actions en revue ferait artificiellement baisser le nombre de fausses confirmations aux dépens des utilisateurs. À qualité comparable, je départagerais les configurations sur la consommation et le délai avant le premier résultat exploitable.

## Vérifier les résultats

Sur une base configurée contenant les douze extractions et leurs liens, `pnpm build && pnpm start evaluate` relit les résultats sans appel au modèle. Ajouter `--strict` renvoie un code d’échec si un contrôle échoue. C’est le cas sur les deux bases évaluées.

Les durées et volumes par groupe proviennent des lignes de `extraction_attempts` dont le statut `outcome` vaut `completed`. Pour chaque groupe, j’ai additionné `input_tokens + output_tokens` et les intervalles `updated_at - started_at`, toutes étapes confondues. Une tentative peut inclure plusieurs appels au fournisseur.

Les mesures antérieures au développement sont issues des deux versions du rapport privé *Seedext | From meeting transcripts to reliable actions and decisions*. Les résultats par réunion et les analyses de sensibilité figurent dans les sections 8 et 9 de la version détaillée du 21 décembre 2026. L’évaluateur du dépôt relit les données présentes en base. Il ne reproduit ni ces 36 appels ni les versions remplacées pendant l’expérience.
