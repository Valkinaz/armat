import { describe, expect, it } from 'vitest';
import {
  blockItems, createSession, evaluateAnswer, grammarQuestions, mixedBlockItems,
  prepareGrammarQuestion, retryQuestions, sessionReducer,
} from '../training/model.ts';
import { dativeLesson } from './dative-lesson.ts';
import { grammarLessons } from './grammar-lessons.ts';
import type { SentenceBlock } from './types.ts';

const blocks = dativeLesson.blocks as SentenceBlock[];
const exercises = blocks.flatMap((block) => block.exercises);
const choices = exercises.filter((item) => item.type === 'choice');
const constantRandom = () => 0.25;

function tableForms(block: SentenceBlock) {
  if (typeof block.detail === 'string') throw new Error('Ожидались группы теории');
  return block.detail.flatMap((group) => group.forms ?? []);
}

describe('дательный падеж', () => {
  it('идёт сразу после родительного падежа и содержит девять блоков', () => {
    const previous = grammarLessons.findIndex((lesson) => lesson.id === 'genitive-case');
    expect(previous).toBeGreaterThanOrEqual(0);
    expect(grammarLessons[previous + 1]).toBe(dativeLesson);
    expect(dativeLesson).toMatchObject({ id: 'dative-case', title: 'Дательный падеж' });
    expect(blocks.map((block) => block.id)).toEqual([
      'time-expressions', 'basic', 'stem-changes', 'ending-an', 'ending-oj',
      'people', 'time', 'exceptions', 'utyun',
    ]);
  });

  it('переносит все формы и переводы из таблиц в отдельные задания', () => {
    for (const block of blocks) {
      const forms = tableForms(block);
      const words = block.exercises
        .filter((item) => item.type === 'choice')
        .filter((item) => item.prompt === '___');
      expect(words).toHaveLength(forms.length);
      for (const entry of forms) {
        expect(words.find((item) => item.cue === entry.initial)).toMatchObject({
          answers: entry.answers,
          ru: entry.practiceRu ?? entry.ru,
        });
      }
    }
  });

  it('содержит 67 полных предложений', () => {
    const sentences = blocks.flatMap((block) => block.examples).filter((example) => !example.choiceOnly);
    expect(sentences).toHaveLength(67);
  });

  it.each([
    ['հարևաններ', 'հարևան', 'հարևաններին', 'сосед', 'соседи'],
    ['սեղաններ', 'սեղան', 'սեղաններին', 'стол', 'столы'],
    ['աթոռներ', 'աթոռ', 'աթոռներին', 'стул', 'стулья'],
    ['աշակերտներ', 'աշակերտ', 'աշակերտներին', 'ученик', 'ученики'],
    ['մայրեր', 'մայր', 'մայրերին', 'мать', 'матери'],
  ])('показывает перевод единственного числа и тренирует множественное для %s', (initial, singular, answer, ru, practiceRu) => {
    const basic = blocks.find((block) => block.id === 'basic')!;
    expect(tableForms(basic).find((entry) => entry.initial === initial)).toMatchObject({
      singular, ru, practiceRu, answers: [answer],
    });
    expect(choices.find((item) => item.prompt === '___' && item.cue === initial)).toMatchObject({
      ru: practiceRu, answers: [answer],
    });
  });

  it('тренирует все двенадцать месяцев в предложениях и показывает три в таблице', () => {
    const time = blocks[0];
    expect(tableForms(time).map((entry) => entry.answers[0])).toEqual([
      'հունվարին', 'մայիսին', 'նոյեմբերին',
    ]);
    const monthAnswers = time.exercises
      .filter((item) => item.type === 'choice')
      .filter((item) => item.practiceGroup === 'months' && item.prompt !== '___')
      .flatMap((item) => item.answers);
    expect(monthAnswers).toEqual([
      'հունվարին', 'փետրվարին', 'մարտին', 'ապրիլին', 'մայիսին', 'հունիսին',
      'հուլիսին', 'օգոստոսին', 'սեպտեմբերին', 'հոկտեմբերին', 'նոյեմբերին', 'դեկտեմբերին',
    ]);
  });

  it.each([
    ['Դասը ժամը ___ է։', 'երեքին', 'Դասը ժամը երեքին է։'],
    ['Ես շաբաթ ___ ազատ եմ։', 'օրը', 'Ես շաբաթ օրը ազատ եմ։'],
  ])('пропускает одно слово в выражении %s', (prompt, answer, sentence) => {
    const choice = choices.find((item) => item.prompt === prompt)!;
    expect(choice).toMatchObject({ answers: [answer], sentence });
    const build = exercises.find((item) => item.type === 'build' && item.exampleId === choice.exampleId);
    expect(build).toMatchObject({ words: sentence.split(' ') });
  });

  it.each([
    ['___', 'ժամ', ['ժամվան', 'ժամին']],
    ['___', 'ամիս', ['ամսվան', 'ամսին']],
    ['___', 'ծնունդ', ['ծննդյանը', 'ծնունդին']],
    ['Ես ___ զբաղված եմ։', undefined, ['առավոտյան', 'առավոտը']],
    ['Նա ___ հոգնած է։', undefined, ['երեկոյան', 'իրիկունը']],
  ] as const)('включает все согласованные ответы для %s %s', (prompt, cue, answers) => {
    expect(choices.find((item) => item.prompt === prompt && item.cue === cue)?.answers).toEqual(answers);
  });

  it('даёт четыре уникальных варианта и восстанавливает предложение с выбранной верной формой', () => {
    for (const choice of choices) {
      expect(choice.prompt.split('___')).toHaveLength(2);
      expect(choice.options).toHaveLength(4);
      expect(new Set(choice.options).size).toBe(4);
      const question = prepareGrammarQuestion(choice, constantRandom);
      for (const answer of choice.answers) {
        expect(answer).not.toMatch(/\s/);
        expect(choice.options).toContain(answer);
        expect(evaluateAnswer(question, answer)).toMatchObject({
          good: true, sentence: choice.prompt.replace('___', answer),
        });
      }
      for (const distractor of choice.options.filter((item) => !choice.answers.includes(item))) {
        expect(evaluateAnswer(question, distractor).good).toBe(false);
      }
    }
  });

  it('покрывает подгруппы в обоих форматах и даёт 27 разных примеров в смешанной тренировке', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let value = seed;
      const random = () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
      };
      const mixed = blocks.flatMap((block) => {
        const groups = new Set(block.exercises.map((item) => item.practiceGroup));
        expect(groups).not.toContain(undefined);
        for (const mode of ['choice', 'build'] as const) {
          const items = blockItems(block, mode, random).filter((item) => 'type' in item);
          const count = block.exercises.filter((item) => item.type === mode).length;
          expect(items).toHaveLength(Math.min(count, 6));
          expect(items.every((item) => item.type === mode)).toBe(true);
          expect(new Set(items.map((item) => item.practiceGroup))).toEqual(groups);
        }

        const items = mixedBlockItems(block, random).filter((item) => 'type' in item);
        expect(items).toHaveLength(3);
        expect(new Set(items.map((item) => item.type))).toEqual(new Set(['choice', 'build']));
        expect(new Set(items.map((item) => item.practiceGroup))).toEqual(groups);
        return items;
      });
      expect(mixed).toHaveLength(27);
      expect(new Set(mixed.map((item) => item.exampleId)).size).toBe(27);
    }
  });

  it('повторяет только ошибки и сохраняет исходные задания обоих форматов', () => {
    const choice = choices.find((item) => item.cue === 'ծնունդ')!;
    const build = exercises.find((item) => item.type === 'build' && item.sentence === 'Դասը ժամը երեքին է։')!;
    if (build.type !== 'build') throw new Error('Ожидалось задание на сборку');
    const correct = choices.find((item) => item.cue === 'ժամ')!;
    let session = createSession({
      id: 'dative',
      kind: 'grammar',
      mode: 'Смешанная тренировка',
      originPath: '/grammar/dative-case',
      questions: grammarQuestions([choice, build, correct], constantRandom),
    });

    session = sessionReducer(session, {
      type: 'choose', value: choice.options.find((item) => !choice.answers.includes(item))!,
    })!;
    session = sessionReducer(session, { type: 'next' })!;
    for (let i = 0; i < build.words.length; i++) {
      session = sessionReducer(session, { type: 'add-word', index: (i + 1) % build.words.length })!;
    }
    session = sessionReducer(session, { type: 'check-build' })!;
    session = sessionReducer(session, { type: 'next' })!;
    session = sessionReducer(session, { type: 'choose', value: 'ժամին' })!;
    session = sessionReducer(session, { type: 'next' })!;

    expect(session).toMatchObject({ completed: true, correct: 1 });
    const questions = retryQuestions(session.mistakes, constantRandom);
    const retry = sessionReducer(session, { type: 'retry', questions })!;
    expect(retry.questions).toHaveLength(2);
    expect(retry.questions).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'choice', exercise: choice }),
      expect.objectContaining({ kind: 'build', exercise: build }),
    ]));
    expect(retry).toMatchObject({ current: 0, completed: false, originPath: session.originPath });
  });
});
