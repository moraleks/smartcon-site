// Calculator results as files. They are made in the browser when a button is pressed.
import {docx, xlsx} from './office.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const formats = {
  xlsx:[xlsx,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  docx:[docx,'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
}
export async function downloadReport(format, name, report) {
  const [write,type] = formats[format]
  const response = await fetch('/assets/smartcon/report-logo.png')
  if (!response.ok) throw Error('unavailable')
  const url = URL.createObjectURL(new Blob([write(report,new Uint8Array(await response.arrayBuffer()))],{type}))
  const link = document.createElement('a')
  link.href = url
  link.download = `${t('სმარტკონი','Smartcon')} - ${name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').trim()} - ${new Date(report.date+4*3600000).toISOString().slice(0,10)}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),60000)
}

export const downloadHtml = `<div class="downloads"><h3>${t('შედეგის ჩამოტვირთვა','Download the result')}</h3>
  <div><button type="button" class="btn soft" data-format="xlsx">${t('ექსელის ფაილი','Excel file')}</button>
  <button type="button" class="btn soft" data-format="docx">${t('ვორდის ფაილი','Word file')}</button></div>
  <p role="alert"></p></div>`
// make() returns [name, report] for the result on the page at that moment.
export function bindDownloads(parent, make) {
  const box = parent.querySelector('.downloads'), error = box.querySelector('p')
  box.onclick = async event => {
    const button = event.target.closest('[data-format]')
    if (!button) return
    error.textContent = ''
    button.disabled = true
    try {
      await downloadReport(button.dataset.format,...make())
    } catch {
      error.textContent = t('ფაილი ვერ შეიქმნა. სცადეთ ხელახლა.','The file could not be made. Try again.')
    } finally {
      button.disabled = false
    }
  }
  return {show(visible) { box.hidden = !visible }}
}
