# Retrouver ses engagements dans Google Calendar

Le lundi 19 octobre, Théo promet d’envoyer le planning révisé le mercredi 21. Je voudrais qu’il retrouve cette échéance là où il organise sa semaine, dans son agenda.

Je livrerais d’abord un connecteur Google Calendar. Dans la démo, 28 des 67 actions sont ouvertes, confirmées, datées et confiées à au moins un utilisateur interne ayant accès à la réunion. Elles proviennent de dix des douze réunions. Théo peut utiliser son agenda sans attendre une décision d’équipe. Avec Linear ou Jira, il faudrait aussi choisir le projet de destination et vérifier qui pourra lire le ticket.

Théo a dit « mercredi » sans préciser d’heure. Afficher 23 h 59, la valeur par défaut de Seedext, laisserait croire que l’équipe a convenu d’une heure limite. Je lui proposerais un événement sur la journée, sans bloquer de créneau. Théo validerait le titre court et la date dans un aperçu. Aucun invité, extrait ou historique ne serait transmis.

La synchronisation irait de Seedext vers l’agenda. Si l’équipe reporte l’échéance au jeudi, le même événement se déplace. Une suggestion du modèle ne suffit pas. J’enregistrerais la demande de synchronisation dans la même transaction que la correction. Avant chaque tentative, le traitement vérifierait les droits de Théo et relirait la dernière version de l’action. En cas d’échec, Théo pourrait relancer l’envoi sans créer de doublon grâce à un identifiant stable.

Pour mesurer l’adoption, je suivrais les utilisateurs qui ont ajouté une première action. Lorsqu’une autre réunion leur donne une nouvelle échéance, combien l’ajoutent aussi à leur agenda ?
