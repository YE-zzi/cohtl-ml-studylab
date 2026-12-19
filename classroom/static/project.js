'use strict';
let chosenMethod='ridge';
const methodsInfo={
 linear:['先做一条基准线','试试拟合截距和系数非负限制，观察验证 R²。','M10 51L89 9'],
 ridge:['直线如何用上多个条件？','调 alpha，观察各列的系数如何收缩。','M8 53L92 12 M8 41L92 23 M8 34L92 29'],
 knn:['去找条件最相似的实验','调邻居数，看模型参考了哪些训练记录。','M53 31L40 21 M53 31L68 28 M53 31L51 47 M33 31a20 20 0 1 0 40 0a20 20 0 1 0 -40 0'],
 tree:['沿着条件逐步划分','调深度，看一次预测经过几次判断。','M50 6V18H22V33 M50 18H78V33 M22 33H11V50 M22 33H34V50 M78 33H66V50 M78 33H90V50'],
 forest:['多棵树如何得到同一个数？','调树数，看平均预测会不会更稳。','M17 7V16H7V26M17 16H27V26 M50 7V16H40V26M50 16H60V26 M83 7V16H73V26M83 16H93V26 M17 34L50 51L83 34M50 34V51']
};
function diagram(m){
 const pts=m==='ridge'||m==='linear'?[[14,39],[23,46],[37,25],[46,33],[71,15],[88,24]]:m==='knn'?[[13,12],[23,44],[40,21],[68,28],[51,47],[84,15],[91,49],[53,31]]:m==='tree'?[[50,6],[22,33],[78,33],[11,50],[34,50],[66,50],[90,50]]:[[17,7],[50,7],[83,7],[50,51]];
 return `<svg viewBox="0 0 100 60" width="105" height="62" aria-hidden="true"><path d="${methodsInfo[m][2]}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3.5" fill="${i===pts.length-1?'#e59140':'currentColor'}" stroke="white"/>`).join('')}</svg>`
}
function methodGallery(){
 $('#page').innerHTML=`<main class="studySpace"><div class="row"><h1>参数实验室</h1>${btn('project','独立项目','target','outline')}</div>
 <p>选择一种方法开始。五个模型都用相同的 288 条模拟记录，也能导入自己的数据。</p>
 <div class="methodGrid">${Object.entries(models).map(([m,n])=>`<section class="card methodCard"><div class="row"><div><h2>${n}</h2><span>${classes[m]}</span></div>${diagram(m)}</div><h3>${methodsInfo[m][0]}</h3><p>${methodsInfo[m][1]}</p><div class="row">${btn('go-'+(m==='linear'?4:6+Object.keys(models).indexOf(m)*3),'从代码学起','code','link')}${btn('pickModel-'+m,'动手调参'+ic('right'),'','primary')}</div></section>`).join('')}</div>
 <div class="row"><small>单参曲线　·　同条件对比　·　特征影响　·　新来源检验</small>${btn('upload','导入自己的表','up','outline')}</div></main>`;
}
const projectTasks=['选出可用输入','单参试三档','比较并选模型','去掉一列复跑','检验新来源'];
function practiceBank(){state.practice??={};return state.practice}
let recentProbe=null;
function setupKey(c=cfg){return JSON.stringify([c.model,c.features,Object.entries(c.params).sort()])}
function scopeKey(){return JSON.stringify(cfg.features)}
function trialData(){
 const p=practiceBank();p.series??={};
 return p.series[scopeKey()]??={tested:{},reviewed:[],compared:[]};
}
function groupDiff(c,key){return JSON.stringify([c.model,Object.entries(c.params).filter(([k])=>k!==key).sort()])}
function recordPractice(r,ext){
 const p=practiceBank(),d=trialData();
 if(ext){
   p.last={stamp:r.stamp,model:cfg.model,features:cfg.features,config:modelLine(cfg),cv:cv.r2,mae:r.mae,r2:r.r2,notice:r.notice};
   p.first??=p.last;return;
 }
 for(const [k,v] of Object.entries(cfg.params)){
  const group=groupDiff(cfg,k);const values=d.tested[group]??=[];
  if(!values.some(old=>sameParam(old,v)))values.push(v)
 }
}
function recordReview(){
 const d=trialData();
 if(pane==='models')d.compared=results.filter(r=>!r.error).map(a=>setupKey(a.c));
 if(pane==='importance'){
  const k=setupKey();if(!d.reviewed.includes(k))d.reviewed.push(k);
  d.impacts??={};d.impacts[k]={feature:results.items[0].feature,drop:results.items[0].drop};
 }
 save();
}
function taskStatus(){
 const d=trialData(),count=Math.max(0,...Object.values(d.tested).map(a=>a.length));
 const flags=[!!cv,count>=3,d.compared.length>=4&&d.compared.includes(setupKey())&&d.choice===setupKey(),d.reviewed.includes(setupKey())&&!!d.probes?.[setupKey()],!!external];
 return {flags,count}
}
function checkPractice(){
 if(cfg.target!=='产油率_pct')throw Error('任务是预测产油率。请在「数据设置」选对应的数值列。');
 if(cfg.group!=='文献来源')throw Error('要预测新论文，请选能把同一文献的全部实验放在一起的分组列。');
 if(cfg.features.includes('分离后油重_g'))throw Error('这次实验还没做，分离后的油重拿不到。用它可以直接倒推出答案，请从输入中删掉这列。');
 if(cfg.features.includes('数据性质'))throw Error('数据性质只是全表统一的模拟标记，无法区分不同实验。请去掉它。');
 if(cfg.features.length<2)throw Error('这次项目练习要求比较多列的影响，至少选两列实验前就能获得的条件。');
}
function practiceStrip(){
 if(!data?.project)return '';
 const {flags,count}=taskStatus();
 return `<div class="projectSteps">${projectTasks.map((v,i)=>`<span class="${flags[i]?'met':''}">${flags[i]?ic('check',15):pad(i+1)} ${v}${i===1&&count<3?' '+count+'/3':''}</span>`).join('')}${btn('project','任务说明','book','link')}</div>`;
}
function projectPage(){
 page='project';serial++;renderHeader();window.scrollTo(0,0);
 const p=practiceBank(),active=data?.project;
 $('#page').innerHTML=`<main class="studySpace"><div class="row"><h1>能预测新文献中的产油率吗？</h1><small>独立项目 · 教学模拟</small></div>
 <p>实验还没做。手上有 12 个来源的 240 条记录，每次投入 10 g 干原料。你要为另外 3 个来源选一个模型。</p>
 <section class="card projectCard"><h2>一次完整的建模实验</h2>
 <ol>${[
 ['读表，防止偷看答案','选择目标、分组和至少两列实验前可得的条件。留意哪一列要在实验结束后才知道。'],
 ['自己挑一个参数','保持其他条件相同，选三个不同取值，逐次运行并观察训练和验证分数。自动曲线的候选点只有主动选中才计入记录。'],
 ['用同一批输入对比至少四个模型','打开模型对比，留意各折差异和平均误差。点选你要保留的模型。'],
 ['核对模型依赖哪些条件','在「特征影响」里选一列，先打乱，再去掉它重训。看两种方法对分数的影响。换了输入、模型或参数后要重新核对。'],
 ['选定方案，检验新来源','最后一次性查看留出 45 行的成绩。导出复现包，看看新来源表现与三折验证差多少。']
 ].map(([a,b],i)=>`<li><span>${pad(i+1)}</span><div><b>${a}</b><p>${b}</p></div></li>`).join('')}</ol>
 <div class="row"><a class="link" href="./project/develop.csv" download>下载模拟开发表 CSV</a>${active?btn('lab','继续当前实验','flask','primary'):btn('startProject','开始独立项目','run','primary')}</div>
 ${!active&&data&&!sample()?'<p>切换项目会替换当前工作表，请先保存需要的结果。原始文件不会改变。</p>':''}
 </section>
 ${p.first?`<section class="card projectCard"><h2>本浏览器首次项目检验 · ${models[p.first.model]}</h2><p>验证 R² ${num(p.first.cv,4)}　外部 R² ${num(p.first.r2,4)}　外部 MAE ${num(p.first.mae,3)} 个百分点</p><p>${esc(p.first.notice)} 后续调整只作探索。</p><details><summary>保留的输入与代码</summary><p>${esc(p.first.features.join('、'))}</p><pre>${esc(p.first.config)}</pre></details></section>`:''}
 </main>`
}
async function projectFile(kind){
 const r=await fetch('./project/'+kind+'.csv');
 if(!r.ok)throw Error('项目模拟数据未找到，请检查文件夹。');
 return new File([await r.blob()],'项目模拟_'+(kind==='develop'?'开发':'检验')+'.csv',{type:'text/csv'});
}
async function startProject(){
 const file=await projectFile('develop');
 page='lab';renderHeader();window.scrollTo(0,0);await loadData(file);settings();
}
function projectFreeze(){
 checkPractice();const {flags}=taskStatus();
 const todo=projectTasks.slice(0,4).filter((_,i)=>!flags[i]);
 if(todo.length)throw Error('项目还需要完成「'+todo.join('、')+'」。改变输入后，各步都要用当前选列重新验证。');
 const best=trialData().impacts[setupKey()],test=trialData().probes[setupKey()];
 dialog('检验 3 个新模拟来源',`<pre>${esc(modelLine(cfg))}</pre><p>已选 ${esc(cfg.features.join('、'))}。验证 R² 为 ${num(cv.r2,4)}。</p><p>打乱 ${esc(best.feature)} 的 R² 降幅为 ${num(best.drop,4)}。去掉 ${esc(test.feature)} 重训后的验证 R² 为 ${num(test.score,4)}。检验将使用保留原列的方案。</p><p>${state.practice.first?'已看过这张表，再次检验只供探索。':'看过检验结果后，不再用它选择参数。'}</p><div class="error" id="dlgError"></div>${btn('projectTest','冻结方案并检验 45 行','check','primary')}`)
}
async function testProject(){
 await testData(await projectFile('test'));
 const change=external.r2-cv.r2;
 dialog('新来源上的表现',`<div class="race"><div><strong>三折验证 R²</strong><b>${num(cv.r2,4)}</b></div><div><strong>外部 R²</strong><b>${num(external.r2,4)}</b></div><div><strong>R² 变化</strong><b>${signed(change)}</b></div><div><strong>外部 MAE</strong><b>${num(external.mae,3)}</b></div></div><p>${esc(external.notice)}</p><p>再看「明细」，检查误差最大的实验。下方「复现包」保留本次数据、参数和完整 Python 脚本。</p>${btn('close','查看预测诊断','chart','primary')}`)
}
