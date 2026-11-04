import test from 'node:test';
import assert from 'node:assert/strict';
import { challengeMatchesWord, optionCorrectForWord, quizServerType } from '../src/services/verifiedChallengeHelpers.js';

test('Quiz types retain the existing audio-to-English question while using server grading', () => {
  assert.equal(quizServerType('AUDIO_TO_ENG'),'AUDIO_TO_WORD');
  assert.equal(quizServerType('ENG_TO_MAN'),'WORD_TO_MEANING');
  assert.equal(quizServerType('SENTENCE_BUILDER'),'SENTENCE_BUILDER');
});

test('challenge presentation must match the visible vocabulary before verified XP is used', () => {
  const word={id:'w1',word:'save money every day',meaning:'save regularly',mandarin:'每天存钱'};
  const base={challenge_id:'c1',question_type:'WORD_TO_MEANING',prompt:{word:word.word},options:[]};
  assert.equal(challengeMatchesWord(base,word),true);
  assert.equal(challengeMatchesWord({...base,prompt:{word:'changed question'}},word),false);
  assert.equal(challengeMatchesWord({challenge_id:'c2',question_type:'AUDIO_TO_WORD',prompt:{audio:true},options:[{token:'t1',word:word.word}]},word),true);
  assert.equal(challengeMatchesWord({challenge_id:'c2',question_type:'AUDIO_TO_WORD',prompt:{audio:true},options:[{token:'t1',word:'changed'}]},word),false);
  assert.equal(challengeMatchesWord({challenge_id:'c3',question_type:'SENTENCE_BUILDER',prompt:{meaning:word.meaning,mandarin:word.mandarin},options:[{id:1,text:'every'},{id:2,text:'save'},{id:3,text:'day'},{id:4,text:'money'}]},word),true);
  assert.equal(challengeMatchesWord({challenge_id:'c3',question_type:'SENTENCE_BUILDER',prompt:{meaning:word.meaning,mandarin:word.mandarin},options:[{id:1,text:'every'},{id:2,text:'save'},{id:3,text:'day'},{id:4,text:'changed'}]},word),false);
});

test('matching options are tied to the displayed pair words and grade each item', () => {
  const pairs=[
    {id:'w1',word:'budget',meaning:'money plan',mandarin:'预算'},
    {id:'w2',word:'frugal',meaning:'careful with money',mandarin:'节俭'},
    {id:'w3',word:'save',meaning:'keep money',mandarin:'存钱'},
  ];
  const challenge={challenge_id:'c4',question_type:'MATCH',prompt:{pairs:pairs.map(({id,word})=>({id,word}))},options:pairs.map((pair,index)=>({token:`t${index}`,meaning:pair.meaning,mandarin:pair.mandarin}))};
  assert.equal(challengeMatchesWord(challenge,pairs[0],pairs),true);
  assert.equal(challengeMatchesWord({...challenge,options:challenge.options.slice(0,2)},pairs[0],pairs),false);
  assert.equal(optionCorrectForWord(challenge.options[1],pairs[1],'WORD_TO_MEANING'),true);
  assert.equal(optionCorrectForWord(challenge.options[1],pairs[0],'WORD_TO_MEANING'),false);
});
