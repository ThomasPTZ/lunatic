import { describe, expect, it } from 'vitest';
import { cloture, isDecisive, targetOf, troupeSize, type Camp, type GameState, type Players } from '../src/game/rules';
import { canUndo } from '../src/game/reducer';
import { gameWith, run } from './helpers';

const targets = (s: GameState) => [targetOf(s, 'rouges'), targetOf(s, 'bleus')];

describe('Troupes, cibles et Clôture', () => {
  it.each<[Players, number[], number[], number[]]>([
    [4, [2, 2], [21, 21], [31, 31]],
    [5, [3, 2], [27, 21], [39, 31]],
    [6, [3, 3], [21, 21], [31, 31]],
    [7, [4, 3], [25, 21], [37, 31]],
  ])('%i joueurs, Rouges plus nombreux : effectifs %j, cibles %j, décisives %j', (p, sizes, normal, decisive) => {
    const s = gameWith(p).state;
    expect([troupeSize(s, 'rouges'), troupeSize(s, 'bleus')]).toEqual(sizes);
    expect(targets(s)).toEqual(normal);
    expect(targets(gameWith(p, {}, { rouges: 1 }).state)).toEqual(normal);
    const d = gameWith(p, {}, { rouges: 1, bleus: 1 }).state;
    expect(isDecisive(d)).toBe(true);
    expect(targets(d)).toEqual(decisive);
    expect(cloture(d)).toBe(31);
  });

  it('la troupe la plus nombreuse peut être les Bleus', () => {
    const s = gameWith(7, {}, {}, { large: 'bleus' }).state;
    expect(targets(s)).toEqual([21, 25]);
    expect(troupeSize(s, 'bleus')).toBe(4);
  });

  it('à 4 et 6 joueurs, le choix de la troupe est ignoré', () => {
    expect(gameWith(6, {}, {}, { large: 'bleus' }).state.large).toBeNull();
  });

  it('Clôture : exemples du livret', () => {
    expect(cloture(gameWith(4, { rouges: 6, bleus: 11 }).state)).toBe(10);
    // 5 joueurs : 10 sur 27 contre 15 sur 21
    expect(cloture(gameWith(5, { rouges: 10, bleus: 15 }).state)).toBe(6);
  });

  it('la Clôture peut venir de la troupe la plus nombreuse', () => {
    expect(cloture(gameWith(5, { rouges: 24, bleus: 10 }).state)).toBe(3);
  });
});

describe('Scores', () => {
  it('restent entre 0 et la cible', () => {
    let g = gameWith(5, { rouges: 3, bleus: 9 });
    g = run(g, { type: 'adjust', camp: 'rouges', delta: -10 });
    expect(g.state.scores.rouges).toBe(0);
    g = run(g, { type: 'adjust', camp: 'rouges', delta: -1 });
    expect(g.history.length).toBe(1); // aucun changement : rien n'est ajouté à l'historique
    g = run(g, { type: 'adjust', camp: 'bleus', delta: 50 });
    expect(g.state.scores.bleus).toBe(21);
  });

  it('la Clôture ne plafonne pas l’ajout de points', () => {
    let g = gameWith(4, { rouges: 18, bleus: 2 });
    expect(cloture(g.state)).toBe(3);
    g = run(g, { type: 'adjust', camp: 'bleus', delta: 10 });
    expect(g.state.scores.bleus).toBe(12);
  });
});

describe('Saisons, Annuler, Corriger, victoire', () => {
  it.each<[Players, Camp, number]>([
    [5, 'rouges', 27],
    [5, 'bleus', 21],
    [7, 'rouges', 25],
    [7, 'bleus', 21],
  ])('%i joueurs : les %s gagnent la Saison à %i, pas avant', (p, camp, target) => {
    let g = gameWith(p, { [camp]: target - 2 });
    g = run(g, { type: 'adjust', camp, delta: 1 });
    expect(g.state.pendingSeason).toBeNull();
    g = run(g, { type: 'adjust', camp, delta: 1 });
    expect(g.state.pendingSeason).toBe(camp);
    expect(run(g, { type: 'adjust', camp: 'bleus', delta: -1 })).toBe(g); // saisie bloquée
    g = run(g, { type: 'confirmSeason' });
    expect(g.state.seasons[camp]).toBe(1);
    expect(g.state.scores).toEqual({ rouges: 0, bleus: 0 });
    expect(g.state.pendingSeason).toBeNull();
  });

  it('Annuler après une validation de Saison restaure scores, Saisons et cibles', () => {
    let g = gameWith(5, { rouges: 26, bleus: 14 }, { bleus: 1 });
    g = run(g, { type: 'adjust', camp: 'rouges', delta: 1 }, { type: 'confirmSeason' });
    expect(targets(g.state)).toEqual([39, 31]);
    g = run(g, { type: 'undo' });
    expect(g.state.pendingSeason).toBe('rouges');
    expect(g.state.scores).toEqual({ rouges: 27, bleus: 14 });
    expect(g.state.seasons).toEqual({ rouges: 0, bleus: 1 });
    expect(targets(g.state)).toEqual([27, 21]);
    g = run(g, { type: 'undo' });
    expect(g.state.scores.rouges).toBe(26);
    expect(g.state.pendingSeason).toBeNull();
  });

  it('Corriger annule le dernier ajout sans attribuer la Saison', () => {
    let g = gameWith(7, { bleus: 12 });
    g = run(g, { type: 'adjust', camp: 'bleus', delta: 9 });
    expect(g.state.pendingSeason).toBe('bleus');
    g = run(g, { type: 'correct' });
    expect(g.state.scores.bleus).toBe(12);
    expect(g.state.seasons.bleus).toBe(0);
    expect(g.state.pendingSeason).toBeNull();
  });

  it('Corriger sans confirmation en cours ne fait rien', () => {
    const g = run(gameWith(4), { type: 'adjust', camp: 'rouges', delta: 3 });
    expect(run(g, { type: 'correct' })).toBe(g);
  });

  it('deux Saisons gagnées déclenchent la victoire', () => {
    let g = gameWith(7, { rouges: 36 }, { rouges: 1, bleus: 1 });
    g = run(g, { type: 'adjust', camp: 'rouges', delta: 1 }, { type: 'confirmSeason' });
    expect(g.state.winner).toBe('rouges');
    expect(g.state.seasons.rouges).toBe(2);
    expect(run(g, { type: 'adjust', camp: 'bleus', delta: 1 })).toBe(g);
    g = run(g, { type: 'undo' });
    expect(g.state.winner).toBeNull();
    expect(g.state.pendingSeason).toBe('rouges');
  });

  it('Annuler sans historique ne fait rien', () => {
    const g = gameWith(4);
    expect(canUndo(g)).toBe(false);
    expect(run(g, { type: 'undo' })).toBe(g);
  });
});
