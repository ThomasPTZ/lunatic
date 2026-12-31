// Écran de partie : bandeau Clôture, événement du Tour, colonnes des troupes, barre d'actions.
import {
  CAMPS,
  CAMP_NAMES,
  SEASONS_TO_WIN,
  cloture,
  isDecisive,
  remainingOf,
  targetOf,
  troupeSize,
  type Camp,
} from '../game/rules';
import { NEUTRAL_EFFECT, eventCard } from '../game/events';
import { canUndo, isLocked, scoreAfterEvent, type Action, type Game } from '../game/reducer';
import { h, setText } from './dom';
import { attachSwipe } from './swipe';

export interface GameScreenCallbacks {
  dispatch(action: Action): void;
  openMenu(): void;
  /** Nouveau Tour : révèle une carte Événement et l'affiche en grand. */
  newTour(): void;
  /** Affiche en grand la carte du Tour en cours. */
  openEvent(): void;
}

export interface GameScreen {
  el: HTMLElement;
  update(game: Game): void;
}

interface ColumnRefs {
  col: HTMLElement;
  pips: HTMLElement[];
  seasons: HTMLElement;
  score: HTMLElement;
  target: HTMLElement;
  remaining: HTMLElement;
  plus: HTMLButtonElement;
  minus: HTMLButtonElement;
}

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

export function createGameScreen(initial: Game, cb: GameScreenCallbacks): GameScreen {
  let game = initial;
  const withEvents = game.state.events !== null;

  // --- Bandeau Clôture ---
  const bannerValue = h('span', { class: 'banner-value' });
  const decisive = h('div', { class: 'banner-decisive' });
  const banner = h(
    'header',
    { class: 'banner', 'aria-live': 'polite' },
    h('div', { class: 'banner-main' }, h('span', { class: 'banner-label' }, 'Clôture'), bannerValue),
    decisive,
  );

  // --- Événement du Tour ---
  const eventTitle = h('span', { class: 'event-title' });
  const eventEffect = h('span', { class: 'event-effect' });
  const eventBtn = h('button', { class: 'btn-event', type: 'button' }, eventTitle, eventEffect);
  eventBtn.addEventListener('click', () => (game.state.events?.current == null ? cb.newTour() : cb.openEvent()));
  const adjustButtons = new Map<Camp, HTMLButtonElement>();
  for (const camp of CAMPS) {
    const b = h('button', { class: `btn-event-adjust camp-${camp}`, type: 'button' }, h('span', { class: 'event-who' }), h('span'));
    b.addEventListener('click', () => cb.dispatch({ type: 'eventAdjust', camp }));
    adjustButtons.set(camp, b);
  }
  const adjustRow = h('div', { class: 'event-adjust' }, ...adjustButtons.values());
  const eventStrip = h('section', { class: 'event-strip', 'aria-label': 'Événement du Tour', hidden: !withEvents }, eventBtn, adjustRow);

  // --- Aperçu du swipe ---
  const previewCamp = h('div', { class: 'preview-camp' });
  const previewValue = h('div', { class: 'preview-value' });
  const preview = h('div', { class: 'swipe-preview', 'aria-hidden': 'true', hidden: true }, previewCamp, previewValue);

  // --- Colonnes ---
  const refs = new Map<Camp, ColumnRefs>();
  const columns = h('main', { class: 'columns' });

  for (const camp of CAMPS) {
    const name = CAMP_NAMES[camp].name;
    const pips = Array.from({ length: SEASONS_TO_WIN }, () => h('span', { class: 'pip' }));
    const seasons = h('div', { class: 'col-seasons', role: 'img' }, ...pips);
    const plus = h('button', { class: 'btn-score btn-plus', type: 'button', 'aria-label': `Ajouter une date aux ${name}` }, '+');
    const minus = h('button', { class: 'btn-score btn-minus', type: 'button', 'aria-label': `Retirer une date aux ${name}` }, '−');
    const score = h('div', { class: 'col-score' });
    const target = h('div', { class: 'col-target' });
    const remaining = h('div', { class: 'col-remaining' });

    const col = h(
      'section',
      { class: `col camp-${camp}`, 'aria-label': name },
      h('h2', { class: 'col-name' }, name),
      h('div', { class: 'col-size' }, `${troupeSize(game.state, camp)} joueurs`),
      seasons,
      plus,
      h('div', { class: 'col-figures' }, score, target, remaining),
      minus,
    );

    plus.addEventListener('click', () => cb.dispatch({ type: 'adjust', camp, delta: 1 }));
    minus.addEventListener('click', () => cb.dispatch({ type: 'adjust', camp, delta: -1 }));

    attachSwipe(col, {
      bounds: () => (isLocked(game.state) ? null : { score: game.state.scores[camp], target: targetOf(game.state, camp) }),
      onPreview: (delta, y) => showPreview(camp, delta, y),
      onCommit: (delta) => {
        hidePreview();
        if (delta !== 0) cb.dispatch({ type: 'adjust', camp, delta });
      },
      onCancel: hidePreview,
    });

    refs.set(camp, { col, pips, seasons, score, target, remaining, plus, minus });
    columns.append(col);
  }

  function showPreview(camp: Camp, delta: number, clientY: number) {
    const from = game.state.scores[camp];
    preview.hidden = false;
    preview.className = `swipe-preview camp-${camp} ${clientY > window.innerHeight / 2 ? 'at-top' : 'at-bottom'}`;
    setText(previewCamp, CAMP_NAMES[camp].name);
    if (delta === 0) {
      setText(previewValue, `0 → ${from}`);
      preview.classList.add('is-zero');
    } else {
      setText(previewValue, `${signed(delta)} → ${from + delta}`);
    }
    refs.get(camp)?.col.classList.add('is-swiping');
  }

  function hidePreview() {
    preview.hidden = true;
    for (const r of refs.values()) r.col.classList.remove('is-swiping');
  }

  // --- Barre d'actions ---
  const undoBtn = h('button', { class: 'btn-action', type: 'button' }, 'Annuler');
  const tourBtn = withEvents
    ? h('button', { class: 'btn-action', type: 'button', 'aria-label': 'Nouveau Tour : révéler une carte Événement' }, 'Nouveau Tour')
    : null;
  const menuBtn = h('button', { class: 'btn-action', type: 'button', 'aria-haspopup': 'dialog' }, 'Menu');
  undoBtn.addEventListener('click', () => cb.dispatch({ type: 'undo' }));
  tourBtn?.addEventListener('click', () => cb.newTour());
  menuBtn.addEventListener('click', () => cb.openMenu());
  const actions = h('nav', { class: 'actions', 'aria-label': 'Actions' }, undoBtn, ...(tourBtn ? [tourBtn] : []), menuBtn);

  const el = h('div', { class: 'screen game' }, banner, eventStrip, columns, actions, preview);

  function updateEvent() {
    const s = game.state;
    if (s.events === null) return;
    const card = s.events.current === null ? null : eventCard(s.events.current);
    setText(eventTitle, card ? card.title : 'Premier Tour');
    setText(eventEffect, card ? (card.effect ?? NEUTRAL_EFFECT) : 'Touchez ici pour révéler le premier événement.');
    eventBtn.classList.toggle('is-neutral', card?.category === 'neutre');
    const adjust = card?.adjust;
    adjustRow.hidden = !adjust;
    if (!adjust) return;
    for (const [camp, b] of adjustButtons) {
      const { name } = CAMP_NAMES[camp];
      setText(b.children[0], adjust.who);
      setText(b.children[1], `${name} ${signed(adjust.delta)}`);
      b.setAttribute('aria-label', `${adjust.who} : ${name} ${signed(adjust.delta)}`);
      b.disabled = isLocked(s) || scoreAfterEvent(s, camp) === s.scores[camp];
    }
  }

  function update(next: Game) {
    game = next;
    const s = game.state;
    setText(bannerValue, String(cloture(s)));
    decisive.hidden = !isDecisive(s);
    const [a, b] = CAMPS.map((c) => targetOf(s, c));
    setText(
      decisive,
      a === b ? `Saison décisive : ${a} dates` : `Saison décisive : ${CAMPS.map((c) => `${CAMP_NAMES[c].name} ${targetOf(s, c)}`).join(', ')}`,
    );
    updateEvent();

    for (const [camp, r] of refs) {
      const score = s.scores[camp];
      const target = targetOf(s, camp);
      setText(r.score, String(score));
      r.score.setAttribute('aria-label', `${score} dates`);
      setText(r.target, `sur ${target}`);
      const rem = remainingOf(s, camp);
      setText(r.remaining, `reste ${rem}`);
      r.remaining.setAttribute('aria-label', `${rem} date${rem > 1 ? 's' : ''} restante${rem > 1 ? 's' : ''}`);
      r.pips.forEach((p, i) => p.classList.toggle('is-won', i < s.seasons[camp]));
      r.seasons.setAttribute('aria-label', `Saisons gagnées : ${s.seasons[camp]} sur ${SEASONS_TO_WIN}`);
      r.plus.disabled = isLocked(s) || score >= target;
      r.minus.disabled = isLocked(s) || score <= 0;
    }
    undoBtn.disabled = !canUndo(game);
  }

  update(game);
  return { el, update };
}
