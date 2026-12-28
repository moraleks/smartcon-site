// Saved calculator results: loading, saving and the rows shown inside a project.
import {downloadReport} from './download.js'
import {number} from './office.js'
import {words, coldroomReport} from './coldroom-report.js'
import {solarWords, solarReport} from './solar-report.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka

// Add a calculator here and in lib/calculators.mjs to make its results savable.
// title, figure: text for the list. report: contents of the downloaded file. page: where the inputs open again.
export const calculators = {
  coldroom:{
    page:'coldroom',
    file:t('სამაცივრო საკანი','cold room'),
    title:({input}) => `${t('სამაცივრო საკანი','Cold room')}, ${[input.L,input.W,input.H].map(v => number(v,en)).join(' × ')} ${words(en).m}`,
    figure:({result}) => number(result.kw,en)+' '+words(en).kw,
    report:({input,...rest}, details) => coldroomReport({room:input,usage:coldroom.usage(input),...rest,details},coldroom.products,en)
  },
  solar:{
    page:'solar',
    file:t('მზის სადგური','solar station'),
    title:({input}) => `${t('მზის სადგური','Solar station')}, ${solar.cities[input.city][en ? 1 : 0]}`,
    figure:({result}) => `${number(result.kwp,en,2)} ${solarWords(en).kwp}`,
    report:(entry, details) => solarReport({...entry,details},en)
  }
}
const day = time => new Date(time).toLocaleDateString('en-GB').replaceAll('/','.')

let list = null, generation = 0, reopened = null, member = null, tariff = null
export function forgetResults() {
  generation++
  list = null
  reopened = null
  member = null
  tariff = null
}
// The electricity tariff for the cold-room cost, in tetri per kWh. It is asked for once after sign-in and again
// after new prices are saved. Without it the calculator shows only the energy.
export const forgetTariff = () => { tariff = null }
export const setMember = account => { member = account }
export function electricityTariff() {
  return tariff ||= fetch('/api/account', {method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'tariff',account:member})})
    .then(async response => response.ok ? (await response.json()).tariff : Promise.reject())
    .catch(() => { tariff = null })
}
async function api(body) {
  const mine = generation
  let result
  try {
    const response = await fetch('/api/results', {method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    result = await response.json()
    if (!response.ok) result = {error:result.error || 'unavailable'}
  } catch { result = {error:'unavailable'} }
  // The visitor signed out while the request was on its way.
  if (mine !== generation) throw Error('session')
  if (result.error) throw Error(result.error)
  return result
}
export const allResults = async () => (await api({action:'all'})).customers
export async function customerResults() {
  if (list) return list
  const {results} = await api({action:'list'})
  return list ||= results
}
export async function saveResult(entry) {
  const {result} = await api({action:'save',...entry})
  list?.push(result)
}
export async function deleteResult(account, id) {
  await api({action:'delete',account,result:id})
  list = list.filter(entry => entry.id !== id)
}
export function dropProject(project) {
  if (list) list = list.filter(entry => entry.project !== project)
}
// The calculator page takes the inputs of a result that was opened from the list.
export function takeReopened(calculator) {
  const entry = reopened?.calculator === calculator ? reopened : null
  reopened = null
  return entry?.input
}

const known = entries => entries.filter(entry => Object.hasOwn(calculators,entry.calculator))
export function resultRows(entries, own = true) {
  if (!known(entries).length) return ''
  return `<h3>${t('კალკულატორის შედეგები','Calculator results')}</h3><ul class="docs results">${known(entries).map(entry => {
    const {title,figure} = calculators[entry.calculator]
    return `<li data-result="${entry.id}"><span class="doc-name">${title(entry)}
      <small>${[figure(entry),entry.estimate?.total && number(entry.estimate.total,en)+' ₾',day(entry.time)].filter(Boolean).join(' · ')}</small></span>
      <span class="result-actions"><button class="text-button" data-format="xlsx">${t('ექსელი','Excel')}</button>
      <button class="text-button" data-format="docx">${t('ვორდი','Word')}</button>
      ${own ? `<button class="text-button" data-reopen>${t('გახსნა','Open')}</button>
      <button class="text-button remove" data-erase>${t('წაშლა','Delete')}</button>` : ''}</span></li>`
  }).join('')}</ul>`
}
// Handles the download and open buttons of a row. Returns false for any other button.
export function resultAction(button, entries, projects, failed) {
  const entry = entries.find(e => e.id === button.closest('[data-result]')?.dataset.result)
  if (!entry || 'erase' in button.dataset) return false
  const calculator = calculators[entry.calculator]
  if ('reopen' in button.dataset) {
    reopened = entry
    location.hash = calculator.page
    return true
  }
  const project = projects.find(p => p.id === entry.project)
  Promise.resolve(entry.calculator === 'coldroom' ? electricityTariff() : undefined).then(price =>
    downloadReport(button.dataset.format,project?.name || calculator.file,
      calculator.report({...entry,tariff:price,date:Date.parse(entry.time)},project ? [[t('პროექტი','Project'),project.name]] : [])))
    .catch(failed)
  return true
}
