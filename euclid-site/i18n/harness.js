
const fs = require('fs');

function extractScript(html) {
  // Grab the last <script>...</script> block (the lang switch on prop pages).
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!blocks.length) throw new Error('no script block found');
  return blocks[blocks.length - 1][1];
}

function extractLangEls(html) {
  // Capture every tag carrying data-lang-el, in document order.
  const els = [];
  const re = /<(\w+)([^>]*\sdata-lang-el="(en|zh)"[^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    els.push({
      tag: m[1],
      lang: m[3],
      hidden: /[\s>]hidden[\s=>]/.test(m[2] + '>') || /\shidden(\s|>)/.test(m[2]),
      attrs: m[2],
    });
  }
  return els;
}

function makeDom(html) {
  const els = extractLangEls(html).map(e => ({
    ...e,
    setHidden(v) { this.hidden = v; },
  }));
  const storage = makeDom.storage;
  const buttons = [{ textContent: '中文', attrs: {} }];
  const documentShim = {
    documentElement: { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, lang: 'en' },
    querySelectorAll(sel) {
      if (sel === '[data-lang-el]') return els.map(e => ({
        getAttribute: () => e.lang,
        set hidden(v) { e.hidden = v; },
        get hidden() { return e.hidden; },
      }));
      if (sel === '.lang-toggle') return buttons.map(b => ({
        set textContent(v) { b.textContent = v; },
        get textContent() { return b.textContent; },
        setAttribute(k, v) { b.attrs[k] = v; },
      }));
      return [];
    },
    addEventListener() {},
  };
  const localStorageShim = {
    getItem: k => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
  };
  return { documentShim, localStorageShim, els, buttons };
}
makeDom.storage = {};

function run(script, html) {
  const { documentShim, localStorageShim, els, buttons } = makeDom(html);
  const fn = new Function('document', 'localStorage', 'window', script);
  const windowShim = {};
  fn(documentShim, localStorageShim, windowShim);
  return { documentShim, localStorageShim, els, buttons, windowShim };
}

const results = [];
function check(name, cond) {
  results.push({ name, pass: !!cond });
}

// ---- proposition page ----
const pagePath = process.argv[2];
const html = fs.readFileSync(pagePath, 'utf8');
const script = extractScript(html);

// 1. default English
let r = run(script, html);
check('default lang is en', r.documentShim.documentElement.attrs['data-lang'] === 'en');
check('en elements visible by default', r.els.filter(e => e.lang === 'en').every(e => !e.hidden));
check('zh elements hidden by default', r.els.filter(e => e.lang === 'zh').every(e => e.hidden));
check('toggle shows 中文 in en mode', r.buttons[0].textContent === '中文');

// 2. switch to zh
r.windowShim.euclidSetLang('zh');
check('after setLang zh, html data-lang=zh', r.documentShim.documentElement.attrs['data-lang'] === 'zh');
check('after setLang zh, zh visible', r.els.filter(e => e.lang === 'zh').every(e => !e.hidden));
check('after setLang zh, en hidden', r.els.filter(e => e.lang === 'en').every(e => e.hidden));
check('toggle shows EN in zh mode', r.buttons[0].textContent === 'EN');
check('localStorage persisted zh', r.localStorageShim.getItem('euclid-lang') === 'zh');

// 3. fresh page load restores zh
let r2 = run(script, html);
check('reload restores zh on html element', r2.documentShim.documentElement.attrs['data-lang'] === 'zh');
check('reload restores zh visibility', r2.els.filter(e => e.lang === 'zh').every(e => !e.hidden));

// 4. back to en
r2.windowShim.euclidSetLang('en');
check('setLang en restores en visibility', r2.els.filter(e => e.lang === 'en').every(e => !e.hidden));

console.log(JSON.stringify({ results, file: pagePath }));
