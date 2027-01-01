import { describe, expect, it } from 'vitest';
import { EVENT_CARDS, eventCard, isValidEvents, newEvents } from '../src/game/events';
import type { Game } from '../src/game/reducer';
import type { Camp, Players } from '../src/game/rules';
import { gameWith, run } from './helpers';

const isNeutral = (id: number) => eventCard(id).category === 'neutre';

/** Partie dont la carte du Tour est imposée. */
function withCard(id: number, scores: Partial<Record<Camp, number>>, players: Players = 4): Game {
  const g = gameWith(players, scores, {}, { events: 'animee' });
  const events = g.state.events!;
  return { ...g, state: { ...g.state, events: { ...events, current: id, draw: events.draw.filter((c) => c !== id) } } };
}

describe('cartes', () => {
  it('30 événements avec un effet, 15 cartes neutres sans effet, numérotées dans l’ordre', () => {
    expect(EVENT_CARDS.map((c) => c.id)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
    expect(EVENT_CARDS.filter((c) => c.effect).map((c) => c.id)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(EVENT_CARDS.filter((c) => c.category === 'neutre')).toHaveLength(15);
  });
});

describe('pioche', () => {
  it.each([
    ['animee', 30],
    ['tranquille', 15],
  ] as const)('soirée %s : %i événements et 15 neutres', (mode, active) => {
    for (const seed of [0, 1, 4_294_967_295]) {
      const e = newEvents(mode, seed);
      expect(isValidEvents(e)).toBe(true);
      expect(e.draw.filter((id) => !isNeutral(id))).toHaveLength(active);
      expect(e.draw.filter(isNeutral)).toHaveLength(15);
    }
  });

  it('l’ordre et le choix des 15 événements dépendent de la graine', () => {
    const pick = (seed: number) => newEvents('tranquille', seed).draw;
    expect(pick(1)).toEqual(pick(1));
    expect(pick(1)).not.toEqual(pick(2));
    expect([...pick(1)].sort()).not.toEqual([...pick(2)].sort());
  });

  it('chaque carte sort une fois, puis la défausse est remélangée', () => {
    let g = gameWith(4, {}, {}, { events: 'tranquille' });
    expect(g.state.events!.current).toBeNull();
    const deck = [...g.state.events!.draw];
    const round = () =>
      deck.map(() => {
        g = run(g, { type: 'drawEvent' });
        expect(isValidEvents(g.state.events)).toBe(true);
        return g.state.events!.current!;
      });
    expect(round()).toEqual(deck);
    const second = round();
    expect(second).not.toEqual(deck);
    expect([...second].sort()).toEqual([...deck].sort());
  });

  it('Annuler remet la carte sur la pioche : le même événement ressort', () => {
    const g = run(gameWith(4, {}, {}, { events: 'animee' }), { type: 'drawEvent' });
    const back = run(g, { type: 'undo' });
    expect(back.state.events!.current).toBeNull();
    expect(run(back, { type: 'drawEvent' }).state).toEqual(g.state);
  });

  it('la pioche continue d’une Saison à l’autre', () => {
    let g = run(gameWith(4, { rouges: 20 }, {}, { events: 'animee' }), { type: 'drawEvent' });
    const events = g.state.events;
    g = run(g, { type: 'adjust', camp: 'rouges', delta: 1 });
    expect(run(g, { type: 'drawEvent' })).toBe(g); // bloqué pendant la confirmation
    g = run(g, { type: 'confirmSeason' });
    expect(g.state.events).toEqual(events);
  });

  it('sans l’extension, un nouveau Tour ne fait rien', () => {
    const g = gameWith(4);
    expect(run(g, { type: 'drawEvent' })).toBe(g);
  });
});

describe('représentations offertes ou perdues', () => {
  const after = (g: Game, camp: Camp) => run(g, { type: 'eventAdjust', camp });

  it('Soirée télévisée : +2, et le bonus peut faire gagner la Saison', () => {
    expect(after(withCard(27, { rouges: 5 }), 'rouges').state.scores.rouges).toBe(7);
    for (const from of [19, 20]) {
      const g = after(withCard(27, { rouges: from }), 'rouges');
      expect(g.state.scores.rouges).toBe(21);
      expect(g.state.pendingSeason).toBe('rouges');
      expect(run(g, { type: 'confirmSeason' }).state.seasons.rouges).toBe(1);
      expect(run(g, { type: 'correct' }).state.scores.rouges).toBe(from);
    }
    // 5 joueurs : le but des Rouges est 27
    expect(after(withCard(27, { rouges: 24 }, 5), 'rouges').state.pendingSeason).toBeNull();
  });

  it('Tomates bien mûres : −2 ; Soirée mime : −1 ; jamais sous 0', () => {
    expect(after(withCard(26, { bleus: 5 }), 'bleus').state.scores.bleus).toBe(3);
    expect(after(withCard(26, { bleus: 1 }), 'bleus').state.scores.bleus).toBe(0);
    expect(after(withCard(28, { bleus: 5 }), 'bleus').state.scores.bleus).toBe(4);
  });

  it('les autres cartes ne changent pas les scores', () => {
    const g = withCard(1, { bleus: 5 });
    expect(after(g, 'bleus')).toBe(g);
  });
});
