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
const {payment, community} = JSON.parse(readFileSync('src/checkout.json','utf8'));
assert.ok(endpoint && html.includes('action="' + endpoint + '" data-delivery="telegram"'));
assert.ok(html.includes('id="website"') && html.includes('data-t="telegramPrivacy"'));
assert.ok(html.includes('data-payment="' + payment + '"'));
assert.equal(payment, 'https://secure.wayforpay.com/button/b944ac20ce62e');
assert.match(html, /type="checkbox" id="terms" required/);
assert.doesNotMatch(html, /action="mailto:|id="mail-help"|id="terms"[^>]* checked/);
for (const state of ["thanks","declined","cancelled"]) {
  const page = read(state + ".html");
  assert.equal((page.match(/data-version="/g)||[]).length, 3);
  for (const lang of ["en","uk","ru"]) assert.ok(page.includes('data-version="' + lang + '"'));
  assert.equal(page.includes(community), state === "thanks");
  assert.ok(page.includes("noindex,nofollow") && page.includes('src="return.js?v='));
  assert.ok(!page.includes(payment));
}
new vm.Script(read("return.js"));
assert.doesNotMatch(html + read('app.js') + read('content.js'),/BOT_TOKEN|ID_CHAT|WFP_SECRET|api\.telegram\.org/);
assert.ok(html.includes('href="' + base.href + '"'));
assert.ok(!existsSync('docs/CNAME') && existsSync('docs/.nojekyll'));
const anchors = ["demo", "check", "scene", "studio", "access"];
assert.equal((html.match(/<section class="slide /g) || []).length, anchors.length);
assert.deepEqual([...html.matchAll(/<div class="anchor" id="(\w+)"><\/div>\s*<section class="slide /g)].map(m => m[1]), anchors);
for (const [selector,attr] of [['id="nav"','t'], ['class="positions"','label']]) {
  const nav = html.split("<nav " + selector)[1].split("</nav>")[0];
  assert.deepEqual([...nav.matchAll(/<a href="#(\w+)" data-(t|label)="nav\.(\d+)"/g)].map(m => m.slice(1)),
    anchors.map((id,index) => [id,attr,String(index)]));
}
assert.equal((html.match(/src="media\/dusk\.webp"/g) || []).length, 3);
assert.match(html, /aria-controls="scene-viewer"/);
assert.equal((html.match(/<dialog id="scene-viewer"/g) || []).length, 1);
assert.equal((html.match(/data-scene-test=/g) || []).length, 3);
assert.equal((html.match(/data-scene-take=/g) || []).length, 2);
const files = new Set(['prompt','compare','video','character','guide','costs'].map(n => 'media/' + n + '.webp'));
for (const [,path] of html.matchAll(/(?: (?:href|src|poster)="|url\(")([^"]+)"/g)) {
  if (/^(#|https?:|mailto:|tel:)/.test(path)) continue;
  assert.ok(new URL(path,base).href.startsWith(base.href),path);
  files.add(path.split(/[?#]/)[0]);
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
  assert.equal(copy.nav.length, anchors.length);
  const {scene} = copy;
  assert.equal(scene.tests.length, 3);
  assert.equal(scene.prompts.length, scene.tests.length);
  assert.ok(scene.prompts.every(pair => pair.length === 2 && pair.every(Boolean)));
  assert.ok(scene.alts.length === 4 && scene.alts.every(Boolean));
  assert.ok(scene.cost.includes("80") && scene.saved.includes("80") && scene.sub.includes("80"));
  assert.ok(copy.refundTitle.includes("100%") && copy.trial.includes("14"));
  assert.match(copy.late, /31 (January|января|січня) 2027/);
  assert.ok(copy.costAmount.includes("80") && copy.play.includes("46"));
  assert.ok(copy.extra.includes("Claude API") && copy.extra.includes("Higgsfield"));
  assert.equal(copy.captions.length,12);
  assert.ok(copy.captions.every(([at, line], i) => line && at < 46.13 && (!i || at > copy.captions[i-1][0])));
  assert.equal(copy.tabs.length,6);
  for (const [,id] of html.matchAll(/data-faq="([a-z]+)"/g))
    assert.ok(html.includes('id="faq-' + id + '"') && copy.faq[id]?.length === 2);
  assert.ok(copy.send.includes("$11") && copy.required && copy.agreeOffer && copy.agreeRefund);
  assert.ok(copy.telegramPrivacy && copy.telegramError && copy.rateLimited);
  for (const [,key] of html.matchAll(/data-(?:t|label|hint|link)="([^"]+)"/g))
    assert.ok(key.split('.').reduce((obj,step)=>obj[step],copy),key);
}
assert.equal(ctx.window.AICopy.en.hero.join(""), "Which frame is worth animating?");
assert.equal(ctx.window.AICopy.en.play,"Watch the 46-second demo");
assert.ok(html.includes('href="en/payments.html#refunds"'));
assert.doesNotMatch(html + read('content.js'),/AI Creator|mark\.svg|action="api\//i);
console.log('OK – Sorbium, EN default, 3 languages, Telegram + WayForPay, transparent logo and ' + files.size + ' relative assets');
// Direct legal pages must have the same body as their localized reader.
const docKeys = ["offer", "payments", "privacy"];
const languages = Object.keys(ctx.window.AICopy);
assert.equal((html.match(/<template id="text-/g) || []).length, 9);
for (const lang of languages) {
  for (const key of docKeys) {
    const pathname = lang + "/" + key + ".html";
    const page = read(pathname);
    assert.ok(page.includes('<html class="reading" lang="' + lang + '">'), pathname);
    assert.ok(page.includes('rel="canonical" href="' + base.href + pathname + '"'), pathname);
    const body = page.match(/<article [^>]+>[\s\S]*?<\/article>/)?.[0];
    assert.ok(body && html.includes('<template id="text-' + lang + '-' + key + '">' + body + '</template>'), pathname);
    assert.equal((body.match(/<h2(?: id="refunds")?>/g) || []).length, 7, pathname);
    assert.ok(body.includes('datetime="2026-12-18"'), pathname);
    assert.ok(body.includes("WayForPay") && body.includes(lang === "uk" ? "електронн" : "email"), pathname);
    if (key === "payments") {
      assert.ok(body.includes('<h2 id="refunds"><span>04</span>'), pathname);
      assert.match(body, /14 (February|февраля|лютого) 2027/);
    }
    if (key !== "privacy") {
      assert.match(body, /31 (January|января|січня) 2027/);
      assert.ok(body.includes("100%") && body.includes("MVP"), pathname);
    } else {
      assert.ok(body.includes("Higgsfield") && body.includes("MCP"), pathname);
    }
    assert.ok(body.includes('href="tel:+380751235750"') && body.includes('mailto:' + ctx.window.AICopy[lang].email));
    for (const other of languages) assert.ok(page.includes('href="../' + other + '/' + key + '.html"'));
    for (const related of docKeys.filter(k => k !== key))
      assert.ok(body.includes('href="' + base.href + lang + '/' + related + '.html"'));
    if (key === "privacy") {
      for (const name of ["Hughlings OÜ", "ФОП Саченко Юрій Валерійович", "Telegram", "Cloudflare", "GitHub Pages"])
        assert.ok(body.includes(name), pathname + ": " + name);
    } else {
      assert.ok(body.includes("11") && body.includes("14") && body.includes("IBAN"));
      if (key === "payments") assert.ok(body.includes("100%") && body.includes("WayForPay"));
    }
    assert.doesNotMatch(page,/metaleader|weblium|undefined|\bTODO\b|<script/i);
  }
}
console.log("OK – 9 standalone legal pages, equivalent dialogs, seller details and language links");
