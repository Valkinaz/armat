import { Link, useParams } from 'react-router';
import { grammarLessons } from '../data/grammar-lessons.ts';
import type { Inflection, Lesson, PluralExample, SentenceExample, LessonBlock } from '../data/types.ts';
import { MaterialView, NotFound } from '../app/MaterialView.tsx';
import { useStartPractice } from '../app/useStartPractice.ts';
import { blockItems, grammarQuestions, mixedBlockItems, shuffled } from '../training/model.ts';
import { Colloquial } from '../shared/Colloquial.tsx';
import { TeacherAcknowledgment } from '../shared/TeacherAcknowledgment.tsx';

export function GrammarPage() {
  return (
    <MaterialView title="Уроки армянского языка">
      <section>
        <p className="eyebrow">Грамматика</p>
        <h1 tabIndex={-1} data-material-heading>
          Уроки армянского языка
        </h1>
        <p className="intro">
          Читай объяснение, смотри примеры и проверяй себя. Блоки урока можно проходить в любом
          порядке.
        </p>
        <div className="lesson-list">
          {grammarLessons.map((lesson, index) => (
            <Link className="lesson-tile" to={'/grammar/' + lesson.id} key={lesson.id}>
              <p className="eyebrow">Урок {index + 1}</p>
              <h2>{lesson.title}</h2>
              <p>{lesson.lead}</p>
            </Link>
          ))}
        </div>
      </section>
      <TeacherAcknowledgment />
    </MaterialView>
  );
}

function Explanation({ text, className }: { text: string; className?: string }) {
  return text.split('\n\n').map((paragraph, index) => (
    <p className={className} key={index}>
      {paragraph.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={partIndex}>{part.slice(2, -2)}</strong>
        ) : (
          part
        ),
      )}
    </p>
  ));
}

function Example({
  item,
}: {
  item: PluralExample | (Pick<SentenceExample, 'sentence' | 'ru'> & { colloquial?: string });
}) {
  return (
    <>
      <span className="example-pair" lang="hy">
        {'sentence' in item ? item.sentence : item.singular + ' → ' + item.plural}
      </span>
      <span className="example-ru">{item.ru}</span>
      {'colloquial' in item && item.colloquial && <Colloquial sentence={item.colloquial} />}
    </>
  );
}

function InflectionTable({
  forms, heading, label, expressions, translationColumn,
}: {
  forms: Inflection[];
  heading: string;
  label: string;
  expressions?: boolean;
  translationColumn?: boolean;
}) {
  const hasPlural = forms.some((form) => form.singular);
  return (
    <div className="forms-wrap">
      <table className="forms-table" aria-label={label}>
        <thead>
          <tr>
            {!expressions && <th scope="col">{hasPlural ? 'Единственное число' : 'Начальная форма'}</th>}
            {hasPlural && <th scope="col">Множественное число</th>}
            <th scope="col">{heading}</th>
            {translationColumn && <th scope="col">Перевод</th>}
          </tr>
        </thead>
        <tbody>
          {forms.map(({ singular, initial, answers, ru }) => (
            <tr key={initial}>
              {!expressions && (
                <td>
                  <span className="armenian" lang="hy">{singular ?? initial}</span>
                  {!translationColumn && <span className="example-ru">{ru}</span>}
                </td>
              )}
              {hasPlural && <td className="armenian" lang="hy">{initial}</td>}
              <td className="armenian" lang="hy">{answers.join(' / ')}</td>
              {translationColumn && <td>{ru}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IntroTable({ table }: { table: NonNullable<Lesson['introTable']> }) {
  return (
    <div className="forms-wrap">
      <table className="forms-table" aria-label={table.title}>
        <thead>
          <tr>{table.headings.map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) => <td className="armenian" lang="hy" key={index}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LessonBlockView({
  block,
  index,
  count,
  lessonId,
  lessonTitle,
  formsLabel,
}: {
  block: LessonBlock;
  index: number;
  count: number;
  lessonId: string;
  lessonTitle: string;
  formsLabel?: string;
}) {
  const startPractice = useStartPractice();
  const modes = block.exercises ? (['choice', 'build'] as const) : (['choice'] as const);
  const forms = block.exercises ? block.examples.filter((item) => item.person) : [];
  const theory = Array.isArray(block.detail) ? block.detail : [];
  const shownInTheory = new Set(theory.flatMap((group) => [
    ...(group.examples ?? []).map((item) => item.sentence),
    ...(group.expressionTable ? (group.forms ?? []).flatMap((form) => form.answers) : []),
  ]));
  const examples = block.examples.filter((item) =>
    !('sentence' in item && (
      item.person || (item.choiceOnly && item.sentence === item.form) || shownInTheory.has(item.sentence)
    )),
  );
  return (
    <section className="block" aria-labelledby={'block-' + block.id}>
      <div className="block-top">
        <div>
          <p className="block-number">
            Блок {index + 1} из {count}
          </p>
          <h3 id={'block-' + block.id} tabIndex={-1}>
            <Link to={'/grammar/' + lessonId + '/blocks/' + block.id}>{block.title}</Link>
          </h3>
        </div>
        <div className="block-practice">
          {modes.map((mode) => (
            <button
              className="secondary"
              key={mode}
              onClick={() =>
                startPractice('grammar', grammarQuestions(blockItems(block, mode)), block.title)
              }
            >
              {block.exercises
                ? mode === 'choice'
                  ? 'Выбрать форму'
                  : 'Собрать предложение'
                : 'Практика · до 6 слов'}
            </button>
          ))}
        </div>
      </div>
      <Explanation text={block.rule} className="block-rule" />
      {Array.isArray(block.detail) ? (
        <div className="theory-groups">
          {block.detail.map((group, groupIndex) => (
            <div className="theory-group" key={groupIndex}>
              {group.title && <h4>{group.title}</h4>}
              <Explanation text={group.text} className="block-detail" />
              {group.forms && (
                <InflectionTable
                  forms={group.forms}
                  heading={group.formHeading ?? lessonTitle}
                  label={group.formHeading
                    ? group.title ?? group.formHeading
                    : formsLabel ?? lessonTitle}
                  expressions={group.expressionTable}
                  translationColumn={Boolean(group.formHeading)}
                />
              )}
              {group.examples && (
                <ul className="examples sentence-examples">
                  {group.examples.map((item) => (
                    <li className="example" key={item.sentence}><Example item={item} /></li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      ) : block.detail.includes('**') ? (
        <Explanation text={block.detail} className="block-detail" />
      ) : (
        <p className="block-detail">{block.detail}</p>
      )}
      {forms.length > 0 && (
        <div className="forms-wrap">
          <table className="forms-table" aria-label={block.title + ': формы по лицам'}>
            <thead>
              <tr>
                {['Лицо', 'Форма', 'Пример'].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {forms.map((item) => (
                <tr key={item.id}>
                  <td>{item.person}</td>
                  <td className="armenian" lang="hy">
                    {item.form}
                  </td>
                  <td>
                    <Example item={item} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className={'examples' + (block.exercises ? ' sentence-examples' : '')}>
        {examples.map((item) => (
          <li className="example" key={'id' in item ? item.id : item.singular}>
            <Example item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LessonPage() {
  const { lessonId, blockId } = useParams();
  const lessonIndex = grammarLessons.findIndex((lesson) => lesson.id === lessonId);
  const lesson = grammarLessons[lessonIndex];
  const startPractice = useStartPractice();
  if (!lesson || (blockId && !lesson.blocks.some((block) => block.id === blockId)))
    return <NotFound />;
  const block = lesson.blocks.find((item) => item.id === blockId);
  return (
    <MaterialView
      title={block ? block.title + ' · ' + lesson.title : lesson.title}
      blockId={blockId}
    >
      <section>
        <Link className="back" to="/grammar">
          ← К урокам
        </Link>
        <div className="lesson-header">
          <p className="eyebrow">Грамматика · Урок {lessonIndex + 1}</p>
          <h1 tabIndex={-1} data-material-heading>
            {lesson.title}
          </h1>
          <p>{lesson.lead}</p>
          {lesson.intro && <Explanation text={lesson.intro} />}
          {lesson.introTable && <IntroTable table={lesson.introTable} />}
          {lesson.afterIntroTable && <Explanation text={lesson.afterIntroTable} />}
        </div>
        <div className="block-list">
          {lesson.blocks.map((item, index) => (
            <LessonBlockView
              key={item.id}
              lessonId={lesson.id}
              lessonTitle={lesson.title}
              formsLabel={lesson.formsLabel}
              block={item}
              index={index}
              count={lesson.blocks.length}
            />
          ))}
        </div>
        <div className="lesson-actions">
          <button
            className="primary"
            onClick={() =>
              startPractice(
                'grammar',
                grammarQuestions(
                  shuffled(lesson.blocks.flatMap((block) => mixedBlockItems(block))),
                ),
                'Смешанная тренировка',
              )
            }
          >
            Смешанная тренировка ·{' '}
            {lesson.blocks.reduce((sum, item) => sum + Math.min(3, item.examples.length), 0)}{' '}
            вопросов
          </button>
        </div>
      </section>
      <TeacherAcknowledgment />
    </MaterialView>
  );
}
