const fs=require('node:fs'),path=require('node:path')
const report=JSON.parse(fs.readFileSync('run-summary.json','utf8'))
const info={
'UI-01':'标题和华为账号登录入口就绪，六个工具栏按钮可见，新建会话处于禁用状态。',
'UI-02':'从工作台按 Ctrl+Shift+A，确认标题可见、登录按钮可用。',
'UI-03':'三项菜单初始隐藏，点击更多后出现，点击标题后再次隐藏。未执行导出。',
'UI-04':'重复打开并按 Esc，检查登录页和唯一的 Webview。',
'AUTH-01':'点击会话记录后检查焦点、登录页、禁用状态和助手内对话框、输入框数量。未验证服务端权限。',
'AUTH-02':'点击设置后检查焦点、登录页、禁用状态和助手内对话框、输入框数量。未验证登录后设置。',
'ENV-01':'检查打开设置、选择目录、稍后配置三个入口，选择稍后配置并确认提示关闭。',
'LIGHT-01':'核对浅色主题，关闭侧栏后用快捷键恢复，检查登录入口没有重复。',
'CMD-01':'在命令面板搜索并执行 Open Chat Panel，确认助手就绪。',
'CMD-02':'逐个搜索九条 Agent、日志、模型和对话命令，验证搜索结果后退出，不执行命令。',
'MENU-01':'在资源管理器右键 .ets 文件，检查添加到聊天入口，取消后打开文件。',
'MENU-02':'分别在无选区、全选两种状态下右键，检查只有一个可用入口。未发送编辑器内容。',
'MENU-03':'打开独立终端，右键检查聊天入口并取消。未发送终端内容。',
'LANG-01':'依次打开 .ets 和 .json5 文件，读取状态栏中的语言标识。',
'LANG-02':'插入 Entry 代码片段，核对四段关键文本，撤销后核对原有标记。',
'KEY-01':'登录按钮获得焦点，按 Tab 到更多，Enter 展开，Tab 移至基础日志。',
'HOST-01':'独立观察扩展激活插件，轮询注册命令，逐项比对清单中的 27 个助手命令。',
'HOST-02':'通过 VS Code 配置服务核对 15 个助手配置的默认值。'}
const rows=[]
for(const suite of report.suites)for(const spec of suite.specs){
 const r=spec.tests[0].results.at(-1)
 const id=spec.title.split(' ')[0]
 const video=r.attachments.find(a=>a.contentType==='video/mp4')
 const obj=r.attachments.find(a=>a.name==='host')
 const host=obj?JSON.parse(fs.readFileSync(obj.path,'utf8')):null
 const missing=host?fs.readFileSync('data/inventory-0.2.5.csv','utf8').split(/\r?\n/).map(s=>s.split('","')).filter(a=>a[1]==='命令'&&a[2].startsWith('harmonybot.')&&!host.commands.includes(a[2])).map(a=>a[2]):[]
 rows.push({title:spec.title,detail:info[id],pass:r.status==='passed',time:(r.duration/1000).toFixed(1),video:video?fs.readFileSync(video.path).toString('base64'):'',missing:id==='HOST-01'?missing:[],error:r.error?.message?.replace(/\x1b\[[0-9;]*m/g,'').slice(0,450)})
}
if(!rows.length)throw Error('Empty report')
const count=rows.filter(x=>x.pass).length
console.log(count,rows.length,rows.filter(x=>x.video).length)
const template=fs.readFileSync('scripts/viewer.html','utf8')
fs.writeFileSync('回归报告.html',template.replace('/*DATA*/',()=>JSON.stringify(rows).replaceAll('<','\\u003c')))

