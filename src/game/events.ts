// Extension « Événements » : textes des 45 cartes et gestion de la pioche.
// Fonctions pures : le hasard vient d'une graine conservée dans l'état.

export type EventCategory = 'panache' | 'coulisses' | 'negociation' | 'neutre';
/** animee : 30 événements + 15 neutres. tranquille : 15 événements au hasard + 15 neutres. */
export type EventsMode = 'animee' | 'tranquille';

export interface EventCard {
  /** Numéro de la carte dans le document de l'extension. */
  id: number;
  category: EventCategory;
  title: string;
  /** Ce que dit la carte. */
  quote: string;
  /** Effet pendant le Tour (absent pour les cartes neutres). */
  effect?: string;
  /** Représentations offertes ou perdues, à appliquer à une troupe depuis l'écran de partie. */
  adjust?: { delta: number; who: string };
}

export interface EventsState {
  mode: EventsMode;
  /** Pioche ; la prochaine carte est la première. */
  draw: number[];
  discard: number[];
  /** Carte du Tour en cours ; null avant le premier Tour. */
  current: number | null;
  /** Graine du prochain mélange. */
  seed: number;
}

export const CATEGORY_NAMES: Record<EventCategory, string> = {
  panache: 'Panache',
  coulisses: 'Coulisses',
  negociation: 'Négociation',
  neutre: 'Carte neutre',
};

export const NEUTRAL_EFFECT = 'Aucun effet : le Tour se joue avec les règles habituelles.';

export const EVENT_CARDS: readonly EventCard[] = [
  { id: 1, category: 'panache', title: 'Fils emmêlés', quote: 'Ce soir, les Marionnettes sont inutilisables.', effect: 'Les cartes Marionnettes valent 0.' },
  { id: 2, category: 'panache', title: 'On a perdu le filet de sécurité', quote: 'Les grands numéros de cirque sont annulés. Les acrobates tiennent à la vie.', effect: 'Les cartes Cirque de valeur 11, 12 et 13 valent 0.' },
  { id: 3, category: 'panache', title: 'Play-back', quote: 'Toute la distribution est aphone. On passera le disque.', effect: 'Chaque carte Comédie musicale vaut 7.' },
  { id: 4, category: 'panache', title: 'Coup de cœur de Scarlet', quote: 'Scarlet s’est entichée d’un genre. Jusqu’à demain.', effect: 'Avant de distribuer, le Régisseur choisit une catégorie. Chaque carte de cette catégorie vaut 5 de plus.' },
  { id: 5, category: 'panache', title: 'Les marionnettes chantent', quote: 'Personne n’avait vu venir ce mélange. C’est un triomphe.', effect: 'Marionnettes et Comédie musicale forment une seule catégorie : leurs valeurs s’additionnent.' },
  { id: 6, category: 'panache', title: 'Soirée Cabaret', quote: 'Scarlet veut de tout, mais un seul numéro de chaque.', effect: 'Le Panache est la somme de votre meilleure carte dans chaque catégorie.' },
  { id: 7, category: 'panache', title: 'Jamais dix sur dix', quote: 'Scarlet n’a jamais mis 10 à personne.', effect: 'Les cartes de valeur 10 valent 0.' },
  { id: 8, category: 'panache', title: 'Place à la relève', quote: 'Les débutants volent la vedette.', effect: 'Les cartes de valeur 7 et 8 valent 14.' },
  { id: 9, category: 'panache', title: 'Festival du navet', quote: 'Le public est venu pour rire, et pas avec vous.', effect: 'Toutes les cartes de la main sont prises en compte : au rideau, chacun montre sa main entière, sans rien cacher. Le Panache d’un joueur est celui de sa meilleure catégorie. La troupe du joueur au Panache le plus faible l’emporte.' },
  { id: 10, category: 'panache', title: 'Treize à table', quote: 'Scarlet est superstitieuse. Très.', effect: 'Les cartes de valeur 13 valent 0.' },
  { id: 11, category: 'panache', title: 'Seul en scène', quote: 'Il a viré tous ses partenaires.', effect: 'Une carte seule de sa catégorie dans une main compte double. Lors d’un Lever de rideau, le joueur doit dévoiler toute sa main.' },
  { id: 12, category: 'panache', title: 'Duo comique', quote: 'Ils sont si différents, mais quel duo !', effect: 'Deux cartes de même valeur forment un duo, même de catégories différentes. Son Panache est la somme de ces deux cartes, jamais d’une troisième. On peut garder son Panache habituel s’il est meilleur.' },
  { id: 13, category: 'panache', title: 'Subvention du ministère', quote: 'Personne n’a compris le dossier. Il a donc été accepté.', effect: 'Chaque carte Théâtre moderne vaut 3 de plus.' },
  { id: 14, category: 'panache', title: 'Le cirque est en ville', quote: 'Un chapiteau s’est installé devant le théâtre. Scarlet n’a d’yeux que pour lui.', effect: 'Seules les cartes Cirque comptent. Toutes les autres valent 0.' },
  { id: 15, category: 'coulisses', title: 'Fuite dans la presse', quote: 'Le journal de Gap a publié des photos des répétitions.', effect: 'Avant la Négociation, chacun pose une carte de son choix face visible devant lui. Elle compte toujours dans sa main.' },
  { id: 16, category: 'coulisses', title: 'L’étiquette sur le front', quote: 'La costumière a oublié de retirer les étiquettes. Tout le monde les voit, sauf celui qui les porte.', effect: 'Chacun tient toute sa main sur son front, sans l’avoir regardée : on voit le jeu des autres, mais pas le sien. Interdit de dire à un joueur ce qu’il a en main.' },
  { id: 17, category: 'coulisses', title: 'Mercato des artistes', quote: 'Un artiste claque la porte et signe chez le voisin.', effect: 'Avant la Négociation, chacun donne une carte de son choix à son voisin de droite, tous en même temps.' },
  { id: 18, category: 'coulisses', title: 'La doublure', quote: 'Quelqu’un est malade. Quelqu’un d’autre connaît le texte, en gros.', effect: 'Avant la Négociation, chacun donne une carte à un coéquipier, tous en même temps. Dans une troupe de 3 ou 4, on donne au coéquipier suivant dans le sens du tour de parole.' },
  { id: 19, category: 'coulisses', title: 'Trou de mémoire', quote: 'Le souffleur est parti en vacances.', effect: 'Chacun regarde sa main pendant 5 secondes, puis la pose face cachée. Plus personne ne la consulte avant le rideau.' },
  { id: 20, category: 'coulisses', title: 'Panne de courant', quote: 'Les plombs ont sauté, on commence dans le noir.', effect: 'Les mains restent face cachée. Chacun découvre la sienne après avoir parlé une première fois.' },
  { id: 21, category: 'coulisses', title: 'Programme officiel', quote: 'Le programme est imprimé, impossible de mentir.', effect: 'Avant la Négociation, chacun annonce, sans mentir, la catégorie qui lui donne son meilleur Panache. Le bluff sur la valeur reste permis.' },
  { id: 22, category: 'negociation', title: 'Scarlet voit grand', quote: '« Une seule date ? Vous plaisantez, j’espère. »', effect: 'Chaque mise ou augmentation est d’au moins 3 dates. Si la Clôture ne le permet pas, on mise jusqu’à la Clôture.' },
  { id: 23, category: 'negociation', title: 'Radin comme un producteur', quote: 'Le producteur compte chaque centime.', effect: 'Chaque mise ou augmentation est de 1 ou 2 dates. Demander « Tout » est interdit.' },
  { id: 24, category: 'negociation', title: 'Rideau coincé', quote: 'La poulie est rouillée, il faut tirer plus fort.', effect: 'On ne peut lever le rideau que si la mise totale atteint 6 dates, ou la Clôture si elle est plus basse.' },
  { id: 25, category: 'negociation', title: 'Le spectacle continue', quote: 'Le public est assis. Il faut bien que quelqu’un entre en scène.', effect: 'Personne ne peut passer. Le premier joueur doit miser au moins 1 date.' },
  { id: 26, category: 'negociation', title: 'Tomates bien mûres', quote: 'Le marché de Gap a tout vendu ce matin.', effect: 'La troupe qui perd un lever de rideau perd aussi 2 représentations.', adjust: { delta: -2, who: 'Rideau perdu' } },
  { id: 27, category: 'negociation', title: 'Soirée télévisée', quote: 'Les caméras sont là, et Scarlet a sorti sa plus belle robe.', effect: 'La troupe qui gagne un lever de rideau reçoit 2 représentations de plus.', adjust: { delta: 2, who: 'Rideau gagné' } },
  { id: 28, category: 'negociation', title: 'Soirée mime', quote: 'Le grand mime a fait vœu de silence, et vous aussi.', effect: 'La Négociation se joue sans un mot : on mise avec les doigts et on mime le lever de rideau. Une troupe qui parle perd 1 représentation, au plus une fois par Prépa.', adjust: { delta: -1, who: 'A parlé' } },
  { id: 29, category: 'negociation', title: 'Petite salle', quote: 'La grande est inondée.', effect: 'La mise totale ne peut pas dépasser 5 dates.' },
  { id: 30, category: 'negociation', title: 'Scarlet s’impatiente', quote: 'Elle a un train à prendre.', effect: 'Chaque troupe ne peut augmenter qu’une fois par Prépa. Ensuite, elle lève le rideau ou quitte la scène.' },
  { id: 31, category: 'neutre', title: 'Tout va bien', quote: 'Tout se passe comme prévu. Scarlet n’est pas inquiète.' },
  { id: 32, category: 'neutre', title: 'Scarlet fait la sieste', quote: 'Que personne ne la réveille.' },
  { id: 33, category: 'neutre', title: 'Fausse alerte', quote: 'L’odeur de brûlé, c’était le déjeuner du concierge.' },
  { id: 34, category: 'neutre', title: 'Contrôle de sécurité', quote: 'L’inspecteur n’a rien trouvé. Il reviendra.' },
  { id: 35, category: 'neutre', title: 'Le critique s’est endormi', quote: 'Il écrira que c’était reposant.' },
  { id: 36, category: 'neutre', title: 'Réunion de troupe', quote: 'Trois heures de débat. Aucune décision.' },
  { id: 37, category: 'neutre', title: 'Le chat du théâtre', quote: 'Il a traversé la scène. C’est lui qu’on a applaudi.' },
  { id: 38, category: 'neutre', title: 'Grande annonce', quote: 'Scarlet avait une grande annonce à faire, mais elle a oublié laquelle.' },
  { id: 39, category: 'neutre', title: 'Le costume retrouvé', quote: 'Il était dans la malle à costumes. Personne n’avait pensé à regarder là.' },
  { id: 40, category: 'neutre', title: 'Neige sur Gap', quote: 'Le public est arrivé en retard, mais il est arrivé.' },
  { id: 41, category: 'neutre', title: 'Pause café', quote: 'La machine marche. C’est déjà un petit miracle.' },
  { id: 42, category: 'neutre', title: 'Le grand soir', quote: 'Tout s’est passé comme prévu. Pour une fois, on va simplement jouer.' },
  { id: 43, category: 'neutre', title: 'Répétition générale', quote: 'Elle s’est très bien passée. Est-ce mauvais signe ?' },
  { id: 44, category: 'neutre', title: 'Objet trouvé', quote: 'Un dentier, au rang C. Son propriétaire n’ose pas sourire.' },
  { id: 45, category: 'neutre', title: 'Visite du maire', quote: 'Il a applaudi au mauvais moment, mais très fort.' },
];

const ACTIVE_IDS = EVENT_CARDS.filter((c) => c.category !== 'neutre').map((c) => c.id);
export const NEUTRAL_IDS: readonly number[] = EVENT_CARDS.filter((c) => c.category === 'neutre').map((c) => c.id);

/** Nombre d'événements (hors cartes neutres) dans la pioche. */
export const ACTIVE_COUNT: Record<EventsMode, number> = { animee: ACTIVE_IDS.length, tranquille: 15 };

export function eventCard(id: number): EventCard {
  return EVENT_CARDS[id - 1];
}

/** Mélange déterministe (Fisher-Yates, générateur mulberry32) ; renvoie aussi la graine suivante. */
function shuffle(ids: readonly number[], seed: number): { ids: number[]; seed: number } {
  const out = [...ids];
  let a = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { ids: out, seed: a };
}

export function newEvents(mode: EventsMode, seed: number): EventsState {
  const active = shuffle(ACTIVE_IDS, seed);
  const deck = shuffle([...active.ids.slice(0, ACTIVE_COUNT[mode]), ...NEUTRAL_IDS], active.seed);
  return { mode, draw: deck.ids, discard: [], current: null, seed: deck.seed };
}

/** Nouveau Tour : défausse la carte en cours et révèle la suivante (défausse remélangée si la pioche est vide). */
export function drawEvent(events: EventsState): EventsState {
  let { draw, seed } = events;
  let discard = events.current === null ? events.discard : [...events.discard, events.current];
  if (draw.length === 0) {
    ({ ids: draw, seed } = shuffle(discard, seed));
    discard = [];
  }
  return { ...events, draw: draw.slice(1), discard, current: draw[0], seed };
}

/** Vérifie une pioche sauvegardée : aucune carte en double ni manquante. */
export function isValidEvents(v: unknown): v is EventsState {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as EventsState;
  if (e.mode !== 'animee' && e.mode !== 'tranquille') return false;
  if (!Array.isArray(e.draw) || !Array.isArray(e.discard) || !Number.isInteger(e.seed)) return false;
  const all = [...e.draw, ...e.discard, ...(e.current === null ? [] : [e.current])];
  const set = new Set(all);
  return (
    set.size === all.length &&
    all.length === ACTIVE_COUNT[e.mode] + NEUTRAL_IDS.length &&
    all.every((id) => Number.isInteger(id) && id >= 1 && id <= EVENT_CARDS.length) &&
    NEUTRAL_IDS.every((id) => set.has(id))
  );
}
