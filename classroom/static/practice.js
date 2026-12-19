'use strict';
const models={ridge:'岭回归',knn:'近邻回归',tree:'决策树',forest:'随机森林',linear:'线性回归'};
const classes={tree:'DecisionTreeRegressor',forest:'RandomForestRegressor',ridge:'Ridge',knn:'KNeighborsRegressor',linear:'LinearRegression'};
const treeDefaults={max_depth:4,min_samples_leaf:2,min_samples_split:2,max_features:1,ccp_alpha:0};
const defaults={linear:{fit_intercept:true,positive:false,tol:1e-6},tree:{...treeDefaults},forest:{n_estimators:50,...treeDefaults,bootstrap:true,max_samples:1},ridge:{alpha:1},knn:{n_neighbors:5,weights:'uniform',p:2}};
const names={temperature_C:'温度 ℃',biomass_fraction:'生物质比例',time_min:'时间 min',solids_wt_pct:'固含率',mix_C_dry_pct:'进料碳',mix_H_dry_pct:'进料氢',mix_N_dry_pct:'进料氮',mix_ash_dry_pct:'灰分',system:'原料体系',paper_id:'论文编号',batch_id:'批次',record_id:'记录编号',yield_wt_pct:'油产率',biomass:'生物质',plastic:'塑料',reaction_solvent:'反应介质',separation_solvent:'分离溶剂'};
let data=null,cfg=null,cv=null,external=null,chart='pair',pending=false,uploadName='',recordsPage='class';
const sample=()=>data.token==='sample';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const options=(v,arr,placeholder='')=>(placeholder?'<option value="">'+placeholder+'</option>':'')+arr.map(([k,t])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(t)}</option>`).join('');
function newConfig(d){
 const builtin=d.token==='sample';
 return {target:builtin?'yield_wt_pct':'',group:builtin?'paper_id':'',features:builtin?['temperature_C','time_min','biomass_fraction','solids_wt_pct','system']:[],model:chosenMethod,params:Pro.start(chosenMethod)};
}
function modelLine(c){return Pro.code(c.model,c.params)}
async function loadData(file,restore=null){
 let form=new FormData();if(file)form.append('file',file);
 const d=await api('table',form);
 if(restore&&restore.digest!==d.id)throw Error('表的内容和记录不一致，未套用旧配置。');
 data=d;uploadName=file?file.name:'模拟 A 表';cv=null;external=null;cfg=restore?structuredClone(restore.cfg):newConfig(data);chart='pair';
 resetLab(restore?.trial_seed); if(page==='lab') {labPage();if(sample()&&!restore)await runView(false)}
}
async function openLab(){
 serial++;page='lab';renderHeader();window.scrollTo(0,0);
 if(!data)methodGallery();
 else labPage()
}
function inputPicker(){
 parseEditor();
 const available=data.columns.filter(c=>![cfg.target,cfg.group].includes(c.name)&&!c.identifier);
 dialog('选择预测前可用的列',`<p>目标和分组列已排除，疑似编号也已隐藏。看过结果才知道的值不能做输入。自动检查不能识别所有泄漏。</p><div id="choices">${available.map(t=>`<label><input type="checkbox" value="${esc(t.name)}" ${cfg.features.includes(t.name)?'checked':''}><b>${esc(t.name)}</b> ${esc(sample()?names[t.name]||'':'')} <small>${t.kind==='num'?'数值':'类别'} · 缺 ${t.missing}</small></label>`).join('')}</div><div class="row"><span class="error" id="choicesMsg"></span>${btn('uncheck','清空选择','','outline')}${btn('savefeatures','应用输入列','check','primary')}</div>`)
}
function saveRun(r,ext){
 state.lab.push({stamp:now(),trial_seed:r.trial_seed,digest:data.id,sample:sample(),sim:data.simulated,external:ext,notice:r.notice,cfg:structuredClone(cfg),train_r2:r.train_r2,baseline_r2:r.baseline_r2,mae:r.mae,train:r.train,baseline:r.baseline,r2:r.r2,rmse:r.rmse});
 state.lab=state.lab.slice(-80);if(data.project)recordPractice(r,ext);save();
}
function testPrompt(){
 dialog('冻结当前方案，检验新来源',`<pre>${esc(modelLine(cfg))}</pre><p>目标 ${esc(cfg.target)}，按 ${esc(cfg.group)} 分组。输入为 ${esc(cfg.features.join('、'))}。验证 R² ${num(cv.r2,3)}。</p>
 <p>本次会用整张开发表训练一次，再对带有答案的独立表预测。看到成绩后继续改参数，这张表就只能用来探索。当前会话会登记表格摘要与首次用途。文件将上传至服务器，请先脱敏并确认有权上传。</p>
 ${sample()?'<p>模拟 B 表有 48 条记录。跨版本可能已经看过，仅用于迁移练习。</p>':''}
 <div class="actions">${sample()?btn('testDemo','检验模拟 B 表','flask','primary'):''}${btn('uploadTest','选择独立 CSV / XLSX','up','outline')}</div><div class="error" id="dlgError"></div>`)
}
function prediction(){
 dialog('预测一行新条件',`<p>按当前方案在整张开发表上重新训练，预测 ${esc(cfg.target)}。初始值取表中第一条记录，请自行修改。输入应有实际含义，模型不能验证工艺可行性。</p><div id="inputs">${cfg.features.map((k,i)=>{
 const n=data.columns.findIndex(c=>c.name===k),c=data.columns[n],val=data.preview[0][n]??'';
 return `<label>${esc(k)} <small>${c.kind==='num'?'训练范围 '+num(c.min)+' 至 '+num(c.max):'已知类别'}</small>${c.kind==='num'?`<input type="number" step="any" value="${esc(val)}">`:`<select>${options(String(val),(c.options||[]).map(o=>[o,o]))}</select>`}</label>`}).join('')}</div>${btn('one','运行预测','run','primary')}<div id="singleResult"></div>`);
 $('#inputs').oninput=()=>$('#singleResult').innerHTML='';
}
function chooseFile(action){
 const f=document.createElement('input');f.type='file';f.accept='.csv,.xlsx';
 f.onchange=()=>{if(f.files[0])guard(()=>action(f.files[0]))};f.click();
}
async function testData(file){
 const form=new FormData();form.append('run',cv.run);if(file)form.append('file',file);
 external=await api('test',form);saveRun(external,true);$('#dialog').close();chart='pair';pane='diagnose';results=true;$('#labError').textContent='';labResults()
}
function records(which=recordsPage){
 page='records';serial++;recordsPage=which;renderHeader();
 const classroom=which==='class',a=classroom?state.history:state.lab;
 $('#page').innerHTML=`<main class="wide records"><div class="row"><div><h1>实验记录</h1><div class="sub">查看每次改动和分数，恢复当时的代码或模型设置。</div></div>${btn('logExport','导出记录','down','outline')}</div>
 <section class="card"><div class="tabs">${btn('logClass','课堂和积木 · '+state.history.length,'code',classroom?'chosen':'')}${btn('logLab','参数实验室 · '+state.lab.length,'flask',classroom?'':'chosen')}</div>
 ${a.length?`<div class="scroll"><table><thead><tr>${['时间（北京时间）',classroom?'课次':'项目','配置','训练 R²','评估 R²','评估 MAE','详情'].map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${a.slice().reverse().map((r,i)=>`<tr><td>${esc(r.stamp.slice(0,19))}</td><td>${classroom?esc((r.id===-1?freeBlocks:lessons[r.id]).nav)+((r.round??0)!==lessonRound(r.id)?' · 以前的练习':''):esc((r.sim?'模拟':'自带')+' · '+(r.external?'外部':'三折'))}</td><td>${esc(classroom?expLabel(r):models[r.cfg.model]+' · '+r.cfg.target+' · '+r.cfg.features.length+' 列')}</td><td>${num(r.train_r2,3)}</td><td>${num(r.r2,3)}</td><td>${num(r.mae,3)}</td><td>${btn('detail-'+(a.length-i-1),'查看'+ic('arrow'),'','link')}</td></tr>`).join('')}</tbody></table></div>`:`<div class="empty">${ic('history',34)}<h2>还没有运行记录</h2><p>课堂示例预览不计入记录。运行后，这里会保留你的设置和结果。</p>${btn(classroom?'class':'lab',classroom?'回到跟练课堂':'进入参数实验室','right','primary')}</div>`}</section>
 <p>当前浏览器保留最近 240 次课堂运行、80 次实验室运行。自带表只记录配置与指标，刷新后需要重新选择原表。导出记录可单独保存代码和分数。</p></main>`;
}
function detail(i){
 const a=recordsPage==='class'?state.history[i]:state.lab[i],lesson=recordsPage==='class';
 dialog(lesson?(a.id===-1?freeBlocks:lessons[a.id]).nav:'实验设置',`<p>${esc(a.stamp)}　${esc(a.notice||'')}</p><pre>${esc(lesson?a.code:modelLine(a.cfg))}</pre>${lesson?'<pre>'+esc(a.stdout)+'</pre>':'<p>按 '+esc(a.cfg.group)+' 分组，目标 '+esc(a.cfg.target)+'。输入为 '+esc(a.cfg.features.join('、'))+'。</p>'}<p>训练 R² ${num(a.train_r2,3)}　评估 R² ${num(a.r2,3)}<br>训练 MAE ${num(a.train,3)}　评估 MAE ${num(a.mae,3)}　均值基准 ${num(a.baseline,3)}</p><div class="actions">${lesson?btn('downCode-'+i,'下载复现包','down','outline'):''}${btn((lesson?'resume-':'restore-')+i,lesson?'载入此代码':'恢复开发设置','reset','primary')}</div>`)
}
async function guard(fn){
 if(pending)return;pending=true;
 const b=$('#page');b.inert=true;document.body.classList.add('running');$('#top').inert=true;
 try{await fn()}catch(e){const n=$('#dialog[open] #dlgError')||$('#dialog[open] #singleResult')||(!$('#dialog[open]')&&$('#labError'));if(n){n.textContent=e.message; n.className='error';n.scrollIntoView({block:'nearest'})}else toast(e.message)}
 finally{pending=false;b.inert=false;document.body.classList.remove('running');$('#top').inert=false}
}
async function act(k){
 const [op,arg]=k.split('-'),i=Number(arg);if(!['pick','uploadTest','dialog'].includes(op))$('#notice').className='';
 switch(op){
 case 'columnNames':dialog('选择输入列',inputGlossary());break;
 case 'write':$('#dialog').close();Writing.open(i||undefined);break;
 case 'wroute':dialog('带我写 · 学习路线',Writing.sidebar());break;
 case 'wtest':$('#dialog').close();go(i-1);TransferTest.open(i);break;
 case 'blankOpen':TransferTest.open(slot+1);break;
 case 'drillList':Drill.checklist();break;
 case 'bring':Drill.load(i);break;
 case 'solo':Directions.toggleSolo();break;
 case 'inspectRuns':await RunCompare.inspect();break;
 case 'foldView':foldView(i);break;
 case 'blocks':blockHome();break;case 'blockMode':toggleBlockMode();break;
 case 'proEditor':Pro.openEditor();break;case 'class':returnClass();break;case 'lab':await openLab();break;case 'records':records(page==='lab'?'lab':'class');window.scrollTo(0,0);break;
 case 'logClass':records('class');break;case 'logLab':records('lab');break;
 case 'detail':detail(i);break;case 'logExport':saveFile('知行实验记录.json',new Blob([JSON.stringify({exported:now(),class:state.history,lab:state.lab},null,2)],{type:'application/json'}));break;
 case 'resume':{const a=state.history[i];$('#dialog').close();state.drafts[a.id]=a.code;go(a.id);break}
 case 'restore':{const a=state.lab[i];$('#dialog').close();if(!a.sample&&data?.id!==a.digest){toast('请先在实验室导入当时的同一张表，然后恢复配置。');return}page='lab';renderHeader();if(a.sample&&(!data||!sample()))await loadData(null,a);else{cfg=structuredClone(a.cfg);resetLab(a.trial_seed);labPage()}window.scrollTo(0,0);break}
 case 'trace':explainPrediction();break;case 'worst':explainPrediction(live.points.reduce((j,p,i,a)=>Math.abs(p.pred-p.y)>Math.abs(a[j].pred-a[j].y)?i:j,0));break;case 'walk':walk();break;case 'jumpLine':jumpLine(i);break;case 'manual':manual();break;case 'syntax':manual(true);break;case 'close':$('#dialog').close();break;
 case 'go':$('#dialog').close();go(i);break;case 'route':dialog('学习路线',sidebar());break;
 case 'source':dialog('共水热液化 · 模拟 A 表',sourceInfo());break;
 case 'help':showHint();break;case 'hideHint':$('#hints').hidden=true;hint=0;break;
 case 'theory':case 'trials':{const sameTab=$('[data-act="'+op+'"]').classList.contains('chosen');if(sameTab&&!$('#below').hidden)$('#below').hidden=true;else below(op==='trials');break}
 case 'run':runLesson();break;case 'points':case 'sequence':case 'plot':view=k;result();if(live&&live.code!==$('#editor').value)changed();break;
 case 'copy':await navigator.clipboard.writeText($('#editor').value);toast('代码已复制');break;
 case 'reset':askLessonReset();break;
 case 'restartLesson':resetLesson(true);break;
 case 'restoreCode':resetLesson(false);break;
 case 'undoLesson':undoLessonReset();break;
 case 'prev':go(Math.max(0,slot-1));break;case 'next':if(slot<lessons.length-1)go(slot+1);else projectPage();break;
 case 'project':projectPage();break;
 case 'teach':teach();break;
 case 'probe':await testRemoval();break;
 case 'pruneInput':dropProbed();break;
 case 'startProject':await startProject(arg);break;
 case 'projectTest':await testProject();break;
 case 'pickModel':chosenMethod=arg;await loadData();break;
 case 'retryCode':carryCode(i);break;
 case 'transfer':await transfer();break;
 case 'zip':if(live&&live.code===$('#editor').value) await download({code:live.code,trial_seed:live.trial_seed},current().file.replace('.py',''));else toast('先成功运行当前代码，再下载复现包。');break;
 case 'downCode':await download({code:state.history[i].code,trial_seed:state.history[i].trial_seed},'class-'+(state.history[i].id+1));break;
 case 'sample':await loadData();break;
 case 'upload':dialog('导入自己的开发数据',`<p>请只导入已经核实的表。首行是列名，每行一个样本，至少 6 条记录和 3 个不同来源。先统一单位、产率分母和来源号。独立测试表请留到「冻结并检验」时再选。</p><p>支持 UTF-8 或 GB18030 的 CSV，以及 XLSX 的首张工作表。最多 5 MiB、5,000 行、80 列。公式先在副本中粘贴为值。空白、NR、NA、N/A、NaN、NULL、未报告视作缺失。</p><p>文件将传到 Streamlit 服务器，在当前会话里计算。请勿上传保密、含个人信息或未经授权的表格。浏览器会保留列名与实验指标。</p>${btn('pick','选择 CSV 或 XLSX','up','primary')}<div id="dlgError" class="error"></div>`);break;
 case 'pick':chooseFile(async f=>{await loadData(f);$('#dialog').close()});break;
 case 'preview':dialog('表格与缺失情况','<h3>前六条记录</h3>'+tablesHTML(data.columns.map(c=>c.name),data.preview)+'<h3>列概览</h3>'+tablesHTML(['字段','类型','缺失','不同值','范围或类别示例'],data.columns.map(c=>[c.name,c.kind==='num'?'数值':'类别',c.missing,c.unique,c.kind==='num'?c.min+' 至 '+c.max:c.options?.slice(0,3).join('、')])));break;
 case 'features':if(cfg.target&&cfg.group)inputPicker();else settings();break;case 'uncheck':all('#choices input').forEach(n=>n.checked=false);break;
 case 'savefeatures':{const chosen=all('#choices input:checked').map(t=>t.value);if(!chosen.length||chosen.length>20){$('#choicesMsg').textContent='请选择 1–20 列输入';return}cfg.features=cfg.features.filter(s=>chosen.includes(s)).concat(chosen.filter(s=>!cfg.features.includes(s)));$('#dialog').close();invalidate();labPage();break}
 case 'chart':chart=arg;labResults();break;
 case 'bundle':await refreshToken();await download({run:(external||cv).run},external?'external-test':'group-cv');break;
 case 'predict':await refreshToken();prediction();break;
 case 'one':{const ns=all('#inputs input,#inputs select'),values=Object.fromEntries(cfg.features.map((k,i)=>[k,ns[i].value]));let r;ns.forEach(n=>n.disabled=true);
 try{r=await api('predict',{run:cv.run,values})}finally{ns.forEach(n=>n.disabled=false)}
 if(!$('#dialog').open||ns.some((n,i)=>n.value!==values[cfg.features[i]]))return;
 $('#singleResult').className='';$('#singleResult').innerHTML=`<h2>预测值 ${num(r.pred,3)} ${sample()&&cfg.target==='yield_wt_pct'?'wt%':''}</h2>${r.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')}`;break}
 case 'final':await refreshToken();if(data.project)projectFreeze();else testPrompt();break;case 'testDemo':await testData();break;case 'uploadTest':chooseFile(testData);break;case 'backcv':external=null;chart='pair';labResults();break;
 default:await interaction(op,arg,i);
 }
}
document.addEventListener('click',e=>{const k=e.target.closest('[data-act]')?.dataset.act;if(k==='halt'){cancelBatch=true;e.target.textContent='正在停止…'}else if(k)guard(()=>act(k))});
