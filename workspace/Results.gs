// Saved calculator results. A third file of the same Apps Script project, after Code.gs and Files.gs.
// A result belongs to a project from the Projects tab. Its inputs, figures and estimate are kept as JSON.
const RESULT_COLUMNS = ['ID','Account','Project','Calculator','Saved (UTC)','Status','Result (JSON)']
const RESULT_COUNT = 100
const RESULT_DAY = 60 // saves per account in 24 hours

// Runs under the script lock, after process_ has confirmed the session. values is the row of the Accounts tab.
function results_(q, now, values) {
  const account = values[5]
  const admin = values[10] === 'admin'
  const table = table_('Results',RESULT_COLUMNS)
  const ready = table.rows.filter(({values:r}) => r[5] === 'ready')
  const result = r => ({id:r[0],project:r[2],calculator:r[3],time:r[4],...JSON.parse(r[6])})

  if (q.action === 'calcAll') {
    if (!admin) return {error:'admin'}
    const live = projects_()
    const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Accounts')
    const people = sheet.getRange(2,1,sheet.getLastRow() - 1,9).getValues()
    return {ok:true,customers:people.map(p => ({email:p[0],name:p[1],phone:String(p[8] || ''),
      projects:live.filter(({values:r}) => r[1] === p[5]).map(({values:r}) => ({id:r[0],name:r[2]})),
      results:ready.filter(({values:r}) => r[1] === p[5]).map(({values:r}) => result(r))})).filter(p => p.results.length)}
  }
  const own = ready.filter(({values:r}) => r[1] === account)
  if (q.action === 'calcList') return {ok:true,account,results:own.map(({values:r}) => result(r))}

  // Everything below changes something, so the page must belong to the signed-in account.
  if (q.account !== account) return {error:'session'}
  if (q.action === 'calcDelete') {
    const found = own.find(({values:r}) => r[0] === q.result)
    if (!found) return {error:'missing'}
    erase_(table,found)
    return {ok:true}
  }
  if (q.action !== 'calcSave' || !q.data) return {error:'invalid'}
  if (!values[8]) return {error:'phone'}
  if (!projects_(account).some(({values:p}) => p[0] === q.project)) return {error:'missing'}
  if (own.length >= RESULT_COUNT) return {error:'full'}
  const store = PropertiesService.getScriptProperties()
  const key = 'est-calc-' + account // Code.gs clears expired est- entries
  let day = JSON.parse(store.getProperty(key) || '{}')
  if (!(day.expires > now)) day = {count:0,expires:now + 24 * HOUR}
  if (day.count >= RESULT_DAY) return {error:'limit'}
  day.count++
  store.setProperty(key,JSON.stringify(day))
  const row = [Utilities.getUuid(),account,q.project,q.calculator,new Date(now).toISOString(),'ready',JSON.stringify(q.data)]
  table.write(table.next,row)
  return {ok:true,result:result(row)}
}

function erase_(table, {row, values}) {
  table.write(row,[...values.slice(0,5),'deleted',''])
}

// Files.gs calls this when a customer deletes a project.
function deleteResults_(account, project) {
  const table = table_('Results',RESULT_COLUMNS)
  table.rows.filter(({values:r}) => r[1] === account && r[2] === project && r[5] === 'ready').forEach(entry => erase_(table,entry))
}
