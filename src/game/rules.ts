// Règles du Lunatic utilisées par le compteur (livret : troupes, Clôture, Saisons).
// Fonctions pures : aucune dépendance au DOM.
import type { EventsState } from './events';

export type Camp = 'rouges' | 'bleus';
export type Players = 4 | 5 | 6 | 7;

/** Les deux troupes, dans l'ordre d'affichage. */
export const CAMPS: readonly Camp[] = ['rouges', 'bleus'];
export const PLAYER_COUNTS: readonly Players[] = [4, 5, 6, 7];

export interface GameState {
  players: Players;
  /** Troupe la plus nombreuse à 5 et 7 joueurs ; null à 4 et 6 joueurs. */
  large: Camp | null;
  /** Dates obtenues dans la Saison en cours. */
  scores: Record<Camp, number>;
  /** Saisons remportées. */
  seasons: Record<Camp, number>;
  /** Troupe ayant atteint sa cible, en attente de confirmation de la Saison. */
  pendingSeason: Camp | null;
  /** Troupe victorieuse de la partie (2 Saisons). */
  winner: Camp | null;
  /** Extension Événements ; null si la partie se joue sans. */
  events: EventsState | null;
}

export const SEASONS_TO_WIN = 2;

interface Targets {
  normal: number;
  decisive: number;
}

/** Cible d'une troupe à effectif égal, et de la petite troupe à 5 et 7 joueurs. */
export const BASE_TARGETS: Targets = { normal: 21, decisive: 31 };

/** Cible de la troupe la plus nombreuse (seuils équilibrés par simulation). */
export const LARGE_TARGETS: Record<5 | 7, Targets> = {
  5: { normal: 27, decisive: 39 },
  7: { normal: 25, decisive: 37 },
};

export const CAMP_NAMES: Record<Camp, { name: string; withArticle: string }> = {
  rouges: { name: 'Rouges', withArticle: 'les Rouges' },
  bleus: { name: 'Bleus', withArticle: 'les Bleus' },
};

export const COMPOSITION: Record<Players, string> = {
  4: '2 contre 2',
  5: '3 contre 2',
  6: '3 contre 3',
  7: '4 contre 3',
};

export function isUneven(players: Players): players is 5 | 7 {
  return players === 5 || players === 7;
}

export function troupeSize(state: Pick<GameState, 'players' | 'large'>, camp: Camp): number {
  return state.large === camp ? Math.ceil(state.players / 2) : Math.floor(state.players / 2);
}

/** Saison décisive : chaque troupe a gagné une Saison. */
export function isDecisive(state: GameState): boolean {
  return CAMPS.every((c) => state.seasons[c] === 1);
}

export function targetOf(state: GameState, camp: Camp): number {
  const targets = isUneven(state.players) && state.large === camp ? LARGE_TARGETS[state.players] : BASE_TARGETS;
  return isDecisive(state) ? targets.decisive : targets.normal;
}

export function remainingOf(state: GameState, camp: Camp): number {
  return targetOf(state, camp) - state.scores[camp];
}

/** Clôture : dates qui manquent à la troupe la plus proche de la victoire. */
export function cloture(state: GameState): number {
  return Math.min(...CAMPS.map((c) => remainingOf(state, c)));
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
