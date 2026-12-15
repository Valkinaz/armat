import { describe, expect, it } from 'vitest';
import alphabet from '../data/alphabet.json';
import { grammarLessons } from '../data/grammar-lessons.ts';
import type { BuildExercise, ChoiceExercise, SentenceBlock } from '../data/types.ts';
import {
  acceptedAnswers,
  alphabetQuestions,
  blockItems,
  createSession,
  evaluateAnswer,
  grammarQuestions,
  mixedBlockItemCount,
  mixedBlockItems,
  prepareGrammarQuestion,
  retryQuestions,
  sessionReducer,
} from './model.ts';
import type { Question, Session } from './model.ts';

const auxiliary = grammarLessons.find((lesson) => lesson.id === 'present-auxiliary')!;
const sentenceBlock = auxiliary.blocks[0] as SentenceBlock;
const constantRandom = () => 0.25;
function session(questions: Question[]): Session {
  return createSession({
    id: 'session',
    originPath: '/grammar/present-auxiliary',
    kind: 'grammar',
    mode: 'Утверждение',
    questions,
  });
}
const repeated: BuildExercise = {
  id: 'repeated',
  exampleId: 'example',
  type: 'build',
  words: ['слово', 'слово', 'ещё'],
  sentence: 'слово слово ещё',
  ru: 'Тест повторяющихся слов',
  note: 'Тест',
};

describe('отбор по настройкам учебного блока', () => {
  function choice(exampleId: string, target: NonNullable<ChoiceExercise['target']>, practiceGroup: string): ChoiceExercise {
    return {
      id: exampleId + '-' + target, exampleId, target, practiceGroup,
      type: 'choice', sentence: repeated.sentence, ru: repeated.ru, note: repeated.note,
      prompt: '___ слово ещё', answers: ['слово'], options: ['слово', 'пример', 'форма', 'вопрос'],
    };
  }

  const block: SentenceBlock = {
    ...sentenceBlock,
    id: 'configured',
    exercises: [
      choice('shared', 'participle', 'counterexample'),
      choice('free', 'participle', 'comparison'),
      choice('shared', 'auxiliary', 'counterexample'),
      choice('second', 'auxiliary', 'comparison'),
      repeated,
    ],
    practice: {
      choice: { quotas: [{ type: 'choice', count: 2, targets: ['auxiliary'] }] },
      build: { quotas: [{ type: 'build', count: 1 }] },
      mixed: {
        quotas: [
          { type: 'choice', count: 1, targets: ['participle'] },
          { type: 'choice', count: 2, targets: ['auxiliary'] },
          { type: 'build', count: 1 },
        ],
        requiredGroups: ['comparison', 'counterexample'],
      },
    },
  };
  const originalOrder = () => 0.999;

  it('заменяет первый подходящий пример, чтобы набрать все квоты на разных примерах', () => {
    expect(mixedBlockItemCount(block)).toBe(4);
    expect(mixedBlockItems(block, originalOrder).map((item) => 'id' in item && item.id)).toEqual([
      repeated.id, 'free-participle', 'shared-auxiliary', 'second-auxiliary',
    ]);
    expect(blockItems(block, 'choice', originalOrder).map((item) => 'id' in item && item.id)).toEqual([
      'shared-auxiliary', 'second-auxiliary',
    ]);
    expect(blockItems(block, 'build', originalOrder)).toEqual([repeated]);
  });

  it('сообщает блок и режим, когда квоты нельзя набрать без повторов', () => {
    const impossible = {
      ...block,
      exercises: block.exercises.filter((item) => item.exampleId !== 'free').concat({
        ...repeated, id: 'extra', exampleId: 'extra',
      }),
    };
    expect(() => mixedBlockItems(impossible, originalOrder)).toThrow('configured (mixed)');
  });

  it('сообщает о недоступной обязательной группе даже при достаточном числе примеров', () => {
    const practice = block.practice!;
    const impossible = {
      ...block,
      practice: { ...practice, mixed: { ...practice.mixed, requiredGroups: ['missing'] } },
    };
    expect(() => mixedBlockItems(impossible, originalOrder)).toThrow('configured (mixed)');
  });

  it('выбирает между допустимыми целями независимо от размера их банков', () => {
    const practice = block.practice!;
    const alternatives: SentenceBlock = {
      ...block,
      exercises: [...block.exercises, choice('third', 'auxiliary', 'comparison')],
      practice: { ...practice, mixed: {
        quotas: [{ type: 'choice', count: 1, targets: ['participle', 'auxiliary'] }],
      } },
    };
    for (const [random, target] of [[originalOrder, 'participle'], [() => 0, 'auxiliary']] as const)
      expect(mixedBlockItems(alternatives, random)).toEqual([expect.objectContaining({ target })]);
  });
});

describe('подготовка вопросов', () => {
  it('включает только выбранные буквы, с правильным ответом и разными вариантами', () => {
    const questions = alphabetQuestions(alphabet.slice(2, 5), alphabet, constantRandom);
    expect(
      questions.map((question) => question.kind === 'letter' && question.letter.upper).sort(),
    ).toEqual(
      alphabet
        .slice(2, 5)
        .map((letter) => letter.upper)
        .sort(),
    );
    for (const question of questions) {
      if (question.kind !== 'letter') throw new Error('Expected letter');
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options).toContain(question.letter.sound);
    }
  });

  it('раздельная практика содержит только выбранный формат и не меняет источник', () => {
    const before = structuredClone(sentenceBlock);
    for (const mode of ['choice', 'build'] as const) {
      const items = blockItems(sentenceBlock, mode, constantRandom);
      expect(items.length).toBeLessThanOrEqual(6);
      expect(items.every((item) => 'type' in item && item.type === mode)).toBe(true);
    }
    expect(sentenceBlock).toEqual(before);
  });

  it('смешанная практика сочетает форматы без повторения одного примера', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let value = seed;
      const random = () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
      };
      for (const block of auxiliary.blocks) {
        const items = mixedBlockItems(block, random);
        expect(items).toHaveLength(Math.min(3, block.examples.length));
        const exercises = items.filter((item) => 'type' in item);
        expect(exercises.map((item) => item.type)).toContain('choice');
        expect(exercises.map((item) => item.type)).toContain('build');
        expect(new Set(exercises.map((item) => item.exampleId)).size).toBe(exercises.length);
      }
    }
  });

  it('сохраняет практику множественного числа и небольшие блоки', () => {
    const block = grammarLessons[0].blocks[0];
    expect(mixedBlockItems(block, constantRandom)).toHaveLength(3);
    expect(
      grammarQuestions(blockItems(block, 'choice', constantRandom)).every(
        (item) => item.kind === 'plural',
      ),
    ).toBe(true);
    const small = { ...block, examples: block.examples.slice(0, 1) } as typeof block;
    expect(mixedBlockItems(small)).toHaveLength(1);
  });

  it('в начале сборки меняет исходный порядок слов даже при неизменённой перестановке', () => {
    const question = prepareGrammarQuestion(repeated, () => 0.999);
    expect(question.kind).toBe('build');
    if (question.kind === 'build') expect(question.wordOrder).not.toEqual([0, 1, 2]);
  });

  it('принимает все разговорные альтернативы и показывает выбранную форму в образце', () => {
    for (const block of auxiliary.blocks) {
      for (const exercise of block.exercises ?? []) {
        if (exercise.type !== 'choice') continue;
        const question = prepareGrammarQuestion(exercise);
        for (const answer of exercise.answers) {
          expect(evaluateAnswer(question, answer)).toEqual({
            good: true,
            value: answer,
            sentence: exercise.prompt.replace('___', answer),
          });
        }
      }
    }
  });
});

describe('родительный падеж', () => {
  const lesson = grammarLessons.find((item) => item.id === 'genitive-case')!;
  const blocks = lesson.blocks as SentenceBlock[];
  const basic = blocks.find((block) => block.id === 'basic')!;

  it.each([
    ['հարևաններ', 'հարևան', 'հարևանների', 'сосед', 'соседи'],
    ['աշակերտներ', 'աշակերտ', 'աշակերտների', 'ученик', 'ученики'],
    ['մայրեր', 'մայր', 'մայրերի', 'мать', 'матери'],
  ])('разделяет переводы таблицы и упражнения для %s', (initial, singular, answer, ru, practiceRu) => {
    if (typeof basic.detail === 'string') throw new Error('Expected theory groups');
    const entry = basic.detail.flatMap((group) => group.forms ?? [])
      .find((form) => form.initial === initial);
    expect(entry).toMatchObject({ initial, singular, ru, answers: [answer] });
    const exercise = basic.exercises.find((item) =>
      item.type === 'choice' && item.prompt === '___' && item.cue === initial,
    );
    expect(exercise).toMatchObject({ cue: initial, ru: practiceRu, answers: [answer], sentence: answer });
  });

  it('сохраняет перевод формы без отдельной подсказки', () => {
    if (typeof basic.detail === 'string') throw new Error('Expected theory groups');
    const entry = basic.detail.flatMap((group) => group.forms ?? [])
      .find((form) => form.initial === 'Արամ');
    expect(entry).toMatchObject({ initial: 'Արամ', ru: 'Арам' });
    expect(entry?.practiceRu).toBeUndefined();
    const exercise = basic.exercises.find((item) =>
      item.type === 'choice' && item.prompt === '___' && item.cue === 'Արամ',
    );
    expect(exercise).toMatchObject({ ru: 'Арам', answers: ['Արամի'] });
  });

  it('сохраняет собственный перевод контекстного задания', () => {
    const exercise = basic.exercises.find((item) =>
      item.type === 'choice' && item.sentence === 'Իմ մազերի գույնը սև է։',
    );
    expect(exercise).toMatchObject({
      cue: 'մազեր',
      prompt: 'Իմ ___ գույնը սև է։',
      answers: ['մազերի'],
      ru: 'Цвет моих волос чёрный.',
    });
  });

  it.each([
    ['հարևան', ['հարևանի', 'հարևան', 'հարևանը', 'հարևանով']],
    ['հեռախոս', ['հեռախոսի', 'հեռախոս', 'հեռախոսը', 'հեռախոսով']],
    ['այգի', ['այգու', 'այգի', 'այգին', 'այգուց']],
    ['այսօր', ['այսօրվա', 'այսօրվանից', 'այսօրվանով', 'այսօր']],
    ['երեկ', ['երեկվա', 'երեկվանից', 'երեկվանով', 'երեկ']],
    ['վաղը', ['վաղվա', 'վաղվանից', 'վաղվանով', 'վաղը']],
  ] as const)('использует формы слова %s во всех его заданиях', (initial, options) => {
    const choices = blocks.flatMap((block) => block.exercises)
      .filter((item) => item.type === 'choice')
      .filter((item) => item.cue === initial);
    expect(choices.some((item) => item.prompt === '___')).toBe(true);
    expect(choices.some((item) => item.prompt !== '___')).toBe(true);
    for (const choice of choices) {
      const expected = choice.answers[0];
      expect(choice.answers.map((answer) => answer.toLowerCase())).toEqual([options[0]]);
      expect(choice.options).toHaveLength(4);
      expect(choice.options.map((option) => option.toLowerCase())).toEqual(options);
      expect(choice.options.every((option) => /^[Ա-Ֆ]/.test(option) === /^[Ա-Ֆ]/.test(expected))).toBe(true);
    }
  });

  it('сохраняет подправила и оба формата при разных выборках', () => {
    expect(blocks).toHaveLength(8);
    for (let seed = 1; seed <= 25; seed++) {
      let value = seed;
      const random = () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
      };
      for (const block of blocks) {
        const groups = (items: ReturnType<typeof blockItems>) =>
          new Set(items.map((item) => 'type' in item && item.practiceGroup));
        for (const mode of ['choice', 'build'] as const) {
          const items = blockItems(block, mode, random);
          expect(items.length).toBeLessThanOrEqual(6);
          expect(items.every((item) => 'type' in item && item.type === mode)).toBe(true);
          expect(groups(items)).toEqual(groups(block.exercises.filter((item) => item.type === mode)));
        }
        const mixed = mixedBlockItems(block, random).filter((item) => 'type' in item);
        expect(mixed).toHaveLength(3);
        expect(new Set(mixed.map((item) => item.type))).toEqual(new Set(['choice', 'build']));
        expect(new Set(mixed.map((item) => item.exampleId)).size).toBe(3);
        expect(groups(mixed)).toEqual(groups(block.exercises));
      }
    }
  });

  it('принимает обе согласованные формы и сохраняет исходные задания при повторе ошибок', () => {
    const exercises = blocks.flatMap((block) => block.exercises);
    const alternatives = [
      ['ժամվա', 'ժամի'],
      ['ամսվա', 'ամսի'],
      ['ծննդյան', 'ծնունդի'],
    ];
    for (const pair of alternatives) {
      const choices = exercises.filter((item) =>
        item.type === 'choice' && item.answers.includes(pair[0]),
      );
      expect(choices.length).toBeGreaterThan(0);
      for (const choice of choices) {
        if (choice.type !== 'choice') throw new Error('Expected choice');
        const question = prepareGrammarQuestion(choice, constantRandom);
        expect(choice.answers).toEqual(pair);
        for (const answer of pair) {
          expect(choice.options).toContain(answer);
          expect(evaluateAnswer(question, answer)).toMatchObject({
            good: true,
            sentence: choice.prompt.replace('___', answer),
          });
        }
        expect(evaluateAnswer(question, choice.options.find((item) => !pair.includes(item))!).good).toBe(false);
      }
    }
    const choice = exercises.find((item) =>
      item.type === 'choice' && item.answers.includes('ծնունդի') && item.prompt !== '___',
    )!;
    const build = exercises.find((item) => item.exampleId === choice.exampleId && item.type === 'build')!;
    const original = grammarQuestions([choice, build], constantRandom);
    const retried = retryQuestions(original, constantRandom);
    expect(retried).toHaveLength(2);
    expect(retried.find((item) => item.kind === 'choice')).toMatchObject({ exercise: choice });
    expect(retried.find((item) => item.kind === 'build')).toMatchObject({ exercise: build });
  });
});

describe('состояние занятия', () => {
  it('не позволяет перейти до ответа или начислить один ответ повторно', () => {
    const question = alphabetQuestions([alphabet[0]], alphabet)[0];
    const initial = session([question]);
    expect(sessionReducer(initial, { type: 'next' })).toBe(initial);
    const answered = sessionReducer(initial, { type: 'choose', value: alphabet[0].sound })!;
    expect(answered.correct).toBe(1);
    expect(sessionReducer(answered, { type: 'choose', value: alphabet[0].sound })).toBe(answered);
    const completed = sessionReducer(answered, { type: 'next' })!;
    expect(completed.completed).toBe(true);
    expect(sessionReducer(completed, { type: 'next' })).toBe(completed);
  });

  it('не принимает значение, которого нет среди вариантов', () => {
    const initial = session(alphabetQuestions([alphabet[0]], alphabet));
    expect(sessionReducer(initial, { type: 'choose', value: 'invalid' })).toBe(initial);
  });

  it('работает с одинаковыми словами по отдельным позициям, поддерживает возврат и сброс', () => {
    let current = session([prepareGrammarQuestion(repeated)]);
    const questions = current.questions;
    current = sessionReducer(current, { type: 'add-word', index: 0 })!;
    expect(sessionReducer(current, { type: 'add-word', index: 0 })).toBe(current);
    expect(sessionReducer(current, { type: 'add-word', index: 99 })).toBe(current);
    expect(sessionReducer(current, { type: 'check-build' })).toBe(current);
    current = sessionReducer(current, { type: 'add-word', index: 1 })!;
    current = sessionReducer(current, { type: 'remove-word', index: 0 })!;
    expect(current.selectedWords).toEqual([1]);
    current = sessionReducer(current, { type: 'reset-words' })!;
    expect(current.selectedWords).toEqual([]);
    for (const index of [0, 1, 2]) current = sessionReducer(current, { type: 'add-word', index })!;
    current = sessionReducer(current, { type: 'check-build' })!;
    expect(current.answer?.good).toBe(true);
    expect(current.questions).toBe(questions);
    expect(sessionReducer(current, { type: 'remove-word', index: 0 })).toBe(current);
    expect(sessionReducer(current, { type: 'reset-words' })).toBe(current);
  });

  it('проверяет конкретный порядок слов и сохраняет ошибочный образец для повтора', () => {
    let current = session([prepareGrammarQuestion(repeated)]);
    for (const index of [2, 0, 1]) current = sessionReducer(current, { type: 'add-word', index })!;
    current = sessionReducer(current, { type: 'check-build' })!;
    expect(current.answer).toMatchObject({ good: false, sentence: repeated.sentence });
    expect(current.mistakes).toEqual(current.questions);
  });

  it('повтор ошибок сохраняет формат и разговорный образец, сбрасывая счёт занятия', () => {
    const exercise = sentenceBlock.exercises.find(
      (item) => item.type === 'build' && item.variant === 'colloquial',
    )!;
    const original = prepareGrammarQuestion(exercise);
    const repeatedQuestions = retryQuestions([original], constantRandom);
    expect(repeatedQuestions[0].kind).toBe('build');
    if (repeatedQuestions[0].kind === 'build') expect(repeatedQuestions[0].exercise).toBe(exercise);
    const previous = { ...session([original]), completed: true, mistakes: [original], correct: 0 };
    const retried = sessionReducer(previous, { type: 'retry', questions: repeatedQuestions })!;
    expect(retried).toMatchObject({
      id: previous.id,
      originPath: previous.originPath,
      completed: false,
      current: 0,
      correct: 0,
      mistakes: [],
      answer: null,
      mode: 'Повторение ошибок',
    });
  });

  it('переходит к следующему вопросу без перестановки очереди', () => {
    const questions = alphabetQuestions(alphabet.slice(0, 2), alphabet);
    const first = questions[0];
    if (first.kind === 'build') throw new Error('Expected choice');
    let current = sessionReducer(session(questions), {
      type: 'choose',
      value: acceptedAnswers(first)[0],
    })!;
    current = sessionReducer(current, { type: 'next' })!;
    expect(current.current).toBe(1);
    expect(current.answer).toBeNull();
    expect(current.questions).toBe(questions);
    expect(current.correct).toBe(1);
  });
});


describe('уроки об артиклях', () => {
  const lessons = grammarLessons.filter((lesson) => ['definite-article', 'possessive-articles'].includes(lesson.id));
  it('закрепляет множественное число притяжательных форм на шести примерах в обоих режимах', () => {
    const block = lessons.find((lesson) => lesson.id === 'possessive-articles')!
      .blocks.find((block) => block.id === 'plural') as SentenceBlock;
    expect(block.examples.map((example) => example.sentence)).toEqual([
      'Մազերս երկար են։', 'Գրքերդ հետաքրքիր են։', 'Ծաղիկներդ սիրուն են։',
      'Տետրերս կանաչ են։', 'Հեռախոսներս նոր են։', 'Գրիչներդ սև են։',
    ]);
    for (const suffix of ['ս', 'դ'])
      expect(block.examples.filter((example) => example.form?.endsWith(suffix))).toHaveLength(3);
    expect(blockItems(block, 'choice')).toHaveLength(6);
    expect(blockItems(block, 'build')).toHaveLength(6);
    for (const example of block.examples) {
      if (example.choiceTargets) throw new Error('Expected single choice example');
      const exercises = block.exercises.filter((exercise) => exercise.exampleId === example.id);
      expect(exercises.map((exercise) => exercise.type)).toEqual(['choice', 'build']);
      for (const exercise of exercises) {
        const question = prepareGrammarQuestion(exercise, constantRandom);
        if (exercise.type === 'choice') {
          expect(exercise.answers).toEqual([example.form]);
          expect(exercise.options).toContain(example.form);
          expect(evaluateAnswer(question, example.form).good).toBe(true);
        } else {
          expect(exercise.words.join(' ')).toBe(example.sentence);
          expect(evaluateAnswer(question, exercise.words.join(' ')).good).toBe(true);
        }
      }
    }
  });
  it('проверяет целое слово, сохраняет инструкцию, пунктуацию и допустимые альтернативы', () => {
    expect(lessons).toHaveLength(2);
    for (const lesson of lessons) for (const block of lesson.blocks) {
      if (!block.exercises) throw new Error('Expected sentence block');
      for (const exercise of block.exercises) {
        if (exercise.type !== 'choice') continue;
        expect(exercise.instruction).toBeTruthy();
        expect(exercise.instruction).not.toContain('глагола');
        expect(exercise.prompt).toContain('___');
        expect(exercise.prompt.endsWith('։')).toBe(true);
        const question = prepareGrammarQuestion(exercise, constantRandom);
        for (const answer of exercise.answers) expect(evaluateAnswer(question, answer).good).toBe(true);
        for (const wrong of exercise.options.filter((value) => !exercise.answers.includes(value)))
          expect(evaluateAnswer(question, wrong).good).toBe(false);
        expect(retryQuestions([question], constantRandom)[0]).toMatchObject({ exercise });
      }
      const mixed = mixedBlockItems(block, constantRandom) as (typeof block.exercises);
      expect(mixed).toHaveLength(Math.min(3, block.examples.length));
      expect(new Set(mixed.map((item) => item.exampleId)).size).toBe(mixed.length);
      expect(new Set(mixed.map((item) => item.type))).toEqual(new Set(['choice', 'build']));
    }
  });
  it('использует проверенные предложения из ДЗ', () => {
    const examples = lessons.flatMap((lesson) => lesson.blocks.flatMap((block) => block.exercises ? block.examples : []));
    for (const sentence of ['Իմ գրիչը սև է։', 'Նրա ամուսինը զինվորական է։', 'Մեր տունը մեծ է։', 'Ձեր այգին գեղեցիկ է։', 'Սենյակդ մաքուր է։', 'Գրքերդ հետաքրքիր են։'])
      expect(examples.some((item) => 'sentence' in item && item.sentence === sentence)).toBe(true);
  });
  it('принимает обе формы перед իմ, но сохраняет образец сборки', () => {
    const context = lessons[0].blocks.find((block) => block.id === 'context')!;
    const choice = context.exercises!.find((item) => item.id === 'article-your-brother-my-friend-choice')!;
    if (choice.type !== 'choice') throw new Error('Expected choice');
    expect(choice.prompt).toBe('Քո ___ իմ ընկերն է։');
    expect(choice.answers).toEqual(['եղբայրն', 'եղբայրը']);
    const question = prepareGrammarQuestion(choice);
    for (const answer of choice.answers) {
      expect(evaluateAnswer(question, answer)).toMatchObject({ good: true, sentence: choice.prompt.replace('___', answer) });
      expect(evaluateAnswer(retryQuestions([question])[0], answer).good).toBe(true);
    }
    const build = context.exercises!.find((item) => item.id === 'article-your-brother-my-friend-build')!;
    expect(build.sentence).toBe('Քո եղբայրն իմ ընկերն է։');
    expect(evaluateAnswer(prepareGrammarQuestion(build), build.sentence).good).toBe(true);
  });
  it('возвращает согласованные ответы и описанные в уроке исключения', () => {
    const definite = lessons[0];
    const exercises = definite.blocks.flatMap((block) => block.exercises ?? []);
    for (const [id, answer, wrong] of [
      ['article-not-my-book', 'գիրքը', 'գիրքն'],
      ['article-this-my-house', 'տունն', 'տունը'],
      ['article-he-doctor', 'բժիշկ', 'բժիշկն'],
      ['article-these-men', 'տղամարդիկ', 'տղամարդիկը'],
      ['article-this-woman-doctor', 'կինը', 'կինն'],
    ]) {
      const choice = exercises.find((item) => item.id === id + '-choice')!;
      if (choice.type !== 'choice') throw new Error('Expected choice');
      expect(choice.answers).toEqual([answer]);
      expect(evaluateAnswer(prepareGrammarQuestion(choice), wrong).good).toBe(false);
    }
    const exceptions = definite.blocks.find((block) => block.id === 'exceptions')!;
    const detail = (typeof exceptions.detail === 'string'
      ? exceptions.detail
      : exceptions.detail.map((group) => group.text).join('\n\n')).replaceAll('**', '');
    expect(detail).toContain('Некоторые особые формы множественного числа, например մարդիկ (люди) и կանայք (женщины), не получают определённый артикль.');
    expect(detail).toContain('В предложении «Այս տղամարդիկ ռուսներ են։» слово տղամարդիկ употребляется без определённого артикля.');
    expect(exceptions.examples).toHaveLength(4);
  });
  it('различает национальность без артикля и конкретного врача с артиклем в пятом блоке', () => {
    const block = lessons[0].blocks.find((item) => item.id === 'exceptions')!;
    expect(block.exercises!.filter((item) => item.type === 'choice')).toHaveLength(4);
    expect(block.exercises!.filter((item) => item.type === 'build')).toHaveLength(4);
    for (const [id, prompt, options] of [
      ['article-exceptions-girls-nationality', 'Այս օրիորդները ___ են։', ['ռուսներ', 'ռուսները', 'ռուսներն', 'ռուսներիս']],
      ['article-exceptions-my-doctor', 'Նա իմ ___ է։', ['բժիշկն', 'բժիշկը', 'բժիշկ', 'բժիշկս']],
    ] as const) {
      const choice = block.exercises!.find((item) => item.id === id + '-choice')!;
      if (choice.type !== 'choice') throw new Error('Expected choice');
      expect(choice.prompt).toBe(prompt);
      expect(choice.options).toEqual(options);
      expect(choice.answers).toEqual([options[0]]);
      const question = prepareGrammarQuestion(choice);
      for (const option of options)
        expect(evaluateAnswer(question, option).good).toBe(option === options[0]);
      const build = block.exercises!.find((item) => item.id === id + '-build')!;
      expect(evaluateAnswer(prepareGrammarQuestion(build), choice.sentence).good).toBe(true);
    }
  });
  it('не включает тему имени, фамилии и отчества', () => {
    const content = JSON.stringify(lessons);
    for (const word of ['անուն', 'ազգանուն', 'հայրանուն'])
      expect(content.toLowerCase()).not.toContain(word);
  });
});
