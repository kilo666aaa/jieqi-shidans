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
  JQ.DATA.recipesByTerm = () => ['dz2', 'dz3'].map((id) => JQ.DATA.recipeById(id));
  JQ.PICKS = {};
  JQ.VIEWS.ask();
  get('#ask-input').value = '今天可以选什么？';
  get('#send-btn').handlers.click();
  finish();
  return {
    html: () => get('#chat-box').innerHTML,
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
