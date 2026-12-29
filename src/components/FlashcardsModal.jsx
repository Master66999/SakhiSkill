import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Layers, Loader2, X } from 'lucide-react';
import { api } from '../api/client.js';

export default function FlashcardsModal({ onClose, onReviewed }) {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api
      .getDueFlashcards()
      .then((res) => setCards(res.cards || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleRate(quality) {
    const card = cards[idx];
    if (!card || saving) return;
    setSaving(true);
    try {
      await api.reviewLesson(card.lessonId, { quality }).catch(() => {});
      if (idx + 1 >= cards.length) {
        setDone(true);
        onReviewed?.();
      } else {
        setIdx((i) => i + 1);
        setFlipped(false);
      }
    } finally {
      setSaving(false);
    }
  }

  const card = cards[idx];

  return (
    <div
      role="dialog"
      aria-label="Active Recall Flashcards"
      className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4"
    >
      <div className="tactile-card-lg bg-surface text-ink max-w-lg w-full p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-violet" />
            <h2 className="text-xl font-extrabold">Interleaved Flashcards</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close flashcards"
            className="p-1.5 rounded-xl border-2 border-ink hover:bg-sky/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-2">
            <Loader2 className="w-7 h-7 animate-spin text-violet mx-auto" />
            <p className="text-xs font-bold text-muted">Building your interleaved deck...</p>
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-ink/25 bg-sky/20 p-6 text-center space-y-2">
            <p className="font-extrabold text-sm">No flashcards yet</p>
            <p className="text-xs text-muted">
              Create a quest or complete a lesson to populate your active recall deck.
            </p>
          </div>
        ) : done ? (
          <div className="rounded-2xl border-3 border-ink bg-green/20 p-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-green mx-auto" />
            <h3 className="text-xl font-extrabold">Session Complete!</h3>
            <p className="text-xs font-bold text-muted">
              You reviewed {cards.length} interleaved active recall cards.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold cursor-pointer"
            >
              Back to Dashboard
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-extrabold text-muted">
              <span>
                Card {idx + 1} of {cards.length} • {card.skill}
              </span>
              {card.isDue && (
                <span className="px-2 py-0.5 rounded-full bg-pink text-ink border-2 border-ink">
                  Due Review
                </span>
              )}
            </div>

            <div className="rounded-2xl border-3 border-ink bg-sky/25 p-5 min-h-[170px] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase text-muted">
                  {card.lessonTitle}
                </p>
                <p className="text-lg font-extrabold leading-snug">{card.prompt}</p>
              </div>

              {flipped && (
                <div className="rounded-xl border-2 border-ink bg-white p-3.5 text-sm font-bold text-ink">
                  {card.answer}
                </div>
              )}
            </div>

            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="tactile-btn w-full bg-yellow text-ink py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye className="w-4 h-4" /> Reveal Answer
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRate(2)}
                  className="tactile-btn bg-pink/35 text-ink py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  Hard
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRate(4)}
                  className="tactile-btn bg-sky text-ink py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  Good
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRate(5)}
                  className="tactile-btn bg-green text-ink py-2.5 text-xs font-extrabold cursor-pointer"
                >
                  Easy
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
