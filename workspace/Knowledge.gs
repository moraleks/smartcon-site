// What SmartAI knows about the company: one row per topic in the Knowledge tab. Only administrators can list or change it.
// Visitors never receive the rows: the server picks the ones that fit a question and adds them to the AI request.
function knowledgeRows_(sheet) {
  const count = sheet ? sheet.getLastRow() - 1 : 0
  if (count < 1) return []
  return sheet.getRange(2,1,count,4).getValues().map(([title,text,updated,id], i) => {
    // Topics typed straight into the sheet have no ID yet.
    if (!id && String(text).trim()) sheet.getRange(i + 2,4).setValue(id = Utilities.getUuid())
    return {row:i + 2,id:String(id),title:String(title).trim(),text:String(text).trim(),updated:String(updated)}
  }).filter(item => item.text)
}

function knowledgeNotes_(book) {
  return knowledgeRows_(book.getSheetByName('Knowledge')).map(({title,text}) => ({title,text}))
}

function knowledge_(q, now, values) {
  if (values[10] !== 'admin') return {error:'admin'}
  const book = SpreadsheetApp.openById(BOOK)
  let sheet = book.getSheetByName('Knowledge')
  const items = knowledgeRows_(sheet)
  if (q.action === 'knowledge') return {ok:true,items:items.map(({row,...item}) => item)}
  const old = items.find(item => item.id === q.id)
  // Another window may have changed or deleted the topic since this page loaded it.
  if (q.id && (!old || old.updated !== q.updated)) return {error:'stale'}
  if (q.action === 'knowledgeDelete') {
    if (!old) return {error:'invalid'}
    sheet.deleteRow(old.row)
    return {ok:true}
  }
  if (q.action !== 'knowledgeSave' || !q.title || !q.text) return {error:'invalid'}
  if (!old && items.length >= 200) return {error:'full'}
  if (!sheet) {
    sheet = book.insertSheet('Knowledge')
    sheet.appendRow(['თემა','ტექსტი','განახლდა (UTC)','ID'])
  }
  const item = {id:old ? old.id : Utilities.getUuid(),title:q.title,text:q.text,updated:new Date(now).toISOString()}
  // The leading space keeps text such as "+995" or "=" from becoming a number or formula. Reading trims it.
  sheet.getRange(old ? old.row : sheet.getLastRow() + 1,1,1,4).setNumberFormat('@')
    .setValues([[' ' + item.title,' ' + item.text,item.updated,item.id]])
  return {ok:true,item}
}
