// Keep the current section when switching between the two versions of a page.
const languageLink = document.querySelector('header .language')
function syncLanguageLink() {
  if (languageLink.hash !== location.hash) languageLink.hash = location.hash
}
syncLanguageLink()
window.addEventListener('hashchange', syncLanguageLink)
