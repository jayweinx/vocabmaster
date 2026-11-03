import { useCallback, useEffect, useRef, useState } from 'react';
import { recordVocabularyAttempt } from '../services/learningXpService';

export default function useLearningXp(playerId, mode) {
  const [sessionXp, setSessionXp] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const generation = useRef(0);
  const feedbackTimer = useRef(null);

  useEffect(() => () => {
    generation.current += 1;
    clearTimeout(feedbackTimer.current);
  }, []);

  const resetSessionXp = useCallback(() => {
    generation.current += 1;
    clearTimeout(feedbackTimer.current);
    setSessionXp(0);
    setFeedback(null);
  }, []);

  const recordAnswer = useCallback((wordId, correct) => {
    if (!playerId || !wordId || typeof correct !== 'boolean') return;
    const currentGeneration = generation.current;
    void recordVocabularyAttempt({ wordId, mode, correct, playerId }).then(result => {
      if (currentGeneration !== generation.current || !result || result.awarded_xp <= 0) return;
      setSessionXp(value => value + result.awarded_xp);
      setFeedback({ amount: result.awarded_xp, recovered: result.recovered });
      window.dispatchEvent(new Event('vocabmaster-xp-updated'));
      clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setFeedback(null), 2200);
    }).catch(() => undefined); // XP sync must never interrupt an answer.
  }, [mode, playerId]);

  return { sessionXp, feedback, recordAnswer, resetSessionXp };
}
