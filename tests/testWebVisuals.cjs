const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');

const webRoot = path.resolve(__dirname, '../web-app');
const webRequire = createRequire(path.join(webRoot, 'package.json'));
const { renderToStaticMarkup } = webRequire('react-dom/server');

test('direct Next builds materialize deployment assets without npm lifecycle hooks', () => {
  let synchronized = false;
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(webRoot, 'next.config.js'), 'utf8'), {
    module, __dirname: webRoot, process: { env: {} },
    require: name => {
      if (name === './scripts/sync-shared-assets.js') { synchronized = true; return {}; }
      if (name === 'dotenv') return { config() {} };
      return require(name);
    },
  });
  assert.equal(synchronized, true);
});

function loadComponent(name) {
  const filename = path.join(webRoot, 'components', `${name}.tsx`);
  return loadSource(filename);
}

function loadSource(filename) {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    module, exports: module.exports, process: { env: {} },
    require: name => {
      if (!name.startsWith('.')) return webRequire(name);
      const resolved = path.resolve(path.dirname(filename), name);
      if (name.endsWith('.module.css')) {
        const css = fs.readFileSync(resolved, 'utf8');
        return Object.fromEntries([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(([, key]) => [key, key]));
      }
      return name.endsWith('.json') ? JSON.parse(fs.readFileSync(resolved, 'utf8')) : loadSource(`${resolved}.tsx`);
    },
    console,
  });

  return module.exports;
}

test('home alternates media columns on desktop while preserving media-first stacking on mobile', () => {
  const Home = loadSource(path.join(webRoot, 'pages', 'index.tsx')).default;
  const root = Home();
  const main = root.props.children.find(child => child?.type === 'main');
  const html = renderToStaticMarkup(main);
  const app = html.match(/<section id="app"[\s\S]*?<\/section>/)[0];
  const community = html.match(/<section id="comunitat"[\s\S]*?<\/section>/)[0];
  assert(app.indexOf('class="media"') < app.indexOf('class="copy"'));
  assert(community.indexOf('class="copy"') < community.indexOf('class="media"'));
  assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(([, id]) => id), [
    'intro', 'qui-som', 'app', 'comunitat', 'com-funciona', 'descarrega', 'per-a-bars',
  ]);
  const css = fs.readFileSync(path.join(webRoot, 'styles', 'Home.module.css'), 'utf8');
  assert.match(css, /\.split \{[^}]*grid-template-columns: 1fr 1fr/);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.split \{ grid-template-columns: 1fr/);
  assert.match(css, /\.community \.media \{ grid-row: 1; \}/);
});

test('download section explains the invitation-based TestFlight flow', () => {
  const Home = loadSource(path.join(webRoot, 'pages', 'index.tsx')).default;
  const main = Home().props.children.find(child => child?.type === 'main');
  const html = renderToStaticMarkup(main);
  const download = html.match(/<section id="descarrega"[\s\S]*?<\/section>/)[0];
  assert.match(download, /href="https:\/\/apps\.apple\.com\/app\/testflight\/id899247664"[^>]*>Descarrega TestFlight a l’App Store<\/a>/);
  assert.match(download, /correu d’invitació/);
  assert.match(download, /mailto:suport@trobar\.cat/);
  assert.doesNotMatch(download, /testflight\.apple\.com\/join\//);
});

test('homepage headings do not repeat introductory section labels', () => {
  const Home = loadSource(path.join(webRoot, 'pages', 'index.tsx')).default;
  const main = Home().props.children.find(child => child?.type === 'main');
  const html = renderToStaticMarkup(main);
  assert.doesNotMatch(html, /class="eyebrow"/);
  assert.match(html, /Tres passos/);
  assert.match(html, /L’app de troBar/);
});

test('footer groups navigable contact links and shows one copyright line', () => {
  const Footer = loadComponent('Footer').default;
  const html = renderToStaticMarkup(webRequire('react').createElement(Footer));
  assert.equal((html.match(/Tots els drets reservats/g) || []).length, 1);
  assert.equal((html.match(/class="footer-contact-icon"/g) || []).length, 6);
  assert.equal((html.match(/aria-hidden="true"/g) || []).length >= 6, true);
  for (const destination of ['mailto:hola@trobar.cat', 'https://www.instagram.com/trobarapp/', '/contacte']) {
    assert.equal(html.split(`href="${destination}"`).length - 1, 2);
  }
  assert.match(html, /<h2 class="footer-heading">Producte<\/h2>/);
  assert.match(html, /<h2 class="footer-heading">Contacte<\/h2>/);
  assert.match(html, /<h2 class="footer-heading">Legal<\/h2>/);
});

test('text selection uses contrasting brand colors on light and dark surfaces', () => {
  const css = fs.readFileSync(path.join(webRoot, 'styles', 'globals.css'), 'utf8');
  const homeCss = fs.readFileSync(path.join(webRoot, 'styles', 'Home.module.css'), 'utf8');
  assert.match(css, /::selection\s*\{\s*background:\s*var\(--brand-grana\);\s*color:\s*var\(--brand-cream\)/);
  assert.match(css, /\.site-footer ::selection\s*\{[^}]*background:\s*var\(--brand-cream\);[^}]*color:\s*var\(--brand-grana\)/);
  assert.match(homeCss, /\.community ::selection[\s\S]*?background:\s*var\(--brand-cream\);\s*color:\s*var\(--brand-grana\)/);
});

test('all background videos keep playback attributes and a real poster when playback is unavailable', () => {
  const Video = loadComponent('BackgroundVideo').default;
  for (const name of ['canopy', 'glasses-beer', 'community']) {
    const element = Video({ name });
    const props = element.props;
    assert.equal(props.src, `/assets/videos/${name}.mp4`);
    assert.equal(props.poster, `/assets/img/${name}-poster.jpg`);
    for (const attribute of ['autoPlay', 'muted', 'loop', 'playsInline']) assert.equal(props[attribute], true);
    assert.equal(props.preload, 'metadata');
    assert.equal(props['aria-hidden'], 'true');
    assert.equal(typeof props.onError, 'function');
    const poster = fs.readFileSync(path.join(webRoot, '..', 'assets', 'web', 'img', `${name}-poster.jpg`));
    assert.equal(poster.readUInt16BE(0), 0xffd8, 'poster must be a JPEG, not an HTML error page');
    assert.match(renderToStaticMarkup(element), /class="background-video"/);
  }
});

test('header combines the mascot head with the wordmark', () => {
  const Header = loadComponent('Header').default;
  const html = renderToStaticMarkup(webRequire('react').createElement(Header));
  assert.match(html, /aria-label="troBar — inici"/);
  assert.match(html, /class="site-header-brand"/);
  assert.match(html, /src="\/assets\/logos\/mascot-head-cream\.svg"/);
  assert.match(html, /src="\/assets\/logos\/wordmark-circle-cream\.svg"/);
  assert.match(html, /width="36" height="36"/);
  assert.doesNotMatch(html, /scale\(1\.42\)/);
  const head = html.indexOf('class="site-header-head"');
  const wordmark = html.indexOf('src="/assets/logos/wordmark-circle-cream.svg"');
  assert.ok(head >= 0 && wordmark > head);
  const footer = loadComponent('Footer').default;
  const footerHtml = renderToStaticMarkup(webRequire('react').createElement(footer));
  assert.match(footerHtml, /class="site-footer-head"[^>]+width="48" height="48"/);
  assert.match(footerHtml, /src="\/assets\/logos\/wordmark-circle-cream\.svg" width="120"/);
  const css = fs.readFileSync(path.join(webRoot, 'styles', 'globals.css'), 'utf8');
  const circularWordmark = fs.readFileSync(path.join(webRoot, '..', 'assets', 'web', 'logos', 'wordmark-circle-cream.svg'), 'utf8');
  assert.match(circularWordmark, /height="150" viewBox="0 0 280 150"/);
  assert.equal((circularWordmark.match(/<g transform="translate\(/g) || []).length, 6);
  assert.match(css, /\.site-header-brand\s*\{[^}]*flex-direction:\s*column;[^}]*gap:\s*0;/);
  assert.match(css, /\.site-header-brand > img:not\(\.site-header-head\)\s*\{[^}]*width:\s*86px;[^}]*margin-top:\s*-15px;/);
  assert.match(css, /\.footer-brand-lockup\s*\{\s*width:\s*120px;[^}]*margin-bottom:\s*12px;/);
  assert.match(css, /\.site-footer-head\s*\{\s*display:\s*block;[^}]*width:\s*48px;[^}]*height:\s*48px;[^}]*margin:\s*0 auto -21px;/);
  assert.match(css, /mascot-flight-wordmark\s*\{[^}]*mask:\s*url\('\/assets\/logos\/wordmark-circle-cream\.svg'\)/);
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.site-header-brand > \.site-header-head\s*\{\s*width:\s*28px;\s*height:\s*28px;/);
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.site-header-brand > img:not\(\.site-header-head\)\s*\{\s*width:\s*66px;\s*margin-top:\s*-12px;/);
});

test('pricing keeps common benefits and signup outside the changing price panel', () => {
  const Pricing = loadComponent('Pricing').default;
  const html = renderToStaticMarkup(webRequire('react').createElement(Pricing));
  const cardStart = html.indexOf('class="pricing-card"');
  const includedStart = html.indexOf('class="pricing-included"');
  assert(cardStart >= 0 && includedStart > cardStart);
  const card = html.slice(cardStart, includedStart);
  assert.doesNotMatch(card, /pricing-features|Prova 14 dies gratis|registra-bar/);
  assert.match(card, /aria-live="polite"/);
  assert.equal((html.match(/class="pricing-features"/g) || []).length, 1);
  assert.match(html.slice(includedStart), /href="\/registra-bar\?billing=quarterly"/);
});

test('hero preserves the animated logo and provides its static fallback for reduced motion', () => {
  const Hero = loadComponent('Hero').default;
  const html = renderToStaticMarkup(webRequire('react').createElement(Hero));
  assert.match(html, /<picture class="heroLogo">/);
  assert.match(html, /<source media="\(prefers-reduced-motion: reduce\)" srcSet="\/assets\/logos\/mascot-ball-cream.png"/);
  assert.match(html, /<img src="\/assets\/gif\/trobar.gif"/);
  for (const file of ['mascot-ball-cream.png', 'mascot-ball-grana.png']) {
    const png = fs.readFileSync(path.join(webRoot, '..', 'assets', 'web', 'logos', file));
    assert.equal(png.readUInt32BE(12), 0x49484452);
    assert(png.readUInt32BE(20) > png.readUInt32BE(16));
  }
});

test('simplified landing has no broken feature navigation and retains rounded accessible actions', () => {
  const Home = loadSource(path.join(webRoot, 'pages', 'index.tsx')).default;
  const main = Home().props.children.find(child => child?.type === 'main');
  assert.doesNotMatch(renderToStaticMarkup(main), /caracteristiques|Per què troBar|Tot el que/);
  const Header = loadComponent('Header').default;
  assert.doesNotMatch(renderToStaticMarkup(webRequire('react').createElement(Header)), /#caracteristiques|>Funcions</);
  const PerABars = loadSource(path.join(webRoot, 'pages', 'per-a-bars.tsx')).default;
  assert.doesNotMatch(renderToStaticMarkup(webRequire('react').createElement(PerABars)), /per-a-bars-benefits|Tot per fer créixer/);
  const css = fs.readFileSync(path.join(webRoot, 'styles', 'globals.css'), 'utf8');
  assert.match(css, /\.btn, \.btn-slab, \.btn-ghost\s*\{[^}]*border-radius: 999px;[^}]*min-height: 44px;/);
});

test('web headings share the application typography and light palette', () => {
  const Features = loadComponent('Features').default;
  const html = renderToStaticMarkup(webRequire('react').createElement(Features));
  assert.equal((html.match(/<h3\b/g) || []).length, 4);
  assert.doesNotMatch(html, /font-display|font-weight:700/);
  const css = fs.readFileSync(path.join(webRoot, 'styles', 'globals.css'), 'utf8');
  const homeCss = fs.readFileSync(path.join(webRoot, 'styles', 'Home.module.css'), 'utf8');
  assert.match(homeCss, /\.home h1, \.home h2, \.home h3\s*\{[^}]*font-family:\s*var\(--font-heading\)/);
  assert.match(css, /body\s*\{[^}]*background:\s*var\(--brand-cream\)/);
  assert.match(css, /--font-heading: 'Barlow Condensed'/);
  assert.match(css, /--font-body:\s*'Barlow'/);
  assert.match(css, /--font-display:\s*'Monofett'/);
  assert.match(css, /--font-editorial:\s*'Fraunces'/);
  assert.match(homeCss, /\.home h1, \.home h2\s*\{\s*font-family:\s*var\(--font-editorial\)/);
  assert.ok(fs.statSync(path.join(webRoot, '..', 'assets', 'web', 'fonts', 'Fraunces-Variable.ttf')).size > 0);
  assert.match(fs.readFileSync(path.join(webRoot, '..', 'assets', 'web', 'fonts', 'Fraunces-OFL.txt'), 'utf8'), /SIL OPEN FONT LICENSE/);
  const app = fs.readFileSync(path.join(webRoot, 'pages', '_app.tsx'), 'utf8');
  assert.match(app, /brand\/palette\.json/);
  assert.match(app, /app\/src\/theme\/brandColors\.json/);
  assert.match(app, /--brand-paper':\s*palette\.cream/);
  assert.match(css, /\.background-video\s*\{[^}]*position:\s*absolute;[^}]*object-fit:\s*cover;/);
});

test('fixed web text sizes stay at or above 16px', () => {
  const sourceFiles = []
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (!['node_modules', '.next', 'out'].includes(entry.name)) visit(filename)
      } else if (/\.(?:css|tsx|ts)$/.test(entry.name)) {
        sourceFiles.push(filename)
      }
    }
  }
  visit(webRoot)

  const violations = []
  const patterns = [
    /font-size:\s*(\d+(?:\.\d+)?)px\b/gi,
    /font-size:\s*clamp\(\s*(\d+(?:\.\d+)?)px\b/gi,
    /fontSize:\s*(\d+(?:\.\d+)?)(?=\s*[,}])/gi,
  ]
  for (const filename of sourceFiles) {
    const source = fs.readFileSync(filename, 'utf8')
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        if (Number(match[1]) < 16) {
          violations.push(`${path.relative(webRoot, filename)}:${match[1]}`)
        }
      }
    }
  }

  assert.deepEqual(violations, [])
})
