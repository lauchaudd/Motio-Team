'use strict';
/** Textes modifiables depuis /admin. `def` = valeur par défaut ; une valeur enregistrée en base la remplace. */
const f = (section, key, label, def, { long = false, max } = {}) => ({ section, key, label, def, long, max: max || (long ? 700 : 140) });
const S = {
  hero: 'Accueil · En-tête', about: 'Accueil · À propos', feat: 'Accueil · Fonctionnalités', steps: 'Accueil · Étapes',
  teams: 'Accueil · Équipes et rôles', cta: 'Accueil · Appel final', foot: 'Pied de page', auth: 'Connexion et inscription'
};

const FEATURES = [
  ['Missions', 'Confiez une mission, fixez une échéance et suivez l\'avancement, de la demande à la validation.'],
  ['Prestataires', 'Une fiche par membre : spécialités, missions en cours, tâches restantes et historique de collaboration.'],
  ['Livraisons', 'Vos prestataires déposent un lien Drive ou SwissTransfer. Vous validez, ou vous demandez des modifications.'],
  ['To-do lists', 'Des listes partagées et synchronisées, avec priorités, échéances et attribution des tâches.'],
  ['Finances', 'Revenus, encaissements, dépenses et résultat estimé, lisibles en un coup d\'œil.'],
  ['Équipes isolées', 'Plusieurs équipes, des rôles clairs, et des données qui ne sortent jamais de leur équipe.']
];
const STEPS = [
  ['Créez votre compte', 'Choisissez un nom d\'utilisateur unique : c\'est lui qui permet de vous inviter dans une équipe.'],
  ['Montez votre équipe', 'Créez votre Team et invitez vos prestataires grâce à leur nom d\'utilisateur.'],
  ['Produisez', 'Lancez vos missions, recevez les livraisons et suivez vos finances au même endroit.']
];

const FIELDS = [
  f(S.hero, 'hero.eyebrow', 'Sur-titre', 'Pour les créateurs et leurs équipes'),
  f(S.hero, 'hero.title', 'Grand titre', 'Votre équipe créative, au même endroit.', { max: 90 }),
  f(S.hero, 'hero.lead', 'Texte d\'introduction', 'Missions, prestataires, livraisons, tâches et finances. Motio Team réunit tout ce qu\'il faut pour produire à plusieurs, sans le bruit.', { long: true }),
  f(S.hero, 'hero.cta1', 'Bouton principal', 'Créer un compte', { max: 40 }),
  f(S.hero, 'hero.cta2', 'Bouton secondaire', 'Se connecter', { max: 40 }),

  f(S.about, 'about.eyebrow', 'Sur-titre', 'À propos'),
  f(S.about, 'about.title', 'Titre', 'Créer à plusieurs ne devrait pas ressembler à de l\'administration.', { max: 120 }),
  f(S.about, 'about.text1', 'Premier paragraphe', 'Quand on produit des vidéos, on jongle entre messages privés, liens éparpillés, fichiers en tous sens et tableurs oubliés. Motio Team remet de l\'ordre : une équipe, un espace, et chaque chose à sa place.', { long: true }),
  f(S.about, 'about.text2', 'Second paragraphe', 'Pensé pour les créateurs, monteurs, motion designers, sound designers et tous ceux qui fabriquent de l\'image, Motio Team reste volontairement simple : on voit ce qui compte, on clique, on avance.', { long: true }),

  f(S.feat, 'feat.title', 'Titre de la section', 'Tout ce dont une équipe créative a besoin.', { max: 100 }),
  ...FEATURES.flatMap(([t, d], i) => [
    f(S.feat, `feat.${i + 1}.title`, `Fonctionnalité ${i + 1} · titre`, t, { max: 50 }),
    f(S.feat, `feat.${i + 1}.text`, `Fonctionnalité ${i + 1} · texte`, d, { long: true, max: 260 })
  ]),

  f(S.steps, 'steps.title', 'Titre de la section', 'Prêt en trois étapes.', { max: 80 }),
  ...STEPS.flatMap(([t, d], i) => [
    f(S.steps, `step.${i + 1}.title`, `Étape ${i + 1} · titre`, t, { max: 50 }),
    f(S.steps, `step.${i + 1}.text`, `Étape ${i + 1} · texte`, d, { long: true, max: 260 })
  ]),

  f(S.teams, 'teams.title', 'Titre', 'Chaque équipe a son propre espace.', { max: 100 }),
  f(S.teams, 'teams.text', 'Texte', 'Missions, prestataires, tâches et finances sont strictement séparés d\'une équipe à l\'autre. Vous pouvez appartenir à plusieurs équipes et passer de l\'une à l\'autre en un clic. Owner, Admin ou Member : chacun ne voit que ce que son rôle autorise.', { long: true }),

  f(S.cta, 'cta.title', 'Titre', 'Prêt à remettre de l\'ordre dans vos productions ?', { max: 100 }),
  f(S.cta, 'cta.text', 'Texte', 'Créez votre compte en une minute et ouvrez votre première équipe.', { long: true, max: 260 }),
  f(S.cta, 'cta.button', 'Bouton', 'Commencer', { max: 40 }),

  f(S.foot, 'footer.text', 'Texte du pied de page', 'Motio Team · better work, in motion.', { max: 120 }),

  f(S.auth, 'auth.login.title', 'Connexion · titre', 'Content de vous revoir', { max: 80 }),
  f(S.auth, 'auth.login.lead', 'Connexion · texte', 'Connectez-vous pour retrouver vos équipes.', { long: true, max: 260 }),
  f(S.auth, 'auth.join.title', 'Inscription · titre', 'Créer votre compte', { max: 80 }),
  f(S.auth, 'auth.join.lead', 'Inscription · texte', 'Un compte, plusieurs équipes. Vous pouvez créer la vôtre ou rejoindre celle d\'un autre créateur.', { long: true, max: 260 })
];

module.exports = { FIELDS, BY_KEY: Object.fromEntries(FIELDS.map((x) => [x.key, x])) };
