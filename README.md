# Plateforme Pro — état du projet

> **Prototype fonctionnel, non prêt pour une commercialisation ou une mise en production.** Les paiements réels, les abonnements payants, une véritable IA et la publication de sites ne sont pas intégrés. Un parcours Stripe strictement en mode test et l’envoi SMTP pour la récupération de compte sont préparés, mais aucun fournisseur externe n’a été configuré ni testé. Aucun achat ou abonnement payant n'a été souscrit pendant ce travail. Les tarifs affichés sont des hypothèses, pas des offres achetables.

## Regarder la démo sur Render (facultatif)

[Créer la démo temporaire sur Render](https://render.com/deploy?repo=https://github.com/ASALA77722/Web/tree/arena/add5dc37-web)

Ce bouton ouvre une création de service à approuver dans votre propre compte Render. Vérifiez avant de confirmer que l'offre indiquée est **Free** et sans frais ; ne poursuivez pas en cas de tarif. La démo est configurée avec un avertissement, une clé de session générée automatiquement et un accès invité sans mot de passe : chaque navigateur reçoit sa propre session, sans droits administrateur. La session et ses données ne peuvent pas être récupérées après leur disparition ; le mode invité est désactivé si `DEMO_EPHEMERAL` est désactivé. Après déploiement, ouvrez l'URL HTTPS en `onrender.com` affichée par Render. Le fichier `render.yaml` est réservé à une démonstration : la base SQLite est éphémère et ses comptes, demandes et données peuvent disparaître lors d’une mise en veille, d’un redémarrage ou d’un redéploiement. **Ne saisissez aucune donnée réelle, n'accueillez pas de clients et n'utilisez pas cette démo en production.** L'administrateur, SMTP et les paiements ne sont pas préconfigurés. La configuration et l’accès invité sont testés localement en simulant les variables Render ; l’accès invité a été vérifié sur le service Render de démonstration, sans garantie de persistance. Les déploiements automatiques sont désactivés ; un futur changement nécessite un déploiement manuel dans Render : service → Manual Deploy → Deploy latest commit. Vérifier que le service utilise bien la branche `arena/add5dc37-web`.

## A. Audit initial

Express, SQLite, Nodemailer et le SDK Stripe sont les dépendances principales de la version actuelle. Le dépôt initial, à la révision `37fb50e`, ne contenait qu'un README et aucun code applicatif, base de données, route ou intégration. Il n'y avait donc pas de fonctionnalité ou de donnée existante à conserver. La nouvelle application utilise Node.js 22, Express 5 et SQLite via `node:sqlite` (API encore expérimentale dans Node 22), sans service payant. Un délai SQLite de 5 secondes aide à absorber les courts conflits d’écriture ; cela ne garantit pas une architecture multi-instance ni la haute disponibilité. Avant une mise à jour, sauvegarder la base ; des migrations additives créent les tables et colonnes manquantes au démarrage.

## B. Modifications réalisées

- Site public, navigation, présentation, tarifs indicatifs et disponibilité des services, comparateur des bases de site selon le budget, FAQ, contact, pages sectorielles, textes légaux à compléter, sitemap et robots.
- Inscription, connexion et déconnexion par POST, sessions, changement de mot de passe, récupération via SMTP optionnel, journal d’événements minimal, rôles, espace utilisateur et administration.
- Configurateur de projet en 12 étapes, stockage SQLite, reprise à la dernière étape atteinte et demande de devis ; estimation basée sur des tarifs administrables. Passeport privé accessible depuis les projets : préparation déclarative, calcul détaillé et plan d’action déterministe selon l’activité et l’objectif, téléchargeable en texte.
- Éditeur de sections : texte, couleur, police, image HTTPS, bouton/lien, ordre, aperçu, historique et export HTML ; CRM simple, documents texte, brouillons de devis détaillés, projets de facture détaillés non émis, catalogue et outils de texte locaux.
- Réservations : services modifiables, plages hebdomadaires et lien public activable, créneaux UTC, demandes avec téléphone/message facultatifs, gestion privée structurée avec recherche, édition et statuts contrôlés ; sans notification ni paiement.
- Simulateur financier avec quantités, tarifs, commissions hypothétiques, coûts et remboursements modifiables ; calculateur administratif de repère de prix à partir des coûts saisis.
- Parcours Stripe **exclusivement de test** pour une offre fictive de site, webhook signé et idempotent, données séparées des revenus réels.
- Sauvegardes SQLite cohérentes, dont une option chiffrée et restaurable ; fichier Docker et configuration Render de démo préparés (ni Docker ni Render réel testés ici).
- Vue d'administration des utilisateurs, demandes de sites détaillées et leur statut, tarifs, dépenses, partenaires et support ; simulateur indicatif.
- Projets internes et tâches, recherche de contacts, suivi manuel des actions et dates dans le CRM et le tableau de bord, modification de produits, échange de messages de support dans l’espace client, export JSON des données et suppression du compte avec confirmation par mot de passe.
- Interface responsive avec thème clair/sombre, menu mobile et CSS local.

### Animations contextuelles

Un ciel étoilé et des étoiles filantes accompagnent toutes les pages, derrière les contenus, avec un fond sombre animé (lumières, lignes orbitales et sculpture de l’accueil) ; les sections apparaissent progressivement sans masquer le contenu en l’absence de JavaScript. L’accueil anime aussi des objets liés aux sites, clients, projets et outils, ainsi que des pièces décoratives. Une scène de pièces accompagne les tarifs ; un jeton réagit lorsque l’estimation du configurateur change. Les 12 étapes du configurateur possèdent chacune une scène vectorielle ; certains choix changent l’objet présenté et la couleur principale se reflète dans la scène. Les rubriques de l’espace disposent elles aussi de pictogrammes animés adaptés. Ces éléments sont purement décoratifs : ils ne montrent pas des données ou des actions réelles.

Le bouton de pause dans l’en-tête arrête les mouvements et mémorise le choix dans le navigateur. Le réglage système « mouvement réduit » les désactive également. Les scènes hors écran sont mises en pause lorsque le navigateur prend en charge IntersectionObserver ; les mouvements de fond se mettent également en pause lorsque l’onglet est masqué. Le contenu reste visible sans JavaScript. Les tarifs et les sauvegardes ne sont pas modifiés par ces animations.

### Brouillons de devis détaillés (France)

Depuis Devis, le formulaire permet de saisir l’émetteur (SIREN à neuf chiffres, adresse et TVA si applicable), le client, les dates, les conditions et jusqu’à 20 lignes. Les anciens brouillons restent consultables et téléchargeables. Le calcul se fait au serveur en entiers : chaque montant HT est arrondi au centime par ligne, puis la TVA est arrondie au centime par taux sur les bases correspondantes. Taux proposés : 0 %, 2,1 %, 5,5 %, 10 % et 20 % ; la franchise en base impose des lignes à 0 % et ajoute la mention de l’article 293 B du CGI. Le professionnel doit choisir lui-même son régime et les taux pertinents.

Le **profil de devis** facultatif enregistre, pour chaque compte, des valeurs proposées aux nouveaux brouillons : coordonnées de l’émetteur, régime de TVA et conditions. En franchise, les nouvelles lignes sont initialisées à 0 %. Ces valeurs restent modifiables et doivent être vérifiées pour chaque devis ; elles ne sont pas automatiquement recopiées dans les devis existants ou les versions partagées. Effacer le profil ne supprime pas les documents. Le profil figure dans l’export du compte et est supprimé avec celui-ci ; la sauvegarde SQLite le contient également. Les champs du profil ne vérifient pas la réalité du SIREN ni l’éligibilité au régime fiscal.

Le total HT, la TVA et le total TTC peuvent être prévisualisés en direct grâce au même calcul serveur, **sans enregistrer le devis** ; il faut cliquer sur « Enregistrer » pour sauvegarder. Les lignes peuvent être ajoutées et supprimées ; sans JavaScript, cinq lignes restent disponibles et le total apparaît après enregistrement. En cas d’erreur de validation, le formulaire conserve les saisies. Si deux onglets modifient le même devis, ou si le document est partagé entre-temps, la modification périmée est refusée et les saisies sont affichées pour être recopiées ; elles ne sont pas enregistrées automatiquement.

La liste des devis permet de rechercher un numéro, un objet ou un client (sans tenir compte des accents), de filtrer par statut interne et date de validité, puis de naviguer par pages de 20. Les dates sont comparées au jour UTC : le jour indiqué n’est considéré dépassé qu’à partir du lendemain. Les anciens devis ou dates illisibles apparaissent avec une validité inconnue. Cette indication ne détermine pas les effets juridiques du devis ; aucun rappel ou message n’est envoyé automatiquement. La recherche fonctionne sans JavaScript et ne porte que sur les devis du compte connecté. Elle charge actuellement tous les devis de ce compte avant filtrage ; une adaptation sera nécessaire pour de gros volumes.

Depuis une fiche de contact, « Préparer un devis » reprend uniquement son nom dans un nouveau brouillon, avec le profil de devis s’il existe. L’adresse et, si nécessaire, la raison sociale sont à renseigner ou corriger. Le devis conserve ses propres champs : la fiche client et le document ne sont pas synchronisés.

Les nouveaux brouillons ont un aperçu privé imprimable (enregistrement PDF possible depuis le navigateur), une édition avant changement de statut et une duplication. Le statut est manuel ou mis à jour après une réponse par lien ; il ne démontre ni l’identité du client ni un paiement. Marquer un devis envoyé ou accepté bloque sa modification ; une copie reste possible. Les modifications et statuts sont isolés par compte. Les champs sont des instantanés, non une synchronisation avec les fiches clients.

Une fonction **expérimentale** crée à la demande un lien confidentiel vers un instantané figé du brouillon, révocable, valable au plus 30 jours et jamais au-delà de la date de validité (UTC). Il est affiché une seule fois : l’ouvrir et copier son adresse dans le navigateur, puis la transmettre manuellement par un canal sûr. Toute personne en possession du lien peut lire le devis et répondre ; aucun email n’est envoyé, aucune identité n’est vérifiée et le lien peut apparaître dans l’historique du navigateur ou les journaux d’un proxy. Le secret aléatoire est uniquement conservé sous forme de condensat dans SQLite ; le partage renvoie les en-têtes `no-store`, `strict-origin` (sans chemin du lien dans le Referer) et `noindex`. L’instantané est verrouillé pendant la validité du lien ; le révoquer avant modification ou dupliquer. La réponse enregistre le nom déclaré et l’heure UTC une seule fois et met le statut à « accepté » ; ce n’est pas une signature électronique certifiée ni une preuve d’identité. Une réponse peut avoir des conséquences contractuelles : faire valider le parcours et les documents par un professionnel du droit avant usage. L’historique permet d’ouvrir et d’imprimer chaque version réellement partagée, avec la réponse déclarée lorsqu’elle existe, même après révocation ou modification du brouillon. Ce relevé n’authentifie pas le déclarant et ne constitue pas un service de preuve certifié. L’export du compte inclut les réponses mais pas les condensats de jetons ; supprimer le compte supprime aussi les liens et réponses, sous réserve des éventuelles obligations légales de conservation.

Ce n’est **pas un service de devis ou facturation certifié** : des mentions et règles supplémentaires dépendent du secteur, du type de client et du régime fiscal. La validité du SIREN, l’admissibilité aux taux et la conformité ne sont pas vérifiées automatiquement ; l’aperçu reste explicitement marqué « brouillon ». Aucune facturation électronique, transmission automatique, signature certifiée ou émission automatique n’est intégrée. Les factures ne sont pas encore refondues. Voir [les indications officielles sur les devis et les exigences sectorielles](https://www.service-public.fr/particuliers/vosdroits/F31144), et demander une validation professionnelle avant utilisation. La démo Render utilise toujours une base éphémère : aucune donnée de client réel.

### Refonte visuelle et estimation progressive

L’accueil, les catégories de tarifs, les composants partagés et l’espace utilisateur utilisent une identité sombre. Le fond sculptural de l’accueil et l’illustration atmosphérique sont générés ; l’extrait du configurateur est une capture d’une interface réelle avec un choix fictif. Space Grotesk et DM Sans sont hébergées localement avec leurs licences SIL OFL dans `public/fonts/`, sans requête vers un service de polices. Les compteurs de la vue d’ensemble utilisent les données du compte et mènent aux rubriques correspondantes. Le dossier `comparaison-visuelle/` contient les captures avant/après de la première refonte, ordinateur et mobile.

Le configurateur conserve ses 12 étapes. Dès le choix d’un type, un encart présente le montant indicatif ; les changements de type, de pages et de fonctionnalités déclenchent un calcul en direct auprès du serveur **sans enregistrer les modifications**. Le calcul réutilise le moteur et les tarifs administrables de la demande. Le détail s’ouvre sans quitter le formulaire ; les montants non calculés (fonctionnalités sans tarif, rédaction, frais externes et TVA) restent à confirmer. Les directions graphiques n’ajoutent pas de supplément automatiquement, sans garantie de périmètre gratuit. La sauvegarde reste effectuée par Continuer ; Retour ou quitter la page ne l’effectue pas. Si JavaScript est désactivé ou l’aperçu indisponible, le formulaire et le récapitulatif serveur restent utilisables après enregistrement. Les étapes chargent toujours une nouvelle page.

### Projets de facture détaillés (France, non émis)

Depuis Factures, « Préparer un projet de facture » reprend le même moteur de calcul que les devis : émetteur, client, date envisagée, échéance envisagée, date de prestation ou de livraison si applicable, référence de devis facultative, conditions et jusqu’à 20 lignes avec TVA par ligne. Les anciens brouillons texte restent consultables et téléchargeables ; l’ancien formulaire reste accessible dans un bloc replié. Un projet détaillé reçoit une référence interne `PF-…`, **pas un numéro légal de facture** : aucun document n’est émis, transmis, numéroté légalement ni marqué payé. Le statut de paiement est refusé pour ces projets ; seul un brouillon interne est enregistré.

Le formulaire peut être prérempli par le profil de devis du compte, ou depuis un devis détaillé du même compte via « Préparer un projet de facture » : seules les coordonnées, les lignes et la référence du devis sont recopiées, sans synchronisation ultérieure. L’aperçu imprimable indique « PROJET DE FACTURE — NON ÉMIS » et rappelle qu’aucune facturation électronique n’est intégrée. L’édition utilise un contrôle de version : en cas de conflit, les saisies sont conservées à l’écran mais rien n’est enregistré. La duplication crée une nouvelle référence interne avec le même contenu. Ces projets sont isolés par compte, inclus dans la sauvegarde SQLite et ne doivent pas être utilisés pour facturer sans expertise, numérotation légale, mentions adaptées et facturation électronique conforme.

### Réservations structurées (UTC)

Depuis Réservations, le formulaire principal utilise les services configurés dans Disponibilités : la durée vient du service, la date doit être future (jusqu’à 365 jours pour la saisie privée, 90 jours pour le lien public) et l’heure un multiple de 15 minutes. Le téléphone et le message sont facultatifs. L’ancien formulaire libre reste accessible dans un bloc replié pour compatibilité ; les anciennes réservations sont conservées telles quelles.

La liste permet de rechercher un service, un client, un email ou un téléphone (sans tenir compte des accents), de filtrer par statut et par période (à venir, passées, date inconnue, comparées au jour UTC), puis de paginer par 20. Les réservations à venir sont affichées en premier. La page de détail permet de modifier le service, le client, les coordonnées, la date, l’heure et les notes, avec vérification transactionnelle du chevauchement hors de la réservation elle-même. Les statuts suivent des transitions contrôlées : en attente → confirmée/refusée/annulée, confirmée → annulée ; refusée et annulée sont finales. La confirmation revérifie le chevauchement. Les services peuvent être renommés, leur durée modifiée, activés/désactivés, et supprimés uniquement s’ils n’ont aucune réservation. Le lien public accepte désormais un téléphone et un message facultatifs, visibles uniquement dans l’espace privé. Aucune notification, conversion de fuseau ni paiement n’est intégré : tous les horaires restent en UTC.

## C. Fonctions effectivement vérifiées

La refonte a été parcourue localement sous Chromium headless en 1 440, 768, 390 et 320 pixels de largeur : accueil, tarifs, 15 rubriques, navigation, choix de pages/options, estimation en direct et 12 étapes jusqu’à l’envoi. Aucun débordement horizontal n’a été constaté sur ces parcours. Ce ne sont pas des essais sur appareils physiques et ils ne couvrent pas tous les boutons.

Les tests automatisés exercent les routes publiques et privées principales, inscription et connexion de deux comptes, refus de l'administration à un utilisateur ordinaire, refus d'une origine tierce, les 12 étapes du configurateur, reprise, déconnexion/reconnexion, redémarrage local, sauvegarde et restauration sur une nouvelle base, isolation de deux comptes, envoi concurrent avec modification ou suppression sur deux processus SQLite locaux, création et modification des sections, annuler/rétablir, ordre, export HTML et isolation entre utilisateurs, création d'un client et d'un produit, création et téléchargement d'un devis, protection du téléchargement, partage révocable, expiration et réponse unique, saisie et demandes publiques de réservation, contrôle de chevauchement et requêtes simultanées, génération d'un modèle de texte, création d'une demande et échanges de support, projets et tâches avec isolation entre comptes, administration et gel des demandes de sites, modification de contacts et produits, export et suppression de compte, simulation financière, validation des tarifs et des données, refus des achats et de la réinitialisation non configurés, changement de mot de passe et révocation des sessions, ainsi que les parcours de récupération SMTP et paiement Stripe test auprès de serveurs locaux factices. Les résultats ne constituent pas une validation exhaustive de chaque bouton ni une garantie de sécurité ou de conformité.

## D. Fonctions incomplètes et limites

- **Site et configurateur** : l'inscription est requise avant l'enregistrement ; certaines étapes ne sont pas complètement validées. Les réponses sont enregistrées en cliquant sur Continuer, pas au fil de la saisie ; le bouton Retour ne sauvegarde pas les changements en cours. La reprise indique l’étape la plus avancée enregistrée, sans certifier que toutes les étapes précédentes ont été complétées ; les anciens brouillons reviennent à l’étape 1 après migration. Les six styles sont des indications, pas des modèles de sites exploitables. Il manque des aperçus de modèles, la sauvegarde automatique, l’hébergement des médias, une galerie, une édition multipage et la publication réelle. L’export HTML est une seule page ; les images restent hébergées à leurs URL HTTPS. L’historique conserve les 30 dernières modifications en base. Les estimations doivent être revues avant tout engagement ; le coût de production et la rentabilité ne sont pas calculés.
- **Commerce** : la commande interne décrémente désormais le stock dans la même transaction que son enregistrement ; les conflits courts d’écriture attendent jusqu’à 5 secondes. Les demandes de site sont des demandes manuelles, pas des paiements ; aucune prestation n'est livrée automatiquement. Un parcours Stripe limité aux clés de test existe, mais aucun paiement réel n’est possible et il n’a pas été validé auprès de Stripe. Les abonnements, achats de crédits et maintenance sont bloqués ; annulation, renouvellement, remboursements et quotas par offre manquent. Le catalogue et les commandes sont internes, sans vitrine publique, livraison ou paiement.
- **Gestion** : CRM, réservations et documents sont partiels ; pas de calendrier visuel, de gestion des fuseaux locaux ou d’envoi de notifications ; le module de réservation affiche uniquement des créneaux UTC, avec une seule plage par jour. La gestion des projets et tâches et le partage de devis restent incomplets ; les liens sont transmis manuellement et les réponses ne vérifient pas l’identité. Les anciens devis et les anciennes factures restent de simples fichiers texte ; les nouveaux devis et les projets de facture disposent d’un aperçu imprimable. Aucun de ces documents ne garantit les obligations légales ou comptables. Ne pas les utiliser comme facturation conforme sans vérification et développement complémentaires.
- **Outils de texte** : modèles déterministes locaux, **pas une intelligence artificielle** ; un crédit par génération, sans API externe. Les achats de crédits sont désactivés.
- **Studio** : éditeur Canvas et export PNG implémentés mais pas validés dans un navigateur lors de cette intervention ; il ne s'agit pas d'un studio graphique complet.
- **Partenaires** : catalogue administrable uniquement ; pas de contrats, suivi de transactions, commissions acquises, règlement, litiges ou programme de parrainage fonctionnel.
- **Finances** : saisie de dépenses et confirmations manuelles ; les nouvelles demandes de sites ne créent plus d’achat. Les anciennes entrées ne sont pas modifiées automatiquement : vérifier les données historiques avant usage. Les demandes en attente ne sont pas du chiffre d'affaires facturé. Le solde indicatif n'est pas un bénéfice net. Pas de rapprochement bancaire, facturation, taxes, MRR/ARR, suivi des commissions ou calcul de marge fiable. Ne pas utiliser ces écrans comme comptabilité.
- **Support et RGPD** : échanges textuels dans l'application uniquement, sans email ni pièce jointe. L'export JSON couvre les données rattachées au compte, sans garantir la portabilité de toutes les données hors compte. La suppression du compte est disponible mais les obligations de conservation et l'effacement complet doivent être audités. Les mentions légales et conditions sont des ébauches à compléter et faire valider.
- **Croissance** : pas de suivi d'acquisition, d'automatisation, de recommandations opérationnelles ni de comparaison de prix concurrentielle vérifiée ; aucune donnée de marché externe n'a été validée ici. Une comparaison devra relever source, date, devise, périodicité, limites et frais pour des offres réellement comparables.

Les suivis clients sont manuels, affichés selon la date UTC ; aucun email ni rappel automatique n’est envoyé. Le comparateur de budget ne couvre que les prix de base des sites, sans options ni frais de tiers, et ne garantit pas que le devis final restera dans le budget. Les tarifs existants n’ont pas été réduits automatiquement : une politique de prix nécessite de connaître les coûts et la marge.

Le passeport utilise uniquement les réponses enregistrées, sans IA ni service externe. La liste indique les informations déclarées et ne mesure pas la qualité du projet. Ce document ne constitue pas un audit, une garantie de résultat ou un devis définitif. Les options non tarifées peuvent demander un devis complémentaire ; les frais de tiers et la TVA restent à confirmer. Le téléchargement est un fichier texte, pas un PDF. Les projets antérieurs gardent leur estimation enregistrée mais ne disposent pas de son détail historique.

### État des 15 rubriques

| Rubrique | État actuel et limite principale |
| --- | --- |
| Vue d’ensemble | Indicateurs et raccourcis ; pas de reporting financier certifié. |
| Projets de site | Brouillons, demandes, passeport et éditeur/export ; pas de publication réelle. |
| Projets et tâches | Création et suivi simples ; gestion collaborative incomplète. |
| Clients | Contacts et rappels manuels ; pas de synchronisation ou notification. |
| Devis | Documents et statuts internes ; envoi et conformité non garantis. |
| Factures | Projets détaillés non émis et anciens brouillons texte ; pas de facturation conforme, d’émission ni de comptabilité. |
| Réservations | Demandes publiques et gestion privée structurée en UTC ; sans notifications, fuseaux locaux ni paiement. |
| Boutique | Catalogue et commandes internes ; pas de vitrine ni paiement. |
| Outils de texte | Modèles locaux et crédits internes ; aucune IA externe. |
| Studio | Canvas et export PNG ; pas de validation navigateur complète. |
| Documents | Documents texte simples ; pas de conformité garantie. |
| Abonnement | Présentation des offres ; achat, renouvellement et annulation non intégrés. |
| Commandes | Historique interne ; ne prouve pas un encaissement. |
| Assistance | Échanges de messages dans l’espace ; pas d’email ou de pièces jointes. |
| Paramètres | Mot de passe, export et suppression ; conformité et conservation à auditer. |

Le menu de l’espace est repliable sur mobile, et reste ouvert sans JavaScript. Un test sur appareils réels et des essais d’accessibilité restent nécessaires.

## E. Intégrations externes manquantes

SMTP est implémenté uniquement pour la récupération de mot de passe, et Stripe uniquement pour un paiement **fictif de test** ; ils ont été testés avec des serveurs locaux simulés, pas avec de vrais fournisseurs. Il manque les comptes, la configuration, les tests de bout en bout réels et la validation contractuelle. Les clés Stripe live sont rejetées : paiement réel, abonnements, remboursements et renouvellements restent à développer. Il manque également un fournisseur IA éventuel, la publication de sites, les sauvegardes hors site et les contrats partenaires. Ne pas versionner les secrets ni les saisir dans l’interface.

## F. Tarification

Les valeurs initiales sont définies dans `db.js` et stockées dans la table `pricing`. L'administrateur peut les modifier à `/admin/tarifs`, y compris les prix des sites, options du configurateur, plans, packs et taux indicatifs. La page ne garantit ni marge ni disponibilité ; les quotas ne sont pas administrables et les offres payantes sont bloquées. Un changement dans les valeurs par défaut ne remplace pas une valeur déjà stockée. Le passeport d’un brouillon utilise les tarifs actuels ; à l’envoi de la demande, total et détail sont sauvegardés ensemble et ne changent pas lorsque les tarifs évoluent. Les options tarifées sont ajoutées au prix de base ; leurs inclusions doivent être confirmées. Le calculateur `/admin/prix-juste` estime un prix à partir du temps, du coût horaire, des coûts directs et d’une marge brute saisie ; il ne modifie pas les tarifs et ne calcule pas le bénéfice net, la TVA, les impôts ou les frais non saisis. Les prix restent des hypothèses et leur compétitivité n’a pas été vérifiée.

## G. Sécurité

Mots de passe hachés avec scrypt et sel ; identifiants de session aléatoires stockés en base, cookie signé HttpOnly/SameSite, `Secure` lorsque `BASE_URL` est HTTPS ; rôles serveur et vérification de propriété sur les sections et téléchargements testés ; contrôle d'origine des POST, limitation locale des tentatives sensibles, échappement HTML et quelques en-têtes de sécurité. La récupération SMTP est désactivée par défaut ; lorsqu’elle est configurée, le lien est à usage unique, expire après 30 minutes, seul le condensat est enregistré et les sessions sont révoquées après changement. Un journal minimal enregistre certains événements sans mot de passe ni jeton. En production un secret de session long et `BASE_URL` HTTPS sont exigés. Hors démo, `DB_PATH` doit être absolu ; ce contrôle ne prouve pas que le disque est persistant, chiffré ni sauvegardé. Une nouvelle base est créée en mode 0600 sur les systèmes qui appliquent ces permissions ; les permissions d’une base existante ne sont pas modifiées.

Ces protections sont une base seulement : audit de sécurité indépendant, tests d'accès sur toutes les routes, validation serveur complète, protection anti-abus distribuée, sauvegardes chiffrées hors site, gestion des secrets, journalisation exhaustive et conformité RGPD restent nécessaires. Le limiteur en mémoire ne convient pas à plusieurs instances et SQLite ne constitue pas à lui seul une architecture haute disponibilité.

## H. Tests

- `npm test` : campagne reproductible de 2 000 estimations, formulaires mal formés, isolation et requêtes simultanées sur deux processus (stock et crédits), panne simulée et retour arrière transactionnel du stock, configuration de la démo Render simulée, session invitée individuelle, permissions, isolation et absence d’accès invité hors démo, puis comparateur selon le budget, repère de prix administratif, recherche et suivi clients, validation des outils de texte et débit des crédits ; calcul détaillé du passeport, isolement entre comptes et téléchargement, stabilité de l’estimation après changement des tarifs, demandes anciennes, tests HTTP, migrations, SMTP local factice, Stripe local simulé, sauvegarde SQLite WAL et configuration de production sur des bases temporaires isolées.
- `node --check` : fichiers serveur, base, éditeur, réservations, utilitaires, vues et scripts client sans erreur de syntaxe.
- SMTP simulé : expiration, usage unique et révocation des sessions ; Stripe simulé : signature, montants serveur, rejeu, clés live rejetées et absence de revenus réels. Pas de validation auprès d’un fournisseur externe.
- Migration additive automatisée (`tests/migration.js`) sur une ancienne base SQLite : conservation d’un devis, d’une ancienne facture, d’une ancienne réservation et d’une section, annulation après migration. Réservations testées par `tests/reservation-list.js` et `tests/reservations.js` : recherche, périodes, création structurée, édition, transitions de statut, services et lien public. Projets de facture testés par `tests/invoices.js` et `tests/invoice-race.js` : calculs, isolation, édition concurrente, duplication, préremplissage depuis un devis et sauvegarde chiffrée.
- `npm audit --omit=dev` : aucune vulnérabilité signalée à l'exécution de la commande.
- `npm run test:repeat -- 5` : répète toute la suite 5 fois sur des bases temporaires ; paramètre de 1 à 100, arrêt au premier échec. Ce n’est pas un test infini.
- Non effectués : image Docker, vraie livraison SMTP, vrai compte Stripe, revue exhaustive des boutons et routes, tests réels sur iPhone/Android ou navigateur desktop, console, accessibilité, charge, paiement test chez Stripe, export PNG et intégrations externes. Le responsive est défini en CSS mais n'est pas certifié sur appareils réels.

## I. Lancement et déploiement

Prérequis : Node.js 22 avec `node:sqlite`. En local :

```sh
npm ci
npm test
npm start
```

Ouvrir `http://localhost:3000`. La base locale `data.db` est créée au premier démarrage et ignorée par Git. Le fichier `.env.example` documente les variables, mais **n'est pas chargé automatiquement** : les exporter dans le shell ou utiliser le mécanisme de l'hébergeur. Pour créer le premier administrateur, fournir `ADMIN_EMAIL` et `ADMIN_PASSWORD` avant le premier lancement ; aucun compte administrateur par défaut n'est créé. Ne pas partager ces valeurs ni les placer dans Git.

Avant un déploiement public : terminer les points de sécurité et de conformité ci-dessus, choisir une infrastructure autorisée avec HTTPS et stockage persistant sauvegardé, définir un `DB_PATH` absolu sur ce stockage, un `SESSION_SECRET` aléatoire d'au moins 32 caractères, `BASE_URL` avec l'URL HTTPS publique et `NODE_ENV=production`. Protéger les données et le fichier SQLite, tester la restauration et documenter les coûts ; ne pas supposer qu'un hébergement gratuit est permanent. Le serveur écoute sur `0.0.0.0` et le port `PORT`. Le proxy HTTPS doit transmettre l’en-tête `Host` public correspondant exactement à `BASE_URL` : les formulaires POST vérifient l’origine.

### Email optionnel

Pour la récupération de mot de passe uniquement, configurer `EMAIL_ENABLED=true`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` et, si nécessaire, `SMTP_USER`/`SMTP_PASS` à l’aide d’un gestionnaire de secrets. `SMTP_SECURE=true` active TLS implicite ; sinon STARTTLS est exigé. Configurer un expéditeur autorisé et tester la réception et la délivrabilité avec votre propre fournisseur. Les autres notifications ne sont pas envoyées. Le mode SMTP non chiffré est réservé aux tests locaux automatisés.

### Stripe : tests seulement

Après création et configuration de votre compte de test **sans achat**, définir `STRIPE_TEST_ENABLED=true`, `STRIPE_SECRET_KEY` avec une clé `sk_test_…`, `STRIPE_WEBHOOK_SECRET` et `BASE_URL` HTTPS ; enregistrer `/webhooks/stripe-test` pour les événements `checkout.session.completed` et `checkout.session.async_payment_succeeded` en mode test. L’administrateur peut créer une offre fictive depuis une demande de site, puis l’utilisateur ouvrir Checkout test. Seul un webhook signé, avec montant et devise correspondants, confirme le statut de test ; un retour navigateur ne suffit pas. Les montants test ne sont pas comptabilisés comme revenus. Les clés `sk_live_…` sont refusées, les sessions expirées et échecs de paiement ne sont pas encore gérés complètement ; pas de facturation réelle ni d’abonnement. Cette intégration n’a pas été testée avec Stripe lui-même.

### Sauvegarde et conteneur

**Option chiffrée (opérateur, en ligne de commande).** La sauvegarde utilise une copie SQLite cohérente puis AES-256-GCM avec une clé dérivée par scrypt. La restauration vérifie l’authentification et l’intégrité SQLite avant de créer une **nouvelle** base ; elle ne remplace jamais une base existante. Exemple dans un terminal interactif, sans inscrire la phrase secrète dans la commande :

```sh
read -rs -p 'Phrase secrète de sauvegarde : ' BACKUP_PASSPHRASE; printf '\n'
export BACKUP_PASSPHRASE
DB_PATH=/chemin/base.db npm run backup:encrypted -- /chemin/protege/devis.backup.enc
# Arrêter l’application avant une restauration ; choisir un chemin qui n’existe pas.
npm run restore:encrypted -- /chemin/protege/devis.backup.enc /chemin/protege/base-restauree.db
unset BACKUP_PASSPHRASE
```

Choisir une phrase secrète forte d’au moins 16 caractères, la conserver séparément dans un gestionnaire approprié et ne pas la partager dans une conversation. Sans elle la sauvegarde est irrécupérable ; la variable d’environnement peut être visible par des processus privilégiés. La copie SQLite intermédiaire de la sauvegarde est **temporairement en clair** dans un répertoire privé du système ; la restauration crée également une copie temporaire en clair dans le dossier de destination. Ces fichiers sont supprimés à la fin normale ou en cas d’erreur gérée, mais peuvent subsister après un arrêt brutal : sécuriser et vérifier ces emplacements. La restauration nécessite un système de fichiers acceptant les liens physiques. Conserver les sauvegardes chiffrées hors de la machine, tester régulièrement la restauration et définir une politique de conservation adaptée.

**Ce mécanisme est manuel et ne crée ni stockage externe ni sauvegarde automatique.** Il ne rend pas le disque Render Free persistant, ne garantit pas la conservation des données et ne remplace pas un hébergement durable, une gestion des clés ou un audit de sécurité. Ne pas utiliser la démo pour de vrais clients.

**Option historique non chiffrée :** créer une sauvegarde cohérente, même lorsque SQLite est en mode WAL, vers un **nouveau fichier** :

```sh
DB_PATH=/chemin/base.db npm run backup -- /chemin/protege/sauvegarde.db
```

Le fichier est créé en mode `0600`, n’écrase pas une destination existante et contient des données personnelles : stocker une copie chiffrée hors site et tester la restauration. Pour restaurer, arrêter toutes les instances, restaurer dans un répertoire vide avec les bonnes permissions et pointer `DB_PATH` sur la copie ; ne pas mélanger une sauvegarde avec les anciens fichiers WAL/SHM.

Un `Dockerfile` est fourni : `docker build -t plateforme-pro .`, puis lancer le conteneur avec `NODE_ENV=production`, les variables nécessaires fournies hors Git, un volume persistant accessible à l’utilisateur `node` pour `/data`, et un proxy HTTPS. **L’image Docker n’a pas été construite ou testée dans cet environnement** ; vérifier son fonctionnement, son volume et les sauvegardes avant de la déployer.

## J. Prochaines priorités

1. Sécurité et conformité : audit des permissions de toutes les routes, validation serveur, sessions, CSRF, sauvegardes, confidentialité, mentions légales et tests navigateur/mobile.
2. Fiabiliser le configurateur, la gestion des demandes et l'éditeur ; réaliser un parcours de devis réellement exploitable sans prétendre facturer automatiquement.
3. Développer et tester un prestataire de paiement en environnement test, webhooks idempotents, annulation et suivi des transactions avant toute ouverture commerciale.
4. Compléter CRM, facturation conforme après expertise, réservations et catalogue selon les besoins prioritaires réels.
5. Ajouter uniquement après validation : IA avec suivi des coûts, email et notifications, publication de sites, partenaires contractuels, commissions réelles et mesure d'acquisition.
