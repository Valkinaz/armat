import { Link, useParams } from 'react-router';
import { grammarLessons } from '../data/grammar-lessons.ts';
import type { Inflection, Lesson, LessonBlock, PluralExample, SentenceExample, TheoryGroup } from '../data/types.ts';
import { MaterialView, NotFound } from '../app/MaterialView.tsx';
import { useStartPractice } from '../app/useStartPractice.ts';
import { blockItems, grammarQuestions, mixedBlockItemCount, mixedBlockItems, shuffled } from '../training/model.ts';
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
              <p lang={lesson.leadLang} className={lesson.leadLang && 'armenian'}>{lesson.lead}</p>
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

function Example({ item }: { item: PluralExample | SentenceExample }) {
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
  forms,
  labels = { heading: 'Родительный падеж', ariaLabel: 'Формы родительного падежа' },
}: {
  forms: Inflection[];
  labels?: Lesson['inflectionLabels'];
}) {
  const hasPlural = forms.some((form) => form.singular);
  return (
    <div className="forms-wrap">
      <table className="forms-table" aria-label={labels.ariaLabel}>
        <thead>
          <tr>
            <th scope="col">{hasPlural ? 'Единственное число' : 'Начальная форма'}</th>
            {hasPlural && <th scope="col">Множественное число</th>}
            <th scope="col">{labels.heading}</th>
          </tr>
        </thead>
        <tbody>
          {forms.map(({ singular, initial, answers, ru }) => (
            <tr key={initial}>
              <td>
                <span className="armenian" lang="hy">{singular ?? initial}</span>
                <span className="example-ru">{ru}</span>
              </td>
              {hasPlural && <td className="armenian" lang="hy">{initial}</td>}
              <td className="armenian" lang="hy">{answers.join(' / ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TheoryTable({ table }: { table: NonNullable<TheoryGroup['table']> }) {
  return (
    <div className="forms-wrap">
      <table className="forms-table" aria-label={table.label}>
        <thead>
          <tr>{table.headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) => {
                const armenian = table.armenianColumns.includes(index);
                return (
                  <td key={index} lang={armenian ? 'hy' : undefined} className={armenian ? 'armenian' : undefined}>
                    {cell}
                  </td>
                );
              })}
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
  inflectionLabels,
}: {
  block: LessonBlock;
  index: number;
  count: number;
  lessonId: string;
  inflectionLabels?: Lesson['inflectionLabels'];
}) {
  const startPractice = useStartPractice();
  const modes = block.exercises ? (['choice', 'build'] as const) : (['choice'] as const);
  const forms = block.exercises ? block.examples.filter((item) => item.person) : [];
  const examples = block.examples.filter((item) =>
    !('sentence' in item && (item.person || (item.choiceOnly && item.sentence === item.form))),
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
      {block.rule && <Explanation text={block.rule} className="block-rule" />}
      {Array.isArray(block.detail) ? (
        <div className="theory-groups">
          {block.detail.map((group, groupIndex) => (
            <div className="theory-group" key={groupIndex}>
              {group.title && <h4>{group.title}</h4>}
              {group.text && <Explanation text={group.text} className="block-detail" />}
              {group.forms && <InflectionTable forms={group.forms} labels={inflectionLabels} />}
              {group.examples && (
                <ul className="theory-examples">
                  {group.examples.map(({ parts, ru }, exampleIndex) => (
                    <li key={exampleIndex}>
                      <span className="example-pair" lang="hy">
                        {parts.map((part, partIndex) => typeof part === 'string' ? part : (
                          <strong className={'theory-' + part.emphasis} key={partIndex}>{part.text}</strong>
                        ))}
                      </span>
                      {ru && <span className="example-ru">{ru}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {group.table && <TheoryTable table={group.table} />}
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
          <p lang={lesson.leadLang} className={lesson.leadLang && 'armenian'}>{lesson.lead}</p>
          {lesson.intro && <Explanation text={lesson.intro} />}
        </div>
        <div className="block-list">
          {lesson.blocks.map((item, index) => (
            <LessonBlockView
              key={item.id}
              lessonId={lesson.id}
              inflectionLabels={lesson.inflectionLabels}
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
            {lesson.blocks.reduce((sum, item) => sum + mixedBlockItemCount(item), 0)}{' '}
            вопросов
          </button>
        </div>
      </section>
      <TeacherAcknowledgment />
    </MaterialView>
  );
}
