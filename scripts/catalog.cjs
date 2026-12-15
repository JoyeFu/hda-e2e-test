const fs=require('node:fs')
const baseline=fs.readFileSync("data/inventory-0.2.5.csv","utf8").trim().split(/\r?\n/).slice(1).map(x=>x.split('","').slice(1,3))
const cases=fs.readFileSync('data/scenarios.psv','utf8').trim().split(/\r?\n/).slice(1)
const csv=(file,rows)=>fs.writeFileSync(file,'\ufeff'+rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n'))
const matrix=baseline.map(()=>[])
const planned=[['用例编号','优先级','对应清单','场景','前置条件','操作步骤','预期结果','执行状态','实际结果与证据']]
const known=new Set()
for(const line of cases){
 const [id,p,seq,pre,action,expected,recover,outcome]=line.split('|')
 if(!outcome||known.has(id))throw Error(line)
 known.add(id)
 const ids=seq.split(' ').map(Number)
 for(const n of ids)matrix[n-1].push(id)
 const variants=id==='BIZ-02'?['微信','支付宝','Taro']:id==='BIZ-04'?['ArkTS','Flutter','RN','H5']:id==='LSP-04'?ids.map(n=>baseline[n-1][1]):['']
 for(const [i,v] of variants.entries()){
 const target=id==='LSP-04'?[ids[i]]:ids
 const common=[p,target.map(n=>baseline[n-1][1]).join(' / ')]
 const variant=id+(v?'-'+(i+1):'')
 const setup=v?v+' · '+pre:pre
 planned.push([variant+'-A',...common,'正常流程',setup,action,expected,'待业务验收',''])
 planned.push([variant+'-B',...common,'异常或恢复',setup,'先准备上一行所需状态，再执行以下操作。'+recover,outcome,'待业务验收',''])
 }
}
const links={4:'AUTH-01',10:'UI-01 UI-02 CMD-01 UI-04 LIGHT-01',20:'MENU-03',21:'MENU-02',22:'MENU-02',23:'MENU-01',26:'AUTH-02',29:'MENU-01',30:'MENU-02',31:'MENU-02',32:'MENU-03',33:'UI-02',50:'ENV-01',58:'HOST-02',62:'LANG-01',63:'LANG-01',65:'LANG-02',66:'UI-01 UI-03 KEY-01',115:'ENV-01'}
const trace=[['静态检查','类别','标识','关联业务场景组','宿主或入口检查（不证明完整功能）']]
for(const [i,row] of baseline.entries()){
 if(!matrix[i].length) throw Error('缺少映射 '+(i+1))
 const parts=[row[0]==='命令'?'HOST-01':row[0]==='设置'?'HOST-02':'',links[i+1]||'']
 trace.push(['DECL-'+String(i+1).padStart(3,'0'),...row,matrix[i].join(' '),parts.join(' ').trim()])
}
csv('docs/业务验收用例.csv',planned)
csv('docs/覆盖映射.csv',trace)
console.log('groups',cases.length,'cases',planned.length-1,'mapped',trace.length-1)
