'use strict';

// 只给眼前这一步。所有位置都使用 textarea 的 UTF-16 偏移，保留注释和空行占用的位置。
function modelDirections(i,src,r,h=[],err=''){
 if(i<6||i>20||!lessons[i])return [];
 const l=lessons[i],challenge=!!l.challenge,feature=i===18,race=i===19,final=i===20;
 const methods=['Ridge','KNeighborsRegressor','DecisionTreeRegressor','RandomForestRegressor'];
 const labels=['岭回归','近邻回归','决策树','随机森林'];
 const constructors=['Ridge(alpha=1.0)','KNeighborsRegressor(n_neighbors=5, weights="uniform", p=2)',
  'DecisionTreeRegressor(max_depth=5, min_samples_leaf=1, random_state=42)',
  'RandomForestRegressor(n_estimators=50, max_depth=5, min_samples_leaf=2, random_state=42)'];
 const choices={alpha:[.1,1,10,100],n_neighbors:[3,7,15,30],min_samples_leaf:[2,4,8,16],max_depth:[2,5,9,12]};
 const ranges={alpha:[.001,1000],n_neighbors:[1,50],min_samples_leaf:[1,100],max_depth:[1,20]};
 const meanings={alpha:'数值越大，对大系数的惩罚越重。',n_neighbors:'这个数决定参考几条相近的训练记录。',
  min_samples_leaf:'每片叶子至少要留下这么多条训练记录。',max_depth:'每棵树从起点到叶子最多分这么多层。',
  n_estimators:'森林会把这些树的预测值加起来求平均。'};
 const three=['temperature_C','biomass_fraction','mix_C_dry_pct'],two=[three[0],three[2]],one=[three[0]];
 const usable=[...three,'time_min','solids_wt_pct','mix_H_dry_pct','mix_N_dry_pct','mix_ash_dry_pct'];
 const list=names=>'['+names.map(x=>JSON.stringify(x)).join(', ')+']';
 const spot=(at,title,why,example)=>[{start:at.start,end:at.end,title,why,...(example!=null?{example:String(example)}:{})}];
 const point=start=>({start,end:start});
 const span=(tokens,fallback)=>tokens.length?{start:tokens[0].start,end:tokens.at(-1).end}:point(fallback);
 const text=tokens=>tokens.map(t=>t.v).join('');
 const prior=h.filter(a=>a&&a.model&&Array.isArray(a.features)&&a.params&&Array.isArray(a.calls));
 // 自动预览、失败及尚未运行的草稿都不能增加一次成绩。
 const ran=r&&!err&&!r.demo&&r.model&&(!r.code||r.code===src)?{...r,code:src}:null;
 const latest=ran||(!err&&prior.findLast(a=>a.code===src));
 const logged=ran&&prior.some(a=>a.code===src&&a.stamp===ran.stamp&&a.r2===ran.r2);
 const history=ran&&!logged?[...prior,ran]:prior;
 const valid=l.steps?controlledHistory(l,latest,history):race?history.filter(l.match):[];
 if(latest&&l.accept(latest,history)===true)return [];

 // 只识别课堂语句中的名称、字面量、调用和分隔符，不解释或执行学生输入。
 // 字符串作为一整个词保留，因此里面的 #、等号、函数名都不会被误当作指令。
 const lexical=/#.*|\\\r?\n|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|[\p{L}_][\p{L}\p{N}_]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\n|[^\s]/gu;
 const lines=[];let pending=[],depth=0;
 function finish(){
  if(!pending.length)return;
  const all=pending;pending=[];
  if(['from','import'].includes(all[0].v))return;
  const name=all[1]?.v==='='?all[0].v:'';
  lines.push({...span(all),all,name,rhs:name?all.slice(2):all});
 }
 for(const m of src.matchAll(lexical)){
  const v=m[0];
  if(v.startsWith('#')||v.startsWith('\\\n')||v.startsWith('\\\r\n'))continue;
  if(!depth&&(v===';'||v==='\n')){finish();continue}
  if(v==='\n')continue;
  pending.push({v,start:m.index,end:m.index+v.length});
  if(['(','[','{'].includes(v))depth++;
  if([')',']','}'].includes(v))depth=Math.max(0,depth-1);
 }
 finish();
 const before=(line,title,why,example)=>spot(point(line?.start??src.length),title,why,example);
 function group(a,k){
  let level=0,j=k+1,part=[];const args=[];
  for(;j<a.length;j++){
   const tok=a[j].v;
   if(!level&&[')',']','}'].includes(tok))break;
   if(!level&&tok===','){args.push(part);part=[];continue}
   part.push(a[j]);
   if(['(','[','{'].includes(tok))level++;
   if([')',']','}'].includes(tok))level--;
  }
  if(part.length)args.push(part);
  return {args,inside:a.slice(k+1,j),open:a[k],close:a[j],stop:a[j]?.start??a.at(-1).end};
 }
 const definition=(v,limit=Infinity)=>lines.findLast(s=>s.name===v&&s.start<limit);
 const calls=[];
 for(const line of lines){
  const a=line.rhs;
  for(let k=0;k<a.length-1;k++)if(a[k+1].v==='('&&/^[\p{L}_]/u.test(a[k].v)){
   const g=group(a,k+1),owner=a[k-1]?.v==='.'?a[k-2]:null;
   calls.push({line,name:a[k].v,token:a[k],owner,...g,start:a[k].start,end:g.close?.end??line.end});
  }
 }
 const fits=calls.filter(c=>c.name==='fit'&&c.owner),fit=fits.at(-1);
 const predict=calls.findLast(c=>c.name==='predict'&&c.owner);
 const models=calls.filter(c=>methods.includes(c.name)||c.name==='LinearRegression');
 const model=(fit&&models.findLast(m=>m.line.name===fit.owner.v&&m.start<fit.start))||models.at(-1);
 const target=i<18?l.g-2:Math.max(0,methods.indexOf(model?.name));
 const nextModel=race?methods.findIndex(name=>!valid.some(a=>a.model===name)):-1;
 const order=nextModel>=0?nextModel:target;
 const variable=model?.line.name||fit?.owner.v||'model';
 const result=predict?.line.name||'pred';
 const score='r2_score(valid_y, '+result+')';
 const select=(phase)=>lines.find(s=>s.rhs[0]?.v===phase+'_data'&&s.rhs[1]?.v==='[');
 const train=select('train'),test=select('valid');
 const firstModel=model?.line||fit?.line||predict?.line;
 const x=train?.name||'X',v=test?.name||'V';
 const reference=[train,test].find(a=>a?.rhs[2]&&a.rhs[2].v!=='[')?.rhs[2].v;
 const colDef=definition(reference||'cols')||lines.find(a=>a.name&&a.rhs[0]?.v==='['&&/^['"]/.test(a.rhs[1]?.v));
 const colsName=colDef?.name||reference||'cols';
 const selectors=[train?.rhs,test?.rhs,fit?.args[0],predict?.args[0]].filter(a=>
  ['train_data','valid_data'].includes(a?.[0]?.v)&&a[1]?.v==='[');
 const direct=selectors.find(a=>a[2]?.v==='[');
 const colTokens=colDef?.rhs||direct?.slice(2,-1)||[];
 const columnGroup=colTokens[0]?.v==='['?group(colTokens,0):null;
 const unquote=a=>text(a).replace(/^['"]|['"]$/g,'');
 const names=columnGroup?.args.map(unquote)||[];
 const same=(a,b)=>a.join()===b.join();
 const single=!colDef&&!direct&&!train&&!test&&(final||feature&&text(fit?.args[0]||[])==='train_X');
 const columnGoal=challenge?three.slice(0,2):feature||final?one:three;
 const colWhy=final?'可从温度一列开始，也可选择更多预测前已知的条件。':
  challenge?'至少选两列，例如温度和生物质占比，后面只改模型的一个参数。':
  feature?'先用温度作参照，第二次只多给模型一列碳含量。':'依次选温度、生物质占比和混料干基碳含量，才能和前面的实验比较。';
 if(!single){
  const need=feature&&latest&&l.match(latest)&&l.pair(latest,history);
  if(need&&need.filter(Boolean).length===1){
   const add=!!need[0];
   const goal=add?two:one;
   if(!same(names,goal))return spot(span(colTokens,colDef?.end),add?'给温度再加一列碳含量':'只保留温度再运行',
    '保持模型和参数不变，比较两次验证 R² 才能看出多给一列的影响。',list(goal));
  }
  if(!colDef&&!direct)return before(train||test||firstModel||lines[0],challenge?'先选至少两列输入':'先列出要用的输入',colWhy,colsName+' = '+list(columnGoal));
  const known=names.length&&names.every(c=>usable.includes(c))&&new Set(names).size===names.length;
  const wrong=!known||(!final&&(challenge?names.length<2:feature?!same(names,one)&&!same(names,two):!same(names,three)));
  if(wrong){
   const replacement=challenge&&known?[...names,three.find(c=>!names.includes(c))]:columnGoal;
   return spot(span(colTokens,colDef?.end),challenge?'选两列或更多不同的输入':feature?'先只保留温度':final?'选一列或更多输入':'把输入恢复为指定三列',colWhy,list(replacement));
  }
  const inline=(arg,part)=>arg?.[0]?.v===part+'_data'&&arg[1]?.v==='[';
  if(!train&&!inline(fit?.args[0],'train'))return before(test||firstModel,'取出训练输入 X','从训练表选出刚才写下的列，供模型学习。','X = train_data['+(colDef?colsName:list(names))+']');
  if(!test&&!inline(predict?.args[0],'valid'))return before(firstModel,'取出验证输入 V','从验证表取同样的列，顺序也要一样。','V = valid_data['+(colDef?colsName:list(names))+']');
  for(const select of selectors){
   const arg=select.slice(2,-1);
   if(text(arg)===colsName||arg[0]?.v==='['&&same(group(arg,0).args.map(unquote),names))continue;
   if(colDef||arg[0]?.v==='[')
    return spot(span(arg,select[1].end),'让两张表用同样的列','训练和验证需要相同的列名和顺序。',colDef?colsName:list(names));
  }
 }else if(feature&&latest&&l.match(latest)){
  return before(firstModel,'把训练输入改为两列','先在模型前取出温度和碳含量，下一步再取相同的验证列。','X = train_data['+list(two)+']');
 }
 const intro=challenge?['Ridge(alpha=1.0)','KNeighborsRegressor(n_neighbors=7)',
  'DecisionTreeRegressor(max_depth=6, min_samples_leaf=4, random_state=42)',
  'RandomForestRegressor(n_estimators=50, max_depth=6, random_state=42)'][target]:constructors[order];
 const modelWhy=final?'任选学过的四种模型之一，示例用岭回归和温度开始。':
  challenge?'给 '+l.param+' 选一个起始值，其他参数在三次实验中保持不变。':'括号里的参数控制模型怎样学习，下一步用 fit 给它训练数据。';
 if(!model)return before(fit?.line||predict?.line,final?'先选一个回归模型':'新建'+labels[order]+'模型',modelWhy,variable+' = '+intro);
 if(!methods.includes(model.name)||i<18&&model.name!==methods[target])
  return spot(model,'换成'+labels[order],modelWhy,intro);
 if((race||challenge)&&fits.length>1)
  return spot(fits[0].line,'每次只训练一个模型','删去多余的训练语句，保留和本次预测配套的 fit。');
 if(race&&nextModel>=0&&valid.some(a=>a.model===model.name))
  return spot(model,'下一次换成'+labels[nextModel],'只替换等号右边的模型，保留相同的三列和训练、评分代码。',constructors[nextModel]);

 const params=Object.fromEntries(model.args.filter(arg=>arg[1]?.v==='=').map(arg=>[arg[0].v,arg]));
 if(params.max_dept)return spot(params.max_dept[0],'把 max_dept 改成 max_depth','最后补上字母 h，depth 表示深度，等号右边的 2 保留。','max_depth');
 const defaults=[{alpha:1},{n_neighbors:5,p:2,weights:'uniform'},
  {max_depth:3,min_samples_leaf:1,random_state:42},{n_estimators:30,max_depth:4,min_samples_leaf:1,random_state:42}][target];
 function tokensFor(k){
  const arg=params[k]?.slice(2)||[];
  const d=arg.length===1?definition(arg[0].v,model.start):null;
  return d?.rhs.length?d.rhs:arg;
 }
 function value(k){
  if(latest&&Object.hasOwn(latest.params,k))return latest.params[k];
  if(!params[k])return defaults[k];
  const s=text(tokensFor(k));
  if(/^['"]/.test(s))return s.slice(1,-1);
  if(s==='None')return null;
  if(s==='True'||s==='False')return s==='True';
  return s!==''&&Number.isFinite(Number(s))?Number(s):undefined;
 }
 function adjust(k,goal,title,why){
  const rhs=typeof goal==='string'?JSON.stringify(goal):String(goal);
  if(!params[k]){
   const sep=model.inside.length&&model.inside.at(-1).v!==','?', ':'';
   return spot(point(model.stop),'在括号里添加 '+k,why,sep+k+'='+rhs);
  }
  return spot(span(tokensFor(k),params[k][1].end),title,why,rhs);
 }
 if((challenge||l.steps||feature)&&params.random_state&&value('random_state')===null&&
     (target>=2||['sag','saga'].includes(value('solver'))))
  return adjust('random_state',42,'固定随机种子再调参','None 会让每次运行使用不同的随机状态。固定一个整数，之后只改要研究的参数。');
 if(l.steps&&target>=2&&latest?.wire_params?.max_features==='int:1'&&params.max_features)
  return spot(span(tokensFor('max_features'),params.max_features[1].end),'把整数 1 改成比例 1.0','整数 1 只考虑一列，比例 1.0 考虑所有列。','1.0');
 const lock=i<18&&!challenge?[{},{weights:'uniform',p:2},{min_samples_leaf:1,random_state:42},
  {max_depth:5,min_samples_leaf:2,random_state:42}][target]:{};
 if(i<18&&!challenge&&target>=2)Object.assign(lock,{min_samples_split:2,max_features:1,ccp_alpha:0});
 for(const [k,v] of Object.entries(lock)){
  if(!params[k]||value(k)===undefined||value(k)===v||k==='max_features'&&value(k)===null)continue;
  return adjust(k,v,'把 '+k+' 恢复为 '+v,'这项要保持不变，避免同时改动两个条件。');
 }
 const task={6:['alpha',1],9:['n_neighbors',5],12:['max_depth',2],15:['n_estimators',10]}[i];
 if(task){
  const [k,goal]=task;
  if(value(k)!==undefined&&value(k)!==goal)return adjust(k,goal,'把 '+k+' 改成 '+goal,meanings[k]);
 }
 if(l.steps){
  const key=l.param,seen=new Set(valid.map(a=>a.params[key]));
  const next=l.steps.find(n=>!seen.has(n)),curr=value(key);
  if(curr!==undefined&&(!l.steps.includes(curr)||seen.has(curr)&&next!==undefined)){
   const goal=next??l.steps[0];
   return adjust(key,goal,'把 '+key+' 改成 '+goal,meanings[key]+'本课只改这个数，每改一次就运行一次。');
  }
 }
 if(challenge){
  const key=l.param,current=value(key),[min,max]=ranges[key],examples=choices[key];
  if(current!==undefined&&(!Number.isFinite(current)||current<min||current>max||key!=='alpha'&&!Number.isInteger(current)))
   return adjust(key,examples[0],'给 '+key+' 选一个有效值','本课可选 '+min+' 到 '+max+(key==='alpha'?' 之间的数。':' 之间的整数。'));
  if(latest&&l.match(latest)){
   const rows=l.rounds(latest,history);
   if(rows.length>=3){
    const best=Math.max(...rows.map(a=>a.r2));
    if(Math.abs(latest.r2-best)<1e-10)return [];
    const winner=rows.find(a=>a.r2===best);
    return adjust(key,winner.params[key],'复跑验证 R² 最高的一档','对照「本课记录」的验证 R²，选最高的已试值，再运行一次。');
   }
   const unseen=examples.find(x=>!rows.some(a=>a.params[key]===x));
   return adjust(key,unseen,'只改 '+key+'，试第 '+(rows.length+1)+' 档','同样输入和设置下已试 '+rows.length+' 档，换一个没试过的值，例子仅供参考。');
  }
 }
 const tx=single?'train_X':x,vx=single?'valid_X':v;
 const training=variable+'.fit('+tx+', train_y)',prediction='pred = '+variable+'.predict('+vx+')';
 const prints=calls.filter(c=>c.name==='print');
 const visible=metric=>prints.some(c=>c.start<metric.start&&c.end>=metric.end||
  c.start>metric.end&&metric.line.name&&c.inside.some(a=>a.v===metric.line.name));
 const metrics=calls.filter(c=>['r2_score','mean_absolute_error','root_mean_squared_error'].includes(c.name));
 const wanted=c=>c.name==='r2_score'||final&&c.name==='mean_absolute_error';
 const metric=metrics.findLast(c=>wanted(c)&&visible(c))||metrics.findLast(wanted)||metrics.at(-1);
 const display=calls.findLast(c=>c.name==='print'&&c.start>(predict?.end??model.end));
 if(!fit)return before(predict?.line||metric?.line||display?.line,'用 fit 训练模型','把训练条件 '+tx+' 和对应的油产率 train_y 一起交给模型。',training);
 if(!fit.args[0]?.length||text(fit.args[0])==='train_X'&&!single||text(fit.args[0])==='valid_X'||text(fit.args[0])===v)
  return spot(span(fit.args[0]||[],fit.open.end),'把训练输入填成 '+tx,'第一个位置放训练条件，第二个位置放同一批记录的油产率。',fit.args.length<2?tx+', train_y':tx);
 if(!fit.args[1]?.length||text(fit.args[1])==='valid_y')
  return spot(span(fit.args[1]||[],fit.stop),'补上训练答案 train_y','训练时只给模型看训练集的答案，验证答案留到打分。',fit.inside.at(-1)?.v===','||fit.args[1]?.length?'train_y':', train_y');
 if(!predict)return before(metric?.line||display?.line,'用 predict 预测验证集','只传验证条件 '+vx+'，把预测结果存进 pred。',prediction);
 if(!predict.args[0]?.length||['train_X','train_y','valid_y',x].includes(text(predict.args[0]))||!single&&text(predict.args[0])==='valid_X')
  return spot(span(predict.args[0]||[],predict.open.end),'预测时只传 '+vx,'验证条件要与训练输入用相同的列和顺序。',vx);
 if(metric&&metric.name!=='r2_score'&&!(final&&metric.name==='mean_absolute_error'))
  return spot(metric.token,'把 '+metric.name+' 换成 r2_score','保留括号里的验证答案和预测值，R² 越接近 1 越好。','r2_score');
 if(metric&&(!metric.args[0]?.length||!metric.args[1]?.length||text(metric.args[0])==='train_y'||text(metric.args[1])==='valid_y'))
  return spot(span(metric.inside,metric.open.end),'先写验证答案，再写预测值','把同一批记录的油产率和预测值配对打分。','valid_y, '+result);
 const printGoal='print('+score+')';
 if(!metric&&display)return spot(span(display.inside,display.open.end),'在 print 里计算验证 R²','用 valid_y 对照模型刚算出的 '+result+'，让程序打印分数。',score);
 if(!metric)return before(null,final?'打印验证 R² 或 MAE':'打印验证 R²','把验证答案 valid_y 和预测值 '+result+' 交给评分函数，再用 print 显示。',printGoal);
 if(!visible(metric)||latest&&!printedMetric(latest,metric.name))
  return before(null,'把验证分数打印出来','只计算分数不会显示结果，把分数放进 print 的括号里。',metric.line.name?'print('+metric.line.name+')':printGoal);
 return [];
}
