import type { Inflection, SentenceExample, SentenceLessonSource, TheoryGroup } from './types.ts';

export type FormSource = [
  initial: string,
  inflected: string,
  ru: string,
  distractors: [string, string] | [string, string, string],
  note?: string,
  singular?: string,
  practiceRu?: string,
];

export type ExampleSource = [
  initial: string,
  pattern: string,
  ru: string,
  choice?: { answers: string[]; distractors: string[] },
];

interface GroupSource {
  id: string;
  title?: string;
  text: string;
  note: string;
  forms: FormSource[];
  extraForms?: FormSource[];
  standalonePatterns?: Record<string, string>;
  expressionTable?: boolean;
  formHeading?: string;
  showSentences?: boolean;
  phrases?: ExampleSource[];
  sentences?: ExampleSource[];
}

type BlockSource = SentenceLessonSource['blocks'][number];

function parseForm([initial, inflected, ru, distractors, note, singular, practiceRu]: FormSource): Inflection & {
  distractors: string[];
  note?: string;
} {
  return { initial, answers: inflected.split(' / '), ru, distractors, note, singular, practiceRu };
}

export function createInflectionBlock(
  idPrefix: string,
  [chooseOne, chooseAny]: [string, string],
  showCue = true,
) {
  return (
    heading: Pick<BlockSource, 'id' | 'title' | 'rule'>,
    groups: GroupSource[],
  ): Omit<BlockSource, 'detail'> & { detail: TheoryGroup[] } => {
    const detail: TheoryGroup[] = [];
    const examples: SentenceExample[] = [];
    for (const group of groups) {
      const forms = group.forms.map(parseForm);
      const items = groupExamples(idPrefix, heading.id, group, forms, [chooseOne, chooseAny], showCue);
      examples.push(...items);
      detail.push({
        title: group.title,
        text: group.text,
        forms: forms.map((form) => {
          const pattern = group.standalonePatterns?.[form.initial];
          return pattern
            ? { ...form, answers: form.answers.map((answer) => pattern.replace('___', answer)) }
            : form;
        }),
        ...(group.expressionTable && { expressionTable: true }),
        ...(group.formHeading && { formHeading: group.formHeading }),
        ...(group.showSentences && {
          examples: items.filter((item) => !item.choiceOnly).map(({ sentence, ru }) => ({ sentence, ru })),
        }),
      });
    }
    return { ...heading, detail, examples };
  };
}

function groupExamples(
  idPrefix: string,
  blockId: string,
  group: GroupSource,
  table: ReturnType<typeof parseForm>[],
  [chooseOne, chooseAny]: [string, string],
  showCue: boolean,
): SentenceExample[] {
  const forms = [...table, ...(group.extraForms ?? []).map(parseForm)];

  function example(
    id: string,
    [initial, pattern, ru, choice]: ExampleSource,
    complete: boolean,
  ): SentenceExample {
    const entry = forms.find((form) => form.initial === initial);
    if (!entry) throw new Error(`Не найдена начальная форма ${initial} в группе ${group.id}`);
    const wordIndex = pattern.split(' ').findIndex((word) => word.includes('___'));
    if (wordIndex === -1) throw new Error(`Не найден пропуск в образце «${pattern}»`);
    const atSentenceStart = complete && pattern.startsWith('___');
    const displayed = (form: string) =>
      atSentenceStart ? form[0].toUpperCase() + form.slice(1) : form;
    const accepted = choice?.answers ?? entry.answers;
    const answers = accepted.map(displayed);
    const options = [...answers, ...(choice?.distractors ?? entry.distractors).map(displayed)];
    const formPattern = group.standalonePatterns?.[initial];
    const explained = formPattern
      ? accepted.map((answer) => formPattern.replace('___', answer)).join(' / ')
      : `${initial} → ${accepted.join(' / ')}`;
    return {
      id: `${idPrefix}-${blockId}-${group.id}-${id}`,
      form: answers[0],
      sentence: pattern.replace('___', answers[0]),
      ru,
      note: `${explained}. ${entry.note ?? group.note}`,
      choiceOnly: !complete,
      practiceGroup: group.id,
      choice: {
        wordIndex,
        answers,
        options,
        instruction: answers.length > 1 ? chooseAny : chooseOne,
        ...(showCue && { cue: initial }),
      },
    };
  }

  return [
    ...table.map(({ initial, ru, practiceRu }, position) =>
      example(`form-${position + 1}`, [initial, group.standalonePatterns?.[initial] ?? '___', practiceRu ?? ru], false),
    ),
    ...(group.phrases ?? []).map((source, position) => example(`phrase-${position + 1}`, source, false)),
    ...(group.sentences ?? []).map((source, position) => example(`sentence-${position + 1}`, source, true)),
  ];
}
