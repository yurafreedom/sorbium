import {readFile, writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

export async function buildReturns({escape, copy, community}) {
  assert.match(community, /^https:\/\/t\.me\/[+a-zA-Z0-9_-]+$/);
  const words = JSON.parse(await readFile("src/returns.json", "utf8"));
  const asset = async path => path + "?v=" + createHash("sha256")
    .update(await readFile("docs/" + path)).digest("hex").slice(0,12);
  const links = Object.keys(words).map(lang =>
    `<a lang="${lang}" aria-label="${escape(copy[lang].lang)}" href="?lang=${lang}"${lang==="en"?' aria-current="page"':""}>${lang==="uk"?"UA":lang.toUpperCase()}</a>`).join("");
  const plane = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21.8 3.4c.9-.4 1.4.2 1.2 1.4l-3.5 16.1c-.2 1.2-1 1.4-2 .8L10 16l-3.7-1.5L1.5 13c-1.2-.4-1.2-1.2.2-1.8L21.8 3.4ZM7.2 13.1l3.3 1.2 8-7.4c.5-.5-.1-.6-.6-.3Z"/></svg>';
  for (const state of ["thanks", "declined", "cancelled"]) {
    const thanks = state === "thanks";
    const sections = Object.entries(words).map(([lang, w]) => {
      const page = w[state], home = "./?lang=" + lang;
      return `    <div lang="${lang}" data-version="${lang}"${lang==="en"?"":" hidden"}>
      <article>
        <img class="mark" src="sorbium.png" alt="" width="80" height="80">
        <p class="eyebrow">${escape(w.heading)} · $11</p>
        <h1>${escape(page.title)}${thanks?' <span class="ink">Sorbium</span>':""}</h1>
        <p class="message">${escape(page.text)}</p>
        <a class="button" href="${thanks?community:home+'#access'}" rel="noreferrer noopener">${thanks?plane:""}${escape(page.button || w.retry)}</a>
        <p class="help">${escape(page.note || w.warning)}</p>
      </article>
      <div class="extra-links">
        <p>${escape(w.support)} <a href="mailto:${copy[lang].email}">${copy[lang].email}</a></p>
        <a href="${home}">${escape(w.home)}</a><a href="${lang}/payments.html">${escape(w.terms)}</a>
      </div>
    </div>`;
    });
    await writeFile("docs/"+state+".html", `<!doctype html>
<html class="return" lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#09080f">
  <meta name="robots" content="noindex,nofollow">
  <meta name="referrer" content="no-referrer">
  <title>${escape(words.en[state].title)}${thanks?" ":" · "}Sorbium</title>
  <link rel="icon" type="image/png" href="sorbium.png">
  <link rel="stylesheet" href="${await asset('style.css')}">
  <link rel="stylesheet" href="${await asset('return.css')}">
  <script defer src="${await asset('return.js')}"></script>
</head>
<body>
  <div class="doc-bar">
    <a class="brand" href="./"><img src="sorbium.png" alt="" width="30" height="30">Sorbium</a>
    <nav class="doc-languages" aria-label="Language">${links}</nav>
  </div>
  <main>
${sections.join("\n")}
  </main>
</body>
</html>
`);
  }
}
