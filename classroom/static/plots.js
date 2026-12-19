'use strict';
const activeColor='#078778',warmColor='#d97838',purple='#7b80ca';
function curve(rows,currentValue,interactive=true){
 if(!rows.length)return '';
 const crowded=rows.some((a,i)=>rows.slice(0,i).some(b=>a.score!==b.score&&num(a.score,3)===num(b.score,3)));
 const precision=crowded?5:3;
 const vals=rows.flatMap(r=>[r.score,r.train]).filter(Number.isFinite);
 const low=Math.min(0,...vals),high=Math.max(.1,...vals);
 const step=Math.max(.05,Math.ceil((high-low)*4)/20);
 const min=Math.floor(low/step)*step,max=Math.ceil(high/step)*step;
 const left=84,right=crowded?676:690,topY=24,end=222;
 const x=i=>rows.length===1?(left+right)/2:left+(right-left)*i/(rows.length-1);
 const y=a=>end-(a-min)/(max-min)*(end-topY),idx=rows.findIndex(a=>a.value===currentValue);
 let html=`<svg class="trend" viewBox="0 0 730 264" role="group" aria-label="候选值的训练和验证 R² 对比">
 <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#1eac96" stop-opacity=".14"/><stop offset="1" stop-color="#1eac96" stop-opacity="0"/></linearGradient></defs>`;
 for(let j=0;j<=Math.round((max-min)/step);j++){
  const a=min+j*step;html+=`<path d="M${left},${y(a)}H${right}" stroke="${Math.abs(a)<1e-8?'#a8b7c9':'#e4e9ed'}" stroke-dasharray="${Math.abs(a)<1e-8?'none':'4 4'}"/><text x="${left-11}" y="${y(a)+4}" text-anchor="end">${num(Math.abs(a)<1e-8?0:a,2)}</text>`
 }
 if(idx>=0)html+=`<path d="M${x(idx)},${topY}V${end}" stroke="${activeColor}" stroke-dasharray="3 5" opacity=".55"/>`;
 for(const [k,color] of [['train',purple],['score',activeColor]]){
  const line=rows.map((a,i)=>a[k]==null?'':`${i&&rows[i-1][k]!=null?'L':'M'}${x(i)},${y(a[k])}`).join('');
  if(k==='score')html+=`<path d="${line}L${right},${end}H${left}Z" fill="url(#area)"/>`;
  html+=`<path d="${line}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${k==='train'?2:3}" stroke-dasharray="${k==='train'?'7 6':'none'}"/>`;
 }
 rows.forEach((a,i)=>{
  const selected=idx===i,px=x(i),py=y(a.score),label=valText(a.value);
  const tick=String(label).length>10?'候选 '+(i+1):label;
  const msg=label+'　训练 R² '+num(a.train,5)+'　验证 R² '+num(a.score,5);
  html+=`<g ${interactive?'role="button" tabindex="0" data-act="point-'+i+'"':''} aria-label="${esc(msg)}"><title>${esc(msg)}</title>
  <rect x="${px-23}" y="12" width="46" height="245" fill="transparent"/>
  ${a.train==null?'':`<circle cx="${px}" cy="${y(a.train)}" r="4" fill="white" stroke="${purple}" stroke-width="2"/>`}
  <circle cx="${px}" cy="${py}" r="${selected?7.5:5}" stroke="white" stroke-width="2" fill="${activeColor}"/>
  ${selected?`<circle cx="${px}" cy="${py}" r="10" fill="none" stroke="${activeColor}" opacity=".55"/>`:''}
  <text x="${px+(i===0?8:0)}" y="${py+(py<39||a.train!=null&&y(a.train)<py&&py-y(a.train)<32&&py<end-24?23:-15)}" class="dotlabel" ${crowded&&rows.length>=8?'style="font-size:11px"':''} text-anchor="middle">${num(a.score,precision)}</text>
  ${selected?`<rect x="${px-24}" y="232" width="48" height="25" rx="6" fill="#d9f4ec"/>`:''}
  <text x="${px}" y="249" text-anchor="middle" class="${selected?'tickOn':''}">${esc(tick)}</text></g>`;
 });
 return `<div class="chartLegend"><span><i></i>验证 R²</span><span><i></i>训练 R²</span>${interactive?'<small>点击圆点切换配置</small>':''}</div><div class="trendBox">${html}</svg></div>`;
}
const levels=arr=>arr.map(r=>r.score);
function sweepUI(){
 const r=results,best=Math.max(...levels(r)),winners=r.filter(x=>Math.abs(x.score-best)<1e-8),span=best-Math.min(...levels(r));
 const close=r.filter(x=>best-x.score<.001).length>1&&span>=.001;let desc=r.length<2?'可用训练行数不足，只能计算一个取值。':span<.00001?'本次取值范围内，验证 R² 持平。':`${spec[key][0]}取 <b>${winners.map(a=>valText(a.value)).join('、')}</b> 时验证 R² 最高 <b>${num(best,3)}</b>，最高与最低相差 <b>${num(span,3)}</b>。${close?'最高的几个分数差不到 0.001。':''}`;
 const first=winners[0],last=r.at(-1);
 if(span>=.001&&r.every(a=>typeof a.value==='number')&&spec[key][1]!=null&&last!==first&&last.train!=null&&first.train!=null&&last.train-first.train>=.005){
   const drop=best-last.score;
   desc=`${spec[key][0]}取 <b>${valText(first.value)}</b> 时验证 R² 最高 <b>${num(best,3)}</b>。增至 ${valText(last.value)} 后，训练 R² 上升 ${num(last.train-first.train,3)}，验证 R² ${drop<.001?'几乎没变。':'下降 '+num(drop,3)+'，留意过拟合。'}`;
 }
 return `${curve(r,cfg.params[key])}<div class="captionX">${spec[key][0]} · ${key}（候选值等距排列）</div>
 <div class="insightLine">${ic('hint',18)}<span>${desc}</span></div>
 <details class="checks"><summary>参数含义与逐折分数</summary><p>${ParamCatalog[cfg.model][key].help} 只改这一项，其他参数固定。候选分数来自开发集，不代表新数据上的最高成绩。</p>
 ${tablesHTML([spec[key][0],'训练 R²','验证 R²','第 1 折','第 2 折','第 3 折','MAE'],r.map(a=>[valText(a.value),...([a.train,a.score,...a.folds,a.mae].map(v=>num(v,4)))]))}</details>`;
}
function rankUI(){
 const max=Math.max(.001,...results.map(r=>r.span));
 return `<div class="row compact"><h3>各参数的验证 R² 极差</h3>${btn('panel-sweep','返回曲线','left','link')}</div>
 <div class="rankList">${results.map(r=>`<button data-act="focus-${r.k}"><span>${spec[r.k][0]}<small>${r.items.length} 个值</small></span><span class="rangeBar"><i style="width:${r.span/max*100}%"></i></span><b>${num(r.span,4)} ${ic('arrow',14)}</b></button>`).join('')||'当前数据的可用取值不足。'}</div>
 <div class="insightLine">${ic('hint')}最高减最低，只反映所试范围内的变化。点击一行看曲线。</div>${keys().includes('bootstrap')&&enabled().length!==keys().length?'<small>关闭有放回抽样时不能调抽样比例。比较抽样开关时先把抽样量设为 None，并关闭袋外评分。</small>':''}`;
}
function modelsUI(){
 const rows=results.filter(r=>!r.error),best=rows[0]?.score,min=Math.min(0,...rows.map(a=>a.score)),max=Math.max(0,...rows.map(a=>a.score)),width=max-min||1;
 return `<div class="row compact"><h3>同特征、同分组 · 验证 R²</h3>${btn('lineup','逐行对比预测','table','link')}</div><div class="modelList">
 ${results.map((r,i)=>`<button class="modelRow ${r.value===cfg.model?'pick':''}" data-act="selectModel-${i}"><span><b>${models[r.value]}</b><small>${r.value===cfg.model?'当前模型':'切换模型'}</small></span>
 ${r.error?'<span style="grid-column:2/-1">'+esc(r.error)+'</span>':`<span class="rangeBar"><u style="left:${-min/width*100}%"></u><i style="left:${(Math.min(r.score,0)-min)/width*100}%;width:${Math.abs(r.score)/width*100}%;background:${r.score<0?warmColor:r.value===cfg.model?activeColor:'#8db8b3'}"></i></span><b>${num(r.score,3)}</b><small>MAE ${num(r.mae,2)}</small>`}</button>`).join('')}</div>
 <div class="insightLine">${ic('hint')}<span>${why[cfg.model]} ${!cv?'当前邻居数过大，先比较其余模型。':best===cv.r2?'当前配置的验证 R² 最高。':'当前配置比最高验证 R² 低 '+num(best-cv.r2,3)+'。'}</span></div>
 <details class="checks"><summary>各模型的原理与参数</summary>${results.map(r=>`<h3>${models[r.value]}</h3><p>${why[r.value]}</p><pre>${esc(modelLine(r.c))}</pre>`).join('')}<p>每个模型使用本次为它保留的参数。比较结果只适用于这几组配置。</p></details>
 <details class="checks"><summary>逐折比较</summary>${tablesHTML(['模型','训练 R²','验证 R²','第 1 折','第 2 折','第 3 折','RMSE'],rows.map(r=>[models[r.value],...[r.train,r.score,...r.folds,r.rmse].map(v=>num(v,4))]))}</details>`;
}
function compareRow(idx=null){
 const rows=results.filter(r=>!r.error).map(r=>({model:r.value,points:memo.get(cacheKey(r.c))?.points}));
 if(rows.some(r=>!r.points))throw Error('模型结果已过期，请重新对比。');
 const group=rows[0].points;
 const spread=i=>{const p=rows.map(r=>r.points[i].pred);return Math.max(...p)-Math.min(...p)};
 if(idx===null)idx=group.reduce((best,p,i)=>spread(i)>spread(best)?i:best,0);
 idx=Math.max(0,Math.min(group.length-1,Math.round(idx)));
 const point=group[idx],base=point.y,records=rows.map(r=>({...r.points[idx],model:r.model})),scale=Math.max(.001,...records.map(r=>Math.abs(r.pred-base)));
 dialog('同一条记录，谁预测得更准？',`<div class="row"><label>数据行（1–${group.length}）<input type="number" id="caseRow" value="${idx+1}" min="1" max="${group.length}"></label>${btn('widest','找分歧最大的一行','target','link')}</div>
 <div class="row"><b>记录值 ${num(base,3)}</b><small>第 ${point.fold} 折 · ${esc(point.group)}</small></div>
 <div class="row errorKey"><span>← 低估</span>预测偏差<span>高估 →</span></div>
 ${records.map(a=>`<div class="impactRow"><span>${models[a.model]}<small style="display:block">预测 ${num(a.pred,3)}</small></span><span class="rangeBar"><u style="left:50%"></u><i style="background:${a.pred<base?purple:warmColor};left:${50+Math.min(a.pred-base,0)*50/scale}%;width:${Math.abs(a.pred-base)*50/scale}%"></i></span><b>${signed(a.pred-base)}</b></div>`).join('')}
 <div class="insightLine">这条记录的预测相差 ${num(spread(idx),3)}。单行预测最接近的模型，整表 R² 未必最高。</div>`);
 $('#caseRow').onchange=e=>compareRow(Number(e.target.value)-1);
}
function featuresUI(){
 const rows=results.items,lo=Math.min(0,...rows.map(a=>a.drop-a.sd)),hi=Math.max(0,...rows.map(a=>a.drop+a.sd)),range=hi-lo||1,p=v=>100*(v-lo)/range;
 const tied=rows.filter(v=>Math.abs(v.drop-rows[0].drop)<1e-6);
 return `<div class="row compact"><h3>打乱一列后，验证 R² 下降多少？</h3><small>每列 ${results.repeats} 次</small></div>
 <div class="impactList">${rows.map(a=>`<div class="impactRow"><span title="${esc(a.feature)}">${esc(label(a.feature))}</span><span class="rangeBar"><u style="left:${p(0)}%"></u>
 <i style="left:${p(Math.min(a.drop,0))}%;width:${Math.abs(a.drop)/range*100}%;background:${a.drop<0?warmColor:activeColor}"></i>
 <span class="whisk" style="left:${p(a.drop-a.sd)}%;width:${2*a.sd/range*100}%"></span></span><b>${signed(a.drop)} <small>± ${num(a.sd,3)}</small></b></div>`).join('')}</div>
 <div class="insightLine">${ic('hint')}<span>${rows[0].drop>0?`打乱 <b>${tied.map(a=>esc(label(a.feature))).join('、')}</b> 后降幅最大。`:'本轮没有正降幅。'}反映当前模型的依赖程度，不能证明因果。</span></div>
 <details class="checks"><summary>误差线、负值与 5 次明细</summary><p>只打乱各验证折中的一列，模型保持不变。显示原验证 R² 减去打乱后的 R²，误差线表示 5 次结果的 ±1 个标准差。负数表示打乱后分数上升。相关特征可能互相替代。</p>
 ${tablesHTML(['特征','平均降幅','标准差','第 1 次','第 2 次','第 3 次','第 4 次','第 5 次'],rows.map(a=>[a.feature,...[a.drop,a.sd,...a.values].map(v=>num(v,4))]))}</details>`
}
function diagnostics(){
 const r=external||cv;
 return `${external?`<div class="warning">${esc(r.notice)} 开发 R² ${num(cv.r2,3)}。</div>`:''}
 <div class="tabs subTabs">${[['pair','预测对照'],['resid','残差'],['folds','分组'],['rows','明细']].map(([k,t])=>btn('chart-'+k,t,'',chart===k?'chosen':'')).join('')}</div>
 ${chart==='folds'?tablesHTML(['折','训练行','评估行','R²','MAE','留出来源'],r.folds.map(a=>[a.fold,a.train_n,a.val_n,num(a.r2,3),num(a.mae,3),a.groups.join('、')])):chart==='rows'?tablesHTML(['数据行','来源','记录值','预测值','残差','折'],r.points.slice().sort((a,b)=>Math.abs(b.pred-b.y)-Math.abs(a.pred-a.y)).map(a=>[a.row,a.group,num(a.y,3),num(a.pred,3),num(a.pred-a.y,3),a.fold])):`<div class="plotbox"><div class="muted">纵轴 · ${chart==='pair'?'预测值，越靠近橙线越准':'预测减记录，正值代表高估'}</div>${plot(r.points,chart)}<div class="axis">横轴 · 记录值</div></div>`}`;
}
async function setKey(k){
 parseEditor();
 if(k==='bootstrap'&&!enabled().includes(k))throw Error('比较抽样开关前，要将每棵树抽样量设为 None 并关闭袋外评分。');
 if(!enabled().includes(k))throw Error('该设置现在不可用，请先检查抽样选项。');
 key=k;pane='sweep';invalidate();paintControls();await runView(false)
}
function exportSeries(){
 const payload={time:now(),scope:'开发集 · 按来源三折，汇总全部折外预测，不使用外部测试表',digest:data.id,simulated:data.simulated,config:cfg,mode:pane,parameter:pane==='sweep'?key:undefined,trial_seed:trialSeed,result:results,folds:cv.folds};
 saveFile('知行_'+(panels[pane]||'参数影响')+'.json',new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
}
async function interaction(op,arg,i){
 switch(op){
 case 'lineup':case 'widest':compareRow();break;
 case 'settings':parseEditor();settings();break;
 case 'setData':{
  const y=$('#target').value,g=$('#group').value;if(!y||!g||y===g)throw Error('请分别选择目标与分组，两列不能相同。');
  cfg.target=y;cfg.group=g;cfg.features=cfg.features.filter(t=>t!==y&&t!==g);invalidate();labPage();inputPicker();break
 }
 case 'cv':await runView(true);if(innerWidth<=940)$('#analysis').scrollIntoView({block:'start'});break;
 case 'sliders':case 'python':parseEditor();editorMode=op==='python';paintControls();break;
 case 'resetParams':cfg.params=Pro.start(cfg.model);bank[cfg.model]={...cfg.params};invalidate();labPage();break;
 case 'panel':case 'rank':{
  parseEditor();pane=op==='rank'?'rank':arg;invalidate();paintControls();await runView(false);break
 }
 case 'focus':await setKey(arg);break;
 case 'point':case 'selectModel':{
  const row=results[i];if(!row||row.error)throw Error(row?.error||'请检查该模型的设置。');
  cfg=structuredClone(row.c);bank[cfg.model]={...cfg.params};if(!enabled().includes(key))key=enabled()[0];
  cv=await compute(cfg);saveRun(cv,false);
  if(op==='selectModel'&&data.project){trialData().choice=setupKey();save()}
  labPage();break
 }
 case 'gridEdit':parseEditor();gridDialog();break;
 case 'resetGrid':delete customGrid[cfg.model+':'+key];$('#dialog').close();await runView();break;
 case 'applyGrid':{
  const list=[...new Set($('#grid').value.trim().split(/[，,\s]+/).filter(Boolean).map(v=>{
   const q=Pro.parse('model = '+classes[cfg.model]+'('+key+'='+v+')',cfg.model);
   return normalize(key,q.p[key])
  }))];
  if(list.length<2||list.length>10)throw Error('请输入 2–10 个不同数值。');
  customGrid[cfg.model+':'+key]=list;$('#dialog').close();await runView();break
 }
 case 'rHelp':dialog('怎样看 R²',`<p>1 表示完全预测正确，0 表示与直接猜这批记录的平均值相当，负值表示还不如这个参照。</p><p>例如，直接猜平均值的误差平方和是 100，模型把它降到 40，那么 R² = 1 − 40 ÷ 100 = 0.60。它不能理解为猜对了 60% 的记录。</p><p>课堂使用固定的验证来源。实验室把三折的验证预测合并后算一次验证 R²，训练 R² 用各折训练结果计算。均值基准用各自的训练均值预测，所以不一定等于 0。</p><p>如果训练分数升高、验证分数下降，要警惕过拟合。MAE 和 RMSE 越低越好，单位与目标相同。产率误差用百分点表示。</p>`);break;
 case 'series':exportSeries();break;
 }
}
document.addEventListener('keydown',e=>{const el=e.target.closest('svg [data-act]');if(el&&['Enter',' '].includes(e.key)){e.preventDefault();guard(()=>act(el.dataset.act))}});
async function routeFromAddress(){
 if(pending){setTimeout(routeFromAddress,100);return}
 $('#dialog').close();
 const hash=location.hash,lesson=/^#class\/(\d+)$/.exec(hash);
 const test=/^#test\/(\d+)$/.exec(hash);
 const writing=/^#write(?:\/(\d+))?$/.exec(hash);
 if(writing||!hash){Writing.open(+writing?.[1]||undefined);return}
 if(test&&+test[1]>=3&&+test[1]<=lessons.length){
  history.replaceState(null,'','#class');go(+test[1]-1);TransferTest.open(+test[1])
 }else if(hash==='#blocks')blockHome();
 else if(hash==='#lab')await guard(openLab);
 else if(hash==='#project')projectPage();
 else if(hash==='#records')records(state.lab.length?'lab':'class');
 else if(hash==='#class/build'){
  if(page!=='class'||slot<0||!$('.lessonMain')){
   history.replaceState(null,'','#class');go();history.replaceState(null,'','#class/build')
  }
  if(!isKit())connectBlocks(false)
 }else{
  if(hash!=='#class')history.replaceState(null,'','#class');
  if(lesson&&+lesson[1]>=1&&+lesson[1]<=lessons.length)go(+lesson[1]-1);
  else if(state.preferWriting)go();else returnClass()
 }
}
window.addEventListener('hashchange',routeFromAddress);
routeFromAddress();
