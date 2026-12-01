// Which site a page belongs to, and whether a chat may use it yet (Dec 2, 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const { siteOf, mayUse, rememberForChat } = require('../src/browsers/sites.js');

test('a site is its host without www', () => {
  assert.equal(siteOf('https://www.Example.com/x?y=1'), 'example.com');
  assert.equal(siteOf('http://app.example.com:8080/'), 'app.example.com');
  assert.equal(siteOf('example.com/path'), 'example.com'); // the browser adds https:// to this
});

test('local pages and browser pages never ask', () => {
  for (const u of ['http://localhost:3000/a', 'http://127.0.0.1:5000/', 'http://[::1]:80/', 'file:///C:/x/y.html', 'chrome://settings', 'edge://extensions', 'about:blank', 'chrome-extension://abc/p.html', '', null, undefined]) assert.equal(siteOf(u), null, String(u));
});

test('a site may be used when asking is off, it is saved for the browser, or this chat allowed it', () => {
  const run = {};
  const row = { id: 'chrome:Default', askSites: true, sites: ['saved.example'] };
  assert.equal(mayUse(row, run, 'new.example'), false);
  assert.equal(mayUse(row, run, 'saved.example'), true);
  assert.equal(mayUse(row, run, null), true);
  assert.equal(mayUse({ ...row, askSites: false }, run, 'new.example'), true);
  assert.equal(mayUse({ id: 'chrome:Default' }, run, 'new.example'), false, 'asking is on unless the row says off');
  rememberForChat(run, row.id, 'new.example');
  assert.equal(mayUse(row, run, 'new.example'), true);
  assert.equal(mayUse({ ...row, id: 'edge:Default' }, run, 'new.example'), false, 'remembered per browser');
});
