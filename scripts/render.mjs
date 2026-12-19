// Pre-render the default copy and produce a single review document from the same dictionary.
import {readFile, writeFile, mkdir} from "node:fs/promises";
import vm from "node:vm";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {legalPages} from "./legal.mjs";
import {buildReturns} from "./returns.mjs";

const pages = process.argv[2] === "--pages";
const outputDir = pages ? "docs" : join(process.argv[2], "client");
const source = pages ? "src/index.html" : join(outputDir, "index.html");
const scope = {window:{}};
vm.runInNewContext(await readFile(join(outputDir,"content.js"),"utf8"),scope);
const copy = scope.window.AICopy;
const words = copy.en;
const output = join(outputDir, "index.html");
const get = (dict,key) => key.split(".").reduce((obj,k) => obj[k],dict);
const escape = text => text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const styles = await readFile(join(outputDir,"style.css"),"utf8");
let template = await readFile(source, "utf8");
if (pages) {
  const {community, payment} = JSON.parse(await readFile("src/checkout.json","utf8"));
  await buildReturns({escape,copy,community});
  const {endpoint} = JSON.parse(await readFile("src/lead-endpoint.json","utf8"));
  if (typeof endpoint !== "string" ||
      !/^https:\/\/sorbium-leads-yurafreedom\.[a-z0-9-]+\.workers\.dev\/api\/requests$/.test(endpoint))
    throw new Error("Invalid public lead endpoint");
  template = template
    .replace('<html lang="en">','<html lang="en" data-pages="true">')
    .replace('  <title>', '  <link rel="canonical" href="https://sachenkolabs.tech/sorbium/">\n  <title>');
  // Tie the scripts to the same form contract as this document, including on a CDN.
  for (const [,name] of template.matchAll(/<script defer src="([\w.-]+\.js)"/g)) {
    const version = createHash("sha256").update(await readFile(join(outputDir,name))).digest("hex").slice(0,12);
    template = template.replace('src="' + name + '"','src="' + name + '?v=' + version + '"');
  }
  if (!/^https:\/\/secure\.wayforpay\.com\/button\/[a-zA-Z0-9_-]+$/.test(payment)) throw new Error("Invalid payment URL");
  template = template
    .replace('action="api/requests"', 'action="' + endpoint + '" data-delivery="telegram" data-payment="' + payment + '"')
    .replace('data-t="privacyBody"', 'data-t="telegramPrivacy"')
    .replace('<label for="name"', '<input type="text" id="website" name="website" hidden tabindex="-1" autocomplete="off" aria-hidden="true">\n              <label for="name"');
}
const documents = await legalPages({outputDir,template,copy,styles});
const html = template
  .replace("<!-- DOCUMENT_TEMPLATES -->", () => documents)
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + styles + '\n</style>')
  .replace(/(<[a-z0-9]+[^>]* data-t="([^"]+)"[^>]*>)[^<]*(<\/[a-z0-9]+>)/g,
    (_,start,key,end) => start + escape(get(words,key)) + end)
  .replace(/data-(label|hint|link)="([^"]+)"/g, (attr,type,key) => {
    const name = {label:"aria-label",hint:"placeholder",link:"href"}[type];
    return attr + " " + name + '="' + escape(get(words,key)) + '"';
  })
  .replaceAll(' data-email></a>', ' data-email href="mailto:' + escape(words.email) + '">' + escape(words.email) + '</a>')
  .replace('id="portfolio"', 'id="portfolio" href="' + escape(words.portfolio) + '"')
  .replace(/<title>.*?<\/title>/, "<title>" + escape(words.title) + "</title>")
  .replace(/name="description" content="[^"]+"/, 'name="description" content="'+escape(words.sub)+'"');
await writeFile(output,html);
if (pages) console.log("Static Sorbium site generated in docs/");

const rows = [
  "# Sorbium — тексты лендинга",
  "Русский · Українська · English",
  "Каждая версия включает тексты пяти экранов, подписи к демо и сообщения формы. Время указано в секундах от начала ролика."
];
for (const w of Object.values(copy)) {
  rows.push("---", "## " + w.lang, w.title, w.notice + " · " + w.limit, w.nav.join("  /  ") + "  /  " + w.join,
    "### " + w.hero.join(""), w.sub, w.demo + " · " + w.prototype + " · " + w.play,
    "#### " + w.cc,
    w.captions.map(([second,text]) => "- " + second.toFixed(1) + " — " + text).join("\n"),
    "### " + w.compare, "**" + w.check.join(" ") + "**", w.checkBody,
    w.modes.map((mode,i) => "- **" + mode + "** — " + w.notes[i]).join("\n"),
    w.example + " · " + w.mockCaption, w.choice, w.costLead + " " + w.costAmount + " " + w.costTip);
  const scene = w.scene;
  rows.push("### " + w.nav[2] + " · " + scene.status, "**" + scene.heading.join(" ") + "**", scene.sub,
    [scene.shot1, scene.shot2, scene.play, scene.again].join(" · "),
    scene.tests.map((name,i) => "- **" + name + "** — A · " + scene.prompts[i][0] + " B · " + scene.prompts[i][1]).join("\n"),
    [scene.review, scene.match, ...scene.choice].join(" · "), scene.cost, scene.saved, scene.fine,
    "### " + w.studio, "**" + w.workflow.join(" ") + "**");
  for (const [title,body] of w.tabs) rows.push("#### " + title,body);
  rows.push(w.roadmap + " · " + w.syncLink + " · " + w.bonusLink, "### " + w.access, "**" + w.offer.join(" ") + "**", w.prepay,
    w.offerBody, "#### " + w.refundTitle, w.late, w.trial, w.extra, "#### " + w.faqTitle,
    ...Object.values(w.faq).map(([question,answer]) => "**" + question + "**\n\n" + answer),
    "#### " + w.formTitle,w.formBody,
    "- " + w.name + " — " + w.nameHint + "\n- " + w.contact + " — " + w.contactHint,
    [w.accept, w.agreeOffer, w.and, w.agreeRefund].join(" "), w.send + " · " + w.sending, w.noCharge, "#### " + w.done, w.confirm, w.payment, w.again,
    "#### " + w.privacy, w.privacyBody, "#### " + w.contacts,
    [w.email,w.telegram,w.profile,w.portfolio,w.legal + " · " + w.registry,w.address].join("  \n"),
    [w.seller,w.taxId,w.bankCode,w.bankRegistry,w.copyIban].join(" · "),
    [w.documents,w.offerLink,w.paymentsLink,w.privacyLink,w.fullPrivacy,w.openDoc,w.editionDate,w.toSite].join(" · "),
    "#### Сообщения об ошибках",
    [w.invalidName,w.invalidContact,w.required,w.error,w.offline,w.demoError,w.retry].map(s => "- " + s).join("\n"),
    "#### Telegram", w.telegramPrivacy, w.telegramError, w.rateLimited,
    "#### Подписи элементов и описание изображений", w.previewAlt, w.screenLabel,
    [scene.group,scene.take,scene.shot,scene.chooseShot,scene.wide,scene.closeup,scene.choose,scene.cue,scene.run,scene.close].join(" · "),
    [scene.alt1,...scene.alts].map(line => "- " + line).join("\n"),
    [w.menu,w.language,w.move,w.back,w.close,w.pause,w.replay,w.full,w.exit,w.seek,w.speed,w.zoom,w.next,w.prev,w.mailLabel,w.copy,w.copyButton,w.copied,w.brand].join(" · "));
}
const reviewDir = pages ? "src" : "docs";
await mkdir(reviewDir,{recursive:true});
await writeFile(join(reviewDir,"Sorbium_texts.md"),rows.join("\n\n") + "\n");
