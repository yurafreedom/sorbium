// Shared by the classic browser script and the entry point built for the Worker.
function checkRequest({name, contact}) {
  const errors = {};
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
      /[\u0000-\u001f\u007f]/.test(name) || !/\p{L}/u.test(name)) {
    errors.name = "invalidName";
  }
  const telegram = /^@[A-Za-z][A-Za-z0-9_]{4,31}$/;
  const email = /^[^\s@<>,;:"\\]+@(?:[\p{L}\d](?:[\p{L}\d-]{0,61}[\p{L}\d])?\.)+[\p{L}]{2,63}$/u;
  if (typeof contact !== "string" || contact.length > 254 ||
      !(telegram.test(contact) || (email.test(contact) && !/(^\.|\.@|\.\.)/.test(contact) &&
        !/[\u0000-\u001f\u007f]/.test(contact) && contact.indexOf("@") <= 64))) {
    errors.contact = "invalidContact";
  }
  return errors;
}

// Also shared with the Worker module, without requiring a bundler on Pages.
globalThis.checkRequest = checkRequest;
