import type { Lesson, SentenceExercise, SentenceLessonSource } from './types.ts';

// Правила генерации сохраняют образцы канонического материала урока.
export function createSentenceLesson(source: SentenceLessonSource): Lesson {
  return {
    ...source,
    blocks: source.blocks.map((block) => ({
      ...block,
      exercises: block.examples.flatMap((example) => {
        const words = example.sentence.split(' ');
        const shared = {
          exampleId: example.id,
          sentence: example.sentence,
          ru: example.ru,
          note: example.note,
          ...(example.practiceGroup && { practiceGroup: example.practiceGroup }),
        };
        if (example.choiceTargets) {
          return [
            ...example.choiceTargets.map((target): SentenceExercise => {
              const token = words[target.wordIndex];
              const punctuation = token?.endsWith('։') ? '։' : '';
              if (token !== target.form + punctuation)
                throw new Error('Целевая форма не совпадает со словом в ' + example.id);
              const prompt = words.map((word, index) =>
                index === target.wordIndex ? '___' + punctuation : word,
              ).join(' ');
              return {
                ...shared,
                id: example.id + '-choice-' + target.kind,
                type: 'choice',
                target: target.kind,
                prompt,
                answers: target.answers,
                options: target.options,
                instruction: target.instruction,
                ...(target.cue && { cue: target.cue }),
                note: target.note,
              };
            }),
            { ...shared, id: example.id + '-build', type: 'build', words },
          ];
        }
        const wordIndex = example.choice?.wordIndex ?? example.verbIndex ?? words.length - 1;
        const promptWords = [...words];
        promptWords[wordIndex] = promptWords[wordIndex].replace(example.form, '___');
        const answers = example.choice?.answers ??
          (example.form === 'է' ? ['է', 'ա'] : example.form === 'չէ' ? ['չէ', 'չի'] : [example.form]);
        const forms = example.form.startsWith('չ')
          ? ['չեմ', 'չես', 'չէ', 'չենք', 'չեք', 'չեն']
          : ['եմ', 'ես', 'է', 'ենք', 'եք', 'են'];
        const position = forms.indexOf(example.form);
        const distractors = [...forms.slice(position + 1), ...forms.slice(0, position)].filter(
          (form) => !answers.includes(form),
        );
        const legacyShared = { ...shared, colloquial: example.colloquial };
        const exercises: SentenceExercise[] = [
          {
            ...legacyShared,
            id: example.id + '-choice',
            type: 'choice',
            prompt: promptWords.join(' '),
            answers,
            options: example.choice?.options ?? [...answers, ...distractors.slice(0, 4 - answers.length)],
            instruction: example.choice?.instruction,
            ...(example.choice?.cue && { cue: example.choice.cue }),
          },
        ];
        if (example.choiceOnly) return exercises;
        exercises.push({ ...legacyShared, id: example.id + '-build', type: 'build', words });
        if (example.colloquial) {
          exercises.push({
            ...legacyShared,
            id: example.id + '-build-colloquial',
            type: 'build',
            variant: 'colloquial',
            sentence: example.colloquial,
            words: example.colloquial.split(' '),
          });
        }
        return exercises;
      }),
    })),
  };
}
