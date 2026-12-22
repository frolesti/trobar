const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

test('header uses the mascot head and preserves its accessible navigation', () => {
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../web-app/components/Header.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { module, exports: module.exports,
    require(name) {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return { useState: initial => [initial, () => {}], useEffect() {} };
      if (name === 'next/link') return { default: 'a' };
      if (name === './Wordmark') return { __esModule: true, default: 'Wordmark' };
      throw new Error(name);
    },
  });
  const header = module.exports.default();
  assert.equal(header.props.style.background, 'var(--brand-grana)');
  const [brand, burger, navigation] = header.props.children;
  assert.equal(brand.props['aria-label'], 'troBar — inici');
  const [head, wordmark] = brand.props.children;
  assert.equal(head.props.src, '/assets/logos/mascot-head-cream.svg');
  assert.equal(head.props.alt, '');
  assert.equal(wordmark.type, 'Wordmark');
  assert.equal(wordmark.props.variant, 'cream');
  assert.equal(wordmark.props.circular, true);
  assert.equal(burger.props['aria-controls'], navigation.props.id);
  const svg = fs.readFileSync(path.resolve(__dirname, '..', 'assets', 'web', 'logos', 'brand-lockup-cream.svg'), 'utf8');
  assert.match(svg, /Monofett/);
  assert.match(svg, /<image\b/);
  assert.match(svg, /<path\b/);
  assert.doesNotMatch(svg, /<text\b|font-family|Oi-Regular/);
});

test('complete brand follows the scroll, adapts to its surface and returns to the header', () => {
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  let footerTop = 1000;
  let reducedMotion = false;
  let backgroundColor = 'rgb(244, 230, 204)';
  let scheduled;
  const listeners = {};
  const created = [];
  const makeElement = () => ({
    dataset: {}, style: {}, children: [], setAttribute() {}, append(...children) { this.children.push(...children); }, remove() {},
  });
  const head = {
    getBoundingClientRect: () => ({ left: 41, top: 10, bottom: 46, width: 36, height: 36 }),
  };
  const wordmark = {
    getBoundingClientRect: () => ({ left: 16, top: 31, width: 86, height: 46 }),
  };
  const brand = {
    dataset: {}, getBoundingClientRect: () => ({ left: 16, top: 10, width: 86, height: 67 }),
    querySelector: () => wordmark,
  };
  const footerBrand = {
    dataset: {}, getBoundingClientRect: () => ({ left: 54, top: footerTop, width: 120 }),
  };
  const surface = { parentElement: null };
  const window = {
    innerHeight: 800, scrollY: 0,
    addEventListener: (event, callback) => { listeners[event] = callback; },
    removeEventListener() {},
    matchMedia: () => ({ get matches() { return reducedMotion; }, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor }),
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../web-app/components/Header.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module, exports: module.exports, window,
    requestAnimationFrame: callback => { scheduled = callback; return 1; },
    cancelAnimationFrame() {},
    document: {
      querySelector: selector => ({
        '.site-header-brand': brand, '.site-header-head': head, '.footer-brand-lockup': footerBrand,
      })[selector],
      createElement: () => { const element = makeElement(); created.push(element); return element; },
      elementFromPoint: () => ({ closest: () => surface }),
      body: { appendChild() {} },
    },
    require: name => {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return { useState: initial => [initial, () => {}], useEffect: effect => effect() };
      if (name === 'next/link') return { default: 'a' };
      if (name === './Wordmark') return { default: 'Wordmark' };
      throw new Error(name);
    },
  });
  module.exports.default();
  const [traveller, travellingHead, travellingWordmark] = created;
  assert.deepEqual(traveller.children, [travellingHead, travellingWordmark]);
  assert.equal(brand.dataset.footerVisible, 'false');
  assert.equal(traveller.hidden, true);
  footerTop = 680;
  listeners.scroll(); scheduled();
  assert.equal(brand.dataset.footerVisible, 'true');
  assert.equal(footerBrand.dataset.inTransit, 'true');
  assert.equal(traveller.hidden, false);
  assert.match(traveller.style.transform, /translate3d/);
  assert.equal(travellingHead.style.width, '36px');
  assert.equal(travellingWordmark.style.width, '86px');
  assert.equal(travellingWordmark.style.marginTop, '-15px');
  assert.equal(traveller.dataset.lightSurface, 'true');
  backgroundColor = 'rgb(122, 0, 51)';
  listeners.scroll(); scheduled();
  assert.equal(traveller.dataset.lightSurface, 'false');
  footerTop = 500;
  listeners.scroll(); scheduled();
  assert.equal(footerBrand.dataset.inTransit, 'false');
  assert.equal(traveller.hidden, true);
  footerTop = 1000;
  listeners.scroll(); scheduled();
  assert.equal(brand.dataset.footerVisible, 'false');
  footerTop = 680;
  reducedMotion = true;
  listeners.scroll(); scheduled();
  assert.equal(brand.dataset.footerVisible, 'false');
  assert.equal(footerBrand.dataset.inTransit, 'false');
  assert.equal(traveller.hidden, true);
});

function footerHarness() {
  let state = null;
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../web-app/components/Footer.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module, exports: module.exports,
    require: name => {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return { useState: () => [state, update => { state = update(state); }] };
      if (name === 'next/link') return { default: 'a' };
      if (name === './Wordmark') return { default: 'Wordmark' };
      if (name.endsWith('/contactEmails.json')) return { default: require('../app/src/data/contactEmails.json') };
      throw new Error(name);
    },
  });
  const nodes = (tree, predicate) => {
    if (!tree || typeof tree !== 'object') return [];
    if (Array.isArray(tree)) return tree.flatMap(node => nodes(node, predicate));
    return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props?.children, predicate)];
  };
  return predicate => nodes(module.exports.default(), predicate);
}

test('mobile footer sections open and close with a normal click and expose accessible state', () => {
  const elements = footerHarness();
  for (const section of ['producte', 'contacte', 'legal']) {
    const id = `footer-${section}-links`;
    const button = () => elements(node => node.props?.['aria-controls'] === id)[0];
    const panel = () => elements(node => node.props?.id === id)[0];
    assert.equal(button().props['aria-expanded'], false);
    assert.equal(panel().props.hidden, true);
    assert.equal(button().props.onTouchStart, undefined);
    assert.equal(button().props.onMouseDown, undefined);
    button().props.onClick();
    assert.equal(button().props['aria-expanded'], true);
    assert.equal(panel().props.hidden, false);
    assert.ok(elements(node => node.type === 'ul' && node.props.hidden === false).length === 1);
    button().props.onClick();
    assert.equal(button().props['aria-expanded'], false);
    assert.equal(panel().props.hidden, true);
  }
  const source = fs.readFileSync(require.resolve('../web-app/components/Footer.tsx'), 'utf8');
  assert.doesNotMatch(source, /Mantén premut|setTimeout|onTouchStart|onMouseDown/);
});

test('opening a footer section closes the previous one', () => {
  const elements = footerHarness();
  const button = id => elements(node => node.props?.['aria-controls'] === id)[0];
  button('footer-producte-links').props.onClick();
  button('footer-legal-links').props.onClick();
  assert.equal(button('footer-producte-links').props['aria-expanded'], false);
  assert.equal(button('footer-legal-links').props['aria-expanded'], true);
});

test('official favicon variants are concrete deployable images with the advertised sizes', () => {
  require('../web-app/scripts/sync-shared-assets.js');
  const publicDir = path.resolve(__dirname, '..', 'web-app', 'public');
  const icon = fs.readFileSync(path.join(publicDir, 'favicon.ico'));
  assert.equal(icon.readUInt16LE(0), 0);
  assert.equal(icon.readUInt16LE(2), 1);
  assert.equal(icon.readUInt16LE(4), 3);
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + index * 16;
    assert.equal(icon[entry], size);
    assert.equal(icon[entry + 1], size);
    const image = icon.subarray(icon.readUInt32LE(entry + 12), icon.readUInt32LE(entry + 12) + icon.readUInt32LE(entry + 8));
    assert.equal(image.readUInt32BE(16), size);
    assert.equal(image.readUInt32BE(20), size);
  }
  for (const [file, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180]]) {
    const png = fs.readFileSync(path.join(publicDir, 'assets', 'logos', file));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    assert.deepEqual(png, fs.readFileSync(path.resolve(__dirname, '..', 'assets', 'web', 'logos', file)));
    if (size === 32) {
      const entry = 6 + 16;
      assert.deepEqual(png, icon.subarray(icon.readUInt32LE(entry + 12), icon.readUInt32LE(entry + 12) + icon.readUInt32LE(entry + 8)));
    }
  }
  const document = fs.readFileSync(require.resolve('../web-app/pages/_document.tsx'), 'utf8');
  assert.match(document, /href="\/favicon\.ico\?v=mascot-head-1"/);
  assert.match(document, /sizes="32x32" href="\/assets\/logos\/favicon-32\.png\?v=mascot-head-1"/);
  assert.match(document, /sizes="180x180" href="\/assets\/logos\/apple-touch-icon\.png\?v=mascot-head-1"/);
  const { expo } = require('../app.json');
  assert.deepEqual(fs.readFileSync(path.resolve(__dirname, '..', expo.web.favicon)),
    fs.readFileSync(path.join(publicDir, 'assets', 'logos', 'favicon-32.png')));
});

test('download badges describe TestFlight invitations without linking to generic stores', () => {
  const render = env => {
    const module = { exports: {} };
    const jsx = (type, props) => ({ type, props });
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../web-app/components/StoreBadges.tsx'), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { module, exports: module.exports, process: { env },
      require: name => {
        assert.equal(name, 'react/jsx-runtime');
        return { jsx, jsxs: jsx };
      },
    });
    return JSON.stringify(module.exports.default({ center: true }));
  };
  assert.match(render({}), /beta a l’iPhone amb invitació/);
  assert.match(render({}), /\\?"href\\?":\\?"\/#descarrega/);
  const appStore = 'https://apps.apple.com/app/id0000000000';
  const googlePlay = 'https://play.google.com/store/apps/details?id=example.test.trobar';
  const configured = render({ NEXT_PUBLIC_APP_STORE_URL: appStore, NEXT_PUBLIC_GOOGLE_PLAY_URL: googlePlay });
  assert.ok(configured.includes(appStore));
  assert.ok(configured.includes(googlePlay));
  assert.doesNotMatch(configured, /beta a l’iPhone amb invitació/);
});

test('registration hides the marketing hero on confirmation and keeps it for editable steps', () => {
  const render = (step, checkout) => {
    const module = { exports: {} };
    const jsx = (type, props) => ({ type, props });
    let cursor = 0;
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../web-app/pages/registra-bar.tsx'), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { module, exports: module.exports,
      require: name => {
        if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
        if (name === 'react') return { useState: initial => [cursor++ === 1 ? step : initial, () => {}] };
        if (name === 'next/router') return { useRouter: () => ({ query: { checkout } }) };
        return { default: name };
      },
    });
    return JSON.stringify(module.exports.default());
  };
  assert.match(render(5), /"className":"register-hero"/);
  for (const [step, checkout] of [[6, undefined], [1, 'success']]) {
    assert.doesNotMatch(render(step, checkout), /"className":"register-hero"/);
    assert.match(render(step, checkout), /register-page--confirmation/);
  }
});
