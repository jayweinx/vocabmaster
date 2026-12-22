const characters = [
  { title: 'Forest Guide', sprite: 'villager', intro: 'Hello, adventurer! The forest crystals have lost their light. Will you help me restore one word?' },
  { title: 'Trail Ranger', sprite: 'ranger', intro: 'Good to see a traveller! The old trails are safer when we remember our words. Can you solve my challenge?' },
  { title: 'Word Merchant', sprite: 'merchant', intro: 'I trade in things more precious than gold: words! Show me what you know, and earn some coins.' },
  { title: 'Word Scholar', sprite: 'scholar', intro: 'Every word unlocks a little more of the world. Let us see what you have learned.' },
  { title: 'Friendly Listener', sprite: 'listener', intro: 'Welcome! Listen carefully and take your time. I have a little vocabulary challenge for you.' },
  { title: 'Forest Mentor', sprite: 'mentor', intro: 'You have come a long way. Put your knowledge to work and help the forest grow brighter.' },
];
const LABELS = {
  WORD_TO_MEANING: 'Choose the Meaning',
  MEANING_TO_WORD: 'Choose the Word',
  AUDIO_TO_MEANING: 'Listening Challenge',
};
export function questCharacter(encounter, theme='forest') {
  if (encounter.boss || encounter.id === 'boss') return { title: 'Word Guardian', type: 'Boss Challenge', sprite: 'guardian', intro: 'You have reached my gate. Prove your knowledge in the final trial, and the adventure is yours to complete!' };
  if (encounter.mode === 'MATCH') return { title: 'Treasure Keeper', type: 'Treasure Match', sprite: encounter.cleared ? 'chestOpen' : 'chestClosed', intro: 'A mysterious treasure chest! Match the words to their meanings and discover the reward inside.' };
  if (encounter.mode === 'SENTENCE_BUILDER') return { title: 'Sentence Mentor', type: 'Sentence Builder', sprite: 'mentor', intro: 'Words are like puzzle pieces. Arrange them in the right order to unlock my challenge.' };
  const i = Number(String(encounter.id || '').split('-').pop()) || 0;
  const c = characters[i % characters.length];
  const title = theme !== 'forest' && i % characters.length === 0 ? (theme === 'village' ? 'Village Guide' : 'Campus Guide') : c.title;
  let intro = c.intro;
  if (theme !== 'forest' && i % characters.length === 0) intro = 'Hello, explorer! I have a vocabulary challenge for you. Will you show me what you know?';
  if (encounter.retry) intro = 'Welcome back! Every mistake is a chance to learn. Ready to give this word another try?';
  return {...c,title,intro,type: LABELS[encounter.mode] || 'Vocabulary Challenge'};
}
