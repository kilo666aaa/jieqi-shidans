const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function setup(allergens, reply, term = null) {
  let prefs = { v: 2, provided: true, allergens };
  let finish;
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) {
      elements.set(selector, {
        handlers: {},
        addEventListener(name, handler) { this.handlers[name] = handler; },
        removeEventListener(name) { delete this.handlers[name]; },
        setAttribute() {},
        querySelectorAll() { return []; }
      });
    }
    return elements.get(selector);
  };
  const JQ = {
    $: get,
    STORE: { KEYS: { PREFS: 'prefs' }, get: () => prefs },
    CHAT: { messages: [] },
    AI: {
      MAX_INPUT: 200,
      status: () => ({ ready: true }),
      ask(_question, handlers) {
        finish = () => handlers.onDone({ ok: true, ...reply });
        return { abort() {} };
      }
    },
    SOLAR: { displayTerm: () => ({ term }) },
    SEARCH: { html: () => '', bind() {} },
    HEADER: () => '', hdrTools: () => '',
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]))
  };
  const sandbox = vm.createContext({ window: { JQ }, JQ });
  for (const file of ['data_recipes_winter.js', 'prefs.js', 'view_ask.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'), sandbox, { filename: file });
  }
  JQ.DATA.ALLERGEN_NAMES = { sesame: '芝麻' };
  JQ.DATA.recipesByTerm = (termId) => JQ.DATA.RECIPES.filter((recipe) => recipe.t === termId);
  JQ.PICKS = {};
  JQ.VIEWS.ask();
  get('#ask-input').value = '今天可以选什么？';
  get('#send-btn').handlers.click();
  finish();
  return {
    html: () => get('#chat-box').innerHTML,
    pool: (termId) => JQ.PREFS.rankTermRecipes(termId).kept.map((r) => r.id),
    picks: (termId) => JQ.PREFS.picksFor(termId).list.map((r) => r.id),
    setAllergens(values) {
      prefs = { ...prefs, allergens: values };
      JQ.VIEWS.ask();
    }
  };
}

const sesameCard = /href="#\/recipe\/dz2"/;
const otherCard = /href="#\/recipe\/dz3"/;

test('a warning stays visible without showing the blocked recipe card', () => {
  const chat = setup(['sesame'], {
    text: '黑芝麻汤圆含芝麻，请不要选。也可以查看赤豆糯米饭。',
    conflicts: [{ allergen: 'sesame' }]
  });
  assert.match(chat.html(), /成分校验提示/);
  assert.doesNotMatch(chat.html(), sesameCard);
  assert.match(chat.html(), otherCard);
});

test('a blocked mention is filtered even without a model warning', () => {
  const chat = setup(['sesame'], { text: '推荐黑芝麻汤圆。' });
  assert.doesNotMatch(chat.html(), sesameCard);
});

test('existing answers use current preferences each time the chat is opened', () => {
  const chat = setup([], { text: '黑芝麻汤圆和赤豆糯米饭。' });
  assert.match(chat.html(), sesameCard);
  chat.setAllergens(['sesame']);
  assert.doesNotMatch(chat.html(), sesameCard);
  assert.match(chat.html(), otherCard);
});

test('seasonal fallback continues to show only unblocked cards', () => {
  const chat = setup(['sesame'], { text: '请查看节气食单。' }, { id: 'dongzhi', name: '冬至' });
  assert.doesNotMatch(chat.html(), sesameCard);
  assert.match(chat.html(), otherCard);
});

for (const [allergen, termId, blockedId, name] of [
  ['dairy', 'dongzhi', 'dz2', '黑芝麻汤圆'],
  ['soy', 'daxue', 'dx5', '腌笃鲜（冬笋版）']
]) {
  test(`winter menu excludes ${blockedId} for a ${allergen} preference`, () => {
    const chat = setup([allergen], { text: '请查看时令食单。' });
    assert.ok(!chat.pool(termId).includes(blockedId));
    assert.ok(!chat.picks(termId).includes(blockedId));
    assert.ok(chat.pool(termId).length > 0);
    chat.setAllergens([]);
    assert.ok(chat.pool(termId).includes(blockedId));
  });

  test(`Hezhi excludes ${blockedId} even when a reply names it`, () => {
    const chat = setup([allergen], { text: name + '、赤豆糯米饭。' });
    assert.ok(!chat.html().includes('href="#/recipe/' + blockedId + '"'));
    assert.match(chat.html(), otherCard);
  });
}
