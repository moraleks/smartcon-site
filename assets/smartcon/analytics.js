// Google Analytics visit counts. Production only, so previews and local checks stay out of the reports.
// Account pages do not load this file: their Content-Security-Policy blocks third-party scripts.
(() => {
  const id = 'G-B7MV8S7JF3'
  if (!['smartcon.ge', 'www.smartcon.ge'].includes(location.hostname)) return
  window.dataLayer = window.dataLayer || []
  window.gtag = function () { dataLayer.push(arguments) }
  gtag('js', new Date())
  gtag('config', id, {allow_google_signals: false, allow_ad_personalization_signals: false})
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
  document.head.append(script)
})()
