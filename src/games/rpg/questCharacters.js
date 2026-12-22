const characters = [
  { title: 'Forest Guide', sprite: 'villager', intro: 'Hello, adventurer! The forest crystals have lost their light. Will you help me restore one word?' },
  { title: 'Trail Ranger', sprite: 'ranger', intro: 'Good to see a traveller! The old trails are safer when we remember our words. Can you solve my challenge?' },
  { title: 'Word Merchant', sprite: 'merchant', intro: 'I trade in things more precious than gold: words! Show me what you know, and earn some coins.' },
  { title: 'Word Scholar', sprite: 'scholar', intro: 'Every word unlocks a little more of the world. Let us see what you have learned.' },
  { title: 'Friendly Listener', sprite: 'listener', intro: 'Welcome! Listen carefully and take your time. I have a little vocabulary challenge for you.' },
  { title: 'Forest Mentor', sprite: 'mentor', intro: 'You have come a long way. Put your knowledge to work and help the forest grow brighter.' },
];
const villageCharacters = [
  {title:'Garden Keeper',sprite:'villager',intro:'Welcome to our village! The festival lanterns need their light. Help me complete a word challenge to restore the Harvest Crystal.'},
  {title:'Village Ranger',sprite:'ranger',intro:'I look after the paths and bridges. A good traveller remembers new words along the way. Ready for a challenge?'},
  {title:'Market Merchant',sprite:'merchant',intro:'The market is almost ready for the festival. Trade me a correct answer and I will reward you with coins!'},
  {title:'Village Historian',sprite:'scholar',intro:'Our village has many stories. Every word has a meaning worth remembering. Can you solve this one?'},
  {title:'Festival Musician',sprite:'listener',intro:'The fountain plaza will soon be full of music. Let us practise a word together before the celebrations.'},
  {title:'Festival Mentor',sprite:'mentor',intro:'Help the village collect all three festival crystals, and the Grand Word Hall will open!'},
];
const campusCharacters = [
  {title:'Garden Guide',sprite:'villager',intro:'Welcome to the campus! Find the Discovery Crystal by helping the guides. May I test your vocabulary?'},
  {title:'Campus Explorer',sprite:'ranger',intro:'There is so much to discover around our school. Solve this challenge and keep exploring!'},
  {title:'Student Ambassador',sprite:'merchant',intro:'Hey, explorer! Can you help me with this word? We can earn a reward together.'},
  {title:'Library Scholar',sprite:'scholar',intro:'The library is full of wonderful words. Show me that you know the meaning of this one.'},
  {title:'Language Coach',sprite:'listener',intro:'Let us practise our vocabulary skills. Take your time and choose your answer carefully.'},
  {title:'Campus Mentor',sprite:'mentor',intro:'You are getting closer to the Hall of Knowledge. One more word brings you closer to the final trial.'},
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
  const cast=theme==='village'?villageCharacters:theme==='campus'?campusCharacters:characters;
  const c=cast[i%cast.length];
  const title=c.title;
  let intro=c.intro;
  if (encounter.retry) intro = 'Welcome back! Every mistake is a chance to learn. Ready to give this word another try?';
  return {...c,title,intro,type: LABELS[encounter.mode] || 'Vocabulary Challenge'};
}
