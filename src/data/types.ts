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

export interface SentenceExample {
  id: string;
  person?: string;
  form: string;
  sentence: string;
  ru: string;
  note: string;
  colloquial?: string;
  verbIndex?: number;
  choiceOnly?: boolean;
  practiceGroup?: string;
  choice?: {
    wordIndex: number;
    answers: string[];
    options: string[];
    instruction: string;
    cue?: string;
  };
}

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
  text: string;
  forms?: Inflection[];
  formHeading?: string;
  expressionTable?: boolean;
  examples?: Pick<SentenceExample, 'sentence' | 'ru'>[];
}

interface BlockBase {
  id: string;
  title: string;
  rule: string;
  detail: string | TheoryGroup[];
}

export interface PluralBlock extends BlockBase {
  examples: PluralExample[];
  exercises?: never;
}

export interface SentenceBlock extends BlockBase {
  examples: SentenceExample[];
  exercises: SentenceExercise[];
}

export type LessonBlock = PluralBlock | SentenceBlock;

export interface Lesson {
  id: string;
  title: string;
  lead: string;
  intro?: string;
  introTable?: {
    title: string;
    headings: [string, string, string];
    rows: [string, string, string][];
  };
  afterIntroTable?: string;
  formsLabel?: string;
  blocks: LessonBlock[];
}

export type SentenceLessonSource = Omit<Lesson, 'blocks'> & {
  blocks: Omit<SentenceBlock, 'exercises'>[];
};
