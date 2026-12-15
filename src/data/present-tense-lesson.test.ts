import { describe, expect, it } from 'vitest';
import { blockItems, evaluateAnswer, grammarQuestions, mixedBlockItems, prepareGrammarQuestion, retryQuestions } from '../training/model.ts';
import { selectedVocabularyEntries, vocabularyQuestions } from '../vocabulary/model.ts';
import { grammarLessons } from './grammar-lessons.ts';
import { presentTenseLesson } from './present-tense-lesson.ts';
import type { ChoiceExercise, ChoiceTargetKind, SentenceBlock, SentenceExercise } from './types.ts';

const blocks = presentTenseLesson.blocks.map((block): SentenceBlock => {
  if (!block.exercises) throw new Error('Expected sentence block');
  return block;
});
const exercises = blocks.flatMap((block) => block.exercises);
const choices = exercises.filter((item) => item.type === 'choice');

function choice(sentence: string, target: ChoiceTargetKind): ChoiceExercise {
  const match = choices.find((item) => item.sentence === sentence && item.target === target);
  if (!match) throw new Error('Expected matching choice');
  return match;
}

function sampled(items: ReturnType<typeof blockItems>, size: number): SentenceExercise[] {
  const sentences = items.filter((item) => 'exampleId' in item);
  expect(sentences).toHaveLength(size);
  expect(new Set(sentences.map((item) => item.exampleId)).size).toBe(size);
  return sentences;
}

function kinds(items: SentenceExercise[]) {
  return items.map((item) => item.type === 'choice' ? item.target : item.type).sort();
}

describe('урок о настоящем времени', () => {
  it('содержит четыре блока и генерирует ровно одну сборку и каждую заданную цель на пример', () => {
    expect(grammarLessons[6]).toBe(presentTenseLesson);
    expect(blocks.map((block) => block.id)).toEqual(['affirmative', 'negative', 'questions', 'with-postposition']);
    expect(blocks.map((block) => [
      block.examples.length,
      block.exercises.filter((item) => item.type === 'choice').length,
      block.exercises.filter((item) => item.type === 'build').length,
    ])).toEqual([[32, 64, 32], [18, 36, 18], [18, 36, 18], [20, 24, 20]]);
    expect(new Set(exercises.map((item) => item.id)).size).toBe(248);
    expect(new Set(blocks.flatMap((block) => block.examples.map((example) => example.sentence))).size).toBe(88);
    for (const block of blocks) for (const example of block.examples) {
      if (!example.choiceTargets) throw new Error('Expected choice targets');
      const linked = block.exercises.filter((item) => item.exampleId === example.id);
      expect(linked).toHaveLength(example.choiceTargets.length + 1);
      expect(linked.filter((item) => item.type === 'build')).toEqual([
        expect.objectContaining({ id: example.id + '-build', words: example.sentence.split(' ') }),
      ]);
      for (const target of example.choiceTargets) {
        const item = linked.find((exercise) => exercise.id === example.id + '-choice-' + target.kind);
        if (item?.type !== 'choice') throw new Error('Expected choice exercise');
        expect(item).toMatchObject({ sentence: example.sentence, ru: example.ru, target: target.kind });
        expect(item.cue).toBe(target.cue);
        expect(item.prompt.replace('___', target.form)).toBe(example.sentence);
        const words = item.prompt.split(' ');
        expect(words[target.wordIndex]).toMatch(/^___։?$/);
        expect(item.options).toHaveLength(4);
        expect(new Set(item.options).size).toBe(4);
        expect(item.options).toEqual(target.options);
        expect(item.answers).toEqual(target.kind === 'auxiliary' && target.form === 'է' ? ['է', 'ա'] : [target.form]);
        expect(item.options).toEqual(expect.arrayContaining(item.answers));
      }
    }
  });

  it('сохраняет инфинитив строки, порядок закрытых вариантов и армянскую пунктуацию', () => {
    expect(choice('Դու հիմա գնում ես։', 'participle')).toMatchObject({
      cue: 'գնալ', options: ['գնում', 'գնալ', 'սկսում', 'զանգում'],
    });
    expect(choice('Ես գնում եմ գիրքը։', 'participle')).toMatchObject({
      cue: 'գնել', options: ['գնում', 'գնել', 'սկսում', 'զանգում'],
    });
    expect(choice('Դուք թարգմանում եք նամակը։', 'participle').options)
      .toEqual(['թարգմանում', 'թարգմանել', 'աշխատում', 'ապրում']);
    expect(choice('Դու սիրո՞ւմ ես երգել։', 'participle')).toMatchObject({
      prompt: 'Դու ___ ես երգել։', cue: 'սիրել', options: ['սիրո՞ւմ', 'սիրե՞լ', 'նվագո՞ւմ', 'երգո՞ւմ'],
    });
    expect(choice('Մենք հիմա գնո՞ւմ ենք։', 'participle').options)
      .toEqual(['գնո՞ւմ', 'գնա՞լ', 'սկսո՞ւմ', 'զանգո՞ւմ']);
    expect(choice('Ի՞նչ ես անում։', 'participle')).toMatchObject({
      prompt: 'Ի՞նչ ես ___։', ru: 'Что ты делаешь?', options: ['անում', 'անել', 'ընթրում', 'զբոսնում'],
    });
    expect(choice('Ո՞ւր եք դուք գնում հիմա։', 'auxiliary').prompt).toBe('Ո՞ւր ___ դուք գնում հիմա։');
    expect(choice('Նրանք հիմա ընթրո՞ւմ են։', 'auxiliary').prompt).toBe('Նրանք հիմա ընթրո՞ւմ ___։');
    expect(choice('Դու Աննային զանգո՞ւմ ես։', 'participle').answers).toEqual(['զանգո՞ւմ']);
    expect(choice('Ես ապրում եմ կնոջս հետ։', 'genitive').options).toEqual(['կնոջս', 'կնոջդ', 'կինս', 'կինը']);
    expect(choice('Դու ապրո՞ւմ ես մորդ հետ։', 'genitive')).toMatchObject({
      prompt: 'Դու ապրո՞ւմ ես ___ հետ։', cue: 'մայր + դ', options: ['մորդ', 'մորս', 'մայրդ', 'մորը'],
    });
    expect(choice('Նրանք աշխատում են հայերի հետ։', 'genitive').options)
      .toEqual(['հայերի', 'հայերին', 'հայեր', 'հայերը']);
    expect(choice('Հիմա դու Ալինայի հե՞տ ես։', 'genitive').prompt).toBe('Հիմա դու ___ հե՞տ ես։');
    expect(choices.filter((item) => item.sentence === 'Ո՞ւմ հետ ես հիմա։')).toEqual([
      expect.objectContaining({ target: 'auxiliary', prompt: 'Ո՞ւմ հետ ___ հիմա։' }),
    ]);
  });

  it('применяет особые ответы только в нужных упражнениях', () => {
    const negative = choice('Նա չի երգում։', 'auxiliary');
    expect(negative.options).toEqual(['չի', 'չէ', 'չենք', 'չեք']);
    const negativeQuestion = prepareGrammarQuestion(negative);
    expect(evaluateAnswer(negativeQuestion, 'չի').good).toBe(true);
    expect(evaluateAnswer(negativeQuestion, 'չէ').good).toBe(false);
    const affirmative = choice('Ո՞ւմ հետ է աշխատում Ելենան։', 'auxiliary');
    expect(affirmative.options).toEqual(['է', 'ա', 'ենք', 'եք']);
    expect(evaluateAnswer(prepareGrammarQuestion(affirmative), 'ա').good).toBe(true);
    for (const item of choices.filter((item) => !item.answers.includes('է')))
      expect(item.options).not.toContain('ա');
    const oldNegative = grammarLessons.find((lesson) => lesson.id === 'present-auxiliary')!.blocks
      .flatMap((block) => block.exercises ?? [])
      .find((item) => item.type === 'choice' && item.answers.includes('չէ'));
    expect(oldNegative).toMatchObject({ answers: ['չէ', 'չի'] });
  });

  it('соблюдает квоты и не повторяет пример при разных порядках случайной выборки', () => {
    for (const sample of [() => 0, () => 0.999, ...Array.from({ length: 10 }, (_, seed) => {
      let state = seed + 1;
      return () => (state = (state * 16807) % 2147483647) / 2147483647;
    })]) {
      const mixed = blocks.flatMap((block, index) => {
        const withPostposition = index === 3;
        const choiceItems = sampled(blockItems(block, 'choice', sample), 6);
        expect(kinds(choiceItems)).toEqual(withPostposition
          ? ['auxiliary', 'genitive', 'genitive', 'genitive', 'genitive', 'participle']
          : ['auxiliary', 'auxiliary', 'auxiliary', 'participle', 'participle', 'participle']);
        if (index === 2)
          expect(new Set(choiceItems.map((item) => item.practiceGroup))).toEqual(new Set(['yes-no', 'question-word']));
        expect(kinds(sampled(blockItems(block, 'build', sample), 6))).toEqual(Array(6).fill('build'));
        const mixedItems = sampled(mixedBlockItems(block, sample), 3);
        if (withPostposition)
          expect([['auxiliary', 'build', 'genitive'], ['build', 'genitive', 'participle']]).toContainEqual(kinds(mixedItems));
        else expect(kinds(mixedItems)).toEqual(['auxiliary', 'build', 'participle']);
        return mixedItems;
      });
      sampled(mixed, 12);
      const mistakes = grammarQuestions(mixed.slice(0, 3), sample);
      const retried = retryQuestions(mistakes, sample);
      expect(new Set(retried.map((item) => 'exercise' in item && item.exercise))).toEqual(
        new Set(mistakes.map((item) => 'exercise' in item && item.exercise)),
      );
    }
  });
});

it('набор глаголов использует оба перевода «покупать» и отдельные значения для ուտել', () => {
  const entries = selectedVocabularyEntries(['verbs']);
  expect(entries).toHaveLength(26);
  expect(entries.map((entry) => entry.hy)).toEqual(
    'խոսել գնալ սկսել զանգել պատասխանել ապրել սովորել գրել աշխատել բացել փակել ուտել խմել գնել առնել տեսնել նայել սիրել նվագել երգել նվիրել անել ընթրել զբոսնել թարգմանել լինել'.split(' '),
  );
  expect(selectedVocabularyEntries(['verbs', 'verbs'])).toEqual(entries);
  const forward = vocabularyQuestions({ setIds: ['verbs'], direction: 'hy-ru', size: 'all' });
  expect(forward.filter(({ prompt }) => ['գնել', 'առնել'].includes(prompt)).map(({ answers }) => answers))
    .toEqual([['покупать'], ['покупать']]);
  expect(forward.find(({ prompt }) => prompt === 'ուտել')?.answers).toEqual(['есть; кушать']);
  const reverse = vocabularyQuestions({ setIds: ['verbs'], direction: 'ru-hy', size: 'all' });
  expect(reverse.find(({ prompt }) => prompt === 'покупать')?.answers).toEqual(['գնել', 'առնել']);
  for (const meaning of ['есть', 'кушать'])
    expect(reverse.find(({ prompt }) => prompt === meaning)?.answers).toEqual(['ուտել']);
});
