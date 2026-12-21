const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const contactEmails = require('../app/src/data/contactEmails.json');

const root = path.resolve(__dirname, '..');
const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
const text = tree => Array.isArray(tree) ? tree.map(text).join('') : tree?.props ? text(tree.props.children) : typeof tree === 'string' ? tree : '';

function load(segments, mocks = {}) {
  const filename = path.join(root, ...segments);
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, {
    module, exports: module.exports,
    require(name) {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name.endsWith('/contactEmails.json')) return contactEmails;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return { useState: initial => [initial, () => {}], useRef: initial => ({ current: initial }) };
      if (name === 'next/head' || name === 'next/link') return { __esModule: true, default: name === 'next/link' ? 'a' : 'head' };
      if (name === '../components/Header' || name === '../components/Footer') return { __esModule: true, default: name };
      if (name === './Wordmark' || name.endsWith('/AppAction')) return { __esModule: true, default: name === './Wordmark' ? 'Wordmark' : 'TouchableOpacity' };
      throw new Error(`Unexpected dependency ${name} in ${filename}`);
    },
  });
  return module.exports;
}

const legal = () => load(['app', 'src', 'data', 'legalContent.ts']);

test('only the three confirmed Workspace addresses are published by the shared directory', () => {
  assert.deepEqual(contactEmails, {
    general: 'hola@trobar.cat',
    support: 'suport@trobar.cat',
    billing: 'facturacio@trobar.cat',
  });
});

test('privacy and service help use support; billing and general enquiries use their own mailbox', () => {
  const { PRIVACY, TERMS } = legal();
  assert.equal(PRIVACY.contactEmail, contactEmails.support);
  assert.equal(TERMS.contactEmail, contactEmails.support);
  assert.equal(PRIVACY.lastUpdated, '24 de novembre de 2026');
  assert.equal(TERMS.lastUpdated, '10 de novembre de 2026');
  const privacy = JSON.stringify(PRIVACY);
  assert.ok(privacy.includes(contactEmails.support));
  assert.ok(!privacy.includes(contactEmails.general));
  assert.ok(!privacy.includes(contactEmails.billing));
  const payments = TERMS.sections.find(section => section.title === '7. Subscripcions i Pagaments');
  assert.ok(JSON.stringify(payments).includes(contactEmails.billing));
  const contact = TERMS.sections.find(section => section.title === '18. Contacte');
  assert.ok(JSON.stringify(contact).includes(contactEmails.support));
  assert.ok(JSON.stringify(contact).includes(contactEmails.general));
});

test('desktop and mobile footer labels and mailto destinations both use the general mailbox', () => {
  const Footer = load(['web-app', 'components', 'Footer.tsx']).default;
  const links = nodes(Footer()).filter(node => node.props.href?.startsWith('mailto:'));
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.equal(link.props.href, `mailto:${contactEmails.general}`);
    assert.equal(text(link), contactEmails.general);
  }
});

test('the web contact form selects the right mailbox without repeating the full directory', () => {
  const states = [];
  let cursor;
  const Contact = load(['web-app', 'pages', 'contacte.tsx'], {
    'firebase/functions': { httpsCallable: () => { throw new Error('No submission expected'); } },
    '../lib/firebase': { functions: {} },
    '../styles/Contact.module.css': {},
    react: {
      useState: initial => { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; },
      useRef: initial => ({ current: initial }),
    },
  }).default;
  const render = () => { cursor = 0; return nodes(Contact()); };
  for (const [kind, label, email] of [
    ['general', /Consultes/, contactEmails.general],
    ['support', /Suport/, contactEmails.support],
    ['billing', /Factures/, contactEmails.billing],
  ]) {
    let rendered = render();
    assert.match(text(rendered.find(node => node.type === 'option' && node.props.value === kind)), label);
    rendered.find(node => node.type === 'select').props.onChange({ target: { value: kind } });
    rendered = render();
    const links = rendered.filter(node => node.props.href?.startsWith('mailto:'));
    assert.equal(links.length, 1);
    const link = links[0];
    assert.equal(link.props.href, `mailto:${email}`);
    assert.equal(text(link), email);
  }
});

test('web and mobile legal renderers expose matching working mailto links from the canonical documents', async () => {
  const docs = legal();
  const opened = [];
  const { LegalDocument } = load(['app', 'src', 'screens', 'Legal', 'LegalScreen.tsx'], {
    'react-native': {
      ScrollView: 'ScrollView', View: 'View', TouchableOpacity: 'TouchableOpacity',
      StyleSheet: { create: value => value }, Linking: { openURL: async url => opened.push(url) },
    },
    '../../components/AppText': { __esModule: true, default: 'Text' },
    '../../components/AppIcon': { __esModule: true, default: 'AppIcon' },
    '../../components/IconCredits': { __esModule: true, default: 'IconCredits' },
    '../../components/AlertBanner': { showAlert() {} },
    '../../context/SplashContext': { useScreenLoading() {} },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../../theme/editorialTheme': { EDITORIAL: {}, ED_TYPE: {} },
    '@react-navigation/native': { useNavigation: () => ({ goBack() {} }) },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '../../utils/webScreenStyles': {},
    '../../data/legalContent': docs,
  });
  const LegalBody = load(['web-app', 'components', 'LegalBody.tsx']).default;
  for (const doc of [docs.PRIVACY, docs.TERMS]) {
    const webTree = LegalBody({ doc });
    const mobileTree = LegalDocument({ doc, onBack() {} });
    const webLinks = nodes(webTree).filter(node => node.type === 'a' && node.props.href?.startsWith('mailto:'));
    const mobileLinks = nodes(mobileTree).filter(node => node.type === 'Text' && node.props.onPress);
    const expected = [...JSON.stringify(doc.sections).matchAll(/[\w.+-]+@trobar\.cat/g)].map(match => `mailto:${match[0]}`);
    assert.deepEqual(webLinks.map(node => node.props.href), expected);
    assert.deepEqual(mobileLinks.map(node => `mailto:${text(node)}`), expected);
    opened.length = 0;
    for (const link of mobileLinks) await link.props.onPress();
    assert.deepEqual(opened, expected);
    for (const link of webLinks) assert.equal(link.props.href, `mailto:${text(link)}`);
    for (const section of doc.sections) {
      for (const block of section.blocks.filter(block => block.kind === 'p')) {
        assert.ok(text(webTree).includes(block.text), 'Web preserves sentence punctuation');
        assert.ok(text(mobileTree).includes(block.text), 'App preserves sentence punctuation');
      }
    }
  }
});

test('public app and web sources contain no old domain or unapproved troBar mailbox', () => {
  const allowed = new Set(Object.values(contactEmails));
  function check(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) check(filename);
      else if (/\.(tsx?|jsx?|json|html)$/.test(entry.name)) {
        const source = fs.readFileSync(filename, 'utf8');
        assert.ok(!source.includes('@trobar-app.cat'), filename);
        for (const [email] of source.matchAll(/[\w.+-]+@trobar\.cat/g)) {
          assert.ok(allowed.has(email), `${filename}: ${email}`);
        }
      }
    }
  }
  for (const segments of [
    ['app', 'src'], ['web-app', 'pages'], ['web-app', 'components'], ['web-app', 'lib'], ['public'],
  ]) check(path.join(root, ...segments));
});
