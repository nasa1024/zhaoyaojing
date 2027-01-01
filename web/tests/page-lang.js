// Switches the language through the i18n.js module that the page itself loaded.
// Its URL carries a build version, and importing the plain URL would create a
// second module with its own language.
export async function setPageLang(page, lang) {
  await page.evaluate(async (value) => {
    const { name } = performance
      .getEntriesByType('resource')
      .find((entry) => new URL(entry.name).pathname === '/scripts/i18n.js');
    const i18n = await import(name);
    await i18n.setLang(value);
  }, lang);
}
