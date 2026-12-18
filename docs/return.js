// Language is the only checkout value retained in this tab. A return URL is never a receipt.
(() => {
  let lang = new URLSearchParams(location.search).get("lang");
  if (!lang) {
    try { lang = sessionStorage.getItem("sorbium.checkout.lang"); } catch {}
  }
  if (!["en","uk","ru"].includes(lang)) lang = "en";
  const current = document.querySelector('[data-version="' + lang + '"]');
  document.documentElement.lang = lang;
  for (const item of document.querySelectorAll("[data-version]")) item.hidden = item !== current;
  document.title = current.querySelector("h1").textContent + (current.querySelector(".ink") ? "" : " · Sorbium");
  for (const link of document.querySelectorAll(".doc-languages a")) {
    if (link.lang === lang) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.querySelector(".brand").href = "./?lang=" + lang;
})();
