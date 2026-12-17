import assert from 'node:assert/strict';
import {readFileSync, statSync, existsSync} from 'node:fs';
import vm from 'node:vm';

const read = name => readFileSync('docs/' + name, 'utf8');
const html = read('index.html');
const base = new URL('https://sachenkolabs.tech/sorbium/');
assert.ok(html.includes('data-pages="true"') && html.includes('<title>Sorbium'));
assert.ok(html.includes('<html lang="en"') && html.includes('id="locale">EN<'));
assert.doesNotMatch(read('app.js'),/sorbium-language/);
assert.ok(read('style.css').includes('.anchor:not(#access) { scroll-snap-align: start }'));
assert.ok(html.includes('<style>\n' + read('style.css')));
const {endpoint} = JSON.parse(readFileSync('src/lead-endpoint.json','utf8'));
if (endpoint) {
  assert.ok(html.includes('action="' + endpoint + '" data-delivery="telegram"'));
  assert.ok(html.includes('id="website"') && html.includes('data-t="telegramPrivacy"'));
  assert.ok(!html.includes('id="mail-help"'));
} else {
  assert.ok(html.includes('action="mailto:') && html.includes('id="mail-help"'));
}
assert.doesNotMatch(html + read('app.js') + read('content.js'),/BOT_TOKEN|ID_CHAT|api\.telegram\.org/);
assert.ok(html.includes('href="' + base.href + '"'));
assert.ok(!existsSync('docs/CNAME') && existsSync('docs/.nojekyll'));
assert.equal((html.match(/<section class="slide /g) || []).length, 4);
const files = new Set(['prompt','compare','video','character','guide','costs'].map(n => 'media/' + n + '.webp'));
for (const [,path] of html.matchAll(/(?: (?:href|src|poster)="|url\(")([^"]+)"/g)) {
  if (/^(#|https?:|mailto:)/.test(path)) continue;
  assert.ok(new URL(path,base).href.startsWith(base.href),path);
  files.add(path.split('?')[0]);
}
for (const path of files) assert.ok(statSync('docs/' + path).size > 0, path);
assert.ok(files.has('sorbium.png') && files.has('media/demo.mp4'));
assert.equal([...files].filter(f=>f.endsWith('.ttf')).length,3);
const png = readFileSync('docs/sorbium.png');
assert.equal(png.readUInt32BE(16),144);
assert.equal(png[25],6,'Logo must be RGBA');
const ctx={window:{}};
for (const f of ['content.js','player.js','validation.js','app.js']) new vm.Script(read(f));
vm.runInNewContext(read('content.js'),ctx);
assert.deepEqual(Object.keys(ctx.window.AICopy),['ru','uk','en']);
for (const copy of Object.values(ctx.window.AICopy)) {
  assert.ok(copy.title.startsWith('Sorbium') && copy.sub.includes('Sorbium'));
  assert.ok(copy.mailSubject.includes('Sorbium') && copy.mailRequest && copy.mailPrivacy);
  assert.ok(copy.telegramPrivacy && copy.telegramError && copy.rateLimited);
  for (const [,key] of html.matchAll(/data-(?:t|label|hint|link)="([^"]+)"/g))
    assert.ok(key.split('.').reduce((obj,step)=>obj[step],copy),key);
}
assert.doesNotMatch(html + read('content.js'),/AI Creator|mark\.svg|action="api\//i);
console.log('OK – Sorbium, EN default, 3 languages, ' + (endpoint ? 'Telegram' : 'email fallback') + ', transparent logo and ' + files.size + ' relative assets');
