// Transitions pures : état + action → nouvel état, avec historique pour « Annuler ».
import { SEASONS_TO_WIN, isUneven, targetOf, type Camp, type GameState, type Players } from './rules';
import { drawEvent, eventCard, newEvents, type EventsMode } from './events';

export type Action =
  | { type: 'adjust'; camp: Camp; delta: number }
  /** Nouveau Tour de Régisseur : révèle la carte Événement suivante. */
  | { type: 'drawEvent' }
  /** Représentations offertes ou perdues par l'événement du Tour. */
  | { type: 'eventAdjust'; camp: Camp }
  | { type: 'confirmSeason' }
  | { type: 'correct' }
  | { type: 'undo' };

export interface Game {
  state: GameState;
  /** États précédents, du plus ancien au plus récent. */
  history: GameState[];
}

export interface GameOptions {
  /** Troupe la plus nombreuse ; ignorée à 4 et 6 joueurs. */
  large: Camp;
  events: EventsMode | null;
}

export const DEFAULT_OPTIONS: GameOptions = { large: 'rouges', events: null };
export const HISTORY_LIMIT = 2000;

export function newGame(players: Players, options: GameOptions = DEFAULT_OPTIONS, seed = 0): Game {
  return {
    state: {
      players,
      large: isUneven(players) ? options.large : null,
      scores: { rouges: 0, bleus: 0 },
      seasons: { rouges: 0, bleus: 0 },
      pendingSeason: null,
      winner: null,
      events: options.events ? newEvents(options.events, seed) : null,
    },
    history: [],
  };
}

export function isLocked(state: GameState): boolean {
  return state.pendingSeason !== null || state.winner !== null;
}

/**
 * Score d'une troupe après le bonus ou la perte de l'événement en cours.
 * Jamais sous 0 ; un bonus s'arrête à 1 date du but et ne fait donc pas gagner la Saison.
 */
export function scoreAfterEvent(state: GameState, camp: Camp): number {
  const before = state.scores[camp];
  const current = state.events?.current ?? null;
  const delta = current === null ? 0 : (eventCard(current).adjust?.delta ?? 0);
  if (delta > 0) return Math.max(before, Math.min(targetOf(state, camp) - 1, before + delta));
  return Math.max(0, before + delta);
}

/** Applique une action « de jeu ». Renvoie le même objet si l'action ne change rien. */
export function applyAction(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'adjust': {
      const { camp } = action;
      if (isLocked(state) || !Number.isInteger(action.delta)) return state;
      const target = targetOf(state, camp);
      const before = state.scores[camp];
      const after = Math.min(target, Math.max(0, before + action.delta));
      if (after === before) return state;
      return {
        ...state,
        scores: { ...state.scores, [camp]: after },
        pendingSeason: after === target ? camp : null,
      };
    }
    case 'drawEvent': {
      if (isLocked(state) || state.events === null) return state;
      return { ...state, events: drawEvent(state.events) };
    }
    case 'eventAdjust': {
      const { camp } = action;
      if (isLocked(state)) return state;
      const after = scoreAfterEvent(state, camp);
      if (after === state.scores[camp]) return state;
      return { ...state, scores: { ...state.scores, [camp]: after } };
    }
    case 'confirmSeason': {
      const camp = state.pendingSeason;
      if (camp === null || state.winner !== null) return state;
      const seasons = { ...state.seasons, [camp]: state.seasons[camp] + 1 };
      return {
        ...state,
        seasons,
        scores: { rouges: 0, bleus: 0 },
        pendingSeason: null,
        winner: seasons[camp] >= SEASONS_TO_WIN ? camp : null,
      };
    }
    case 'correct':
    case 'undo':
      // Gérées par dispatch (elles dépendent de l'historique).
      return state;
  }
}

/** Point d'entrée unique : gère l'historique, « Annuler » et « Corriger ». */
export function dispatch(game: Game, action: Action): Game {
  if (action.type === 'undo' || (action.type === 'correct' && game.state.pendingSeason !== null)) {
    if (game.history.length === 0) return game;
    return {
      state: game.history[game.history.length - 1],
      history: game.history.slice(0, -1),
    };
  }
  const next = applyAction(game.state, action);
  if (next === game.state) return game;
  const history = [...game.history, game.state];
  if (history.length > HISTORY_LIMIT) history.splice(0, history.length - HISTORY_LIMIT);
  return { state: next, history };
}

export function canUndo(game: Game): boolean {
  return game.history.length > 0;
}
