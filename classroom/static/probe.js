'use strict';
// 相同分组下重新拟合少一列的模型。置换值描述旧模型对原列的依赖，重训则允许其他列替代。
function getProbe(){
 return data.project?trialData().probes?.[setupKey()]:recentProbe?.key===setupKey()&&recentProbe?.digest===data.id?recentProbe:null
}
function probeMarkup(){
 const trial=getProbe(),delta=trial?trial.score-cv.r2:null;
 const intro=trial?`<div class="race">
 <div><strong>原方案 R²</strong><b>${num(cv.r2,4)}</b></div>
 <div><strong>打乱这一列后</strong><b>${num(cv.r2-trial.drop,4)}</b></div>
 <div><strong>去掉这列重训</strong><b>${num(trial.score,4)}</b></div>
 <div><strong>重训后变化</strong><b>${signed(delta)}</b></div></div>
 <p>刚才去掉了 <b>${esc(label(trial.feature))}</b>。${Math.abs(delta)<.005?'重新训练后分数相近，其他输入可能提供了相似信息。':delta>0?'重新训练后分数提高。再换来源验证后再考虑删列。':'重新训练后分数降低，保留它有助于这批数据的预测。'} 当前仍保留原列。${btn('pruneInput','改用少一列的方案重新探索','right','link')}</p>`:'';
 return `<section class="probe"><h3>如果没有这项输入呢？</h3><p>打乱时模型不变。去掉一列后，模型会重新学习其余条件。</p>
 <div class="row"><select aria-label="去掉哪个输入重训" id="dropColumn">${options(trial?.feature||'',results.items.map(a=>[a.feature,label(a.feature)]),'选一列试试')}</select>${btn('probe','去掉一列复跑','run','primary')}</div>
 <div id="probeWarning" role="alert" class="error"></div>${intro}</section>`
}
async function testRemoval(){
 const feature=$('#dropColumn').value;
 if(!feature){$('#probeWarning').textContent='先选一列，再比较有它和没有它时的分数。';return}
 const alt=structuredClone(cfg);
 Pro.removeFeature(alt,feature);
 cancelBatch=false;progress('在原来三折上重新训练');
 try{
  const r=await compute(alt);
  const t=recentProbe={key:setupKey(),digest:data.id,feature,drop:results.items.find(a=>a.feature===feature).drop,base:cv.r2,score:r.r2,mae:r.mae};
  if(data.project){const d=trialData();d.probes??={};d.probes[setupKey()]=t;save()}
  $('#labError').textContent='';labResults();$('.probe').scrollIntoView({block:'nearest'});
 }finally{job.hidden=true}
}
function dropProbed(){
 const t=getProbe();if(!t)return;
 Pro.removeFeature(cfg,t.feature);bank[cfg.model]=structuredClone(cfg.params);invalidate();labPage();
 toast('已去掉该列。请在新输入下重新做对照。');
}
