import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { vocabularyEntries, vocabularySets } from '../src/data/vocabulary.ts';
import type { VocabularyDirection, VocabularyEntry } from '../src/data/types.ts';

const heading = 'Слова и выражения';
const searchLabel = 'Найти слово или выражение';
const directionLabels = { 'hy-ru': 'Армянский → русский', 'ru-hy': 'Русский → армянский' };
const setEntries = (...setIds: string[]) => {
  const entryIds = new Set(vocabularySets.filter((set) => setIds.includes(set.id)).flatMap((set) => set.entryIds));
  return vocabularyEntries.filter((entry) => entryIds.has(entry.id));
};

const addedSets = [
  ['professions', 'Профессии и занятия', 22],
  ['qualities', 'Качества и свойства', 27],
  ['home', 'Дом и повседневные предметы', 22],
  ['study', 'Учёба и учебные принадлежности', 20],
  ['demonstratives-and-questions', 'Указательные и вопросительные слова', 16],
  ['family', 'Семья: близкие родственники', 20],
  ['extended-family', 'Семья: другие родственники', 20],
  ['vegetables', 'Овощи', 21],
  ['verbs', 'Глаголы', 26],
] as const;

async function startWords(page: Page, title: string, direction: VocabularyDirection) {
  await page.goto('/words');
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByRole('radio', { name: directionLabels[direction], exact: true }).check();
  await page.getByRole('radio', { name: 'Все', exact: true }).check();
  await page.getByRole('button', { name: /Начать тренировку/ }).click();
  await expect(page.getByRole('region', { name: 'Тренировка слов' })).toBeVisible();
}

async function currentWord(page: Page, direction: VocabularyDirection, selected: readonly VocabularyEntry[]) {
  const prompt = await page.locator('.vocabulary-prompt').innerText();
  const entries = selected.filter((entry) =>
    direction === 'hy-ru' ? entry.hy === prompt : entry.meanings.includes(prompt));
  expect(entries.length).toBeGreaterThan(0);
  const answers = direction === 'hy-ru' ? [entries[0].meanings.join('; ')] : entries.map((entry) => entry.hy);
  return { prompt, entries, answers };
}

async function answerWord(page: Page, direction: VocabularyDirection, selected: readonly VocabularyEntry[], wrong = false) {
  const question = await currentWord(page, direction, selected);
  const options = await page.locator('.option').allTextContents();
  const value = wrong ? options.find((option) => !question.answers.includes(option))!
    : direction === 'ru-hy' ? (question.entries.find((entry) => entry.colloquial)?.hy ?? question.answers[0])
    : question.answers[0];
  await page.locator('.options').getByRole('button', { name: value, exact: true }).click();
  await expect(page.locator('.feedback')).toHaveClass(wrong ? /bad/ : /good/);
  await expect(page.locator('.option.correct')).toHaveCount(question.answers.length);
  await expect(page.locator('.options button:enabled')).toHaveCount(0);
  await expect(page.locator('.next-row button')).toBeFocused();
  return question;
}

for (const direction of ['hy-ru', 'ru-hy'] as const) {
  for (const [id, title, count] of addedSets) {
    test(`${title}, ${direction}: состав набора и полный проход`, async ({ page }) => {
      await page.goto('/words');
      const region = page.getByRole('region', { name: title, exact: true });
      await region.getByText('Посмотреть слова', { exact: true }).click();
      await expect(region.locator('.vocabulary-list li')).toHaveCount(count);
      const entries = setEntries(id);
      if (id === 'verbs')
        await expect(region.locator('.vocabulary-list .armenian')).toHaveText(entries.map((entry) => entry.hy));
      for (const entry of entries) {
        await expect(region.getByText(entry.hy, { exact: true })).toBeVisible();
        await expect(region.locator('.vocabulary-list li').filter({
          has: page.getByText(entry.hy, { exact: true }),
        })).toContainText(entry.meanings.join('; '));
      }
      await startWords(page, title, direction);
      const expected = direction === 'hy-ru' ? entries.map((entry) => entry.hy)
        : [...new Set(entries.flatMap((entry) => entry.meanings))];
      const seen: string[] = [];
      while (await page.getByRole('region', { name: 'Тренировка слов' }).isVisible()) {
        const question = await answerWord(page, direction, entries);
        seen.push(question.prompt);
        await page.locator('.next-row button').click();
      }
      expect(seen.sort()).toEqual(expected.sort());
      await expect(page.getByText(`Правильных ответов: ${seen.length} из ${seen.length}.`)).toBeVisible();
    });
  }

  test(`пересекающиеся темы вместе, ${direction}: общий материал без повторов`, async ({ page }) => {
    const ids = ['weekdays', 'time-and-calendar', 'seasons-and-weather', 'nature'];
    const entries = setEntries(...ids);
    await page.goto('/words');
    for (const { title } of vocabularySets.filter((set) => ids.includes(set.id)))
      await page.getByRole('button', { name: title, exact: true }).click();
    await page.getByRole('radio', { name: directionLabels[direction], exact: true }).check();
    await page.getByRole('radio', { name: 'Все', exact: true }).check();
    const expected = direction === 'hy-ru' ? entries.map((entry) => entry.hy)
      : [...new Set(entries.flatMap((entry) => entry.meanings))];
    await page.getByRole('button', { name: `Начать тренировку · ${expected.length}`, exact: true }).click();
    const seen: string[] = [];
    while (await page.getByRole('region', { name: 'Тренировка слов' }).isVisible()) {
      seen.push((await answerWord(page, direction, entries)).prompt);
      await page.locator('.next-row button').click();
    }
    expect(seen.sort()).toEqual(expected.sort());
    await expect(page.getByText(`Правильных ответов: ${seen.length} из ${seen.length}.`)).toBeVisible();
  });
}

test('новые темы доступны в списке и раскрывают свой материал', async ({ page }) => {
  await page.goto('/words');
  await expect(page.locator('.vocabulary-select')).toHaveCount(vocabularySets.length);
  for (const [title, count] of [
    ['Продукты и еда', 32], ['Части тела', 27], ['Фрукты', 19],
    ['Ягоды, орехи и сухофрукты', 15], ['Времена года и погода', 12], ['Время и календарь', 15],
    ['Животные', 14], ['Природа', 16], ['Город и места', 10], ['Люди и общение', 10],
    ['Эмоции и состояния', 16],
  ] as const) {
    const region = page.getByRole('region', { name: title, exact: true });
    const details = region.getByText('Посмотреть слова', { exact: true });
    await details.click();
    await expect(region.locator('.vocabulary-list li')).toHaveCount(count);
    await details.click();
  }
});

test('поиск показывает переводы из всех наборов и поднимает точные совпадения', async ({ page }) => {
  await page.goto('/words');
  const search = page.getByRole('searchbox', { name: searchLabel });
  const results = page.getByRole('search');
  const rows = results.getByRole('listitem');
  const status = results.getByRole('status');
  await expect(page.getByRole('button', { name: 'Начать тренировку', exact: true })).toBeDisabled();
  await search.fill('брат');
  await expect(rows.nth(0).getByText('եղբայր', { exact: true })).toBeVisible();
  await expect(rows.nth(1).getByText('ախպեր', { exact: true })).toBeVisible();
  await expect(rows.nth(1)).toContainText('(разг.)');

  await search.fill('  ДЕНЬ  ');
  await expect(rows.nth(0).getByText('օր', { exact: true })).toBeVisible();
  await expect(rows.nth(1).getByText('Բարի օր', { exact: true })).toBeVisible();

  await search.fill('тетя');
  await expect(rows.nth(0)).toContainText('тётя (папина сестра)');
  await expect(rows.nth(2)).toContainText('тётя (мамина сестра)');

  await search.fill('суббота');
  await expect(status).toHaveText('Совпадений — 1');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('неделя; суббота');

  await search.fill('ՇԱԲ');
  await expect(results.getByText('շաբաթ', { exact: true })).toBeVisible();
  await search.fill('несуществующееслово');
  await expect(status).toHaveText('Ничего не найдено');
  await expect(rows).toHaveCount(0);
});

test('очистка поиска с клавиатуры восстанавливает наборы, а уход со страницы сбрасывает запрос', async ({ page }) => {
  await page.goto('/words');
  const search = page.getByRole('searchbox', { name: searchLabel });
  const sets = page.getByRole('group', { name: 'Выбор наборов' });
  const week = page.getByRole('region', { name: 'Дни недели', exact: true });
  const weekButton = week.getByRole('button', { name: 'Дни недели', exact: true });
  const direction = page.getByRole('radio', { name: directionLabels['ru-hy'], exact: true });
  const size = page.getByRole('radio', { name: 'Все', exact: true });
  await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  await search.fill('   ');
  await expect(sets).toBeVisible();

  await weekButton.click();
  await week.getByText('Посмотреть слова', { exact: true }).click();
  await direction.check();
  await size.check();
  await search.fill('брат');
  await expect(page.getByRole('search').getByText('եղբայր', { exact: true })).toBeVisible();
  await expect(sets).toBeHidden();
  await expect(direction).toBeHidden();
  await search.press('Tab');
  await expect(page.getByRole('button', { name: 'Очистить', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(weekButton).toHaveAttribute('aria-pressed', 'true');
  await expect(week.getByText('неделя; суббота', { exact: true })).toBeVisible();
  await expect(direction).toBeChecked();
  await expect(size).toBeChecked();

  await search.fill('брат');
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.getByRole('link', { name: 'Слова', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(weekButton).toHaveAttribute('aria-pressed', 'true');
  await search.fill('брат');
  await page.reload();
  await expect(search).toHaveValue('');
});

test('наборы раскрываются независимо от выбора, настройки и счётчик сохраняются до перезагрузки', async ({ page }) => {
  await page.goto('/alphabet');
  await page.getByRole('link', { name: 'Слова', exact: true }).click();
  await expect(page).toHaveURL('/words');
  await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Слова', exact: true })).toHaveAttribute('aria-current', 'page');
  const start = page.getByRole('button', { name: /Начать тренировку/ });
  await expect(start).toBeDisabled();
  const week = page.getByRole('region', { name: 'Дни недели', exact: true });
  await week.getByText('Посмотреть слова', { exact: true }).click();
  await expect(week.getByText('неделя; суббота', { exact: true })).toBeVisible();
  await expect(week.getByRole('button', { name: 'Дни недели' })).toHaveAttribute('aria-pressed', 'false');
  await expect(start).toBeDisabled();
  await week.getByRole('button', { name: 'Дни недели' }).focus();
  await page.keyboard.press('Space');
  await expect(week.getByRole('button', { name: 'Дни недели' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Приветствия', exact: true }).click();
  await expect(page.locator('.counter')).toHaveText('Выбрано наборов: 2');
  await expect(start).toHaveText(`Начать тренировку · ${Math.min(20, setEntries('weekdays').length + setEntries('greetings').length)}`);
  await page.getByRole('button', { name: 'Выбрать все', exact: true }).click();
  await expect(page.locator('.vocabulary-select[aria-pressed="true"]')).toHaveCount(vocabularySets.length);
  await page.getByRole('button', { name: 'Снять выбор', exact: true }).click();
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Семья: близкие родственники', exact: true }).click();
  await page.getByRole('radio', { name: directionLabels['ru-hy'], exact: true }).check();
  await expect(start).toHaveText(`Начать тренировку · ${Math.min(20, new Set(setEntries('family').flatMap((entry) => entry.meanings)).size)}`);
  await page.getByRole('radio', { name: 'Все', exact: true }).check();
  const count = new Set(setEntries('family').flatMap((entry) => entry.meanings)).size;
  await expect(start).toHaveText(`Начать тренировку · ${count}`);
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.getByRole('link', { name: 'Слова', exact: true }).click();
  await expect(page.getByRole('radio', { name: directionLabels['ru-hy'], exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Все', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Семья: близкие родственники', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(start).toBeDisabled();
  await expect(page.getByRole('radio', { name: directionLabels['hy-ru'], exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: '20 вопросов', exact: true })).toBeChecked();
});

for (const direction of ['hy-ru', 'ru-hy'] as const) {
  test(`${direction}: полный проход, повтор ошибки и новый запуск с исходными настройками`, async ({ page }) => {
    const entries = setEntries('weekdays');
    await startWords(page, 'Дни недели', direction);
    const expectedCount = direction === 'hy-ru' ? entries.length
      : new Set(entries.flatMap((entry) => entry.meanings)).size;
    const seen: string[] = [];
    const training = page.getByRole('region', { name: 'Тренировка слов' });
    while (await training.isVisible()) {
      await expect(page.locator('.teacher-acknowledgment')).toHaveCount(0);
      await expect(page.locator('.vocabulary-direction')).toHaveText(directionLabels[direction]);
      await expect(page.locator('.vocabulary-explanation')).toHaveCount(0);
      await expect(page.locator('.option').first()).toBeFocused();
      const question = await answerWord(page, direction, entries, seen.length === 0);
      seen.push(question.prompt);
      await expect(page.locator('.vocabulary-explanation')).toContainText(question.entries[0].hy);
      await page.locator('.next-row button').click();
    }
    expect(seen).toHaveLength(expectedCount);
    expect(new Set(seen).size).toBe(expectedCount);
    await expect(page.getByText(`Правильных ответов: ${expectedCount - 1} из ${expectedCount}.`)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Тренировка завершена' })).toBeFocused();
    await expect(page.locator('.teacher-acknowledgment')).toHaveCount(0);
    await page.getByRole('button', { name: 'Повторить ошибки' }).click();
    await expect(page.locator('.vocabulary-prompt')).toHaveText(seen[0]);
    await expect(page.locator('.vocabulary-direction')).toHaveText(directionLabels[direction]);
    await expect(page.locator('.progress')).toContainText('Вопрос 1 из 1');
    await answerWord(page, direction, entries);
    await page.getByRole('button', { name: 'Посмотреть результат' }).click();
    await expect(page.getByRole('button', { name: 'Повторить ошибки' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'К выбору наборов', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.locator('.teacher-acknowledgment')).toBeVisible();
    await page.getByRole('button', { name: 'Дни недели', exact: true }).click();
    await page.getByRole('button', { name: 'Приветствия', exact: true }).click();
    const otherDirection = direction === 'hy-ru' ? 'ru-hy' : 'hy-ru';
    await page.getByRole('radio', { name: directionLabels[otherDirection], exact: true }).check();
    await page.goForward();
    await expect(page.getByRole('heading', { name: 'Тренировка завершена' })).toBeFocused();
    await page.getByRole('button', { name: 'Пройти ещё раз' }).click();
    await expect(page.locator('.progress')).toContainText(`Вопрос 1 из ${expectedCount}`);
    await expect(page.locator('.vocabulary-direction')).toHaveText(directionLabels[direction]);
    expect(seen).toContain(await page.locator('.vocabulary-prompt').innerText());
    await page.goBack();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(training).toHaveCount(0);
  });
}

test('обратная тренировка принимает разговорные формы и показывает все правильные варианты', async ({ page }) => {
  const title = 'Указательные и вопросительные слова';
  const entries = setEntries('demonstratives-and-questions');
  await startWords(page, title, 'ru-hy');
  let alternatives = 0;
  while (await page.getByRole('region', { name: 'Тренировка слов' }).isVisible()) {
    const question = await currentWord(page, 'ru-hy', entries);
    if (question.answers.length > 1) {
      await expect(page.locator('.prompt')).toHaveText('Выбери любой подходящий вариант');
      alternatives++;
    }
    await answerWord(page, 'ru-hy', entries);
    if (question.entries.some((entry) => entry.colloquial))
      await expect(page.locator('.vocabulary-explanation')).toContainText('(разг.)');
    await page.locator('.next-row button').click();
  }
  expect(alternatives).toBeGreaterThan(0);
  const count = new Set(entries.flatMap((entry) => entry.meanings)).size;
  await expect(page.getByText(`Правильных ответов: ${count} из ${count}.`)).toBeVisible();
});

test('история восстанавливает ответы, вопросы не создают шагов, новая вкладка и перезагрузка сбрасывают сессию', async ({ page, context }) => {
  await startWords(page, 'Месяцы', 'hy-ru');
  const first = await answerWord(page, 'hy-ru', setEntries('months'));
  await page.getByRole('link', { name: 'Грамматика', exact: true }).click();
  await page.goBack();
  await expect(page.locator('.vocabulary-prompt')).toHaveText(first.prompt);
  await expect(page.locator('.feedback')).toHaveText('Верно!');
  await expect(page.locator('.options button:enabled')).toHaveCount(0);
  await expect(page.locator('.next-row button')).toBeFocused();
  await page.locator('.next-row button').click();
  const second = await page.locator('.vocabulary-prompt').innerText();
  await page.goBack();
  await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  await page.goForward();
  await expect(page.locator('.vocabulary-prompt')).toHaveText(second);
  await expect(page.locator('.feedback')).toBeEmpty();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('heading', { name: heading })).toBeFocused();
  await expect(other.getByRole('button', { name: /Начать тренировку/ })).toBeDisabled();
  await other.close();
  await page.reload();
  await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  await expect(page.getByRole('button', { name: /Начать тренировку/ })).toBeDisabled();
});

test('клавиатурные ответы объявляются; новая тренировка букв заменяет словарную сессию', async ({ page }) => {
  await page.goto('/words');
  await page.getByRole('button', { name: 'Месяцы', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: /Начать тренировку/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.option').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.feedback')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('.next-row button')).toBeFocused();
  await page.getByRole('link', { name: 'Буквы', exact: true }).click();
  await page.locator('.letter-card').first().click();
  await page.getByRole('button', { name: /Начать тренировку/ }).click();
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('heading', { name: heading })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Тренировка слов' })).toHaveCount(0);
});

for (const width of [390, 1280]) {
  test(`словарь и длинные вопросы помещаются на ширине ${width}`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/words');
    const search = page.getByRole('searchbox', { name: searchLabel });
    await expect(search).toBeInViewport();
    await search.fill('тетя');
    await expect(page.getByRole('search').getByRole('listitem').first()).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath(`word-search-${width}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Очистить', exact: true }).click();
    await page.getByRole('region', { name: 'Дни недели', exact: true }).getByText('Посмотреть слова').click();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath(`words-${width}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const [direction, id, set, target] of [
      ['hy-ru', 'greetings', 'Приветствия', 'Շնորհակալություն'],
      ['ru-hy', 'extended-family', 'Семья: другие родственники', 'тётя (папина сестра)'],
    ] as const) {
      const entries = setEntries(id);
      await startWords(page, set, direction);
      while (await page.locator('.vocabulary-prompt').innerText() !== target) {
        await answerWord(page, direction, entries);
        await page.locator('.next-row button').click();
      }
      await expect(page.locator('.vocabulary-prompt')).toHaveAttribute('lang', direction === 'hy-ru' ? 'hy' : 'ru');
      await expect(page.locator('.option').first()).toHaveAttribute('lang', direction === 'hy-ru' ? 'ru' : 'hy');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await page.locator('.option').evaluateAll((options) => options.every((option) => option.scrollWidth <= option.clientWidth + 1))).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`question-${direction}-${width}.png`), fullPage: true });
      await answerWord(page, direction, entries);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`answer-${direction}-${width}.png`), fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}


for (const direction of ['hy-ru', 'ru-hy'] as const) {
  test(`местоимения вместе, ${direction}: полный проход и разговорные ответы`, async ({ page }) => {
    const entries = setEntries('personal-pronouns', 'possessive-pronouns');
    await page.goto('/words');
    for (const title of ['Базовые местоимения', 'Притяжательные местоимения'])
      await page.getByRole('button', { name: title, exact: true }).click();
    await page.getByRole('radio', { name: directionLabels[direction], exact: true }).check();
    await page.getByRole('radio', { name: 'Все', exact: true }).check();
    await page.getByRole('button', { name: /Начать тренировку/ }).click();
    const seen = new Set<string>();
    while (await page.getByRole('region', { name: 'Тренировка слов' }).isVisible()) {
      const question = await answerWord(page, direction, entries);
      expect(seen.has(question.prompt)).toBe(false);
      seen.add(question.prompt);
      await page.locator('.next-row button').click();
    }
    expect(seen.size).toBe(direction === 'hy-ru' ? 16 : 14);
    await expect(page.getByText(`Правильных ответов: ${seen.size} из ${seen.size}.`)).toBeVisible();
  });
}
