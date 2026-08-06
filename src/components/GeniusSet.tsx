import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';

// ── Types ─────────────────────────────────────────────────────────────────────

type CardNumber = 1 | 2 | 3;
type Shape      = 'diamond' | 'squiggle' | 'oval';
type Shading    = 'solid' | 'striped' | 'open';
type Color      = 'red' | 'green' | 'purple';

interface Card {
  number:  CardNumber;
  shape:   Shape;
  shading: Shading;
  color:   Color;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const NUMBERS:  CardNumber[] = [1, 2, 3];
const SHAPES:   Shape[]      = ['diamond', 'squiggle', 'oval'];
const SHADINGS: Shading[]    = ['solid', 'striped', 'open'];
const COLORS:   Color[]      = ['red', 'green', 'purple'];

const COLOR_HEX: Record<Color, string> = {
  red:    '#cc2200',
  green:  '#1a7a1a',
  purple: '#6a1ab8',
};

// 5 vertical slots in a 60×90 viewBox — Y center of each slot
const SLOT_CENTERS: [number, number, number, number, number] = [21, 31, 45, 59, 69];

// Which slots are occupied per card number (always visually centered)
const ACTIVE_SLOTS: Record<CardNumber, number[]> = {
  1: [2],
  2: [1, 3],
  3: [0, 2, 4],
};

// Shape paths in a 40×18 local coordinate space (translated into place per slot)
const SHAPE_PATHS: Record<Exclude<Shape, 'oval'>, string> = {
  diamond:  'M 20,0 L 40,9 L 20,18 L 0,9 Z',
  squiggle: 'M 5,15 C 0,12 0,6 5,4 C 10,2 20,5 26,8 C 32,11 38,9 38,5 C 40,9 40,14 35,16 C 30,18 20,15 14,12 C 8,9 2,12 5,15 Z',
};

// ── Deck ──────────────────────────────────────────────────────────────────────

function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const number of NUMBERS)
    for (const shape of SHAPES)
      for (const shading of SHADINGS)
        for (const color of COLORS)
          deck.push({ number, shape, shading, color });
  return deck;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Game Logic ────────────────────────────────────────────────────────────────

// Each feature must be all-same (size 1) or all-different (size 3) — mixed is
// never valid. A triple is a set when at least minDiff features are all-different.
// minDiff=1 is the standard Set game; minDiff=4 requires all features to differ.
function isSet(a: Card, b: Card, c: Card, minDiff: number): boolean {
  let diffCount = 0;
  for (const attr of ['number', 'shape', 'shading', 'color'] as const) {
    const size = new Set([a[attr], b[attr], c[attr]]).size;
    if (size === 3)      diffCount++;
    else if (size !== 1) return false; // mixed 2+1 — invalid in every mode
  }
  return diffCount >= minDiff;
}

function findAllSets(cards: Card[], minDiff: number): [number, number, number][] {
  const result: [number, number, number][] = [];
  for (let i = 0; i < cards.length - 2; i++)
    for (let j = i + 1; j < cards.length - 1; j++)
      for (let k = j + 1; k < cards.length; k++)
        if (isSet(cards[i], cards[j], cards[k], minDiff))
          result.push([i, j, k]);
  return result;
}

// ── SVG Stripe Patterns (defined once, referenced by all card SVGs) ───────────

function SvgDefs() {
  return (
    <svg
      aria-hidden="true"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        {COLORS.map(color => (
          <pattern
            key={color}
            id={`gs-stripes-${color}`}
            patternUnits="userSpaceOnUse"
            width="5"
            height="5"
          >
            <line
              x1="0" y1="0" x2="0" y2="5"
              stroke={COLOR_HEX[color]}
              strokeWidth="2"
            />
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

// ── Card Face ─────────────────────────────────────────────────────────────────

function CardFace({ card }: { card: Card }) {
  const hex  = COLOR_HEX[card.color];
  const fill =
    card.shading === 'solid'   ? hex :
    card.shading === 'open'    ? 'none' :
    `url(#gs-stripes-${card.color})`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 60 90"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    >
      {ACTIVE_SLOTS[card.number].map(slotIdx => {
        const cy = SLOT_CENTERS[slotIdx];
        // Each shape is 40×18; center it horizontally (x offset = 10) and
        // vertically within its slot (y offset = slot_center − half_height)
        return (
          <g key={slotIdx} transform={`translate(10, ${cy - 9})`}>
            {card.shape === 'oval' ? (
              <ellipse
                cx="20" cy="9" rx="19" ry="8"
                fill={fill}
                stroke={hex}
                strokeWidth="2"
              />
            ) : (
              <path
                d={SHAPE_PATHS[card.shape]}
                fill={fill}
                stroke={hex}
                strokeWidth="2"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── Game State ────────────────────────────────────────────────────────────────

interface GameState {
  deck:      Card[];
  board:     Card[];
  selected:  number[];
  score:     number;
  message:   string;
  hintIndex: number | null;
  hintsUsed: number;
  startTime: number | null;  // null = idle (game not yet started)
  elapsed:   number;         // seconds, updated by interval
  finished:  boolean;
}

function initGame(): GameState {
  const shuffled = shuffle(buildDeck());
  return {
    deck:      shuffled.slice(12),
    board:     shuffled.slice(0, 12),
    selected:  [],
    score:     0,
    message:   '',
    hintIndex: null,
    hintsUsed: 0,
    startTime: null,
    elapsed:   0,
    finished:  false,
  };
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// Stable card key — each of the 81 combinations is unique in the deck
function cardKey(card: Card): string {
  return `${card.number}-${card.shape}-${card.shading}-${card.color}`;
}

// ── Breakpoint hook ──────────────────────────────────────────────────────────
// Uses useSyncExternalStore so SSR (Astro static build) gets a safe fallback
// and the client hydrates correctly without a mismatch.

const desktopQuery =
  typeof window !== 'undefined'
    ? window.matchMedia('(min-width: 1024px)')
    : null;

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    cb => {
      desktopQuery?.addEventListener('change', cb);
      return () => desktopQuery?.removeEventListener('change', cb);
    },
    () => desktopQuery?.matches ?? false,
    () => false, // SSR snapshot — assume portrait
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function GeniusSet() {
  const isDesktop = useIsDesktop();
  const [state, setState]     = useState<GameState>(initGame);
  const [minDiff, setMinDiff] = useState<number>(1);
  const [showInfo, setShowInfo] = useState<boolean>(false);

  // ── Timer ──
  // Starts when startTime transitions null → timestamp, stops when finished.
  const gameStarted = state.startTime !== null;
  useEffect(() => {
    if (!gameStarted || state.finished) return;
    const id = window.setInterval(() => {
      setState(s => {
        if (!s.startTime || s.finished) return s;
        return { ...s, elapsed: Math.floor((Date.now() - s.startTime) / 1000) };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameStarted, state.finished]);

  // ── Clear selection + hint when difficulty changes ──
  useEffect(() => {
    setState(s => ({ ...s, selected: [], hintIndex: null }));
  }, [minDiff]);

  // ── Auto-clear feedback message ──
  useEffect(() => {
    if (!state.message) return;
    const id = window.setTimeout(
      () => setState(s => ({ ...s, message: '' })),
      1400,
    );
    return () => window.clearTimeout(id);
  }, [state.message]);

  // ── Select a card ──
  const handleSelect = useCallback((idx: number) => {
    setState(s => {
      if (s.finished) return s;

      // Start the timer on the very first card click
      const startTime = s.startTime ?? Date.now();

      // Deselect if already selected
      if (s.selected.includes(idx)) {
        return { ...s, selected: s.selected.filter(i => i !== idx), startTime };
      }

      const newSelected = [...s.selected, idx];

      // Fewer than 3 selected — just update selection
      if (newSelected.length < 3) {
        return { ...s, selected: newSelected, startTime };
      }

      // 3 selected — validate
      const [i0, i1, i2] = newSelected;
      if (!isSet(s.board[i0], s.board[i1], s.board[i2], minDiff)) {
        return { ...s, selected: [], message: 'לא סט', startTime };
      }

      // ✓ Valid set — update the board
      const newBoard = [...s.board];
      const newDeck  = [...s.deck];

      const afterRemoval = newBoard.length - 3;
      if (afterRemoval < 12 && newDeck.length >= 3) {
        // Board would shrink below 12 — replace the three cards in-place
        for (const i of newSelected) {
          newBoard[i] = newDeck.shift()!;
        }
      } else {
        // Board has extra cards (or deck is depleted) — just remove,
        // letting the board shrink naturally back toward 12
        const sorted = [...newSelected].sort((a, b) => b - a);
        for (const i of sorted) newBoard.splice(i, 1);
      }

      const finished = newDeck.length === 0 && findAllSets(newBoard, minDiff).length === 0;

      return {
        ...s,
        deck:      newDeck,
        board:     newBoard,
        selected:  [],
        score:     s.score + 1,
        message:   '!נכון',
        hintIndex: null,
        startTime,
        finished,
      };
    });
  }, [minDiff]);

  // ── Hint: reveal one card from a random valid set ──
  const handleHint = useCallback(() => {
    setState(s => {
      if (s.hintIndex !== null || s.finished) return s;
      const sets = findAllSets(s.board, minDiff);
      if (sets.length === 0) return s;
      const pick      = sets[Math.floor(Math.random() * sets.length)];
      const hintIndex = pick[Math.floor(Math.random() * 3)];
      return { ...s, hintIndex, hintsUsed: s.hintsUsed + 1 };
    });
  }, [minDiff]);

  // ── Deal 3 more cards when no set exists on the board ──
  const handleDealMore = useCallback(() => {
    setState(s => {
      if (s.deck.length === 0) return s;
      const newBoard = [...s.board, ...s.deck.slice(0, 3)];
      const newDeck  = s.deck.slice(3);
      const finished = newDeck.length === 0 && findAllSets(newBoard, minDiff).length === 0;
      return { ...s, board: newBoard, deck: newDeck, hintIndex: null, finished };
    });
  }, [minDiff]);

  // ── New game ──
  const handleNewGame = useCallback(() => {
    setState(initGame);
  }, []);

  // ── Derived values ──
  const setsOnBoard = findAllSets(state.board, minDiff).length;
  const noSetsLeft  = setsOnBoard === 0 && !state.finished;

  return (
    <div>
      <SvgDefs />

      {/* ── Controls bar ── */}
      <div className="level is-mobile mb-4">
        <div className="level-left">
          <div className="level-item">
            <span className="tag is-light">
              ⏱ {formatTime(state.elapsed)}
            </span>
          </div>
          <div className="level-item">
            <span className="tag is-info is-light">
              סטים: {state.score}
            </span>
          </div>
          {state.hintsUsed > 0 && (
            <div className="level-item">
              <span className="tag is-warning is-light">
                רמזים: {state.hintsUsed}
              </span>
            </div>
          )}
          {/* ── Difficulty: min features that must differ ── */}
          <div className="level-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} dir="ltr">
              <button
                className="tag is-light"
                style={{ fontWeight: 'bold', minWidth: '24px' }}
                onClick={() => setMinDiff(d => Math.max(1, d - 1))}
                disabled={minDiff <= 1}
                title="הפחת דרישת הבדלים"
              >−</button>
              <span className="tag is-light" title="כמה תכונות חייבות להיות שונות בסט">
                {minDiff}/4 שונה
              </span>
              <button
                className="tag is-light"
                style={{ fontWeight: 'bold', minWidth: '24px' }}
                onClick={() => setMinDiff(d => Math.min(4, d + 1))}
                disabled={minDiff >= 4}
                title="הגדל דרישת הבדלים"
              >+</button>
              <button
                className="tag is-light"
                style={{ minWidth: '24px' }}
                onClick={() => setShowInfo(true)}
                aria-label="הסבר על רמות קושי"
                title="הסבר"
              >?</button>
            </div>
          </div>
        </div>

        <div className="level-right">
          {state.message && (
            <div className="level-item">
              <span className={`tag ${state.message === '!נכון' ? 'is-success' : 'is-danger'}`}>
                {state.message}
              </span>
            </div>
          )}
          <div className="level-item">
            <div className="buttons">
              {noSetsLeft && state.deck.length > 0 && (
                <button
                  className="tag is-info is-light"
                  onClick={handleDealMore}
                >
                  הוסף קלפים
                </button>
              )}
              <button
                className="tag is-warning is-light"
                onClick={handleHint}
                disabled={state.hintIndex !== null || noSetsLeft || state.finished}
                title={noSetsLeft ? 'אין סט על הלוח' : 'גלה קלף אחד מסט אפשרי'}
              >
                💡 רמז
              </button>
              <button
                className="tag is-light"
                onClick={handleNewGame}
              >
                🔄 משחק חדש
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── No-sets notice ── */}
      {noSetsLeft && state.deck.length === 0 && (
        <div className="notification is-warning is-light mb-4">
          <strong>אין יותר סטים</strong> — המשחק הסתיים!
        </div>
      )}

      {/* ── Finished banner ── */}
      {state.finished && (
        <div className="notification is-success mb-4">
          <strong>כל הכבוד! 🎉</strong>{' '}
          סיימת ב-<strong>{formatTime(state.elapsed)}</strong> עם {state.score} סטים
          {state.hintsUsed > 0 ? ` ו-${state.hintsUsed} רמזים` : ''}.
        </div>
      )}

      {/* ── Board ── */}
      <div className="fixed-grid has-3-cols-mobile has-4-cols-tablet">
      <div className="grid">
        {state.board.map((card, i) => {
          const selected = state.selected.includes(i);
          const hinted   = state.hintIndex === i;

          const borderStyle = selected ? '3px solid #3273dc'
                            : hinted   ? '3px solid #f5c518'
                            :            '2px solid #dbdbdb';
          const bgStyle     = selected ? '#eef3ff'
                            : hinted   ? '#fffbe6'
                            :            '#ffffff';
          const shadowStyle = hinted   ? '0 0 10px 3px rgba(245, 197, 24, 0.55)'
                            :            '0 1px 3px rgba(0,0,0,0.08)';

          return (
            <div key={cardKey(card)} className="cell" style={{ display: 'flex', justifyContent: 'center' }}>
              {/* Clickable card wrapper — landscape on desktop, portrait on mobile */}
              <div
                role="button"
                tabIndex={0}
                aria-label={`קלף: ${card.number} ${card.shape} ${card.shading} ${card.color}`}
                aria-pressed={selected}
                onClick={() => handleSelect(i)}
                onKeyDown={e => e.key === 'Enter' && handleSelect(i)}
                style={{
                  aspectRatio:     isDesktop ? '3 / 2' : '2 / 3',
                  ...(isDesktop ? { maxWidth: '260px' } : { maxHeight: '220px' }),
                  width:           '100%',
                  position:        'relative' as const,
                  overflow:        'hidden',
                  cursor:          'pointer',
                  borderRadius:    '10px',
                  boxSizing:       'border-box' as const,
                  userSelect:      'none'        as const,
                  transition:      'border-color 0.15s, background-color 0.15s, box-shadow 0.15s',
                  border:          borderStyle,
                  backgroundColor: bgStyle,
                  boxShadow:       shadowStyle,
                }}
              >
                {isDesktop ? (
                  // Portrait SVG rotated 90° to fill a landscape wrapper.
                  // The wrapper is W × W*(2/3). The portrait card before
                  // rotation is W*(2/3) wide × W tall (width = 66.666% of W,
                  // aspect-ratio 2:3 → height = W). After rotate(90°) it is
                  // visually W wide × W*(2/3) tall — fits the wrapper exactly.
                  <div style={{
                    position:      'absolute',
                    top:           '50%',
                    left:          '50%',
                    width:         '66.666%',
                    aspectRatio:   '2 / 3',
                    transform:     'translate(-50%, -50%) rotate(90deg)',
                    pointerEvents: 'none',
                  }}>
                    <CardFace card={card} />
                  </div>
                ) : (
                  <div style={{ padding: '6px', width: '100%', height: '100%', boxSizing: 'border-box' }}>
                    <CardFace card={card} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>

      {/* ── Info modal ── */}
      <div className={`modal${showInfo ? ' is-active' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-background" onClick={() => setShowInfo(false)} />
        <div className="modal-content">
          <div className="box">
            <p>
              בגרסה הרגילה של סט, שלושה קלפים הם ״סט״ אם שלושתם זהים או שלושתם שונים בכל אחת מארבע התכונות — כמות, צורה, צבע, מילוי.
            </p>
            <p>
              בגרסה שלנו מגדירים כמה תכונות <strong>חייבות</strong> להיות שונות כדי שהשלשה תיחשב סט:
            </p>
            <p><strong>1/4 שונה</strong> — המשחק כרגיל, מספיקה תכונה אחת שונה (כל השאר יכולות להיות זהות).</p>
            <p><strong>2/4 שונה</strong> — לפחות שתי תכונות חייבות להיות שונות בין שלושת הקלפים.</p>
            <p><strong>3/4 שונה</strong> — לפחות שלוש תכונות שונות, כמעט הכל צריך להיות שונה.</p>
            <p><strong>4/4 שונה</strong> — כל ארבע התכונות חייבות להיות שונות, סט ״של חכמים״.</p>
            <p className="is-size-7 has-text-grey">
              בכל המצבים, השלשה נפסלת אם יש תכונה שבה לא כל הקלפים זהים או שונים (אם שניים אדומים ואחד ירוק למשל)
            </p>
          </div>
        </div>
        <button className="modal-close is-large" aria-label="סגור" onClick={() => setShowInfo(false)} />
      </div>

      {/* ── Deck counter ── */}
      {!state.finished && (
        <p className="has-text-grey-light is-size-7 mt-2 has-text-left">
          {state.deck.length > 0
            ? `יש עוד ${state.deck.length} קלפים`
            : 'החפיסה נגמרה'}
        </p>
      )}
    </div>
  );
}
