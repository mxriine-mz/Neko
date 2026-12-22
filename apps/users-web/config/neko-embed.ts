import type { Card, Cards } from '@/lib/neko-embed';

/** Clé du navigateur où l'éditeur garde les cartes. */
export const EMBED_STORAGE_KEY = 'neko-embed:v1';

const base: Card = {
  content: '',
  title: '',
  description: '',
  color: '',
  image: '',
  thumbnail: '',
  author: '',
  authorIcon: '',
  footer: 'Neko',
  footerIcon: '',
  timestamp: '',
  fields: [],
};

/**
 * Modèles de départ de /neko-embed. C'est le contenu des messages, pas du texte
 * d'interface : il reste en français dans les deux langues du site.
 */
export const EMBED_TEMPLATES: Cards = {
  bloque: {
    ...base,
    content: '🔴 **Neko est bloqué** : il attend ton accord',
    title: '🔴 Neko est bloqué',
    description: 'Une demande d’autorisation attend une réponse.\n> Lire un fichier du projet',
    color: '#ed4245',
    fields: [
      { name: 'Depuis', value: '10 minutes', inline: true },
      { name: 'Tâche', value: 'Exemple de tâche', inline: true },
      { name: 'À faire', value: 'Ouvrir la session et répondre **oui** ou **non**.', inline: false },
    ],
  },
  fige: {
    ...base,
    content: '🔴 **Neko est figé** : plus rien ne bouge',
    title: '🔴 Neko est figé',
    description: 'Un travail est en cours, mais il n’avance plus.',
    color: '#ed4245',
    fields: [
      { name: 'Depuis', value: '20 minutes', inline: true },
      { name: 'Tâche', value: 'Exemple de tâche', inline: true },
      { name: 'Ensuite', value: 'Redémarrage automatique après 60 minutes.', inline: false },
    ],
  },
  question: {
    ...base,
    content: '🟠 **Neko attend ta réponse**',
    title: '🟠 Une question t’attend',
    description: '> **Question :** quelle option préfères-tu ?',
    color: '#f59e0b',
    fields: [{ name: 'Posée il y a', value: '2 heures', inline: true }],
  },
  regle: {
    ...base,
    content: '🟢 **C’est réglé**',
    title: '🟢 C’est réglé',
    description: 'Neko a repris son travail, tu n’as rien à faire.',
    color: '#23a55a',
    fields: [{ name: 'Durée de l’arrêt', value: '15 minutes', inline: true }],
  },  brief: {
    ...base,
    content: '☀️ **Brief du matin** ・ mardi 5 janvier',
    description: '**Journée** : école, puis soirée libre.',
    color: '#ffffff',
    timestamp: '2027-01-05T06:15:00.000Z',
    fields: [
      { name: 'Agenda', value: '09:00 Cours de réseau\n18:30 Sport', inline: false },
      { name: 'À traiter', value: '2 mails à répondre\nRapport à rendre vendredi', inline: false },
      { name: 'En attente de toi', value: 'Valider le devis\nRépondre à une question', inline: false },
      { name: 'Rappel', value: 'Rien aujourd’hui', inline: false },
    ],
  },
};
