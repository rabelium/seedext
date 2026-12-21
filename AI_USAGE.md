# Comment j’ai développé Seedext avec Codex

J’ai extrait à la main les actions et les décisions des douze transcriptions. Ce relevé m’a servi de référence pour comparer plusieurs modèles et variantes de prompts. En cas de désaccord, je revenais au passage cité pour déterminer si l’erreur venait du modèle, de la consigne ou de ma propre lecture.

J’ai utilisé mes skills de conception produit pour bâtir un plan de développement, puis soumis les cas ambigus à trois agents spécialisés dans Codex (SME, Product et UX). J’ai confronté leurs propositions pour définir le comportement attendu. Par exemple, quand Inès reparle deux fois du compte rendu promis, j’ai choisi de montrer une seule action et deux points d’avancement.

J’ai écrit le socle de l’application à partir de mon starter NestJS, puis délégué à Codex l’implémentation et les tests, fonctionnalité par fonctionnalité. Les tests versionnés dans le dépôt automatisent deux consignes de mon fichier local `AGENTS.md`. Le domaine doit rester indépendant de l’infrastructure et les types des messages CQRS doivent correspondre aux signatures des handlers.

Avant chaque commit, je demandais une revue à Codex, puis je relisais les changements. Un essai au clavier a révélé une erreur de l’agent. Après consultation d’une citation, passer de « Décisions » à « Actions » avec la flèche gauche renvoyait le focus sur la carte précédente. Le correctif `1a8ab1b` efface la cible mémorisée au changement d’onglet. Le même parcours laisse désormais le focus sur « Actions ».
