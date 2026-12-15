import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { grammarLessons } from '../src/data/grammar-lessons.ts';
import { presentTenseLesson } from '../src/data/present-tense-lesson.ts';
import alphabet from '../src/data/alphabet.json' with { type: 'json' };

const lessonPath = '/grammar/present-auxiliary';
const exercises = grammarLessons.flatMap((lesson) =>
  lesson.blocks.flatMap((block) => block.exercises ?? []),
);
const plurals = grammarLessons.flatMap((lesson) =>
  lesson.blocks.flatMap((block) => (block.exercises ? [] : block.examples)),
);

async function grammarQuestion(page: Page, bank = exercises) {
  await expect(page.getByRole('region', { name: 'Практика грамматики' })).toBeVisible();
  if (await page.getByRole('group', { name: 'Слова для сборки' }).isVisible()) {
    const ru = await page.locator('.grammar-translation').innerText();
    const colloquial = await page.locator('.question-card > .colloquial').isVisible();
    const exercise = bank.find(
      (item) => item.type === 'build' && item.ru === ru && Boolean(item.variant) === colloquial,
    );
    if (!exercise || exercise.type !== 'build') throw new Error('Unknown build question');
    return {
      kind: 'build' as const,
      key: exercise.id,
      words: exercise.words,
      correct: '',
      wrong: '',
    };
  }
  const { cue, prompt } = await page.locator('.grammar-prompt').evaluate((element) => {
    const prefix = element.querySelector('.grammar-cue')?.textContent ?? '';
    return {
      cue: prefix ? prefix.slice(0, -3) : undefined,
      prompt: (element.textContent ?? '').slice(prefix.length),
    };
  });
  const ru = await page.locator('.grammar-translation').innerText();
  const exercise = bank.find((item) =>
    item.type === 'choice' && item.prompt === prompt && item.cue === cue && item.ru === ru,
  );
  if (exercise?.type === 'choice') {
    return {
      kind: 'choice' as const,
      key: exercise.id,
      correct: exercise.answers[0],
      wrong: exercise.options.find((option) => !exercise.answers.includes(option))!,
      words: [],
    };
  }
  const plural = plurals.find((item) => item.singular === prompt);
  if (!plural) throw new Error('Unknown plural question');
  return {
    kind: 'plural' as const,
    key: plural.singular,
    correct: plural.plural,
    wrong: plural.wrong,
    words: [],
  };
}

async function answerGrammar(page: Page, wrong = false, bank = exercises) {
  const question = await grammarQuestion(page, bank);
  if (question.kind === 'build') {
    const bank = page.getByRole('group', { name: 'Слова для сборки' });
    const words = wrong ? [...question.words].reverse() : question.words;
    for (const word of words)
      await bank
        .getByRole('button', { name: 'Добавить слово ' + word, exact: true })
        .and(bank.locator('button:enabled'))
        .first()
        .click();
    await page.getByRole('button', { name: 'Проверить', exact: true }).click();
  } else
    await page
      .getByRole('button', { name: wrong ? question.wrong : question.correct, exact: true })
      .click();
  await expect(page.locator('.feedback')).toHaveClass(wrong ? /bad/ : /good/);
  await expect(page.locator('.next-row button')).toBeFocused();
  return question;
}

async function nextGrammar(page: Page) {
  const next = page.locator('.next-row button');
  const finishing = (await next.innerText()) === 'Посмотреть результат';
  await next.click();
  if (finishing) await expect(page.getByRole('heading', { name: 'Практика завершена' })).toBeVisible();
  else await expect(page.locator('.feedback')).toBeEmpty();
}

test('прямые ссылки открывают и восстанавливают материалы после обновления', async ({ page }) => {
  const routes = [
    { path: '/', heading: 'Выбери буквы для тренировки', level: 1 },
    { path: '/alphabet', heading: 'Выбери буквы для тренировки', level: 1 },
    { path: '/grammar', heading: 'Уроки армянского языка', level: 1 },
    ...grammarLessons.map((lesson) => ({ path: '/grammar/' + lesson.id, heading: lesson.title, level: 1 })),
    ...grammarLessons.flatMap((lesson) =>
      lesson.blocks.map((block) => ({
        path: '/grammar/' + lesson.id + '/blocks/' + block.id,
        heading: block.title,
        level: 3,
      })),
    ),
  ];
  for (const route of routes) {
    const response = await page.goto(route.path);
    expect(response?.status()).toBe(200);
    const heading = page.getByRole('heading', { name: route.heading, level: route.level, exact: true });
    await expect(heading).toBeFocused();
    await page.reload();
    await expect(heading).toBeFocused();
    expect(new URL(page.url()).hash).toBe('');
  }
});

for (const path of ['/missing', '/grammar/missing', lessonPath + '/blocks/missing']) {
  test('неизвестный материал: ' + path, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Материал не найден' })).toBeFocused();
    await expect(page).toHaveTitle('Материал не найден — Արմատ');
    await page.getByRole('link', { name: '← К урокам' }).click();
    await expect(page).toHaveURL('/grammar');
  });
}

test('ссылки разделов, уроков и блоков работают с историей браузера', async ({ page }) => {
  await page.goto('/alphabet');
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Грамматика', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.getByRole('link', { name: /Множественное число существительных/ }).click();
  await page.getByRole('link', { name: 'Изменение основы', exact: true }).click();
  await expect(page).toHaveURL('/grammar/plural-nouns/blocks/stem');
  await expect(page.getByRole('heading', { name: 'Изменение основы' })).toBeFocused();
  expect(
    await page
      .getByRole('heading', { name: 'Изменение основы' })
      .evaluate((element) => element.getBoundingClientRect().top),
  ).toBeLessThan(50);
  await expect(page.getByRole('heading', { name: 'Основное правило' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/grammar/plural-nouns');
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Изменение основы' })).toBeFocused();
});

test('выбор букв, тренировка, результат и возврат сохраняют выбор', async ({ page }) => {
  await page.goto('/alphabet');
  const start = page.getByRole('button', { name: /Начать тренировку/ });
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Выбрать все', exact: true }).click();
  await expect(page.locator('.letter-card[aria-pressed="true"]')).toHaveCount(alphabet.length);
  await page.getByRole('button', { name: 'Снять выбор' }).click();
  await expect(start).toBeDisabled();
  await page.locator('.letter-card').first().click();
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.goBack();
  await expect(page.locator('.counter')).toHaveText('Выбрано: 1');
  await start.click();
  await expect(page).toHaveURL('/alphabet');
  await page.getByRole('button', { name: alphabet[0].sound, exact: true }).click();
  await expect(page.locator('.feedback')).toHaveText('Верно! Отлично.');
  await expect(page.locator('.options button:enabled')).toHaveCount(0);
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await expect(page.getByRole('heading', { name: 'Тренировка завершена' })).toBeFocused();
  await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
  await page.getByRole('link', { name: 'Выбрать буквы снова' }).click();
  await expect(page.locator('.counter')).toHaveText('Выбрано: 1');
});

test('практика множественного числа повторяет только ошибочный вопрос', async ({ page }) => {
  await page.goto('/grammar/plural-nouns');
  await page
    .getByRole('region', { name: 'Нерегулярные формы', exact: true })
    .getByRole('button', { name: /Практика/ })
    .click();
  const first = await answerGrammar(page, true);
  await nextGrammar(page);
  while (await page.getByRole('region', { name: 'Практика грамматики' }).isVisible()) {
    await answerGrammar(page);
    await nextGrammar(page);
  }
  await page.getByRole('button', { name: 'Повторить ошибки' }).click();
  expect((await grammarQuestion(page)).key).toBe(first.key);
  await expect(page.locator('.progress')).toContainText('1 из 1');
  await answerGrammar(page);
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Повторить ошибки' })).toHaveCount(0);
});

test('выбор формы принимает разговорную альтернативу', async ({ page }) => {
  await page.goto(lessonPath);
  await page
    .getByRole('region', { name: 'Это…', exact: true })
    .getByRole('button', { name: 'Выбрать форму' })
    .click();
  const alternatives = page.locator('.options').getByRole('button', { name: /^(ա|չի)$/ });
  await expect(alternatives).toHaveCount(1);
  const answer = await alternatives.innerText();
  await alternatives.click();
  await expect(page.locator('.feedback')).toHaveText('Верно!');
  await expect(page.locator('.grammar-answer')).toContainText(answer);
  await expect(page.locator('.option.correct')).toHaveCount(2);
});

test('сборка поддерживает возврат, сброс и восстановление по истории', async ({
  page,
  context,
}) => {
  const path = lessonPath + '/blocks/affirmative';
  await page.goto(path);
  await page
    .getByRole('region', { name: 'Утверждение', exact: true })
    .getByRole('button', { name: 'Собрать предложение' })
    .click();
  const bank = page.getByRole('group', { name: 'Слова для сборки' });
  const answer = page.getByRole('group', { name: 'Собранное предложение' });
  const bankOrder = await bank.getByRole('button').allTextContents();
  await bank.getByRole('button').first().click();
  await expect(page.getByRole('button', { name: 'Проверить', exact: true })).toBeDisabled();
  await answer.getByRole('button').click();
  await expect(bank.getByRole('button').first()).toBeFocused();
  await bank.getByRole('button').first().click();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(answer.getByRole('button')).toHaveCount(0);
  expect(await bank.getByRole('button').allTextContents()).toEqual(bankOrder);
  await bank.getByRole('button').first().click();
  const partial = await answer.innerText();
  const translation = await page.locator('.grammar-translation').innerText();
  await page.getByRole('link', { name: 'Буквы', exact: true }).click();
  await page.goBack();
  await expect(answer).toHaveText(partial);
  await expect(page.locator('.grammar-translation')).toHaveText(translation);
  expect(await bank.getByRole('button').allTextContents()).toEqual(bankOrder);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('heading', { name: 'Утверждение', exact: true })).toBeFocused();
  await expect(other.getByRole('region', { name: 'Практика грамматики' })).toHaveCount(0);
  await other.close();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Утверждение', exact: true })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Практика грамматики' })).toHaveCount(0);
});

test('смешанная практика проходит оба формата и сохраняет образец ошибки при повторе', async ({
  page,
}) => {
  await page.goto(lessonPath);
  await page.getByRole('button', { name: /Смешанная тренировка/ }).click();
  await expect(page.getByRole('region', { name: 'Практика грамматики' })).toBeVisible();
  const formats = new Set<string>();
  let wrongKey = '';
  while (await page.getByRole('region', { name: 'Практика грамматики' }).isVisible()) {
    const question = await grammarQuestion(page);
    const wrong = question.kind === 'build' && !wrongKey;
    if (wrong) wrongKey = question.key;
    formats.add(question.kind);
    await answerGrammar(page, wrong);
    if (question.kind === 'build') {
      await expect(page.locator('.grammar-build button:enabled')).toHaveCount(0);
      if (wrong)
        await expect(page.locator('.feedback')).toHaveText('Порядок слов отличается от образца');
    }
    await nextGrammar(page);
  }
  expect([...formats].sort()).toEqual(['build', 'choice']);
  await page.getByRole('button', { name: 'Повторить ошибки' }).click();
  expect((await grammarQuestion(page)).key).toBe(wrongKey);
  await answerGrammar(page);
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
});

test('старую сессию нельзя восстановить после запуска новой', async ({ page }) => {
  await page.goto('/alphabet');
  await page.locator('.letter-card').first().click();
  await page.getByRole('button', { name: /Начать тренировку/ }).click();
  await page.getByRole('link', { name: '← К выбору букв' }).click();
  await page.getByRole('button', { name: /Начать тренировку/ }).click();
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Выбери буквы для тренировки' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Тренировка букв' })).toHaveCount(0);
});

test('выбор букв и ответы доступны с клавиатуры, результаты объявляются', async ({ page }) => {
  await page.goto('/alphabet');
  const letter = page.locator('.letter-card').first();
  await letter.focus();
  await page.keyboard.press('Space');
  await expect(letter).toHaveAttribute('aria-pressed', 'true');
  const start = page.getByRole('button', { name: /Начать тренировку/ });
  await start.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.option').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.feedback')).toHaveAttribute('aria-live', 'polite');
  await expect(page.getByRole('button', { name: 'Посмотреть результат' })).toBeFocused();
});

test('история восстанавливает проверенный ответ и результат занятия', async ({ page }) => {
  await page.goto('/alphabet');
  await page.locator('.letter-card').first().click();
  await page.getByRole('button', { name: /Начать тренировку/ }).click();
  await page.getByRole('button', { name: alphabet[0].sound, exact: true }).click();
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.goBack();
  await expect(page.locator('.feedback')).toHaveText('Верно! Отлично.');
  await expect(page.locator('.options button:enabled')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Посмотреть результат' })).toBeFocused();
  await page.getByRole('button', { name: 'Посмотреть результат' }).click();
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Тренировка завершена' })).toBeFocused();
  await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Выбери буквы для тренировки' })).toBeFocused();
  await expect(page.locator('.counter')).toHaveText('Выбрано: 0');
});

test('при возврате к собранному предложению фокус переходит к проверке', async ({ page }) => {
  await page.goto(lessonPath);
  await page
    .getByRole('region', { name: 'Вопросы', exact: true })
    .getByRole('button', { name: 'Собрать предложение' })
    .click();
  const question = await grammarQuestion(page);
  const bank = page.getByRole('group', { name: 'Слова для сборки' });
  for (const word of question.words) {
    await bank
      .getByRole('button', { name: 'Добавить слово ' + word, exact: true })
      .and(bank.locator('button:enabled'))
      .first()
      .click();
  }
  await page.getByRole('link', { name: 'Буквы', exact: true }).click();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Проверить', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.feedback')).toHaveText('Верно!');
});

for (const width of [390, 1280]) {
  test('адаптация и шрифты на ширине ' + width, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    for (const [path, name] of [
      ['/alphabet', 'alphabet'],
      [lessonPath, 'lesson'],
      ['/grammar/definite-article', 'definite-article'],
      ['/grammar/possessive-articles', 'possessive-articles'],
      ['/grammar/genitive-case', 'genitive-case'],
    ]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      expect(
        await page.evaluate(
          () =>
            document.fonts.check('16px Onest') &&
            document.fonts.check('16px "Noto Serif Armenian"'),
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(name + '-' + width + '.png'),
        fullPage: true,
      });
    }
    expect(errors).toEqual([]);
  });
}

test('родительный падеж отображается пятым и доступен по ссылкам на блоки', async ({ page }) => {
  await page.goto('/grammar');
  const tile = page.locator('.lesson-tile').nth(4);
  await expect(tile).toContainText('Урок 5');
  await expect(tile).toContainText('Родительный падеж');
  await tile.click();
  const blocks = page.locator('.block');
  await expect(blocks).toHaveCount(8);
  for (const alternatives of ['ժամվա / ժամի', 'ամսվա / ամսի', 'ծննդյան / ծնունդի']) {
    await expect(page.getByRole('cell', { name: alternatives, exact: true })).toBeVisible();
  }
  for (const block of await blocks.all()) {
    const heading = block.getByRole('heading', { level: 3 });
    const href = await heading.getByRole('link').getAttribute('href');
    expect(href).toMatch(/^\/grammar\/genitive-case\/blocks\//);
    await page.goto(href!);
    await expect(heading).toBeFocused();
    for (const mode of ['Выбрать форму', 'Собрать предложение']) {
      await block.getByRole('button', { name: mode, exact: true }).click();
      const question = await answerGrammar(page);
      expect(question.kind).toBe(mode === 'Выбрать форму' ? 'choice' : 'build');
      if (question.kind === 'build') expect(question.words.at(-1)).toMatch(/։$/);
      else await expect(page.locator('.grammar-cue')).toBeVisible();
      await page.getByRole('link', { name: '← К уроку' }).click();
      await expect(page).toHaveURL(href!);
    }
  }
});

test('родительный падеж: варианты одного слова в отдельном задании и в предложении', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.8; });
  await page.goto('/grammar/genitive-case/blocks/basic');
  await page.getByRole('region', { name: 'Основное правило', exact: true })
    .getByRole('button', { name: 'Выбрать форму', exact: true }).click();

  await expect(page.locator('.grammar-prompt')).toHaveText('հարևան → ___');
  const options = page.locator('.options').getByRole('button');
  expect((await options.allTextContents()).sort()).toEqual(['հարևան', 'հարևանի', 'հարևանը', 'հարևանով'].sort());
  await options.getByText('հարևանի', { exact: true }).click();
  await expect(page.locator('.feedback')).toHaveText('Верно!');
  await nextGrammar(page);

  await expect(page.locator('.grammar-prompt')).toHaveText('մազեր → Իմ ___ գույնը սև է։');
  expect((await options.allTextContents()).sort()).toEqual(['մազեր', 'մազերի', 'մազերը', 'մազերով'].sort());
  await options.getByText('մազերով', { exact: true }).click();
  await expect(page.locator('.feedback')).toHaveClass(/bad/);
  await expect(page.locator('.grammar-answer')).toHaveText('Իմ մազերի գույնը սև է։');
});

test('родительный падеж: смешанная тренировка и повтор ошибок обоих форматов', async ({ page }) => {
  await page.goto('/grammar/genitive-case');
  await page.getByRole('button', { name: 'Смешанная тренировка · 24 вопросов' }).click();
  const missed = new Map<string, string>();
  for (let index = 0; index < 24; index++) {
    const question = await grammarQuestion(page);
    const wrong = !missed.has(question.kind);
    if (wrong) missed.set(question.kind, question.key);
    await answerGrammar(page, wrong);
    await nextGrammar(page);
  }
  await expect(page.getByText('Правильных ответов: 22 из 24.')).toBeVisible();
  await page.getByRole('button', { name: 'Повторить ошибки' }).click();
  for (let index = 0; index < 2; index++) {
    const question = await answerGrammar(page);
    expect(question.key).toBe(missed.get(question.kind));
    missed.delete(question.kind);
    await nextGrammar(page);
  }
  await expect(page.getByText('Правильных ответов: 2 из 2.')).toBeVisible();
});

test('дательный падеж: ссылка на блок, таблица месяцев и запуск практики', async ({ page }) => {
  await page.goto('/grammar');
  const tile = page.locator('.lesson-tile').nth(5);
  await expect(tile).toContainText('Урок 6');
  await expect(tile).toContainText('Дательный падеж');
  await expect(tile).toHaveAttribute('href', '/grammar/dative-case');
  await tile.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Дательный падеж' })).toBeVisible();
  await expect(page.locator('.block')).toHaveCount(9);

  const blockPath = '/grammar/dative-case/blocks/time-expressions';
  const block = page.getByRole('region', { name: 'Ответ на вопрос «Когда?»' });
  const heading = block.getByRole('heading', { level: 3 });
  const link = heading.getByRole('link');
  await expect(link).toHaveAttribute('href', blockPath);
  await page.goto(blockPath);
  await expect(heading).toBeFocused();

  const months = block.getByRole('table', { name: 'Формы дательного падежа' });
  await expect(months.getByRole('columnheader', { name: 'Дательный падеж' })).toBeVisible();
  await expect(months.locator('tbody td:last-child')).toHaveText(['հունվարին', 'մայիսին', 'նոյեմբերին']);
  for (const [mode, kind] of [['Выбрать форму', 'choice'], ['Собрать предложение', 'build']]) {
    await block.getByRole('button', { name: mode, exact: true }).click();
    expect((await answerGrammar(page)).kind).toBe(kind);
    await page.getByRole('link', { name: '← К уроку' }).click();
    await expect(page).toHaveURL(blockPath);
  }
  await page.getByRole('button', { name: 'Смешанная тренировка · 27 вопросов' }).click();
  await expect(page.getByRole('region', { name: 'Практика грамматики' })).toBeVisible();
});


for (const mode of ['Выбрать форму', 'Собрать предложение']) {
  test(`притяжательные артикли во множественном числе: ${mode}`, async ({ page }) => {
    await page.goto('/grammar/possessive-articles/blocks/plural');
    const block = page.locator('.block').filter({ has: page.getByRole('heading', { name: 'Несколько предметов', exact: true }) });
    await expect(block.locator('.block-rule')).toHaveText([
      'Притяжательные артикли используются и во множественном числе.',
      'Сначала образуем множественное число существительного с помощью суффикса -եր или -ներ, а затем добавляем притяжательный артикль:',
      '-ս — мои.', '-դ — твои.',
    ]);
    await expect(block.locator('.block-detail')).toHaveText([
      'ծաղիկ → ծաղիկներ → ծաղիկներս', 'Цветок → цветы → мои цветы.',
      'ծաղիկներս — мои цветы.', 'ծաղիկներդ — твои цветы.',
    ]);
    await expect(block.locator('.example-pair')).toHaveText([
      'Մազերս երկար են։', 'Գրքերդ հետաքրքիր են։', 'Ծաղիկներդ սիրուն են։',
      'Տետրերս կանաչ են։', 'Հեռախոսներս նոր են։', 'Գրիչներդ սև են։',
    ]);
    await block.getByRole('button', { name: mode, exact: true }).click();
    const seen = new Set<string>();
    for (let index = 0; index < 6; index++) {
      seen.add(await page.locator('.grammar-translation').innerText());
      await answerGrammar(page);
      await expect(page.locator('.grammar-explanation')).not.toBeEmpty();
      await nextGrammar(page);
    }
    expect(seen).toEqual(new Set([
      'Мои волосы длинные.', 'Твои книги интересные.', 'Твои цветы красивые.',
      'Мои тетради зелёные.', 'Мои телефоны новые.', 'Твои ручки чёрные.',
    ]));
    await expect(page.getByText('Правильных ответов: 6 из 6.')).toBeVisible();
  });
}

for (const lessonId of ['definite-article', 'possessive-articles']) {
  test(`${lessonId}: выбор целого слова, смешанная практика и повтор ошибки`, async ({ page }) => {
    await page.goto('/grammar/' + lessonId);
    await page.getByRole('button', { name: 'Выбрать форму', exact: true }).first().click();
    await expect(page.locator('.prompt')).not.toContainText('глагола');
    await answerGrammar(page);
    await page.getByRole('link', { name: '← К уроку' }).click();
    await expect(page).toHaveURL('/grammar/' + lessonId);
    await page.getByRole('button', { name: /Смешанная тренировка/ }).click();
    const formats = new Set<string>();
    let wrongKey = '';
    while (await page.getByRole('region', { name: 'Практика грамматики' }).isVisible()) {
      const question = await grammarQuestion(page);
      formats.add(question.kind);
      const wrong = !wrongKey;
      if (wrong) wrongKey = question.key;
      await answerGrammar(page, wrong);
      await nextGrammar(page);
    }
    expect([...formats].sort()).toEqual(['build', 'choice']);
    await page.getByRole('button', { name: 'Повторить ошибки' }).click();
    expect((await grammarQuestion(page)).key).toBe(wrongKey);
    await answerGrammar(page);
    await nextGrammar(page);
    await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
  });
}


for (const mode of ['Выбрать форму', 'Собрать предложение']) {
  test(`отсутствие артикля: объяснение и четыре примера — ${mode}`, async ({ page }) => {
    await page.goto('/grammar/definite-article/blocks/exceptions');
    const block = page.locator('.block').filter({ has: page.getByRole('heading', { name: 'Когда артикль не добавляется', exact: true }) });
    await expect(block.locator('.block-rule')).toHaveText('Когда существительное в сказуемом обозначает профессию или национальность, определённый артикль обычно не используется.');
    await expect(block.locator('.block-detail').filter({ hasText: 'Просто называем профессию' })).toContainText('Նա բժիշկ է։');
    await expect(block.locator('.block-detail').filter({ hasText: 'Говорим о конкретном человеке' })).toContainText('Նա իմ բժիշկն է։');
    await expect(block.locator('.block-detail').filter({ hasText: 'Некоторые особые формы' })).toHaveText('Некоторые особые формы множественного числа, например մարդիկ (люди) и կանայք (женщины), не получают определённый артикль.');
    const comparison = block.locator('.theory-group').filter({
      has: page.getByRole('heading', { name: 'Сравни два предложения:', exact: true }),
    });
    await expect(comparison.locator('p')).toHaveText([
      'Նա բժիշկ է։ — Он врач. Просто называем профессию.',
      'Նա իմ բժիշկն է։ — Он мой врач. Говорим о конкретном человеке.',
    ]);
    await expect(block.locator('.theory-groups > .theory-group')).toHaveText([
      /Сравни два предложения:/,
      /^В сочетании իմ բժիշկն/,
      /^Այս տղամարդիկ ռուսներ են։ — Эти мужчины русские\./,
      /^Особые формы множественного числа/,
    ]);
    await expect(block.locator('.example-pair')).toHaveText([
      'Նա բժիշկ է։', 'Այս տղամարդիկ ռուսներ են։', 'Այս օրիորդները ռուսներ են։', 'Նա իմ բժիշկն է։',
    ]);
    await block.getByRole('button', { name: mode, exact: true }).click();
    const seen = new Set<string>();
    for (let index = 0; index < 4; index++) {
      seen.add(await page.locator('.grammar-translation').innerText());
      await answerGrammar(page);
      await expect(page.locator('.grammar-explanation')).not.toBeEmpty();
      await nextGrammar(page);
    }
    expect(seen).toEqual(new Set(['Он врач.', 'Эти мужчины русские.', 'Эти девушки русские.', 'Он мой врач.']));
    await expect(page.getByText('Правильных ответов: 4 из 4.')).toBeVisible();
  });
}

for (const answer of ['եղբայրն', 'եղբայրը']) {
  test(`контекст артикля: принимает ${answer} и подсвечивает обе формы`, async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto('/grammar/definite-article/blocks/context');
    const block = page.locator('.block').filter({ has: page.getByRole('heading', { name: 'Артикль в предложении', exact: true }) });
    await block.getByRole('button', { name: 'Выбрать форму', exact: true }).click();
    await expect(page.locator('.grammar-prompt')).toHaveText('Քո ___ իմ ընկերն է։');
    await expect(page.locator('.prompt')).toHaveText('Выбери любой подходящий вариант с определённым артиклем');
    await page.getByRole('button', { name: answer, exact: true }).click();
    await expect(page.locator('.feedback')).toHaveClass(/good/);
    await expect(page.locator('.option.correct')).toHaveCount(2);
    await expect(page.locator('.grammar-answer')).toHaveText(`Քո ${answer} իմ ընկերն է։`);
    await expect(page.locator('.grammar-explanation')).toContainText('непосредственно перед է');
    await page.getByRole('link', { name: '← К уроку' }).click();
    await expect(page).toHaveURL('/grammar/definite-article/blocks/context');
  });
}

test('настоящее время доступно седьмым, показывает теорию и возвращает к блоку', async ({ page }) => {
  const path = '/grammar/present-tense';
  const description = 'Учимся говорить, что делаем и с кем, задавать вопросы и строить отрицания.';
  await page.goto('/grammar');
  const tile = page.locator('.lesson-tile').last();
  await expect(tile).toHaveAttribute('href', path);
  await expect(tile).toContainText('Урок 7');
  await expect(tile.getByText(description, { exact: true })).toBeVisible();
  await tile.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Настоящее время');
  await expect(page.locator('.lesson-header').getByText(description, { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Утверждение', 'Отрицание', 'Вопросительные предложения', 'Послелог հետ — «с»',
  ]);
  await expect(page.locator('.theory-ending')).toHaveText(['ել', 'ում', 'ալ', 'ում']);
  await expect(page.getByRole('table', { name: 'Утверждение по лицам' }).getByRole('row')).toHaveCount(7);
  const title = page.getByRole('heading', { name: 'Вопросительные предложения', exact: true });
  await title.getByRole('link').click();
  await expect(page).toHaveURL(path + '/blocks/questions');
  await expect(title).toBeFocused();
  const block = page.getByRole('region', { name: 'Вопросительные предложения' });
  await expect(block.locator('.theory-participle')).toHaveText(['աշխատում', 'աշխատում']);
  await expect(block.locator('.theory-auxiliary')).toHaveText(['ես', 'ես']);
  await block.getByRole('button', { name: 'Выбрать форму' }).click();
  await expect(page.getByText('Задание 1 из 6')).toBeVisible();
  await page.getByRole('link', { name: '← К уроку' }).click();
  await expect(page).toHaveURL(path + '/blocks/questions');
  await expect(title).toBeFocused();
  await page.reload();
  await expect(title).toBeFocused();
});

test('настоящее время даёт по три задания из каждого блока и повторяет ту же цель', async ({ page }) => {
  const bank = presentTenseLesson.blocks.flatMap((block) => block.exercises ?? []);
  await page.goto('/grammar/present-tense');
  await page.getByRole('button', { name: 'Смешанная тренировка · 12 вопросов' }).click();
  const seen = new Set<string>();
  const byBlock = new Map<string, string[]>();
  let wrongKey: string | undefined;
  for (let index = 0; index < 12; index++) {
    const question = await grammarQuestion(page, bank);
    const item = bank.find((exercise) => exercise.id === question.key)!;
    expect(seen.has(item.exampleId)).toBe(false);
    seen.add(item.exampleId);
    const block = presentTenseLesson.blocks.find((block) =>
      block.exercises?.some((exercise) => exercise.id === item.id),
    )!;
    byBlock.set(block.id, [...(byBlock.get(block.id) ?? []), item.type === 'choice' ? item.target! : 'build']);
    const wrong = question.kind === 'choice' && !wrongKey;
    if (wrong) wrongKey = question.key;
    await answerGrammar(page, wrong, bank);
    await nextGrammar(page);
  }
  for (const id of ['affirmative', 'negative', 'questions'])
    expect(byBlock.get(id)?.sort()).toEqual(['auxiliary', 'build', 'participle']);
  expect([['auxiliary', 'build', 'genitive'], ['build', 'genitive', 'participle']]).toContainEqual(
    byBlock.get('with-postposition')?.sort(),
  );
  await expect(page.getByText('Правильных ответов: 11 из 12.')).toBeVisible();
  await page.getByRole('button', { name: 'Повторить ошибки' }).click();
  expect((await grammarQuestion(page, bank)).key).toBe(wrongKey);
  await answerGrammar(page, false, bank);
  await nextGrammar(page);
  await expect(page.getByText('Правильных ответов: 1 из 1.')).toBeVisible();
});
