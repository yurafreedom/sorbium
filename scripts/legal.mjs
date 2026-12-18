// The simple Markdown sources use one title and numbered sections for each document.
// Generate the linked, printable pages and modal bodies from identical markup.
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

const root = "https://sachenkolabs.tech/sorbium/";
const languages = {en:"EN",uk:"UA",ru:"RU"};
const ids = ["offer","payments","privacy"];
const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const paragraph = s => escape(s)
  .replace(/yura@sachenkolabs\.tech/g,'<a href="mailto:$&">$&</a>')
  .replace(/https:\/\/sachenkolabs\.tech\/sorbium\//g,'<a href="$&">$&</a>');

function article(raw, key, lang, w, b) {
  const blocks = raw.trim().split(/\n\s*\n/);
  assert.match(blocks[0],/^# [^\n]+$/);
  const title = escape(blocks.shift().slice(2));
  const intro = paragraph(blocks.shift());
  let section = 0;
  const body = blocks.map(block => {
    if (block.startsWith("## ")) {
      section++;
      const anchor = key === "payments" && section === 4 ? ' id="refunds"' : '';
      return '<h2' + anchor + '><span>' + String(section).padStart(2,"0") + '</span>' + escape(block.slice(3)) + '</h2>';
    }
    assert.ok(!block.startsWith("#") && !block.includes("\n"), "Each paragraph needs a blank line separator");
    return '<p>' + paragraph(block) + '</p>';
  }).join("\n");
  assert.ok(section >= 6, "Incomplete document " + lang + "/" + key);
  const details = '<div class="doc-contact"><strong lang="uk">' + b.name + '</strong>' +
    '<span>' + escape(w.taxId) + ' ' + b.tax + '</span>' +
    (key === "privacy" ? "" : '<span lang="uk">' + b.bank + '</span><span>' + escape(w.bankCode) + ' ' + b.mfo +
      ' · ' + escape(w.bankRegistry) + ' ' + b.edrpou + '</span><span>IBAN <bdi>' + b.iban + '</bdi></span>') +
    '<a href="tel:' + b.phone.replaceAll(" ","") + '" dir="ltr">' + b.phone + '</a>' +
    '<a href="mailto:' + w.email + '">' + w.email + '</a><a href="' + root + '">' + root + '</a></div>';
  const related = ids.filter(id => id !== key).map(id =>
    '<a href="' + root + lang + '/' + id + '.html" data-related="' + id + '">' + escape(w[id+"Link"]) + '</a>').join("\n");
  return '<article lang="' + lang + '" class="document">\n' +
    '<p class="doc-date"><time datetime="2026-12-18">' + escape(w.editionDate) + '</time></p>\n' +
    '<h1>' + title + '</h1>\n<p class="doc-intro">' + intro + '</p>\n' + body + '\n' + details +
    '\n<div class="doc-links" role="navigation" aria-label="' + escape(w.documents) + '">' + related + '</div>\n</article>';
}

export async function legalPages({outputDir,template,copy,styles}) {
  const b = Object.fromEntries([...template.matchAll(/data-business="(\w+)">([^<]+)</g)].map(([,k,v])=>[k,escape(v)]));
  for (const field of ["name","tax","bank","mfo","edrpou","iban","phone"]) assert.ok(b[field], "Missing seller field " + field);
  const css = createHash("sha256").update(styles).digest("hex").slice(0,12);
  const templates = [];
  for (const lang of Object.keys(languages)) {
    const w = copy[lang];
    const dir = join(outputDir,lang);
    await mkdir(dir, {recursive:true});
    const docs = (await readFile("src/legal/"+lang+".md","utf8")).replaceAll("\r\n","\n").split(/^---$/m);
    assert.equal(docs.length, ids.length);
    for (const [i,key] of ids.entries()) {
      const html = article(docs[i], key, lang, w, b);
      templates.push('<template id="text-' + lang + '-' + key + '">' + html + '</template>');
      const file = key + '.html';
      const alternates = Object.keys(languages).map(l => '<link rel="alternate" hreflang="' + l + '" href="' + root + l + '/' + file + '">');
      const switches = Object.entries(languages).map(([l,code])=>'<a lang="' + l + '" hreflang="' + l +
        '" href="../' + l + '/' + file + '" aria-label="' + escape(copy[l].lang) + '"' +
        (l===lang ? ' aria-current="page"' : '') + '>' + code + '</a>');
      const page = [
        '<!doctype html>','<html class="reading" lang="' + lang + '">','<head>','<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
        '<meta name="theme-color" content="#09080f">','<title>' + escape(w[key+"Link"]) + ' · Sorbium</title>',
        '<link rel="canonical" href="' + root + lang + '/' + file + '">',...alternates,
        '<link rel="icon" href="../sorbium.png">','<link rel="stylesheet" href="../style.css?v=' + css + '">','</head>',
        '<body><main class="doc-page"><div class="doc-bar">',
        '<a href="../?lang=' + lang + '#access" class="brand" aria-label="Sorbium · ' + escape(w.toSite) + '"><img src="../sorbium.png" width="26" height="26" alt="">Sorbium</a>',
        '<nav class="doc-languages" aria-label="' + escape(w.language) + '">' + switches.join("") + '</nav>',
        '</div>',html,'<a class="doc-back" href="../?lang=' + lang + '#access">← ' + escape(w.toSite) + '</a>',
        '</main></body></html>',''
      ].join("\n");
      await writeFile(join(dir,file),page);
    }
  }
  return templates.join("\n");
}
