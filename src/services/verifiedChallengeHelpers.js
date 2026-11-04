import { tokenizeSentence } from '../quiz/sentenceBuilderHelpers.js';

export const quizServerType = (quizType) => ({
  ENG_TO_MAN: 'WORD_TO_MEANING',
  MAN_TO_ENG: 'MEANING_TO_WORD',
  MEANING_TO_ENG: 'MEANING_TO_WORD',
  AUDIO_TO_ENG: 'AUDIO_TO_WORD',
  SENTENCE_BUILDER: 'SENTENCE_BUILDER',
})[quizType] || 'WORD_TO_MEANING';

const same = (a, b) => String(a ?? '') === String(b ?? '');
const sortedTexts = (items) => items.map(item => item.text).sort().join('\u001f');

export function challengeMatchesWord(challenge, word, pairWords = null) {
  if (!challenge?.challenge_id || !word?.id) return false;
  const prompt = challenge.prompt || {};
  if (challenge.question_type === 'MATCH') {
    if (!Array.isArray(pairWords) || !Array.isArray(prompt.pairs) || !Array.isArray(challenge.options)) return false;
    return pairWords.length === prompt.pairs.length && pairWords.every(pair =>
      prompt.pairs.some(item => same(item.id, pair.id) && same(item.word, pair.word))) &&
      pairWords.every(pair => challenge.options.some(item => same(item.meaning, pair.meaning) && same(item.mandarin, pair.mandarin)));
  }
  if (challenge.question_type === 'WORD_TO_MEANING') return same(prompt.word, word.word);
  if (challenge.question_type === 'AUDIO_TO_WORD')
    return prompt.audio === true && challenge.options.some(option => same(option.word, word.word));
  if (challenge.question_type === 'AUDIO_TO_MEANING')
    return same(prompt.audio_word, word.word);
  if (!same(prompt.meaning, word.meaning) || !same(prompt.mandarin, word.mandarin)) return false;
  if (challenge.question_type === 'SENTENCE_BUILDER') {
    return Array.isArray(challenge.options) &&
      sortedTexts(challenge.options) === sortedTexts(tokenizeSentence(word.word));
  }
  return ['MEANING_TO_WORD','SPELLING'].includes(challenge.question_type);
}

export function optionCorrectForWord(option, word, questionType) {
  if (!option || !word) return false;
  if (questionType === 'MEANING_TO_WORD' || questionType === 'AUDIO_TO_WORD') return same(option.word, word.word);
  return same(option.meaning, word.meaning) && same(option.mandarin, word.mandarin);
}
