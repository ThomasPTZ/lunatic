// Sauvegarde versionnée dans localStorage, validée au chargement.
import { CAMPS, PLAYER_COUNTS, SEASONS_TO_WIN, isUneven, targetOf, type Camp, type GameState } from './rules';
import { isValidEvents, newEvents, type EventsMode } from './events';
import { HISTORY_LIMIT, type Game } from './reducer';

export const STORAGE_KEY = 'lunatic.compteur';
export const STORAGE_VERSION = 3;

export type Screen = 'launch' | 'game';

export interface Saved {
  version: typeof STORAGE_VERSION;
  screen: Screen;
  game: Game;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isCampRecord<T>(v: unknown, check: (x: unknown) => x is T): v is Record<Camp, T> {
  return isObject(v) && CAMPS.every((c) => check(v[c]));
}

const isInt = (x: unknown): x is number => Number.isInteger(x);

/** Vérifie la forme et la cohérence d'un état de partie. */
export function isValidState(v: unknown): v is GameState {
  if (!isObject(v)) return false;
  if (!PLAYER_COUNTS.includes(v.players as never)) return false;
  const s = v as unknown as GameState;
  if (isUneven(s.players) ? !CAMPS.includes(s.large as Camp) : s.large !== null) return false;
  if (!isCampRecord(s.scores, isInt) || !isCampRecord(s.seasons, isInt)) return false;
  for (const c of CAMPS) {
    if (s.seasons[c] < 0 || s.seasons[c] > SEASONS_TO_WIN) return false;
    if (s.scores[c] < 0 || s.scores[c] > targetOf(s, c)) return false;
  }
  if (s.pendingSeason !== null) {
    if (!CAMPS.includes(s.pendingSeason) || s.scores[s.pendingSeason] !== targetOf(s, s.pendingSeason)) return false;
  }
  if (s.winner !== null) {
    if (!CAMPS.includes(s.winner) || s.seasons[s.winner] !== SEASONS_TO_WIN) return false;
  } else if (CAMPS.some((c) => s.seasons[c] >= SEASONS_TO_WIN)) {
    return false;
  }
  return s.events === null || isValidEvents(s.events);
}

/**
 * État de la version 1 (camps, onStage, Narcisse) → version 2.
 * Les parties à 5 et 7 joueurs se jouaient avec Narcisse : elles n'ont pas d'équivalent.
 */
function migrateStateV1(v: unknown): unknown {
  if (!isObject(v) || !isObject(v.scores) || !isObject(v.seasons)) return null;
  if (v.players !== 4 && v.players !== 6) return null;
  return {
    players: v.players,
    large: null,
    scores: { rouges: v.scores.rouges, bleus: v.scores.bleus },
    seasons: { rouges: v.seasons.rouges, bleus: v.seasons.bleus },
    pendingSeason: v.pendingSeason,
    winner: v.winner,
    events: null,
  };
}

function migrateV1(data: Record<string, unknown>): Record<string, unknown> {
  const game = isObject(data.game) ? data.game : {};
  const history = Array.isArray(game.history) ? game.history.map(migrateStateV1) : [];
  return { ...data, version: 2, game: { state: migrateStateV1(game.state), history } };
}

/**
 * Version 2 → 3 : les cartes Événement ont changé de numéro. La partie garde ses scores et
 * repart avec une pioche neuve, la même dans tout l'historique pour qu'« Annuler » reste cohérent.
 */
function migrateV2(data: Record<string, unknown>): Record<string, unknown> {
  const game = isObject(data.game) ? data.game : {};
  const old = isObject(game.state) ? game.state.events : null;
  const events =
    isObject(old) && (old.mode === 'animee' || old.mode === 'tranquille')
      ? newEvents(old.mode as EventsMode, isInt(old.seed) ? old.seed : 0)
      : null;
  const renew = (s: unknown) => (isObject(s) ? { ...s, events } : s);
  const history = Array.isArray(game.history) ? game.history.map(renew) : [];
  return { ...data, version: 3, game: { state: renew(game.state), history } };
}

/** Analyse une sauvegarde brute. Renvoie null si elle est absente ou invalide. */
export function parseSaved(raw: string | null): Saved | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (isObject(data) && data.version === 1) data = migrateV1(data);
  if (isObject(data) && data.version === 2) data = migrateV2(data);
  if (!isObject(data) || data.version !== STORAGE_VERSION) return null;
  const game = data.game;
  if (!isObject(game) || !isValidState(game.state)) return null;
  const state = game.state as GameState;
  // Un historique incohérent n'empêche pas de reprendre la partie : on le vide.
  let history: GameState[] = [];
  if (Array.isArray(game.history) && game.history.every(isValidState)) {
    history = (game.history as GameState[]).filter((h) => h.players === state.players).slice(-HISTORY_LIMIT);
  }
  const screen: Screen = data.screen === 'launch' ? 'launch' : 'game';
  return { version: STORAGE_VERSION, screen, game: { state, history } };
}

export function loadSaved(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Saved | null {
  if (!storage) return null;
  try {
    return parseSaved(storage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Enregistre ; renvoie false si le stockage est indisponible ou plein. */
export function save(saved: Saved, storage: Pick<Storage, 'setItem'> | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
