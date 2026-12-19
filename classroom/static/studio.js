'use strict';
// 参数元数据与训练端范围一致。第五项为默认单参候选值。
const spec={};
for(const model of Object.values(ParamCatalog)){
 for(const [k,d] of Object.entries(model)){
  const numerical=!['bool','enum','list','dict'].includes(d.type);
  spec[k]=[d.label,numerical?d.min:null,d.max,d.type==='int'?1:'any',d.sweep||[],d.help]
 }
}
const why={linear:'线性回归用一组系数预测连续数值，可以作为无惩罚的比较基准。',tree:'一棵树逐层切分，落在同一片叶子的记录得到相同预测。',forest:'多棵树各自预测后取平均，减少对单棵树的依赖。',ridge:'用加权求和表示线性关系，用正则化约束系数。',knn:'寻找条件最相似的训练记录，按邻居的答案预测。'};
const panels={sweep:'参数曲线',models:'模型对比',importance:'特征影响',diagnose:'预测诊断'};
const valText=v=>v===null?'None':v==='int:1'?'1 列或样本':v===1&&['max_features','max_samples','min_samples_split'].includes(key)?'1.0':typeof v==='string'&&v!=='uniform'&&v!=='distance'?Pro.enumLabel(v):typeof v==='boolean'?(v?'开启':'关闭'):v==='uniform'?'等权':v==='distance'?'距离加权':String(v);
const signed=v=>v==null?'—':(v>0?'+':'')+(v&&Math.abs(v)<0.000005?v.toExponential(2):num(v,v&&Math.abs(v)<0.001?5:3));
const label=k=>sample()?names[k]||k:k;
const keys=()=>Pro.fields(cfg.model);
let pane='sweep',key='max_depth',editorMode=false,cancelBatch=false,results=null,memo=new Map(),bank={},customGrid={};
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let trialSeed=randomSeed(),excluded=[];
const job=document.createElement('div');job.id='working';job.hidden=true;document.body.append(job);
function resetLab(seed){
 trialSeed=seed??randomSeed();memo.clear();bank=Object.fromEntries(Object.keys(models).map(m=>[m,Pro.start(m)]));
 bank[cfg.model]=structuredClone(cfg.params);
 editorMode=false;pane='sweep';key=keys().includes('max_depth')?'max_depth':enabled()[0];customGrid={};invalidate()
}
function invalidate(){cv=null;external=null;results=null;excluded=[];chart='pair';if(!enabled().includes(key))key=enabled()[0]}
function enabled(){
 const p=cfg.params,m=cfg.model;
 return keys().filter(k=>{
  if(!trials(m,k).length)return false;
  if(k==='bootstrap')return p.max_samples===null&&!p.oob_score;
  if(k==='max_samples')return !!p.bootstrap;
  if(k==='p')return p.metric==='minkowski'&&p.metric_params?.p==null;
  if(k==='metric')return !p.metric_params||!Object.keys(p.metric_params).length;
  if(k==='positive'&&m==='ridge')return p.solver==='auto';
  if(k==='solver'&&p.positive&&p.solver==='lbfgs')return false;
  return true
 })
}
function trials(m,k){
 const d=ParamCatalog[m][k];
 if(d.sweep)return d.sweep;
 if(k==='metric')return ['minkowski','euclidean','manhattan','chebyshev','cosine'];
 if(k==='solver'&&cfg.params.positive)return ['auto','lbfgs'];
 if(k==='solver')return d.choices.filter(t=>t!=='lbfgs');
 if(d.type==='enum')return d.choices;
 if(k==='tol')return [1e-8,1e-6,.0001,.001,.01];
 if(k==='max_iter')return [50,200,500,1000];
 if(k==='leaf_size')return [5,10,20,30,50,100];
 return []
}
function normalize(k,v){return Pro.validate(cfg.model,k,v)}
function parseEditor(){
 if(!$('#params'))return;
 const before=cfg.params,{p}=Pro.parse($('#params').value.trim(),cfg.model);
 Pro.check(cfg.model,p);
 const changed=keys().filter(k=>!sameParam(p[k],before[k]));
 cfg.params=p;bank[cfg.model]=structuredClone(p);
 if(pane==='sweep'&&changed.length===1&&enabled().includes(changed[0]))key=changed[0];
 if(!enabled().includes(key))key=enabled()[0]
}
function control(k){
 const d=ParamCatalog[cfg.model][k],v=cfg.params[k],active=enabled().includes(k);
 const alt=v===null||typeof v==='string'&&d.type!=='enum'||Array.isArray(v)||['leaf','split','samples','features'].includes(d.type)&&v===1&&k!=='min_samples_leaf'&&k!=='max_features'||k==='max_features'&&v>1;
 const vals=d.type==='bool'?[true,false]:d.type==='enum'?d.choices:null;
 const upper={alpha:1000,max_depth:24,n_neighbors:50,min_samples_leaf:30,min_samples_split:40,n_estimators:300,max_features:1,p:8,tol:.001}[k]??d.max;
 const isFraction=['features','split','leaf','samples'].includes(d.type)&&Pro.modeFor(d,v)==='ratio';
 const step=isFraction?0.001:k==='alpha'?0.001:k==='tol'?0.000001:k==='p'?0.1:1;
 const lo=isFraction?0.001:d.min,hi=Math.max(Number(v)||0,isFraction?1:upper);
 const caption=d.label+(isFraction?' · 比例':k==='max_features'&&(v==='int:1'||v>1)?' · 列数':'');
 const head=active?`<button class="dialname" data-act="focus-${k}" title="查看此参数的曲线">${caption}${ic('chart',14)}</button>`:`<span>${caption}</span>`;
 const input=alt?Pro.command('open',Pro.python(k,v),'link','edit'):vals?`<select data-key="${k}" aria-label="${caption}">${vals.map(a=>`<option value="${a}" ${v===a?'selected':''}>${Pro.enumLabel(a)}</option>`).join('')}</select>`:
 `<input type="number" data-key="${k}" min="${lo}" max="${isFraction?1:d.max}" step="any" value="${v}" aria-label="${caption}">`;
 return `<div class="dial ${key===k&&pane==='sweep'?'focusdial':''}" data-dial="${k}"><div class="row">${head}${input}</div>
 ${alt||vals?'':`<input type="range" aria-label="${caption}滑块" data-slider="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}">`}</div>`
}
function knobs(){
 const m=cfg.model,saved=Pro.mine(m),other=keys().filter(k=>!sameParam(cfg.params[k],Pro.base(m)[k]));
 return `<div class="proLab"><div class="row">${Pro.command('open','全参数 · '+keys().length+' 项','openPro','layers')}<span>${other.length} 项与库默认不同</span></div>
 <div class="proTools">${Pro.command('fastSave','设为我的默认','link','save')}${Pro.command('useDefault',saved?'恢复我的默认':'恢复教学预设','link','reset')}</div></div>
 <div class="row"><div class="mode">${btn('sliders','常用参数','',editorMode?'':'on')}${btn('python','Python','code',editorMode?'on':'')}</div><small>${saved?'已保存默认':'本次设置'}</small></div>
 ${editorMode?`<textarea id="params" rows="11" wrap="off" spellcheck="false" aria-label="Python 模型参数">${esc(modelLine(cfg))}</textarea>`:Pro.quick[m].map(control).join('')}
 ${btn('cv','运行实验','run','primary fill')}<div class="error" id="labError" role="alert"></div>`;
}
function bindControls(){
 if($('#params'))$('#params').oninput=()=>{invalidate();try{parseEditor();$('#labError').textContent=''}catch(e){$('#labError').textContent=e.message}labResults()};
 all('[data-slider]').forEach(s=>s.oninput=()=>{
  const n=$('[data-key="'+s.dataset.slider+'"]');n.value=s.value;n.dispatchEvent(new Event('input'))
 });
 all('[data-key]').forEach(el=>el.oninput=()=>{
  const k=el.dataset.key,d=ParamCatalog[cfg.model][k];
  const v=d.type==='bool'?el.value==='true':d.type==='enum'?el.value:el.value===''?NaN:Number(el.value);
  cfg.params[k]=v;bank[cfg.model]=structuredClone(cfg.params);
  if(enabled().includes(k)&&pane==='sweep')key=k;
  invalidate();$('#labError').textContent='';
  try{Pro.check(cfg.model,cfg.params)}catch(e){$('#labError').textContent=e.message}
  const s=$('[data-slider="'+k+'"]');if(s&&Number.isFinite(v))s.value=v;
  all('.dial').forEach(n=>n.classList.toggle('focusdial',pane==='sweep'&&n.dataset.dial===key));
  $('.proLab .row span').textContent=keys().filter(j=>!sameParam(cfg.params[j],Pro.base(cfg.model)[j])).length+' 项与库默认不同';
  labResults()
 })
}
function paintControls(){$('#knobs').innerHTML=knobs();bindControls()}
function labPage(){
 $('#page').innerHTML=`<main class="studio"><div class="studioHead"><h1>参数实验室</h1><div class="actions">
 ${btn('preview',esc(uploadName)+' · '+data.rows+' 行','table','fileBtn')}${sample()?'':btn('sample','模拟 A 表','layers','outline')}${btn('upload','导入数据','up','outline')}</div></div>
 <div id="stageBar">${practiceStrip()}</div><div class="gridStudio">
 <section class="card config"><div class="row"><h2>模型设置</h2>${btn('settings','数据设置','layers','link')}</div>
 <select id="algorithm" aria-label="回归模型">${options(cfg.model,Object.entries(models))}</select>
 <div class="inputSummary">${btn('settings',esc(cfg.target?label(cfg.target):'选择目标')+' · '+esc(cfg.group?label(cfg.group)+'分组':'选择分组'),'','link')}${btn('features',cfg.features.length+' 个特征'+ic('arrow',14),'','link')}</div>
 <div id="knobs">${knobs()}</div></section>
 <div class="studioWork"><section class="card canvas"><div id="analysis"></div><div id="outcomes"></div></section><div id="labLog"></div></div>
 </div></main>`;
 $('#algorithm').onchange=async e=>{
  if(pending)return;
  try{parseEditor();Pro.check(cfg.model,cfg.params)}catch(err){e.target.value=cfg.model;$('#labError').textContent=err.message;return}
  bank[cfg.model]={...cfg.params};cfg.model=e.target.value;cfg.params=structuredClone(bank[cfg.model]);key=keys().includes('max_depth')?'max_depth':enabled()[0];invalidate();labPage();
  if(sample())await guard(()=>runView(false))
 };
 bindControls();labResults()
}
function settings(){
 const c=data.columns,disp=t=>[t.name,label(t.name)+(label(t.name)!==t.name?' · '+t.name:'')];
 dialog('数据设置',`<div class="row"><b>${esc(uploadName)} · ${data.rows} 行</b><small>按来源三折</small></div>
 <label>预测目标<select id="target">${options(cfg.target,c.filter(t=>t.kind==='num'&&!t.identifier).map(disp),'请选择数值列')}</select></label>
 <label>分组依据<select id="group">${options(cfg.group,c.map(t=>[t.name,label(t.name)+'（'+t.unique+' 组）']),'选择论文或批次列')}</select></label>
 <p>同一来源只进入一个验证折，避免用相似记录抬高分数。</p><div class="error" id="dlgError"></div>
 <div class="actions">${btn('setData','下一步，选特征','right','primary')}</div>`)
}
function gridFor(k,conf=cfg){
 const v=conf.params[k],grid=customGrid[conf.model+':'+k]||trials(conf.model,k);
 let vals=Array.from(new Set([...grid,v]));
 if(spec[k][1]!=null)vals.sort((a,b)=>typeof a==='number'&&typeof b==='number'?a-b:0);return vals
}
function gridDialog(){
 dialog('设定对照值',`<label>${spec[key][0]} · ${key}<input id="grid" type="text" value="${esc(gridFor(key).map(v=>Pro.python(key,v)).join(', '))}"></label>
 <p>用逗号分隔，填入 2 至 10 个不同的数。当前值会保留。</p><div id="dlgError" class="error"></div><div class="actions">${btn('resetGrid','恢复建议值','','outline')}${btn('applyGrid','运行对照','run','primary')}</div>`)
}
function progress(title){
 job.hidden=false;job.innerHTML=`<span>${ic('chart')}${esc(title)}</span>${btn('halt','停止','','outline')}`;
}
const cacheKey=c=>JSON.stringify([trialSeed,c]);
async function compute(c){
 if(cancelBatch)throw Error('已停止本轮分析。');
 const k=cacheKey(c);
 if(!memo.has(k)){
  const r=await api('cv',{token:data.token,cfg:c,trial_seed:trialSeed});
  memo.set(k,r);while(memo.size>64)memo.delete(memo.keys().next().value)
 }
 if(cancelBatch)throw Error('已停止本轮分析。');const row=memo.get(k);memo.delete(k);memo.set(k,row);return row
}
async function refreshToken(){
 if(!cv)throw Error('请先运行当前配置。');
 cv=await api('cv',{token:data.token,cfg,trial_seed:trialSeed});memo.set(cacheKey(cfg),cv);
}
function summary(c,r,value){return {c,value,train:r.train_r2,score:r.r2,mae:r.mae,rmse:r.rmse,folds:r.folds.map(f=>f.r2)}}
async function scanOne(k,caption){
 const values=gridFor(k),rows=[];
 for(const v of values){
  const c=structuredClone(cfg);c.params[k]=v;
  if(k==='n_neighbors'&&v>Math.min(...cv.folds.map(f=>f.train_n)))continue;
  progress(caption+' · '+(rows.length+1)+' / '+values.length);
  try{rows.push(summary(c,await compute(c),v))}catch(e){
   if(cancelBatch||sameParam(v,cfg.params[k])||!e.validation)throw e;
   excluded.push(spec[k][0]+' '+valText(v)+' · '+e.message)
  }
 }
 return rows;
}
async function runView(record=true){
 if(!data)return;
 parseEditor();Pro.check(cfg.model,cfg.params);excluded=[];
 if(record){trialSeed=randomSeed();memo.clear()}
 cv=null;
 if(!cfg.target||!cfg.group){settings();return}
 if(!cfg.features.length){inputPicker();return}
 if(data.project)checkPractice();
 const here=data;cancelBatch=false;external=null;results=null;$('#labError').textContent='';
 try{
  progress('按来源进行三折验证');
  const guide=pane==='models'&&cfg.model==='knn'?await compute({...structuredClone(cfg),model:'tree',params:{...bank.tree}}):null;
  const limit=guide?Math.min(...guide.folds.map(f=>f.train_n)):Infinity;
  cv=guide&&cfg.params.n_neighbors>limit?null:await compute(cfg);
  if(here!==data||page!=='lab')return;
  if(record&&cv)saveRun(cv,false);
  labResults(true);
  if(pane==='sweep'){
    results=await scanOne(key,'只改'+spec[key][0])
  }else if(pane==='models'){
    const rows=[];
    for(const m of Object.keys(models)){
      const c={...structuredClone(cfg),model:m,params:{...bank[m]}};
      progress('对比'+models[m]+' · '+(rows.length+1)+' / '+Object.keys(models).length);
      const maxK=Math.min(...(guide||cv).folds.map(f=>f.train_n));
      if(m==='knn'&&c.params.n_neighbors>maxK){rows.push({value:m,c,error:'请把邻居数调至 '+maxK+' 或更小'});continue}
      try{rows.push(summary(c,await compute(c),m))}catch(e){
       if(cancelBatch||!e.validation)throw e;
       rows.push({value:m,c,error:e.message})
      }
    }
    results=rows.sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity));
  }else if(pane==='importance'){
    progress('逐列打乱验证数据 · 重复 5 次');
    const imp=await api('importance',{token:data.token,cfg,trial_seed:trialSeed});
    if(Math.abs(imp.r2-cv.r2)>1e-8)throw Error('置换与当前分数不一致，请重新运行。');
    results=imp;
  }else if(pane==='rank'){
    const rows=[];let j=0;
    for(const k of enabled()){
     const items=await scanOne(k,++j+' / '+enabled().length+'　'+spec[k][0]);
     if(items.length>=2)rows.push({k,items,span:Math.max(...items.map(r=>r.score))-Math.min(...items.map(r=>r.score))})
    }
    results=rows.sort((a,b)=>b.span-a.span)
  }else results=true;
  if(cancelBatch){results=null;throw Error('本轮分析已停止。')}
  if(data.project&&results)recordReview();
 }finally{job.hidden=true;if(page==='lab')labResults()}
}
function metrics(){
 const r=external||cv;
 const v=r?.r2,gt=r?.train_r2,base=r?.baseline_r2;
 return `<div class="metricStrip"><div><div>${external?'外部':'验证'} R² ${btn('rHelp','','info','micro','aria-label="R² 怎么看"')}</div><b>${num(v,3)}</b>${base==null||v==null?'':`<small class="${v>=base?'pos':'neg'}">比均值基准 ${signed(v-base)}</small>`}</div>
 <div>训练 R²<b>${num(gt,3)}</b></div><div>MAE<b>${num(r?.mae,3)}</b></div><div>RMSE<b>${num(r?.rmse,3)}</b></div></div>`
}
function foldView(selected=0){
 if(cv?.folds?.length!==3||external||!cv.folds[selected])return;
 const groups=cv.folds,focus=groups[selected],p=cfg.params;
 const methods={
  linear:'给每列估一个系数，把每列数值与系数相乘后加起来。'+(p.fit_intercept===false?'这次不加截距。':'再加上学到的起点，就是预测。'),
  ridge:'像线性回归一样为各列学系数，同时用 alpha 限制过大的系数。调大 alpha 时，观察验证分数和训练分数怎样变化。',
  knn:'找出与新记录最相近的 '+p.n_neighbors+' 条训练记录。'+(p.weights==='distance'?'距离越近，答案对预测的影响越大。':'把这些记录的答案取平均，作为预测。'),
  tree:'先找一列和一个分界值，按条件把训练记录分组，让组里的答案更接近。继续细分，新记录沿着相同的判断走到末端得到预测。',
  forest:'每棵树按条件把训练记录逐步分组，学出各组的预测值。'+(p.bootstrap?'每棵树抽取训练记录时允许重复，学到的分组可能不同。':'这次每棵树都用全部训练记录。')+'预测时，把 '+p.n_estimators+' 棵树的结果取平均。'
 };
 dialog('三折验证 · '+models[cfg.model],`<section class="foldGuide">
 <p>按 <b>${esc(label(cfg.group))}</b> 分成三组。同一来源的记录一起进出，每次留出一组验证，其余两组训练。</p>
 <div class="foldTabs">${groups.map((f,i)=>btn('foldView-'+i,'第 '+f.fold+' 折','',i===selected?'primary':'outline','aria-pressed="'+(i===selected)+'"')).join('')}</div>
 <div class="foldBars">${groups.map((f,i)=>`<div class="${i===selected?'heldFold':''}"><b>${i===selected?'验证':'训练'} · ${f.val_n} 行</b><small>${esc(f.groups.slice(0,4).join('、'))}${f.groups.length>4?' 等 '+f.groups.length+' 个来源':''}</small></div>`).join('')}</div>
 <p>第 ${focus.fold} 折用 ${focus.train_n} 行训练，预测另外 ${focus.val_n} 行。验证 R² 为 <b>${num(focus.r2,5)}</b>。三轮过后，每行都有一次留出预测。合并 ${cv.points.length} 行预测和答案，再算总 R²，得到 <b>${num(cv.r2,5)}</b>。</p>
 <h3>${models[cfg.model]}如何做出预测？</h3><p>${esc(methods[cfg.model])}</p>
 <details><summary>标准化的尺度怎么算？</summary><p>每折只用训练行计算各数值列的平均值和标准差。验证行沿用这些数，避免提前偷看验证数据。</p>
 <p>举个小例子。假设训练温度只有 20 和 40 ℃，平均值是 30 ℃。两次偏差为 −10 和 10。把偏差平方取平均，再开平方，标准差就是 10 ℃。</p>
 <p>若验证温度是 35 ℃，标准化后为 (35 − 30) ÷ 10 = 0.5，表示比训练均值高半个标准差。若训练列全相同，除数用 1。这对依赖距离的近邻模型尤其重要。</p></details>
 <details><summary>特征影响大，能说明因果吗？</summary><p>打乱一列后分数下降，说明模型预测时依赖这列。去掉它再训练，能检查其余列能否补上信息。其他因素也可能同时变化，不能仅凭这两次比较断定因果。</p></details></section>`)
}
function resultsEmpty(isRunning){
 return `<div class="waiting">${ic('chart',34)}<b>${isRunning?'正在计算…':!cfg.target?'先选择要预测的列和来源':'用当前设置运行实验'}</b>${isRunning?'':btn(!cfg.target?'settings':'cv',!cfg.target?'选择列':'运行实验','run','primary')}</div>`
}
function labResults(isRunning=false){
 if(!$('#outcomes'))return;
 if($('#stageBar'))$('#stageBar').innerHTML=practiceStrip();
 const tab=pane==='rank'?'sweep':pane;
 $('#analysis').innerHTML=`<div class="tabs panelTabs">${Object.entries(panels).map(([p,t])=>btn('panel-'+p,t,'',tab===p?'chosen':'')).join('')}</div>${metrics()}${cv?.folds?.length===3&&!external?btn('foldView-0','三折怎么轮换？'+models[cfg.model]+'怎么学？','book','link foldLink'):''}`;
 let inner='';
 if(pane==='sweep')inner=`<div class="row compact"><div class="row"><select id="vary" aria-label="观察哪个参数">${options(key,enabled().map(k=>[k,spec[k][0]]))}</select>${spec[key][1]==null?'':btn('gridEdit','改取值','','link')}</div>${enabled().length>1?btn('rank','哪个参数影响大？','chart','link'):''}</div>`;
 if(pane==='diagnose'&&(cv||external))inner+=diagnostics();
 else if(results)inner+=pane==='sweep'?sweepUI():pane==='models'?modelsUI():pane==='importance'?featuresUI():pane==='rank'?rankUI():diagnostics();
 else inner+=resultsEmpty(isRunning);
 if(results&&pane==='models'&&data.project)inner=`<div class="insightLine">${trialData().choice===setupKey()?'已选定'+models[cfg.model]+'。下一步去「特征影响」试着去掉一列。':'对比验证 R² 和 MAE，点一行，选出你要拿去检验的模型。'}</div>`+inner;
 if(results&&pane==='importance'&&cfg.features.length>1)inner+=probeMarkup();
 const extra=data.prior?.[0]==='外部检验'?['此开发表曾用于外部检验，请另留独立来源。']:[];if(data.rows<30)extra.push('训练样本很少，分组结果可能波动很大，先核对各折分数。');
 const r=external||cv;
 if(cv?.folds?.some(f=>f.oob_r2!=null)&&!external)inner+='<div class="proBag">各训练折的袋外 R²　'+cv.folds.map(f=>num(f.oob_r2,4)).join('　/　')+'。模型选择仍参考留出来源的验证 R²。</div>';
 if(excluded.length)inner+='<details class="checks"><summary>跳过 '+excluded.length+' 个不兼容的对照值</summary>'+excluded.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>';
 if(r?.warnings.length||extra.length)inner+=`<details class="checks" ${extra.length||!sample()?'open':''}><summary>数据提醒 · ${extra.length+(r?.warnings.length||0)} 条</summary>${[...extra,...(r?.warnings||[])].map(x=>'<p>'+esc(x)+'</p>').join('')}</details>`;
 $('#outcomes').innerHTML=inner;
 if($('#vary'))$('#vary').onchange=e=>guard(()=>setKey(e.target.value));
 $('#labLog').innerHTML=cv?`<div class="under"><span title="本次随机流种子 ${trialSeed}">${external?'外部检验':esc(label(cfg.group))+' · 三折验证'} · ${r.points.length} 行</span><div class="actions">${results&&pane!=='diagnose'?btn('series','导出对照','down','link'):''}${btn('bundle','复现包','down','link')}${btn('predict','新条件预测','','outline')}${external?btn('backcv','回到验证','left','outline'):btn('final','冻结并检验','check','outline')}</div></div>`:'';
}
