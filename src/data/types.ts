export interface Letter {
  upper: string;
  lower: string;
  sound: string;
}

export interface VocabularyEntry {
  id: string;
  hy: string;
  meanings: string[];
  colloquial?: boolean;
}

export interface VocabularySet {
  id: string;
  title: string;
  entryIds: string[];
}

export type VocabularyDirection = 'hy-ru' | 'ru-hy';

export interface VocabularySettings {
  setIds: string[];
  direction: VocabularyDirection;
  size: 20 | 'all';
}

export interface PluralExample {
  singular: string;
  plural: string;
  wrong: string;
  ru: string;
  note: string;
}

interface SentenceExampleBase {
  id: string;
  sentence: string;
  ru: string;
  note: string;
  practiceGroup?: string;
}

interface SingleChoiceExample extends SentenceExampleBase {
  person?: string;
  form: string;
  colloquial?: string;
  verbIndex?: number;
  choiceOnly?: boolean;
  choice?: {
    wordIndex: number;
    answers: string[];
    options: string[];
    instruction: string;
    cue?: string;
  };
  choiceTargets?: never;
}

export type ChoiceTargetKind = 'participle' | 'auxiliary' | 'genitive';

export interface ChoiceTarget {
  kind: ChoiceTargetKind;
  wordIndex: number;
  form: string;
  answers: string[];
  options: string[];
  instruction: string;
  cue?: string;
  note: string;
}

export type SentenceExample = SingleChoiceExample | (SentenceExampleBase & {
  choiceTargets: ChoiceTarget[];
  person?: never;
  form?: never;
  colloquial?: never;
  verbIndex?: never;
  choiceOnly?: never;
  choice?: never;
});

interface ExerciseBase {
  id: string;
  exampleId: string;
  sentence: string;
  ru: string;
  note: string;
  colloquial?: string;
  practiceGroup?: string;
}

export interface ChoiceExercise extends ExerciseBase {
  type: 'choice';
  target?: ChoiceTargetKind;
  instruction?: string;
  cue?: string;
  prompt: string;
  answers: string[];
  options: string[];
}

export interface BuildExercise extends ExerciseBase {
  type: 'build';
  words: string[];
  variant?: 'colloquial';
}

export type SentenceExercise = ChoiceExercise | BuildExercise;

export interface Inflection {
  initial: string;
  answers: string[];
  ru: string;
  singular?: string;
  practiceRu?: string;
}

export interface TheoryGroup {
  title?: string;
  text?: string;
  forms?: Inflection[];
  table?: {
    label: string;
    headings: string[];
    rows: string[][];
    armenianColumns: number[];
  };
  examples?: {
    parts: (string | { text: string; emphasis: 'participle' | 'auxiliary' | 'ending' })[];
    ru?: string;
  }[];
}

interface BlockBase {
  id: string;
  title: string;
  rule?: string;
  detail: string | TheoryGroup[];
}

export interface PluralBlock extends BlockBase {
  examples: PluralExample[];
  exercises?: never;
}

export interface PracticeSelection {
  quotas: readonly (
    | { type: 'build'; count: number }
    | { type: 'choice'; count: number; targets?: readonly [ChoiceTargetKind, ...ChoiceTargetKind[]] }
  )[];
  requiredGroups?: readonly string[];
}

export interface SentenceBlock extends BlockBase {
  examples: SentenceExample[];
  exercises: SentenceExercise[];
  practice?: Record<'choice' | 'build' | 'mixed', PracticeSelection>;
}

export type LessonBlock = PluralBlock | SentenceBlock;

export interface Lesson {
  id: string;
  title: string;
  lead: string;
  leadLang?: 'hy';
  intro?: string;
  inflectionLabels?: {
    heading: string;
    ariaLabel: string;
  };
  blocks: LessonBlock[];
}

export type SentenceLessonSource = Omit<Lesson, 'blocks'> & {
  blocks: Omit<SentenceBlock, 'exercises'>[];
};
