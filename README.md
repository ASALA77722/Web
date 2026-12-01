# Plateforme Pro — état du projet

> **Prototype fonctionnel, non prêt pour une commercialisation ou une mise en production.** Les paiements, les abonnements payants, l'envoi d'emails, une véritable IA et la publication de sites ne sont pas intégrés. Aucun achat ou abonnement payant n'a été souscrit pendant ce travail. Les tarifs affichés sont des hypothèses, pas des offres achetables.

## A. Audit initial

Le dépôt initial, à la révision `37fb50e`, ne contenait qu'un README et aucun code applicatif, base de données, route ou intégration. Il n'y avait donc pas de fonctionnalité ou de donnée existante à conserver. La nouvelle application utilise Node.js 22, Express 5 et SQLite via `node:sqlite` (API encore expérimentale dans Node 22), sans service payant. Avant une mise à jour, sauvegarder la base ; des migrations additives créent les tables et colonnes manquantes au démarrage.

## B. Modifications réalisées

- Site public, navigation, présentation, tarifs indicatifs, FAQ, contact, pages sectorielles, textes légaux à compléter, sitemap et robots.
- Inscription, connexion, sessions, séparation des rôles, espace utilisateur et administration.
- Configurateur de projet en 12 étapes, stockage SQLite, reprise et demande de devis ; estimation basée sur des tarifs administrables.
- Éditeur de sections : texte, couleur, police, image HTTPS, bouton/lien, ordre, aperçu, historique et export HTML ; CRM simple, documents texte, devis/factures rudimentaires, catalogue et outils de texte locaux.
- Réservations : services, plages hebdomadaires et lien public activable, créneaux UTC, demandes et protection contre les chevauchements ; sans notification ni paiement.
- Simulateur financier avec quantités, tarifs, commissions hypothétiques, coûts et remboursements modifiables.
- Vue d'administration des utilisateurs, demandes de sites détaillées et leur statut, tarifs, dépenses, partenaires et support ; simulateur indicatif.
- Projets internes et tâches, modification de contacts et de produits, échange de messages de support dans l’espace client, export JSON des données et suppression du compte avec confirmation par mot de passe.
- Interface responsive avec thème clair/sombre, menu mobile et CSS local.

## C. Fonctions effectivement vérifiées

Les tests automatisés exercent les routes publiques et privées principales, inscription et connexion de deux comptes, refus de l'administration à un utilisateur ordinaire, refus d'une origine tierce, les 12 étapes du configurateur, reprise et enregistrement, création et modification des sections, annuler/rétablir, ordre, export HTML et isolation entre utilisateurs, création d'un client et d'un produit, création et téléchargement d'un devis et protection du téléchargement, saisie et demandes publiques de réservation, contrôle de chevauchement et requêtes simultanées, génération d'un modèle de texte, création d'une demande et échanges de support, projets et tâches avec isolation entre comptes, administration et gel des demandes de sites, modification de contacts et produits, export et suppression de compte, simulation financière, validation des tarifs et des données, et refus des achats et de la réinitialisation non configurés. Les résultats ne constituent pas une validation exhaustive de chaque bouton ni une garantie de sécurité ou de conformité.

## D. Fonctions incomplètes et limites

- **Site et configurateur** : l'inscription est requise avant l'enregistrement ; certaines étapes ne sont pas complètement validées. Les six styles sont des indications, pas des modèles de sites exploitables. Il manque des aperçus de modèles, la sauvegarde automatique, l’hébergement des médias, une galerie, une édition multipage et la publication réelle. L’export HTML est une seule page ; les images restent hébergées à leurs URL HTTPS. L’historique conserve les 30 dernières modifications en base. Les estimations doivent être revues avant tout engagement ; le coût de production et la rentabilité ne sont pas calculés.
- **Commerce** : les demandes de site sont des demandes manuelles, pas des paiements ; aucune prestation n'est livrée automatiquement. Les abonnements, achats de crédits et maintenance sont bloqués ; annulation, renouvellement, remboursements et quotas par offre manquent. Le catalogue et les commandes sont internes, sans vitrine publique, livraison ou paiement.
- **Gestion** : CRM, réservations et documents sont partiels ; pas de calendrier visuel, de gestion des fuseaux locaux ou d’envoi de notifications ; le module de réservation affiche uniquement des créneaux UTC, avec une plage par jour. La gestion des projets et tâches et l’envoi de devis restent incomplets. Les documents de devis et factures sont de simples fichiers texte : ils ne garantissent pas les obligations légales ou comptables. Ne pas les utiliser comme facturation conforme sans vérification et développement complémentaires.
- **Outils de texte** : modèles déterministes locaux, **pas une intelligence artificielle** ; un crédit par génération, sans API externe. Les achats de crédits sont désactivés.
- **Studio** : éditeur Canvas et export PNG implémentés mais pas validés dans un navigateur lors de cette intervention ; il ne s'agit pas d'un studio graphique complet.
- **Partenaires** : catalogue administrable uniquement ; pas de contrats, suivi de transactions, commissions acquises, règlement, litiges ou programme de parrainage fonctionnel.
- **Finances** : saisie de dépenses et confirmations manuelles ; les nouvelles demandes de sites ne créent plus d’achat. Les anciennes entrées ne sont pas modifiées automatiquement : vérifier les données historiques avant usage. Les demandes en attente ne sont pas du chiffre d'affaires facturé. Le solde indicatif n'est pas un bénéfice net. Pas de rapprochement bancaire, facturation, taxes, MRR/ARR, suivi des commissions ou calcul de marge fiable. Ne pas utiliser ces écrans comme comptabilité.
- **Support et RGPD** : échanges textuels dans l'application uniquement, sans email ni pièce jointe. L'export JSON couvre les données rattachées au compte, sans garantir la portabilité de toutes les données hors compte. La suppression du compte est disponible mais les obligations de conservation et l'effacement complet doivent être audités. Les mentions légales et conditions sont des ébauches à compléter et faire valider.
- **Croissance** : pas de suivi d'acquisition, d'automatisation, de recommandations opérationnelles ni de comparaison de prix concurrentielle vérifiée ; aucune donnée de marché externe n'a été validée ici. Une comparaison devra relever source, date, devise, périodicité, limites et frais pour des offres réellement comparables.

## E. Intégrations externes manquantes

Il faut développer et tester les intégrations avant de les activer : prestataire de paiement (compte, clés, webhooks vérifiés, mode test et contrats), service d'email (compte, domaine et authentification), fournisseur IA éventuel (accord, clés et suivi des coûts), hébergement de sites et sauvegardes, ainsi que contrats et conditions des partenaires. La présence d'une clé ne suffit pas : aucun adaptateur de ces services n'est actuellement implémenté. Aucune clé ne doit être saisie dans les réglages ou versionnée.

## F. Tarification

Les valeurs initiales sont définies dans `db.js` et stockées dans la table `pricing`. L'administrateur peut les modifier à `/admin/tarifs`, y compris les prix des sites, options du configurateur, plans, packs et taux indicatifs. La page ne garantit ni marge ni disponibilité ; les quotas ne sont pas administrables et les offres payantes sont bloquées. Un changement dans les valeurs par défaut ne remplace pas une valeur déjà stockée.

## G. Sécurité

Mots de passe hachés avec scrypt et sel ; identifiants de session aléatoires stockés en base, cookie signé HttpOnly/SameSite, `Secure` lorsque `BASE_URL` est HTTPS ; rôles serveur et vérification de propriété sur les sections et téléchargements testés ; contrôle d'origine des POST, limitation locale des tentatives sensibles, échappement HTML et quelques en-têtes de sécurité. La récupération de mot de passe est désactivée plutôt que de divulguer un jeton. En production un secret de session long et `BASE_URL` HTTPS sont exigés.

Ces protections sont une base seulement : audit de sécurité indépendant, tests d'accès sur toutes les routes, validation serveur complète, protection anti-abus distribuée, rotation/révocation des sessions, sauvegardes chiffrées, gestion des secrets, journalisation et conformité RGPD restent nécessaires. Le limiteur en mémoire ne convient pas à plusieurs instances et SQLite ne constitue pas à lui seul une architecture haute disponibilité.

## H. Tests

- `npm test` : tests d'intégration HTTP automatisés réussis sur une base temporaire isolée.
- `node --check` : fichiers serveur, base, éditeur, réservations, utilitaires, vues et scripts client sans erreur de syntaxe.
- Migration additive automatisée (`tests/migration.js`) sur une ancienne base SQLite : conservation d’un devis et d’une section, annulation après migration.
- `npm audit --omit=dev` : aucune vulnérabilité signalée à l'exécution de la commande.
- Non effectués : revue exhaustive des boutons et routes, tests réels sur iPhone/Android ou navigateur desktop, console, accessibilité, charge, paiement test, export PNG et intégrations externes. Le responsive est défini en CSS mais n'est pas certifié sur appareils réels.

## I. Lancement et déploiement

Prérequis : Node.js 22 avec `node:sqlite`. En local :

```sh
npm ci
npm test
npm start
```

Ouvrir `http://localhost:3000`. La base locale `data.db` est créée au premier démarrage et ignorée par Git. Le fichier `.env.example` documente les variables, mais **n'est pas chargé automatiquement** : les exporter dans le shell ou utiliser le mécanisme de l'hébergeur. Pour créer le premier administrateur, fournir `ADMIN_EMAIL` et `ADMIN_PASSWORD` avant le premier lancement ; aucun compte administrateur par défaut n'est créé. Ne pas partager ces valeurs ni les placer dans Git.

Avant un déploiement public : terminer les points de sécurité et de conformité ci-dessus, choisir une infrastructure autorisée avec HTTPS et stockage persistant sauvegardé, définir un `SESSION_SECRET` aléatoire d'au moins 32 caractères, `BASE_URL` avec l'URL HTTPS publique et `NODE_ENV=production`. Protéger les données et le fichier SQLite, tester la restauration et documenter les coûts ; ne pas supposer qu'un hébergement gratuit est permanent. Le serveur écoute sur `0.0.0.0` et le port `PORT`.

## J. Prochaines priorités

1. Sécurité et conformité : audit des permissions de toutes les routes, validation serveur, sessions, CSRF, sauvegardes, confidentialité, mentions légales et tests navigateur/mobile.
2. Fiabiliser le configurateur, la gestion des demandes et l'éditeur ; réaliser un parcours de devis réellement exploitable sans prétendre facturer automatiquement.
3. Développer et tester un prestataire de paiement en environnement test, webhooks idempotents, annulation et suivi des transactions avant toute ouverture commerciale.
4. Compléter CRM, facturation conforme après expertise, réservations et catalogue selon les besoins prioritaires réels.
5. Ajouter uniquement après validation : IA avec suivi des coûts, email et notifications, publication de sites, partenaires contractuels, commissions réelles et mesure d'acquisition.
