import { useCallback, useEffect, useRef, useState } from 'react';
import { startVocabularyChallenge, submitVocabularyChallenge } from '../services/learningXpService';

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

  const prepareChallenge = useCallback((wordId, questionType, pairWordIds = null) =>
    startVocabularyChallenge({ wordId, questionType, pairWordIds, mode, playerId }), [mode, playerId]);

  const recordAnswer = useCallback((challenge, answer) => {
    if (!playerId || !challenge?.challenge_id) return Promise.resolve(null);
    const currentGeneration = generation.current;
    return submitVocabularyChallenge({ challenge, answer, playerId }).then(result => {
      if (currentGeneration !== generation.current || !result || result.awarded_xp <= 0) return result;
      setSessionXp(value => value + result.awarded_xp);
      setFeedback({ amount: result.awarded_xp, recovered: result.items.some(item => item.recovered) });
      clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setFeedback(null), 2200);
      return result;
    }).catch(() => null); // A failed XP request never interrupts the game answer.
  }, [playerId]);

  return { sessionXp, feedback, prepareChallenge, recordAnswer, resetSessionXp };
}
