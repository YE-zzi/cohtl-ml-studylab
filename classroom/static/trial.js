'use strict';
// 复验从空白起步，与跟练草稿、历史、自动运行和提示完全分开。
const TransferTest=(()=>{
 const byModel=['alpha','n_neighbors','max_depth','n_estimators'];
 const modelTitle=['岭回归','近邻回归','决策树','随机森林'];
 const token=()=>Math.floor(Math.random()*1000000);
 const titles=['用均值预测两条记录','配对读取两张表','核对两次线性预测','局部与整批 MAE','岭回归与 R²','比较两档系数惩罚','截距会影响预测吗？','距离加权的近邻','比较邻居数','比较近邻权重','树深和叶子样本数','比较树深','比较叶子样本数','限制森林的树数与深度','比较森林树数','比较森林深度','增加进料碳一列','比较两类模型','自主建模、调参与复跑'];
 const namesOf=features=>features.map(f=>names[f]||f).join('、');
 const testAt=n=>state.blankWork?.[n];
 const passed=n=>Boolean(testAt(n)?.passedAt);
 const score=(r,k)=>r.proof?.some(p=>p.kind===k);
 const printed=(r,kind,check={})=>r.proof?.some(p=>p.kind===kind&&Object.keys(check).every(k=>check[k]===p[k]));
 const rowOK=(r,index)=>printed(r,'pred_error',{index});
 const both=r=>score(r,'r2_score')&&score(r,'mean_absolute_error');
 const modelsAt=r=>lessonModels.indexOf(r.model);
 const sameModel=(a,b)=>!otherChanges(a,b).length&&Math.abs(a.mae-b.mae)<1e-10&&Math.abs(a.r2-b.r2)<1e-10;
 const textNumber=x=>Number.isFinite(x)?Number(x.toPrecision(9)).toString():'—';
 function newTest(n,previous){
  const roll=token(),more=['mix_N_dry_pct','mix_H_dry_pct','mix_ash_dry_pct','solids_wt_pct','time_min'];
  let index=9+roll%60;
  if(index===previous?.index)index=index===68?9:index+1;
  let prefix=7+Math.floor(roll/61)%23;
  if([12,24].includes(prefix))prefix+=1;
  const third=more[Math.floor(roll/11)%more.length];
  return {n,index,prefix,second:(index+17)%72,features:['temperature_C',third],
   add:'mix_C_dry_pct',metric:n===20||n===21||[9,12,15,18].includes(n)?'mae':'r2',
   draft:'',runs:[],tries:0,opened:now(),previousPass:previous?.passedAt||previous?.previousPass}
 }
 function plan(q){
  const n=q.n,key=byModel[Math.floor((n-7)/3)];
  if(n<=6)return {type:'basic',size:1};
  if(n===21)return {type:'project',size:4,key:byModel[modelsAt(q.runs[0]||{})]};
  if(n===20)return {type:'models',size:3};
  if(n===19)return {type:'inputs',size:3};
  const model=Math.floor((n-7)/3);
  const param=({9:'fit_intercept',12:'weights',15:'min_samples_leaf',18:'max_depth'})[n]||key;
  return {model,type:(n-7)%3===0?'row':'tune',key:param,size:(n-7)%3===0?1:3}
 }
 function task(q){
  const {n,index,prefix,second,features,runs}=q,{type,key,size,model}=plan(q);
  const j=runs.length,t=index+1,u=second+1;
  if(q.passedAt)return '本题已通过。可查看最后的程序，或换一组条件再练。';
  if(n===3)return '只用前 '+prefix+' 条训练答案的均值作 guess。打印 guess，并分别计算和打印第 '+t+'、'+u+' 条验证记录的绝对误差。';
  if(n===4)return '打印训练第 '+u+' 条和验证第 '+t+' 条各自的温度、产率。再用两表长度算出并打印总行数和训练比验证多几行。';
  if(n===5)return '只用温度训练线性回归并预测。分别打印验证第 '+t+'、'+u+' 条的预测、真实值及绝对误差。';
  if(n===6)return '只用温度训练线性回归。用减法、绝对值和均值打印验证前 '+prefix+' 条的 MAE，再用评分函数打印整批 MAE，另算并打印第 '+t+' 条的绝对误差。';
  if(n===7||n===10||n===13||n===16){
   const rule=['自选一个大于 1 的 alpha','至少找 2 个邻居，用距离加权','自选最大深度，另用整数指定每片叶子最少 2 条训练记录','自选 15–150 棵树，最大深度不超过 6'][model];
   return '用'+modelTitle[model]+'，'+rule+'。打印验证 R² 和验证第 '+t+' 条的预测、实际值、绝对误差。'
  }
  if(j===size-1){
   return '根据本题的实测分数，选验证 '+(q.metric==='r2'?'R² 最高':'MAE 最低')+'的方案原样复跑。同时打印验证 R²、MAE 和第 '+t+' 条的绝对误差。并列可任选。'
  }
  const print='打印整批验证 R² 和 MAE。';
  if(type==='inputs')return (j?'只加一列「'+names[q.add]+'」，原有两列及模型参数不变。':'任选已学的四类模型之一，用指定的两列训练并预测。')+print;
  if(type==='models'||type==='project'&&j===2)return (j?'保持输入与顺序，换另一类课堂模型。':'任选一类课堂模型建模，稍后换另一类对比。')+print;
  if(type==='project'&&!j)return '自行选择至少两列和一种课堂模型，建立第一个方案。稍后会调整它的主要参数，再换一种模型。'+print;
  if(n===9)return (j?'只切换 fit_intercept。保留原来的列、顺序和其余参数，观察误差。':'自己选至少两列做岭回归。选定 alpha，决定是否拟合截距（fit_intercept）。稍后只切换这个开关。')+print;
  if(j===0)return '用'+modelTitle[model]+'，自行选定 '+key+' 的第一档。'+(key==='weights'?'邻居至少 2 个，用等权或距离权重。':'下一轮另选一档对照。')+print;
  return '保留输入和其他参数，只给 '+key+' 选另一档。'+print
 }
 function checkEarly(q,r){
  const {n,index,prefix,second}=q,rows=[index,second];
  const pair=(src,j)=>printed(r,src+'_X',{index:j})&&printed(r,src+'_y',{index:j});
  if(n===3){
   const g=r.values.guess;
   if(r.mode!=='constant'||!printed(r,'guess',{source:'mean',n:prefix,value:g}))return '核对用于求均值的训练条数，并打印计算得出的 guess。';
   return rows.every(j=>printed(r,'absolute_error',{source:'mean',n:prefix,index:j,guess:g}))||'两条验证记录都要用刚才的猜测算绝对误差并打印。'
  }
  if(n===4){
   if(!pair('train',second)||!pair('valid',index))return '检查训练和验证各自的行号，并打印两对对应的温度和产率。';
   return printed(r,'len_add',{value:288})&&printed(r,'len_sub',{left:'train',right:'valid'})||'请用两张表的长度算出总数和差值，打印两项。'
  }
  if(!isLin(r)||r.calls.filter(k=>k==='fit').length!==1)return '只需用温度拟合一次线性回归并预测验证记录。';
  if(n===5)return rows.every(j=>rowOK(r,j)&&printed(r,'pred',{index:j})&&printed(r,'valid_y',{index:j}))||'请逐行对齐两条记录的预测、真实值和绝对误差，三项均应打印。';
  return printed(r,'manual_mae',{n:prefix})&&score(r,'mean_absolute_error')&&rowOK(r,index)||'检查局部误差的两边是否截取同样条数，另需整批函数结果与指定行绝对误差。'
 }
 function check(q,r){
  if(q.n<=6)return checkEarly(q,r);
  const {index,features,runs,n}=q,{type,model,key,size}=plan(q),j=runs.length;
  if(modelsAt(r)<0||r.calls.filter(k=>k==='fit').length!==1||r.calls.filter(k=>k==='predict').length!==1)return '每个方案只拟合一次，并对验证表预测一次。';
  if(varyingSeed(r))return '每次运行的随机条件须固定。';
  if(!r.features?.length||new Set(r.features).size!==r.features.length)return '选择有效且不重复的输入列。';
  if(j===size-1&&j>0){
   const candidate=runs.find(a=>sameModel(a,r));
   if(!candidate)return '输入、模型或参数与原方案不同。请按记录中的设置复跑。';
   const vals=runs.map(a=>a[q.metric]),goal=(q.metric==='r2'?Math.max:Math.min)(...vals);
   if(Math.abs(candidate[q.metric]-goal)>1e-10)return '再对照指定指标，核对分数排序的方向。';
   if(!both(r)||!rowOK(r,index))return '还需要同时打印两项验证指标及指定记录的绝对误差。';
   return true
  }
  if(n===21||n===9){
   if(r.features.length<2)return '至少选择两个输入条件。';
   if(j&&r.features.join()!==runs[0].features.join())return '保留第一个方案的输入和列顺序，才能比较。'
  }else{
   const expected=type==='inputs'&&j?[...features,q.add]:features;
   if(r.features.join()!==expected.join())return '本题指定输入为 '+namesOf(expected)+'，按此顺序取列。'
  }
  if(model!==undefined&&model!==modelsAt(r))return '本题需要使用'+modelTitle[model]+'。';
  const p=r.params;
  if(type==='row'){
   if(n===7&&!(Number(p.alpha)>1))return '请自选大于 1 的系数惩罚强度。';
   if(n===10&&(p.n_neighbors<2||p.weights!=='distance'))return '请用距离加权并至少找两位邻居。';
   if(n===13&&(!(p.max_depth>=1)||!Number.isInteger(p.min_samples_leaf)||p.min_samples_leaf<2))return '检查最大深度，并使用整数规定每片叶子的最少记录数。';
   if(n===16&&(p.n_estimators<15||p.n_estimators>150||!Number.isInteger(p.max_depth)||p.max_depth>6))return '树数或深度不符合本轮要求。';
   return score(r,'r2_score')&&rowOK(r,index)&&printed(r,'pred',{index})&&printed(r,'valid_y',{index})||'请打印整批验证 R²，及题目指定的单条预测、真实值与绝对误差。'
  }
  if(!both(r))return '两个整批指标都需要用本轮预测计算并打印。';
  if(type==='inputs'&&j){
   if(otherChanges(runs[0],r,'输入列').length)return '除了新输入列，请保留第一次的模型和参数。'
  }else if((type==='models'&&j)||(type==='project'&&j===2)){
   if(r.model===runs[0].model)return '请换另一种课堂模型。'
  }else if(type==='tune'||type==='project'){
   if(key==='weights'&&p.n_neighbors<2)return '邻居数至少取 2，才有机会比较权重的作用。';
   if(j){
    const changes=otherChanges(runs[0],r,key);
    if(changes.length)return '还改动了 '+changes.join('、')+'，无法单独比较。';
    if(!otherChanges(runs[0],r).length)return '这个设置已经跑过。请给 '+key+' 换一个值。'
   }
  }
  return true
 }

 function count(){return Object.values(state.blankWork||{}).filter(a=>a.passedAt||a.previousPass).length}
 const fields=['temperature_C','time_min','biomass_fraction','solids_wt_pct','mix_C_dry_pct','mix_N_dry_pct','mix_H_dry_pct','mix_ash_dry_pct'];
 function dictionary(q){
  const {n,features,add}=q;
  const list=n===21||n===9?fields:n===19&&q.runs.length?[...features,add]:features;
  const data=n===3?'训练答案 train_y · 验证答案 valid_y':n<=6?'温度 train_X / valid_X（二维） · 油产率 train_y / valid_y（一维）':'输入表 train_data / valid_data · 答案 train_y / valid_y';
  return `<div class="testKeys">${esc(data)}<br>训练 216 条 · 验证 72 条 · 记录从第 1 条开始编号，代码下标从 0 起。</div>`+(n<=6?'':`<div class="testFields"><b>${n===21||n===9||n===19&&q.runs.length>=2?'可用输入':'按顺序取列'}</b>${list.map(f=>`<span>${esc(names[f])} <code>${esc(f)}</code></span>`).join('')}</div>`)
 }
 function describe(run){
  if(!run?.model)return '';
  const ix=modelsAt(run),key=byModel[ix],params=run.wire_params||run.params;
  if(ix<0)return '线性回归 · 温度';
  const pairs=Object.keys(params).filter(k=>k===key||['weights','min_samples_leaf','max_depth','fit_intercept'].includes(k)||JSON.stringify(params[k])!==JSON.stringify(ParamCatalog[['ridge','knn','tree','forest'][ix]]?.[k]?.base));
  if(ix===0&&!pairs.includes('fit_intercept'))pairs.push('fit_intercept');
  const show=v=>v===true?'True':v===false?'False':v===null?'None':v==='int:1'?'1':JSON.stringify(v);
  return modelTitle[ix]+' · '+namesOf(run.features)+' · '+pairs.map(k=>k+'='+show(k==='fit_intercept'?effectiveOption(run,k):params[k])).join('  ')
 }
 function rows(q){
  const {size}=plan(q);
  if(q.n<=6||!q.runs.length)return '';
  return `<section class="testScores"><strong>我的实验</strong>${q.runs.length===size-1&&size>1&&q.runs.every(a=>Math.abs(a[q.metric]-q.runs[0][q.metric])<1e-10)?'　指定指标持平，任选一组复跑。':''}${q.runs.map((r,j)=>`<div><b>${size>1&&j===size-1?'复跑':String.fromCharCode(65+j)}</b> 训练 R² ${num(r.train_r2,4)}　验证 R² <b>${textNumber(r.r2)}</b>　MAE <b>${textNumber(r.mae)}</b><small>${esc(describe(r))}</small>${r.distanceNote&&j<size-1?`<small>${esc(r.distanceNote)}</small>`:''}</div>`).join('')}</section>`
 }
 function evidence(q,r){
  const {index:i,second:j,n}=q;
  const proof=(key,at)=>r.proof?.find(v=>v.kind===key&&v.index===at)?.value;
  if(n===4){
   const t=proof('train_X',j),v=proof('valid_X',i),a=proof('train_y',j),b=proof('valid_y',i);
   return '训练第 '+(j+1)+' 条为 '+t+' ℃、'+a+' wt%，验证第 '+(i+1)+' 条为 '+v+' ℃、'+b+' wt%。'+(t===v&&a!==b?'温度相同也可能有不同产率。':'每对条件和答案取自同一张表的同一行。')
  }
  const at=k=>{
   const p=r.points[k],d=p.pred-p.y;
   return '第 '+(k+1)+' 条'+(n===5?'（'+p.temp+' ℃）':'')+'预测 '+num(p.pred,3)+'，'+(Math.abs(d)<0.0005?'与记录值接近':(d>0?'高估 ':'低估 ')+num(Math.abs(d),3)+' 个百分点')
  };
  if(n===3||n===5){
   const tail=n===3?'单条误差小不代表整体好。整批 MAE 为 '+num(r.mae,3)+'。':r.points[i].temp===r.points[j].temp?'温度相同，直线给出相同预测。':'两条记录的温度不同，可以在课堂的温度图上沿直线找预测。';
   return at(i)+'。'+at(j)+'。'+tail
  }
  if(n===6){
   const local=r.proof.find(v=>v.kind==='manual_mae'&&v.n===q.prefix).value;
   return '前 '+q.prefix+' 条 MAE 为 '+num(local,3)+'，整批为 '+num(r.mae,3)+'。'+(Math.abs(local-r.mae)<1e-10?'两者恰好持平。':local<r.mae?'只看开头这段会低估误差。':'只看开头这段会高估误差。')+at(i)+'。'
  }
  return at(i)+'。'+RunCompare.compact(r.trace?.[i])
 }
 function conclusion(q){
  if(!q.passedAt)return '';
  const {n,runs}=q,r=runs.at(-1);
  if(n<=6)return r.finding||'查看本题的实际输出。';
  const gap=r.r2<0?'本次验证 R² 为负，仍不及用验证均值作参照。':'这次选择只适用于这组验证条件。';
  if(runs.length===1)return (r.finding||'')+(r.distanceNote||'')+' 训练与验证 R² 相差 '+num(Math.abs(r.train_r2-r.r2),4)+'。'+(r.r2<0?gap:'');
  const ix=runs.findIndex(a=>sameModel(a,r)),[a,b,c]=runs;
  const delta=(x,y)=>Math.abs(y-x)<1e-10?'持平':(y>x?'升高 ':'降低 ')+textNumber(Math.abs(y-x));
  const change=n===19?'增加进料碳':n===20?'更换模型':'只改 '+plan(q).key;
  const tip=n===9?'课堂先将每列标准化。关闭截距时，输入都在训练均值处，模型只能预测 0。':n===21?'在相同输入下，C 的验证 R² 为 '+num(c.r2,6)+'，MAE 为 '+num(c.mae,6)+'。':b.train_r2-a.train_r2>1e-10&&b.r2<a.r2-1e-10?'训练分提高但验证分降低，警惕过拟合。':'';
  return '按验证 '+(q.metric==='r2'?'R²':'MAE')+' 复现了方案 '+String.fromCharCode(65+ix)+'。从 A 到 B '+change+'，验证 R² '+delta(a.r2,b.r2)+'，MAE '+delta(a.mae,b.mae)+'。'+tip+gap
 }
 function walk(q){
  const last=q.runs.at(-1),t=last?.trail;
  if(!q.passedAt||!t)return '';
  let lines=[],intro='';
  const fmt=x=>num(x,4);
  if(t.kind==='ridge'){
   intro='从截距 '+fmt(t.intercept)+' 开始，逐项加上各列贡献。页面数值已四舍五入，预测用未舍入的值计算。';
   lines=t.terms.map(a=>(names[a.feature]||a.feature)+'　标准化值 '+fmt(a.z)+' × 系数 '+fmt(a.coef)+' ≈ '+fmt(a.z*a.coef))
  }else if(t.kind==='knn'){
   intro='每个邻居的答案乘以权重，再相加。'+(t.neighbors.some(a=>!a.distance)&&last.params.weights==='distance'?'有距离为零的邻居，只有这些邻居分配权重。':'');
   lines=t.neighbors.map(a=>'训练第 '+a.row+' 条　距离 '+fmt(a.distance)+'，产率 '+fmt(a.y)+' × '+fmt(a.weight)+' ≈ '+fmt(a.y*a.weight))
  }else if(t.kind==='tree'){
   intro='从第一行判断向下走，到叶子时有 '+t.leaf_n+' 条训练记录。'+(t.constrained?'叶子预测受单调约束影响。':t.criterion==='absolute_error'?'取叶子内答案的中位数。':'取叶子内答案的平均值。');
   lines=t.steps.map((a,k)=>(k+1)+'. '+(names[a.feature]||a.feature)+'　'+textNumber(a.value)+(a.left?' ≤ ':' > ')+textNumber(a.threshold)+(a.left?'，走左侧':'，走右侧')+'（节点 '+a.n+' 条）');
   if(!lines.length)lines=['未发生分裂，所有记录落在同一个叶子。']
  }else if(t.kind==='forest'){
   intro=fmt(t.votes.reduce((s,v)=>s+v,0))+' ÷ '+t.votes.length+' 棵树 ≈ '+fmt(last.rowPrediction)+'。';
   lines=t.votes.map((v,k)=>'第 '+(k+1)+' 棵树　预测 '+fmt(v)+' wt%')
  }else return '';
  return '<details class="testTrail"><summary>拆解第 '+(q.index+1)+' 条预测 · '+fmt(last.rowPrediction)+' wt%</summary><p>'+esc(intro)+'</p><div>'+lines.map(s=>'<div>'+esc(s)+'</div>').join('')+'</div></details>'
 }

 function projectGoal(q){
  if(q.n!==21)return '';
  const names=q.runs.map((r,i)=>['A','B','C','复跑'][i]);
  const goal=q.metric==='r2'?'验证 R² 最高':'验证 MAE 最低';
  if(names.length){
   const model=modelsAt(q.runs[0]),k=byModel[model];
   const choice=q.runs.length===1?'下一步只改 '+k+'，其他条件不动。':q.runs.length===2?'接着换模型，列和顺序保持不变。':'';
   return `<div class="finalGoal"><b>已选目标 · ${goal}</b>　${choice}</div>`
  }
  return `<div class="finalGoal"><label>先定比较目标
   <select id="projectMetric" ${q.tries?'disabled':''}>
    <option value="mae" ${q.metric==='mae'?'selected':''}>平均偏差小 · MAE 最低</option>
    <option value="r2" ${q.metric==='r2'?'selected':''}>更在意大偏差 · R² 最高</option>
   </select></label><p>第一次提交后固定目标，避免看完分数才挑指标。想改目标可换一组条件。</p>
   <details><summary>如何从目标安排实验？</summary>
    <p>在程序里自己确定输入和模型。先用同一组输入做 A、B，只改一个主要参数。再做 C，保持输入换一个模型。最后按事先选定的指标复跑。</p>
    <p>岭回归可比较较弱和较强的 alpha。近邻改 n_neighbors，看邻居增多的影响。决策树改 max_depth，比浅树和深树。森林改 n_estimators，看多加树是否值得。</p>
    <p>先拉开两档观察方向。最近两档很接近时，可以回到带写尝试中间值。一次验证不能证明某个数对所有数据都好。</p>
   </details></div>`
 }
 function summary(q){
  return `<div class="testStatus">${q.passedAt?'通过复验':'第 '+(q.runs.length+1)+' / '+plan(q).size+' 步'}<span>已提交 ${q.tries} 次　复验通过 ${count()} / 19 课</span></div>
  <div id="blankTask">${esc(task(q))}</div>${projectGoal(q)}${dictionary(q)}${walk(q)}${rows(q)}`
 }
 const pending=new WeakSet();
 function paint(q){
  const ed=$('#blankEditor');if(!ed||ed.dataset.n!==String(q.n)||testAt(q.n)!==q)return;
  const wait=pending.has(q),done=!!q.passedAt;
  $('#blankGuide').innerHTML=summary(q);
  const goal=$('#projectMetric');
  if(goal)goal.onchange=()=>{if(!q.tries&&!q.runs.length){q.metric=goal.value==='r2'?'r2':'mae';save()}};
  ed.readOnly=done||wait;
  $('#blankRun').disabled=done||wait;
  $('#blankRun').textContent=wait?'正在运行…':done?'已通过':'运行并核对';
  $('#blankNext').hidden=!done||q.n===21;
  $('#blankDownload').hidden=!done;
  $('#blankNew').disabled=wait;
  $('#blankMsg').className=done||q.ok?'checked':'';
  $('#blankMsg').textContent=(q.msg||'从空白开始。这里不代填答案，关闭后保留草稿。')+' '+conclusion(q);
  $('#blankOut').textContent=q.stdout||'';
 }
 async function run(q){
  if(q.passedAt||pending.has(q)||testAt(q.n)!==q)return;
  const code=q.draft;if(!code.trim()){ $('#blankMsg').textContent='请先写入要运行的代码。';return }
  q.tries++;pending.add(q);q.ok=false;q.msg='正在计算…';q.stdout='';paint(q);
  try{
   const r=await api('class',{code}),res=check(q,r);
   q.stdout=(r.stdout||'没有打印结果。').slice(0,2400);q.ok=res===true;
   if(!q.ok)q.msg=res;
   else{
    const {features,model,params,wire_params,r2,mae,train_r2,trial_seed}=r;
    const final=q.n>=7&&q.runs.length+1===plan(q).size;
    q.runs.push({features,model,params,wire_params,r2,mae,train_r2,trial_seed,code,stamp:now(),finding:plan(q).size===1?evidence(q,r):'',
     distanceNote:RunCompare.distanceNote(r),trail:final?r.trace?.[q.index]:undefined,rowPrediction:final?r.points[q.index]?.pred:undefined});
    if(q.runs.length===plan(q).size){
     q.msg='本题通过。';q.passedAt=now();
     if(slot===q.n-1&&page==='class'){
      Drill.header();
      const countEl=$('#passCount');if(countEl)countEl.textContent=count()
     }
    }else q.msg='第 '+q.runs.length+' 步已记录。请按新要求继续修改代码。'
   }
  }catch(e){q.msg=e.message}
  finally{
   pending.delete(q);save();paint(q);
   const ed=$('#blankEditor');if(q.ok&&ed?.dataset.n===String(q.n))ed.scrollLeft=0
  }
 }
 function open(n){
  if(n<3||n>21)return;
  state.blankWork??={};
  const q=state.blankWork[n]??=newTest(n);save();
  dialog('第 '+pad(n)+' 课　空白复验 · '+titles[n-3],`<div class="testGrid">
   <div>${btn("write-"+n,"我还不会写，回本课带写","code","outline")}<div id="blankGuide"></div><button class="link" id="blankNew">${ic('reset',16)} 换一组条件</button> <button id="blankDownload" class="link" hidden>${ic('down',16)} 下载复现包</button></div>
   <div class="testPad">
    <div class="testHead">Python <span>限课堂语法 · 可悬停查词</span></div>
    <textarea data-n="${n}" aria-label="复验代码" id="blankEditor" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" placeholder="# 在这里写你的程序"></textarea>
    <div class="testTools"><button class="primary" id="blankRun">运行并核对</button><small>Ctrl + Enter</small><button class="outline" id="blankNext">下一课复验 ${ic('right',16)}</button></div>
    <pre id="blankOut"></pre><div id="blankMsg" role="status"></div>
   </div></div>`);
  const ed=$('#blankEditor');ed.value=q.draft;
  ed.oninput=()=>{q.draft=ed.value;if(q.msg){q.stdout='';q.msg='草稿已修改，重新运行后核对。';q.ok=false;$('#blankMsg').textContent='草稿已修改，重新运行后核对。';$('#blankMsg').className='';$('#blankOut').textContent=''}save()};
  ed.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();run(q)}};
  $('#blankRun').onclick=()=>run(q);
  $('#blankDownload').onclick=async()=>{
   const r=q.runs.at(-1);if(!q.passedAt||!r)return;
   const button=$('#blankDownload');button.disabled=true;
   try{await download({code:r.code,trial_seed:r.trial_seed},'practice-'+pad(n))}
   catch(e){if(button.isConnected)$('#blankMsg').textContent='下载失败。'+e.message}
   finally{button.disabled=false}
  };
  $('#blankNew').onclick=()=>{
   if(pending.has(q))return;
   if((q.draft||q.tries)&&!confirm('换题会清空这道复验的代码和分数。已通过的标记和课堂练习会保留。继续吗？'))return;
   state.blankWork[n]=newTest(n,q);Drill.header();open(n)
  };
  $('#blankNext').onclick=()=>{if(q.passedAt&&n<21){go(n);open(n+1)}};
  paint(q);if(!q.passedAt)ed.focus({preventScroll:true})
 }
 return {open,count,passed:n=>passed(n)||!!testAt(n)?.previousPass};
})();
