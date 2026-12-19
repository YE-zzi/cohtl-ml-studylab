'use strict';
// 只缓存界面上要比较的小摘要。失去缓存时，用原代码和原随机状态核验后重算，不写成绩。
const codeSize=new ResizeObserver(entries=>{
 for(const {target} of entries)if(target.isConnected)syncOverflow(target)
});
function syncOverflow(ed){
 const pad=ed.closest('.pad');if(!pad)return;
 let bar=pad.parentElement.querySelector('.overflowCode');
 if(!bar){
  codeSize.disconnect();
  bar=document.createElement('div');bar.className='overflowCode';bar.hidden=true;
  bar.innerHTML='<span>部分代码在屏幕外</span><button type="button">← 回行首</button><button type="button">向右看 →</button>';
  pad.after(bar);
  const [left,right]=bar.querySelectorAll('button');
  left.onclick=()=>{ed.scrollLeft=0;sync()};
  right.onclick=()=>{ed.scrollLeft+=Math.max(45,ed.clientWidth*.72);sync()};
  codeSize.observe(ed)
 }
 const max=ed.scrollWidth-ed.clientWidth;
 bar.hidden=max<2;
 if(!bar.hidden){
  const [left,right]=bar.querySelectorAll('button');
  left.disabled=ed.scrollLeft<1;right.disabled=ed.scrollLeft>=max-1;
  bar.querySelector('span').textContent=left.disabled?'长行右侧还有代码':right.disabled?'长行左侧还有代码':'代码两侧均可滚动'
 }
}
const fieldNames={temperature_C:'温度 ℃',biomass_fraction:'生物质占比（0–1）',time_min:'停留时间 min',solids_wt_pct:'固含率 wt%',mix_C_dry_pct:'进料碳 %',mix_H_dry_pct:'进料氢 %',mix_N_dry_pct:'进料氮 %',mix_ash_dry_pct:'进料灰分 %'};
function inputGlossary(){
 return `<details class="inputGloss" ${slot<0||slot>=6?'open':''}><summary>可用输入列 · 点名称复制带引号的 Python 写法</summary><div>${Object.entries(fieldNames).map(([key,title])=>`<button type="button" data-copycolumn="${key}"><span>${title}</span><code>${key}</code></button>`).join('')}</div><small>${slot>=6&&state.solo?.[slot]?'':'例如 cols = ["temperature_C", "time_min"]。'}油产率是答案，不能作为输入。</small></details>`
}
document.addEventListener('click',async e=>{
 const button=e.target.closest?.('[data-copycolumn]');if(!button||!Object.hasOwn(fieldNames,button.dataset.copycolumn))return;
 try{
  await navigator.clipboard.writeText(JSON.stringify(button.dataset.copycolumn));
  const span=button.querySelector('span');span.textContent='已复制，粘贴到方括号里';
  setTimeout(()=>{span.textContent=fieldNames[button.dataset.copycolumn]},2300)
 }catch{
  const range=document.createRange();range.selectNodeContents(button.querySelector('code'));
  const sel=getSelection();sel.removeAllRanges();sel.addRange(range);button.querySelector('span').textContent='按 Ctrl+C，粘贴后加引号'
 }
});
function inputValues(run,values){
 if(!values)return '';
 return run.features.map((f,j)=>(fieldNames[f]||f)+' = '+Number(values[j].toPrecision(7))).join('　')
}
const RunCompare=(()=>{
 const cache=new WeakMap();
 const kinds={Ridge:'岭回归',KNeighborsRegressor:'近邻回归',DecisionTreeRegressor:'决策树',RandomForestRegressor:'随机森林'};
 const caption={alpha:'系数限制',n_neighbors:'邻居数',max_depth:'最大深度',min_samples_leaf:'叶子最少行数',n_estimators:'树数'};
 const intro={Ridge:'alpha',KNeighborsRegressor:'n_neighbors',DecisionTreeRegressor:'max_depth',RandomForestRegressor:'n_estimators'};
 const latestBy=(list,key)=>[...new Map(list.map(row=>[key(row),row])).values()];
 function plan(){
  if(page!=='class'||slot<6||!live?.points?.length||!lessonModels.includes(live.model))return;
  const h=hist().filter(a=>a.model&&a.r2!=null),l=current();
  const last=h.findLast(a=>a.code===live.code&&a.r2===live.r2&&a.trial_seed===live.trial_seed);
  if(!last||varyingSeed(last)&&!l.models)return;
  const exercise=Drill.comparison(last);if(exercise)return exercise;
  let rows=[],key=l.param,mode='param';
  if(l.models){
   if(!l.match(last))return;
   mode='models';rows=l.models.map(name=>h.findLast(a=>a.model===name&&l.match(a))).filter(Boolean)
  }else if(l.pair){
   if(!l.match(last))return;
   mode='columns';rows=l.pair(last,h).filter(Boolean)
  }else if(l.challenge){
   rows=l.rounds(last,h)
  }else if(l.steps){
   if(!l.match(last))return;
   rows=latestBy(controlledHistory(l,last,h),a=>a.params[key])
  }else{
   const previous=h.slice(0,h.lastIndexOf(last)).findLast(a=>a.model===last.model&&!varyingSeed(a)&&otherChanges(a,last).length===1);
   const diff=previous&&otherChanges(previous,last)[0];
   if(slot===20&&diff==='输入列'){mode='columns';rows=[previous,last]}
   else if(slot===20&&!diff){
    mode='models';rows=latestBy(h.filter(a=>lessonModels.includes(a.model)&&a.features.join()===last.features.join()),a=>a.model);
   }else{
    key=slot===20?diff:intro[last.model];
    if(!key)return;
    rows=latestBy(h.filter(a=>!varyingSeed(a)&&!otherChanges(last,a,key).length),a=>effectiveOption(a,key))
   }
  }
  if(rows.length<2)return;
  if(mode==='param')rows.sort((a,b)=>Number(effectiveOption(a,key))-Number(effectiveOption(b,key)));
  const best=rows.reduce((a,b)=>a.r2>=b.r2?a:b),worst=rows.reduce((a,b)=>a.r2<=b.r2?a:b);
  return {last,rows,key,mode,best,worst}
 }
 function wording(row,info){
  if(info.mode==='models')return kinds[row.model];
  if(info.mode==='columns')return row.features.map(f=>names[f]||f).join(' + ');
  const x=effectiveOption(row,info.key);
  return (caption[info.key]||info.key)+' '+(x===null?'None':x==='int:1'?'1 列':typeof x==='object'?JSON.stringify(x):String(x))
 }
 function compact(trace){
  if(!trace)return '';
  if(trace.kind==='knn'){
   const n=trace.neighbors;
   const ties=n.filter(a=>Math.abs(a.distance-n[0].distance)<1e-12).length;
   const close=ties>1?'所选邻居里有 '+ties+' 条并列最近，训练第 '+n[0].row+' 条是其中之一':'选中的最近邻是训练第 '+n[0].row+' 条';
   return '用 '+n.length+' 条邻居，最远距离 '+num(n.at(-1).distance,3)+'。'+close+'，权重 '+num(n[0].weight*100,1)+'%。'
  }
  if(trace.kind==='tree'){
   const first=trace.steps[0];
   const pivot=first?(names[first.feature]||first.feature)+(first.left?' ≤ ':' > ')+num(first.threshold,3)+'。':'没有分支。';
   return '经过 '+trace.steps.length+' 次判断，叶子里有 '+trace.leaf_n+' 条训练记录。'+(first?'第一步看'+pivot:'')
  }
  if(trace.kind==='forest'){
   const v=trace.votes;
   return v.length+' 棵树取平均。各树预测从 '+num(Math.min(...v),2)+' 到 '+num(Math.max(...v),2)+'。'
  }
  if(trace.kind==='ridge'){
   const terms=trace.terms.map(a=>({...a,amount:a.z*a.coef}));
   const top=terms.reduce((a,b)=>Math.abs(a.amount)>Math.abs(b.amount)?a:b);
   return '从截距 '+num(trace.intercept,2)+' 加上各列贡献。这一行贡献绝对值最大的列为'+(names[top.feature]||top.feature)+'（'+signed(top.amount)+'）。'
  }
  return ''
 }
 function remember(item,result){
  if(!result.trace?.length||!lessonModels.includes(result.model))return;
  cache.set(item,result.points.map((p,j)=>({pred:p.pred,inputs:result.selected_inputs?.[j],how:compact(result.trace[j])})))
 }
 function badge(){
  const info=plan();
  if(!info)return '';
  const {rows,best,worst,mode,key}=info;
  const d=best.r2-worst.r2;
  const desc=mode==='models'?rows.length+' 个模型':mode==='columns'?rows.length+' 组输入':(caption[key]||key)+' · '+rows.length+' 档';
  return `<div class="compareLine"><span>${esc(desc)} · 验证 R² ${d<1e-10?'持平':'相差 '+(d<.00001?d.toExponential(2):num(d,5))}</span>${btn('inspectRuns','同一条预测怎么变？','layers','link')}</div>`
 }
 function sentence(info){
  const {rows,mode,best,key}=info;
  if(mode==='models'){
   const low=rows.reduce((a,b)=>a.mae<=b.mae?a:b);
   const top=rows.filter(a=>Math.abs(a.r2-best.r2)<1e-10).map(a=>kinds[a.model]).join('、');
   const small=rows.filter(a=>Math.abs(a.mae-low.mae)<1e-10).map(a=>kinds[a.model]).join('、');
   return '本组验证 R² 最高的是'+top+'，平均绝对误差最小的是'+small+'。R² 对大的偏差更敏感。这里比较的是本次参数下的表现。'
  }
  if(mode==='columns'){
   if(rows.length>2)return '这 '+rows.length+' 组只改变输入列，最高验证 R² 为 '+num(best.r2,5)+'。特征带来的预测差异不等于因果。';
   const [a,b]=rows;
   return '从第一组换到第二组，验证 R² '+(Math.abs(b.r2-a.r2)<1e-10?'持平':'变化 '+signed(b.r2-a.r2))+'，MAE '+(Math.abs(b.mae-a.mae)<1e-10?'持平':'变化 '+signed(b.mae-a.mae)+' 个百分点')+'。更换输入后的差异不能证明因果。'
  }
  const a=rows[0],b=rows.at(-1),dt=b.train_r2-a.train_r2,dv=b.r2-a.r2;
  const reason=dt>=1e-10&&dv<=-1e-10?'训练更贴合，验证反而变差，有过拟合迹象。':dt<=-1e-10&&dv>=1e-10?'训练分数下降，验证分数提高。只看训练分数会选错方向。':Math.abs(dv)<.005?'两端分数接近，建议换来源再比较。':'先看三档中间有没有转折，再用新来源验证。';
  const conflict=rows.findIndex((r,i)=>i>0&&Math.abs(r.mae-rows[i-1].mae)>=1e-10&&Math.abs(r.r2-rows[i-1].r2)>=1e-10&&(r.mae-rows[i-1].mae)*(r.r2-rows[i-1].r2)>0);
  if(conflict>0){
   const first=rows[conflict-1],next=rows[conflict],low=next.mae<first.mae?next:first,high=low===first?next:first;
   return wording(low,info)+' 的 MAE 更低（'+num(low.mae,4)+'），但 '+wording(high,info)+' 的验证 R² 更高（'+num(high.r2,5)+'）。MAE 平均每条偏差的绝对值，R² 会将偏差平方，大误差更影响它。'
  }
  const trend=rows.every(r=>Number.isFinite(effectiveOption(r,key)))?'从 '+effectiveOption(a,key)+' 到 '+effectiveOption(b,key)+'，':'从第一档到最后一档，';
  return trend+'训练 R² '+(Math.abs(dt)<1e-10?'持平':'变化 '+signed(dt))+'，验证 R² '+(Math.abs(dv)<1e-10?'持平':'变化 '+signed(dv))+'。'+(rows.length<3&&reason.startsWith('先看')?'还可以在中间多试一个值。':reason.replace('三档中间','中间'))
 }
 async function inspect(){
  const info=plan();
  if(!info||live.code!==$('#editor').value){toast('请先运行当前代码，再比较预测。');return}
  const {rows,mode,last}=info,source=live;
  const title=mode==='models'?'不同模型怎样预测同一条记录？':mode==='columns'?'不同输入怎样改变预测？':'只改 '+info.key+'，预测怎么变？';
  const container=$('#dialog');
  dialog(title,'<div id="compareBusy" role="status">正在核对各次运行的预测…</div>');
  const busyBox=$('#compareBusy');
  try{
   const entries=rows.length<=6?rows:[...new Set([rows[0],info.best,info.worst,last,rows.at(-1)])].sort((a,b)=>rows.indexOf(a)-rows.indexOf(b));
   for(const entry of entries){
    if(!busyBox.isConnected||!container.open)return;
    if(!cache.has(entry)){
     const again=entry===last?source:await api('class',{code:entry.code,trial_seed:entry.trial_seed});
     if(again.model!==entry.model||Math.abs(again.r2-entry.r2)>1e-9||Math.abs(again.mae-entry.mae)>1e-9||
        again.points.length!==source.points.length||again.points.some((p,i)=>p.row!==source.points[i].row||p.y!==source.points[i].y))
      throw Error('有旧记录无法按原设置复现。请重跑后再比较。');
     remember(entry,again)
    }
   }
   if(!busyBox.isConnected||!container.open||source!==live)return;
   const spread=source.points.map((p,i)=>{const preds=entries.map(r=>cache.get(r)[i].pred);return Math.max(...preds)-Math.min(...preds)});
   const gap=spread.indexOf(Math.max(...spread));
   dialog(title,`<div class="compareDialog">
    <div class="compareOverall">${esc(sentence(info))}</div>
    <p>${mode==='columns'?esc(kinds[last.model])+' · 固定模型参数':esc(last.features.map(f=>names[f]||f).join('、'))} · 同一批 72 条验证记录</p>
    <div class="pickExample"><label>切换记录 <select id="comparePick">${options(0,source.points.map((p,i)=>[i,'第 '+(i+1)+' 条 · '+p.group]))}</select></label>
    <button type="button" class="link" id="compareGap">看预测分歧最大的一条</button></div>
    <div id="compareRows" aria-live="polite"></div>
    <p>${entries.length<rows.length?'档位较多，仅展示两端、最高、最低和本次；全部分数见本课记录。':''}一条记录只说明这次怎么预测。判断整体效果要看全部验证记录，最终还要用新来源检验。</p></div>`);
   const select=$('#comparePick');
   function draw(i){
    const p=source.points[i],values=entries.map(r=>cache.get(r)[i].pred);
    const common=mode==='columns'?'':inputValues(source,source.selected_inputs?.[i]);
    $('#compareRows').innerHTML=`<div class="truthLine">第 ${i+1} 条 · 实际油产率 <b>${num(p.y,3)} wt%</b></div><div class="comparisonValues">${esc(common)}${common?'<br>':''}预测分歧　${num(Math.max(...values),3)} − ${num(Math.min(...values),3)} ≈ ${num(spread[i],3)} 个百分点</div>`+
      entries.map(a=>{
       const {pred,how,inputs}=cache.get(a)[i],diff=pred-p.y;
       return `<section class="compareRun"><div><b>${esc(wording(a,info))}${a===last?' · 本次':''}</b><span>预测 ${num(pred,3)}</span><span>${Math.abs(diff)<.0005?'几乎相同':(diff>0?'高估 ':'低估 ')+num(Math.abs(diff),3)}</span></div>
        ${mode==='columns'?'<div class="comparisonValues">'+esc(inputValues(a,inputs))+'</div>':''}<p>${esc(how)}</p><small>训练 R² ${num(a.train_r2,5)}　验证集 72 条 · R² ${num(a.r2,5)}　MAE ${num(a.mae,3)}</small></section>`
      }).join('')
   }
   select.onchange=()=>draw(Number(select.value));
   $('#compareGap').onclick=()=>{select.value=String(gap);draw(gap)};
   draw(0)
  }catch(e){if(busyBox.isConnected)busyBox.textContent=e.message}
 }
 function distanceNote(r){
  if(r.model!=='KNeighborsRegressor'||r.params?.weights!=='distance'||!r.trace?.length)return '';
  const hits=r.trace.map(t=>t.neighbors.filter(n=>n.distance===0).length).filter(Boolean);
  if(!hits.length)return '';
  const low=Math.min(...hits),high=Math.max(...hits),amount=low===high?String(low):low+' 至 '+high;
  return '验证集有 '+hits.length+' / '+r.trace.length+' 条遇到完全相同的输入。距离加权时，这些预测只用选中的 '+amount+' 个零距离邻居，其他邻居权重为 0。'
 }
 return {remember,badge,inspect,compact,distanceNote}
})();
