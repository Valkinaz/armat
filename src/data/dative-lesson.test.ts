import { describe, expect, it } from 'vitest';
import { dativeLesson } from './dative-lesson.ts';
import { genitiveLesson } from './genitive-lesson.ts';
import { blockItems, evaluateAnswer, mixedBlockItems, prepareGrammarQuestion } from '../training/model.ts';
import type { ChoiceExercise } from './types.ts';

const blocks = dativeLesson.blocks;
const timeExpressions = blocks[0];
const choices = blocks.flatMap((block) =>
  (block.exercises ?? []).filter((item) => item.type === 'choice'),
);

describe('дательный падеж', () => {
  it.each([
    ['утром', ['առավոտյան', 'առավոտը']],
    ['вечером', ['երեկոյան', 'իրիկունը']],
    ['час', ['ժամվան', 'ժամին']],
    ['месяц', ['ամսվան', 'ամսին']],
    ['рождение', ['ծննդյանը', 'ծնունդին']],
  ])('принимает обе формы для «%s»', (ru, answers) => {
    const choice = choices.find((item) => item.ru === ru && item.prompt === '___')!;
    expect(choice.answers).toEqual(answers);
    const question = prepareGrammarQuestion(choice);
    for (const answer of answers)
      expect(evaluateAnswer(question, answer)).toMatchObject({ good: true, sentence: answer });
  });

  it.each([
    ['в три часа', 'ժամը ___', 'երեքին', 'ժամը երեքին'],
    ['в субботу', 'շաբաթ ___', 'օրը', 'շաբաթ օրը'],
  ])('проверяет одно слово в выражении «%s»', (ru, prompt, answer, sentence) => {
    const choice = choices.find((item) => item.ru === ru)!;
    expect(choice).toMatchObject({ prompt, sentence, answers: [answer] });
    expect(evaluateAnswer(prepareGrammarQuestion(choice), answer)).toMatchObject({ good: true, sentence });
  });

  it('учитывает контекст и сохраняет полное предложение для сборки', () => {
    const choice = choices.find((item) => item.prompt === 'Մենք հանդիպեցինք մայիս ___։')!;
    expect(choice.sentence).toBe('Մենք հանդիպեցինք մայիս ամսին։');
    expect(choice.answers).toEqual(['ամսին']);
    expect(choice.options).toEqual(['ամսին', 'ամսի', 'ամսվա', 'ամսից']);
    expect(choice.options).not.toContain('ամսվան');
    expect(evaluateAnswer(prepareGrammarQuestion(choice), 'ամսվան').good).toBe(false);

    const morning = timeExpressions.exercises!.find((item): item is ChoiceExercise =>
      item.type === 'choice' && item.prompt === 'Նա աշխատում է ___։',
    )!;
    expect(morning.answers).toEqual(['առավոտյան', 'առավոտը']);
    const alternate = 'Նա աշխատում է առավոտը։';
    expect(evaluateAnswer(prepareGrammarQuestion(morning), 'առավոտը')).toMatchObject({
      good: true, sentence: alternate,
    });
    const build = timeExpressions.exercises!.find((item) =>
      item.type === 'build' && item.exampleId === morning.exampleId,
    )!;
    expect(build.sentence).toBe('Նա աշխատում է առավոտյան։');
    expect(evaluateAnswer(prepareGrammarQuestion(build), alternate).good).toBe(false);
  });

  it.each([
    ['Երեխաները ծաղիկներ են տալիս իրենց ___։', 'Երեխաները ծաղիկներ են տալիս իրենց մայրերին։', 'մայրերին', 'մայրերի'],
    ['Մենք ձգտում ենք մեր ___։', 'Մենք ձգտում ենք մեր երջանկությանը։', 'երջանկությանը', 'երջանկության'],
  ])('проверяет определённую форму в контексте «%s»', (prompt, sentence, correct, incorrect) => {
    const choice = choices.find((item) => item.prompt === prompt)!;
    expect(choice.answers).toEqual([correct]);
    expect(choice.options).toContain(incorrect);
    const question = prepareGrammarQuestion(choice);
    expect(evaluateAnswer(question, correct)).toMatchObject({ good: true, sentence });
    expect(evaluateAnswer(question, incorrect).good).toBe(false);
    const build = blocks.flatMap((block) => block.exercises ?? [])
      .find((item) => item.exampleId === choice.exampleId && item.type === 'build');
    expect(build).toMatchObject({ sentence, ru: choice.ru, words: sentence.split(' ') });
  });

  it.each([
    ['Իմ ծննդյան օրը դեկտեմբերին է։', ['դեկտեմբերին', 'հունվարին', 'նոյեմբերին', 'մայիսին'], 'в декабре', 'դեկտեմբերը'],
    ['Աննայի ծննդյան օրը մայիսին է։', ['մայիսին', 'հունվարին', 'նոյեմբերին', 'դեկտեմբերին'], 'в мае', 'մայիսը'],
    ['Ձմռանը ցուրտ է։', ['Ձմռանը', 'Գարնանը', 'Ամռանը', 'Աշնանը'], 'зима', 'ձմեռը'],
    ['Ամռանը շոգ է։', ['Ամռանը', 'Գարնանը', 'Աշնանը', 'Ձմռանը'], 'лето', 'ամառը'],
  ])('меняет варианты только в контексте «%s»', (sentence, options, ru, standaloneDistractor) => {
    expect(choices.find((item) => item.sentence === sentence)).toMatchObject({
      answers: [options[0]], options,
    });
    expect(choices.find((item) => item.prompt === '___' && item.ru === ru)?.options)
      .toContain(standaloneDistractor);
  });

  it('сохраняет готовое выражение для субботы и отдельное склонение слова օր', () => {
    for (const prompt of ['շաբաթ ___', 'Մենք շաբաթ ___ հանդիպում ենք։']) {
      expect(choices.find((item) => item.prompt === prompt)).toMatchObject({
        answers: ['օրը'], options: ['օրը', 'օրից', 'օրի', 'օրվան'],
      });
    }
    expect(choices.find((item) => item.prompt === '___' && item.cue === 'օր')).toMatchObject({
      answers: ['օրվան'], options: ['օրվան', 'օր', 'օրը', 'օրվա'],
    });
  });

  it('показывает четыре разных варианта в каждом задании на выбор', () => {
    for (const choice of choices) {
      expect(new Set(choice.options).size).toBe(4);
      expect(choice.options).toHaveLength(4);
      expect(choice.options).toEqual(expect.arrayContaining(choice.answers));
    }
  });

  it('охватывает смысловые группы и оба формата при разных выборках', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let value = seed;
      const random = () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
      };
      for (const block of blocks) {
        for (const mode of ['choice', 'build'] as const) {
          const items = blockItems(block, mode, random);
          expect(items.length).toBeLessThanOrEqual(6);
          expect(items.every((item) => 'type' in item && item.type === mode)).toBe(true);
          const groups = new Set(block.exercises!.filter((item) => item.type === mode).map((item) => item.practiceGroup));
          expect(new Set(items.map((item) => 'type' in item && item.practiceGroup))).toEqual(groups);
        }
        const mixed = mixedBlockItems(block, random).filter((item) => 'type' in item);
        expect(mixed).toHaveLength(3);
        expect(new Set(mixed.map((item) => item.type))).toEqual(new Set(['choice', 'build']));
        expect(new Set(mixed.map((item) => item.exampleId)).size).toBe(3);
        expect(new Set(mixed.map((item) => item.practiceGroup))).toEqual(
          new Set(block.exercises!.map((item) => item.practiceGroup)),
        );
      }
    }
  });

  it('хранит формы каждого падежа в своём уроке', () => {
    const genitiveChoices = genitiveLesson.blocks.flatMap((block) =>
      (block.exercises ?? []).filter((item) => item.type === 'choice'),
    );
    for (const [initial, genitive, dative] of dativeLesson.introTable!.rows) {
      const dativeChoice = choices.find((item) => item.cue === initial && item.prompt === '___')!;
      expect(dativeChoice.answers).toEqual([dative]);
      expect(dativeChoice.id).toMatch(/^dative-/);
      const genitiveChoice = genitiveChoices.find((item) => item.cue === initial && item.prompt === '___')!;
      expect(genitiveChoice.answers).toEqual([genitive]);
      expect(genitiveChoice.id).toMatch(/^genitive-/);
      expect(dativeChoice.answers).not.toBe(genitiveChoice.answers);
    }
  });
});
