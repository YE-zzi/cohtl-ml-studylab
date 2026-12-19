'use strict';
// 每步只收一次明确的操作证据。试运行、改错和其他探索都保留在本课记录里。
const Drill=(()=>{
 const outline=[
  '固定猜测 试误差 存变量做加法 反向对照','绝对误差 换记录 判断方向 独立核对','训练均值 核对误差 前12条 扩到36条',
  '分清两表 取最后一行 配对读取 检查行数','训练预测 核对首条 三项同屏 末条复查','调用函数 自己推算 前6条 局部与整体',
  '三列预测 核对首条 改惩罚强度 选优复验','三档对照 自选第四档 选优复验','自主三档 复现最优 换输入 按MAE复验',
  '等权近邻 核对首条 换权重 选优复验','三档对照 自选第四档 选优复验','自主三档 复现最优 换输入 按MAE复验',
  '修好分支 核对首条 换分裂准则 选优复验','三档对照 自选第四档 选优复验','自主三档 复现最优 换输入 按MAE复验',
  '十棵树 核对首条 换抽样方式 选优复验','三档对照 自选第四档 选优复验','自主三档 复现最优 换输入 按MAE复验',
  '温度 加进料碳 自选第三列 选优复验','同列四模型 按R²复验 换指标对照','独立建模 第二档 第三档 复现最优 改一列 换模型 最终复验'
 ].map(t=>t.split(' '));
 const baseCount=i=>i<6||i===18?2:lessons[i].challenge||i===19?4:lessons[i].steps?3:1;
 const count=i=>({7:5,10:5,13:5,16:5,8:6,11:6,14:6,17:6,19:6,20:7})[i]||4;
 const done=i=>state.done.includes(i);
 const doc=i=>state.drills?.[i];
 const extra=i=>!!doc(i)&&!done(i);
 const strip=(r)=>Object.fromEntries(['code','stamp','model','params','wire_params','features','mae','r2','train_r2','trial_seed','values','one_error','calls'].map(k=>[k,r[k]]));
 const nearby=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<1e-10;
 const hasProof=(r,kind,data={})=>r.proof?.some(p=>p.kind===kind&&Object.entries(data).every(([k,v])=>v===p[k]));
 const lastProof=(r,kind)=>r.proof?.findLast(p=>p.kind===kind);
 const real=(r,m)=>hasProof(r,m)&&nearby(lastProof(r,m).value,m==='r2_score'?r.r2:r.mae);
 const oneFit=r=>lessonModels.includes(r.model)&&r.calls.filter(c=>c==='fit').length===1&&!varyingSeed(r);
 const match=(a,b)=>!otherChanges(a,b).length&&nearby(a.r2,b.r2)&&nearby(a.mae,b.mae);
 const mainKey=r=>['alpha','n_neighbors','max_depth','n_estimators'][lessonModels.indexOf(r.model)];
 const spans={alpha:'0 到 1000',n_neighbors:'1 到 50 的整数',max_depth:'1 到 20 的整数',n_estimators:'1 到 300 的整数'};
 const fixSeed='请把 random_state 固定为一个整数，再运行本次实验。';
 function group(i,h,latest=h.at(-1)){
  if(!latest)return [];
  const l=lessons[i];
  if(l.models)return l.models.map(name=>h.findLast(a=>a.model===name&&l.match(a)&&!varyingSeed(a))).filter(Boolean);
  if(l.pair){const a=h.findLast(l.match);return a?l.pair(a,h).filter(Boolean):[]}
  if(l.steps){
   const all=controlledHistory(l,latest,h);
   return l.steps.map(v=>all.findLast(a=>a.params[l.param]===v)).filter(Boolean)
  }
  if(l.challenge){const a=h.findLast(l.match);return a?l.rounds(a,h):[]}
  return [latest]
 }
 // 保留旧版过关凭据与草稿。旧的勾只抵基础部分，不重放运行也不凭空补分。
 function migrate(){
  if(state.drillEdition)return;
  state.drillEdition=1;state.drills={};state.basicCredits=state.done.slice();state.done=[];
  for(const i of state.basicCredits){
   const h=state.history.filter(a=>a.id===i&&(a.round??0)===lessonRound(i));
   const last=h.findLastIndex(a=>a.passed);
   if(last<0)continue;
   const r=h[last],rows=group(i,h.slice(0,last+1),r);
   if(i>=6&&(!oneFit(r)||rows.some(v=>!oneFit(v))||rows.length<baseCount(i)-Number(!!lessons[i].challenge)))continue;
   if(i===0&&!Number.isInteger(r.values?.guess))continue;
   state.drills[i]={base:rows.map(strip),ref:strip(r),steps:[],legacy:true};
  }
  save()
 }
 function progress(i,h=hist()){
  if(done(i))return count(i);
  if(doc(i))return baseCount(i)+doc(i).steps.length;
  if(i<6)return Number(isExtra(i));
  if(baseCount(i)===1)return 0;
  return Math.min(baseCount(i)-1,group(i,h).length)
 }
 const finished=i=>doc(i)?.steps.at(-1)||doc(i)?.ref;
 const normalize=s=>(s||'').replace(/#[^\n]*/g,'').replace(/\s+/g,'').replace(/['"]/g,'"');
 function basic(i,r,h){
  const second=isExtra(i),was=state.warm?.[i];
  if(i<6&&second&&normalize(was)===normalize(r.code))return '这份代码已经运行过。请改动这一步要计算的内容，再运行。';
  if(i<6){
   let valid=false,msg;
   const g=r.values.guess;
   if(i===0){valid=hasProof(r,'guess',{value:g});msg='请打印 guess 变量本身，直接打印一个数字看不出变量是否生效。'}
   if(i===1)return markTask(i,r,h);
   if(i===2){
    valid=second?hasProof(r,'absolute_error',{index:0,guess:g,source:'mean',n:216}):hasProof(r,'guess',{value:g,source:'mean',n:216});
    msg=second?'用训练均值作 guess，打印它与第 1 条验证答案的绝对误差。':'把全部训练答案的平均值存为 guess，打印这个变量。'
   }
   if(i===3){
    valid=second?hasProof(r,'valid_X',{index:71})&&hasProof(r,'valid_y',{index:71}):hasProof(r,'train_X',{index:0})&&hasProof(r,'train_y',{index:0})&&['train','valid'].every(part=>hasProof(r,'len',{part}));
    msg=second?'打印验证表末行的温度和产率，两个下标都要指向最后一行。':'读取训练首行的条件和答案，再用 len 打印训练和验证行数。'
   }
   if(i===4){
    valid=isLin(r)&&(second?hasProof(r,'pred_error',{index:0}):hasProof(r,'pred_slice',{n:3})||[0,1,2].every(index=>hasProof(r,'pred',{index})));
    msg=second?'把第 1 条预测和第 1 条答案相减，打印差的绝对值。':'打印模型给出的前三条预测。'
   }
   if(i===5){
    valid=isLin(r)&&real(r,'mean_absolute_error')&&(!second||hasProof(r,'manual_mae',{n:72}));
    msg=second?'要打印两种算法的结果。第二种先对 72 对值逐项相减、取绝对值，再求均值。':'请实际打印函数算出的验证 MAE。'
   }
   if(!valid)return msg;
   if(second&&i>=2)return true;
  }else{
   if(varyingSeed(r))return fixSeed;
   if(!oneFit(r))return '一次只训练一个本课模型，预测验证表，打印评分。';
   if(!real(r,'r2_score')&&!(i===20&&real(r,'mean_absolute_error')))return i===20?'请打印这次预测的验证 R² 或 MAE。':'请打印这次预测的验证 R²。';
   if(i===20&&new Set(r.features).size!==r.features.length)return '输入列不要重复。'
  }
  return markTask(i,r,h)
 }
 const item=(task,why,hint,check,locate='print')=>({task,tips:[why,hint],check,locate});
 function foundation(i,d,k){
  const a=d.ref,g=a.values.guess;
  const pair=(r,index)=>['pred','valid_y','pred_error'].every(kind=>hasProof(r,kind,{index}));
  if(i===0){
   const offset=k? -3:3;
   return item('用一个变量存下上次选的 '+g+'。用它'+(k?'减':'加')+' 3 得到 guess，打印 guess。','先在 guess 上方定义 base，再改 guess 等号右侧。图表读取 guess，改 print 只影响显示。','先在开头写 base = '+g+'。把 guess 右边的固定数字换成用 base 做的运算。',
    r=>r.mode==='constant'&&r.values.guess===g+offset&&hasProof(r,'guess',{source:'shift',base:g,offset,value:g+offset})||'先把 '+g+' 存进一个变量，再用这个变量'+(k?'减':'加')+' 3。请打印算出来的 guess。','guess')
  }
  if(i===1){
   const index=k?7:4,guess=k?35:45;
   return item(k?'猜 35，换第 8 条。打印实际值、guess 和绝对误差。':'猜 45，取第 5 条。打印「实际值 − guess」以及它的绝对值。','让实际值减去猜测。负数代表猜高，正数代表猜低。','第 '+(index+1)+' 条下标为 '+index+'。用变量存差值，print 可以用逗号一次显示多个结果。',
    r=>r.mode==='constant'&&r.values.guess===guess&&r.one_error?.index===index&&hasProof(r,'absolute_error',{index,guess})&&
      (k?hasProof(r,'valid_y',{index})&&hasProof(r,'guess',{value:guess}):hasProof(r,'difference',{index,guess,reverse:false}))||
      (k?'核对第 8 条和 guess = 35，三项都要打印。':'请打印第 5 条的实际值减 45 的带符号差，再打印绝对误差。两项都要用 guess 算。'),'valid_y')
  }
  if(i===2){
   const n=k?36:12;
   return item('只用前 '+n+' 条训练答案的均值作 guess，打印 guess 及它对第 1 条验证记录的绝对误差。','切片 train_y[:5] 表示取前 5 条，接 .mean() 求均值。换成题目要求的条数，验证下标不变。','先把切片放到 train_y 和 .mean() 之间。用第 1 条验证答案减去 guess，取绝对值后打印。',
    r=>r.mode==='constant'&&hasProof(r,'guess',{source:'mean',n,value:r.values.guess})&&hasProof(r,'absolute_error',{source:'mean',n,index:0,guess:r.values.guess})||'先切前 '+n+' 条训练答案再求均值。请打印这个猜测和第 1 条绝对误差。','train_y')
  }
  if(i===3){
   return k?item('用 len 计算并打印两表总行数，以及训练比验证多几行。','验证记录必须另留，不能混进训练集。','先分别求长度并存为两个变量，再打印两者的和与差。',
    r=>hasProof(r,'len_add',{value:288})&&hasProof(r,'len_sub',{left:'train',right:'valid',value:144})||'请用两边真实的长度相加，再用训练行数减去验证行数。两项都需要打印。','len'):
    item('从训练表和验证表各取第 3 行，分别打印温度和对应的油产率。','X 与 y 来自同一张表时，下标必须对应。','第 3 条下标为 2。X 同时需要行、列下标，温度列是 0。',
    r=>['train_X','train_y','valid_X','valid_y'].every(kind=>hasProof(r,kind,{index:2}))||'需要两对数据。检查 train_X、train_y、valid_X、valid_y 的第 3 行是否都打印了。','train_X')
  }
  if(i===4){
   const index=k?71:1;
   return item('保留温度线性回归。打印验证表'+(k?'最后一条':'第 2 条')+'的预测、实际值和绝对误差。','即使两个实验温度相同，测到的产率也可能不同。','用同一个下标取 pred 与 valid_y，再打印两者之差的绝对值。'+(k?'最后一条可用 -1。':''),
    r=>isLin(r)&&!otherChanges(a,r).length&&pair(r,index)||'保持模型不变，同一行的预测、验证答案、绝对误差要全部打印。')
  }
  const n=k?24:6;
  return item('用减法、abs 和 mean 手算并打印前 '+n+' 条的 MAE。'+(k?'再用函数打印全部 72 条的 MAE。':''),'两边要取同样的行。局部误差有时会让模型看起来比实际更好。','例如前 3 条用 valid_y[:3] 和 pred[:3]。对差值取绝对值再求平均。函数评估整批时不要切片。',
   r=>isLin(r)&&!otherChanges(a,r).length&&hasProof(r,'manual_mae',{n})&&(!k||real(r,'mean_absolute_error'))||'请对齐前 '+n+' 条的预测和实际值，先取绝对值再平均。'+(k?'还需要函数算的全部 MAE。':''),'abs')
 }
 const dual=r=>real(r,'r2_score')&&real(r,'mean_absolute_error');
 const errorAt=(r,index)=>hasProof(r,'pred_error',{index});
 const both='同时打印验证 R² 和 MAE';
 const metricsHint='对同一批 valid_y 和预测值，分别调用 r2_score 和 mean_absolute_error 并打印。';
 const singleHint='用相同的下标从预测数组和 valid_y 中取值，打印差的绝对值。';
 const errorMsg='请用这次预测的结果计算并打印，直接写出数字不会记入进度。';
 const labels=['岭回归','近邻回归','决策树','随机森林'];
 const nameOf=a=>labels[lessonModels.indexOf(a.model)];
 function stillAligned(a,b,from,to){
  return Array.isArray(a)&&Array.isArray(b)&&from.every((key,j)=>!to.includes(key)||a[j]===b[to.indexOf(key)])
 }
 function exactlyOne(from,to){
  const diff=otherChanges(from,to,'输入列').filter(key=>{
   const u=from.params[key],v=to.params[key];
   if(key==='monotonic_cst')return !stillAligned(u,v,from.features,to.features);
   if(key==='metric_params'&&u?.w&&v?.w&&u.p===v.p)return !stillAligned(u.w,v.w,from.features,to.features);
   return true
  });
  if(diff.length)return '只改输入列。请还原 '+diff.join('、')+'。';
  const a=from.features,b=to.features;
  if(new Set(b).size!==b.length||a.length===b.length||Math.abs(a.length-b.length)!==1)return '列名不要重复，只增加或去掉一列。';
  const [small,large]=a.length<b.length?[a,b]:[b,a];
  return large.filter(k=>small.includes(k)).join()===small.join()||'请保留其余列原来的顺序，只增减一列。'
 }
 function moveColumn(a,add=false){
  return item((add?'在温度和进料碳后增加一列。':'沿用刚选的参数，只增加或去掉一个输入列。')+'保持模型不变，打印验证 R²。','点标题下的「可选列名」查找或复制列名。每次只增减一列，才能观察这一列带来的差异。','训练和验证使用同一个列表。列数改变后若设置了按列的权重或约束，还要对齐长度。',
   r=>{if(!real(r,'r2_score'))return '请打印验证 R²。';
    if(add&&r.features.length!==3)return '请在原来两列后加上第三列。';
    return exactlyOne(a,r)},'cols')
 }
 function best(rows,by='r2'){
  const v=(by==='r2'?Math.max:Math.min)(...rows.map(a=>a[by]));
  return rows.filter(a=>nearby(a[by],v))
 }
 function replay(rows,by,first=false,lead=''){
  const metric=by==='r2'?'验证 R² 最高':'验证 MAE 最低';
  return item(lead+'复跑'+metric+'的方案，'+both+'。'+(first?'再打印第 1 条绝对误差。':''),
   '点「本课清单」看候选分数和代码。按整批分数挑选，保留原输入、模型和参数。并列可任选。',metricsHint+(first?singleHint:''),
   r=>!rows.some(a=>match(a,r))?'这组设置不在候选中。点「本课清单」可载入原代码。':
    !best(rows,by).some(a=>match(a,r))?'这次没有选到'+metric+'的方案。请对照清单的分数。':
    !dual(r)?metricsHint:first&&!errorAt(r,0)?singleHint:true,'model')
 }
 // 每一组模型都练一次与其原理有关的改动。
 function alternate(a){
  const group=lessonModels.indexOf(a.model);
  if(group===0)return ['alpha',30,'alpha 改成 30','加大对系数的限制。打开预测拆解，比较各列对预测的贡献。'];
  if(group===1)return ['weights','distance','weights 改成 "distance"','距离越小，邻居的权重通常越大。点预测拆解，看权重是否仍然相等。'];
  if(group===2)return a.params.criterion==='absolute_error'?['criterion','squared_error','criterion 改成 "squared_error"','叶内用均值预测，分裂时优先降低平方误差。']:['criterion','absolute_error','设置 criterion="absolute_error"','分裂时改用绝对误差，叶内用中位数预测。'];
  if(a.params.oob_score||a.params.max_samples!=null)return ['max_depth',3,'max_depth 改成 3','限制每棵树的深度，降低单棵树的复杂度。'];
  return a.params.bootstrap===false?['bootstrap',true,'设置 bootstrap=True','每棵树有放回抽样，同一行可能重复。']:['bootstrap',false,'设置 bootstrap=False','每棵树改用全部训练记录。看各棵树的预测是否还像之前那样分散。']
 }
 function variation(a,key,previous,number){
  const prev=previous.map(b=>effectiveOption(b,key));
  return item('第 '+number+' 档只改 '+key+'，自选新值并打印验证 R²。已试 '+prev.map(v=>v??'None').join('、')+'。',
   '一次只改这一项。看看训练分和验证分变化的方向是否相同。','本步 '+key+' 可取 '+spans[key]+'。在已试过的值之间或两侧另选一个。',
   r=>{const diff=otherChanges(a,r,key),v=effectiveOption(r,key);
    if(diff.length)return '还改了 '+diff.join('、')+'，请还原。';
    if(prev.includes(v))return '这是已试过的值，再选一个新的 '+key+'。';
    const max={alpha:1000,n_neighbors:50,max_depth:20,n_estimators:300}[key];
    if(!Number.isFinite(v)||v>max||v<(key==='alpha'?0:1)||(key!=='alpha'&&!Number.isInteger(v)))return key+' 可选 '+spans[key]+'。';
    return real(r,'r2_score')||'请打印本次验证 R²。'},key)
 }
 function candidates(i,d,k){
  const a=d.ref,s=d.steps;
  if(i<6)return [];
  if(i===20)return k<3?[a,...s.slice(0,2)]:k===3?[s[2]]:k===4?[s[3]]:[s[3],s[4]];
  if(i===19)return k?d.base.filter(v=>v.model!==s[0].model):d.base;
  if(i===18||lessons[i].steps)return [...d.base,...s.slice(0,1)];
  if(lessons[i].challenge)return [a,...s.slice(0,1)];
  return [a,...s.slice(1,2)]
 }
 function info(i=slot){
  const d=doc(i);if(!d||done(i))return null;
  const a=d.ref,s=d.steps,k=s.length;
  if(i<6)return foundation(i,d,k);
  const pool=candidates(i,d,k),l=lessons[i];
  if(i===20){
   if(k<2)return variation(a,mainKey(a),pool,k+2);
   if(k===2)return replay(pool,'r2');
   if(k===3)return moveColumn(s[2]);
   if(k===4)return item('保留新输入，换一种课堂模型，训练并打印验证 R²。','比较模型时保持同样的列和顺序，固定随机种子。','从岭回归、近邻、决策树、随机森林里选另一种，训练与验证都沿用刚才的输入。',
    r=>r.model===s[3].model?'需要另一类模型。':r.features.join()!==s[3].features.join()?'请保留上一步的新输入及顺序。':real(r,'r2_score')||'打印该模型的验证 R²。','model');
   return replay(pool,'mae',true,'比较新输入下的两种模型。')
  }
  if(i===19)return k?replay(pool,'mae',true,'排除上步选中的模型。'):replay(pool,'r2',true,'比较四个模型。');
  if(i===18)return k?replay(pool,'r2'):moveColumn(d.base[1],true);
  if(l.challenge)return k?replay(pool,'mae',true,'比较换列前后。'):moveColumn(a);
  if(l.steps)return k?replay(pool,'r2'):variation(a,l.param,d.base,4);
  const [key,value,how,why]=alternate(a);
  if(k===2)return replay(pool,'r2');
  return item((k?'只调整一个参数。'+how+'。':'保持当前设置。')+'打印第 1 条的预测、实际值、绝对误差和整批验证 R²。',
   k?why:'先点预测拆解查看第 1 条，再回到代码。第 1 条只代表这次实验。',singleHint+(k?'若模型没有这个参数，在模型括号内用逗号分隔添加。':'可以添加多行 print。'),
   r=>{const diff=otherChanges(a,r,k?key:undefined);
    if(diff.length)return '保留原设置，请还原 '+diff.join('、')+'。';
    if(k&&effectiveOption(r,key)!==value)return how+'，其他参数不动。';
    return real(r,'r2_score')&&['pred','valid_y','pred_error'].every(kind=>hasProof(r,kind,{index:0}))||'还需打印第 1 条预测值、实际值、绝对误差和验证 R²。'},k?key:'print')
 }
 function grade(i,r,h){
  if(done(i))return '本课已完成。新实验仍保存在本课记录中，想从头做可用「初始化本课」。';
  const d=doc(i);
  if(!d){
   const pass=basic(i,r,h);
   if(pass!==true)return pass;
   const rows=group(i,h,r);
   if(i>=6&&rows.some(a=>!oneFit(a)))return '这组记录还有未固定的随机设置，请固定种子后重跑。';
   state.drills[i]={base:rows.map(strip),ref:strip(r),steps:[]};
   if(i>=6)return '基础实验通过。'+(lessons[i].challenge?learningFeedback(current(),r,h):'继续在本课用代码验证。');
   return i===1?'第 2 条绝对误差为 '+num(r.one_error.delta,3)+' 个百分点。下一步区分猜高和猜低。':'基础两步通过。换一个条件自己做。'
  }
  if(i>=6&&!oneFit(r))return varyingSeed(r)?fixSeed:'每次只训练一个课堂模型，打印验证结果。';
  const step=info(i),ok=step.check(r);
  if(ok!==true)return ok||errorMsg;
  if(i<6&&[d.ref,...d.steps].some(a=>normalize(a.code)===normalize(r.code)))return '请针对当前要求重新计算，重复提交上一步代码不会推进。';
  d.steps.push(strip(r));
  return baseCount(i)+d.steps.length===count(i)?true:'这一步通过。上方已切换到下一项。'
 }
 function summary(i,r){
  const d=doc(i),a=d.ref,s=d.steps;
  if(i===0)return '三次平均误差分别为 '+[a,...s].map(x=>x.values.guess+' → '+num(x.mae,3)).join('，')+'。越小越好。';
  if(i===1)return '第 8 条实际值为 '+num(r.one_error.actual,3)+'。猜 35，绝对误差为 '+num(r.one_error.delta,3)+' 个百分点。';
  if(i===2)return '使用全部、前 12、前 36 条训练答案时，验证 MAE 分别为 '+[a,...s].map(x=>num(x.mae,3)).join('、')+'。相同验证表才能比较。';
  if(i===3)return '训练 216 条，验证 72 条，合计 288 条。两边来源分开。';
  if(i===4)return '末条预测 '+num(r.points[71].pred,3)+'，实际 '+num(r.points[71].y,3)+'。温度相同的记录，直线给出相同预测。';
  if(i===5)return '前 24 条 MAE 为 '+num(lastProof(r,'manual_mae').value,3)+'，整批为 '+num(r.mae,3)+'。比较方案要用同一批记录。';
  const pool=candidates(i,d,s.length-1);
  const spread=Math.max(...pool.map(v=>v.r2))-Math.min(...pool.map(v=>v.r2));
  return '完成 '+count(i)+' 项。选用'+nameOf(r)+'，验证 R² '+num(r.r2,5)+'，MAE '+num(r.mae,3)+'。'+(r.r2<0?'仍弱于验证均值参照，模型还需改进。':'候选的验证 R² 最大相差 '+num(spread,5)+'。还应换新来源检验。')
 }
 function labelsFor(i){
  const arr=outline[i].slice(),l=lessons[i];
  if(l.steps)arr.splice(0,1,...l.steps.map(x=>l.param+' = '+x));
  if(l.challenge)arr.splice(0,1,'自定起点','第二档','第三档');
  if(l.models)arr.splice(0,1,...courseNames);
  return arr
 }
 function label(i){
  const p=progress(i),total=count(i);
  return done(i)?'已完成 '+total+'/'+total:(i<6&&p<2?(p?'自己试':'跟做'):p<baseCount(i)?'基础实验':'动手练习')+' '+Math.min(total,p+1)+'/'+total
 }
 function header(){
  if(slot<0||page!=='class'||!$('.mission'))return;
  const i=slot,p=progress(i),l=lessons[i],n=count(i),d=doc(i),task=info(i);
  const labelNode=$('.missionLabel');
  labelNode.textContent=label(i);
  const title=done(i)?'本轮 '+n+' 项已完成。'+(i===lessons.length-1?'可做空白复验，或去独立项目检验新来源。':'可以继续自由实验，或进入下一课。'):task?.task||taskInfo().task;
  $('.missionText').innerHTML=format(title);
  if(!$('#drillStrip'))$('.mission').insertAdjacentHTML('beforebegin','<div id="drillStrip"></div>');
  let labels=labelsFor(i);
  if(!d&&(l.models||l.steps||l.pair)){
   const attempts=group(i,hist()),already=(j)=>attempts.some(r=>l.models?r.model===l.models[j]:l.steps?r.params[l.param]===l.steps[j]:r.features.length===j+1);
   const start=labels.splice(0,baseCount(i));
   labels=[...start.filter((t,j)=>already(j)),...start.filter((t,j)=>!already(j)),...labels]
  }
  const text=(d?.legacy&&!done(i)?'旧版基础已保留 · ':!d&&state.basicCredits?.includes(i)&&!lessonRound(i)?'旧版已学 · 请重建对照 · ':'')+(done(i)?'全部完成':labels[p]);
  $('#drillStrip').innerHTML=`${btn("write-"+(i+1),"带我写 · 分步练习","code","blankEntry")}<span class="drillTrack" aria-label="完成 ${p} 项，共 ${n} 项">${labels.map((s,j)=>`<i title="${esc(s)}" class="${j<p?'met':j===p?'active':''}"></i>`).join('')}</span><strong>${esc(text)}</strong><span class="drillTally">已完成 ${p} / ${n}</span>${btn('drillList','本课清单'+(task&&i>=6?' · 看分数':''),'book','link')}${i>=2?btn('blankOpen',TransferTest.passed(i+1)?'复验已通过':'空白复验',TransferTest.passed(i+1)?'check':'code','blankEntry'):''}`;
  $('#drillStrip').dataset.progress=String(p);
  $('[data-act="help"]').hidden=!!done(i)||!!(i>=6&&state.solo?.[i]);
  if(done(i))$('#hints').hidden=true
 }
 function pool(){
  const d=doc(slot);
  if(!d)return [];
  if(slot<6)return [d.ref,...d.steps];
  return candidates(slot,d,Math.max(0,d.steps.length-Number(done(slot))))
 }
 function checklist(){
  const i=slot,d=doc(i),h=hist(),rows=pool(),p=progress(i,h),l=lessons[i];
  const list=labelsFor(i).map((name,j)=>{
   let complete=j<p;
   if(!d&&(l.steps||l.models||l.pair)&&j<baseCount(i))
    complete=group(i,h).some(r=>l.steps?r.params[l.param]===l.steps[j]:l.models?r.model===l.models[j]:r.features.length===j+1);
   return '<li class="'+(complete?'met':'')+'">'+(complete?'✓':j+1)+'　'+esc(name)+'</li>'
  }).join('');
  let body='<ul class="drillGrid">'+list+'</ul><p>'+esc($('.missionText').textContent)+'</p>';
  if(d?.legacy)body+='<p>保留了旧版的基础成绩。新增实操完成后，本课会重新打勾。</p>';
  if(d&&rows.length){
   if(i>=6&&rows.length>1){
    const tied=['r2','mae'].filter(k=>rows.every(r=>nearby(r[k],rows[0][k]))).map(k=>k==='r2'?'验证 R²':'MAE');
    if(tied.length)body+='<p>'+tied.join('、')+' 持平。若指定指标持平，任选一个并列方案复跑。</p>'
   }
   body+='<h3>'+(i<6?'已完成的计算':'本步候选方案')+'</h3><div class="drillChoices">';
   rows.forEach((row,j)=>{
    const metric=i<6?(row.mae==null?'':('整批 MAE '+num(row.mae,3))):'验证 R² '+num(row.r2,7)+'　MAE '+num(row.mae,7);
    const detail=i<6?row.code.split('\n').slice(-2).join(' '):nameOf(row)+' · '+(lessons[i].steps||i===20&&d.steps.length<3?(lessons[i].param||mainKey(row))+' = '+(effectiveOption(row,lessons[i].param||mainKey(row))??'None')+' · ':'')+row.features.map(f=>names[f]||f).join('、');
    body+='<div><details><summary><b>方案 '+(j+1)+'　'+esc(metric)+'</b><small>'+esc(detail)+'</small></summary><pre>'+esc(row.code)+'</pre></details>'+btn('bring-'+j,'载入代码','','outline')+'</div>'
   });
   body+='</div><small>展开看原代码。载入会替换当前编辑内容，不会自动运行。</small>'
  }
  dialog('第 '+pad(i+1)+' 课 · 已完成 '+p+' / '+count(i)+' 项',body)
 }
 function load(j){
  const row=pool()[j];if(!row)return;
  $('#dialog').close();const e=$('#editor');e.value=row.code;e.scrollLeft=e.scrollTop=0;changed();e.focus();e.setSelectionRange(e.value.length,e.value.length)
 }
 function directions(src,r){
  const step=info();if(!step)return [];
  const bad=r&&!r.advanced&&!r.demo&&$('#feedback .feedback:not(.good) div')?.textContent;
  const kind=step.locate;
  const row=()=>doc(1).steps.length?7:4;
  const keys={cols:/\b(?:cols|train_data|train_X)\b/g,model:/\b(?:Ridge|KNeighborsRegressor|DecisionTreeRegressor|RandomForestRegressor)\b/g};
  const cleaned=src.replace(/#[^\n]*/g,x=>' '.repeat(x.length));
  function cue(m,title,why){
   const [start,end]=m.indices[1];
   return {start,end,title,why}
  }
  if(slot===0){
   const m=Array.from(cleaned.matchAll(/^\s*guess[ \t]*=[ \t]*([^\n;#]+?)[ \t]*(?=;|$)/dgm)).at(-1);
   if(m)return [cue(m,'改 guess 的赋值，保留 print(guess)',bad||step.tips[0])]
  }
  if(slot===1){
   const index=row(),g=index===4?45:35;
   const a=Array.from(cleaned.matchAll(/^\s*guess[ \t]*=[ \t]*([^\n;#]+?)[ \t]*(?=;|$)/dgm)).at(-1);
   const y=Array.from(cleaned.matchAll(/\bvalid_y\s*\[\s*(-?\d+)\s*\]/dg)).at(-1);
   const need=[];
   if(y&&Number(y[1])!==index)need.push(cue(y,'只改方括号内的下标','下标从 0 开始，取第 '+(index+1)+' 条，保留 valid_y 和方括号。'));
   if(a&&Number(a[1])!==g)need.push(cue(a,'更换 guess 的值','把猜测改成 '+g+'，再检查这一步要求打印的内容。'));
   if(need.length)return need
  }
  if(slot===2){
   const m=cleaned.match(/\btrain_y\s*\[\s*(?:0\s*)?:\s*(\d+)\s*\]/d);
   if(m)return [cue(m,'只改冒号之后的训练条数',bad||step.tips[0])];
   const a=cleaned.match(/\b(train_y)\s*\.mean/d);
   if(a)return [cue(a,'在 train_y 后、点号前加切片',step.tips[0])]
  }
  if(kind==='cols'){
   const m=cleaned.match(/=\s*\[([^\]]+)\]/d);
   if(m)return [cue(m,'调整输入列，保持训练和验证一致',bad||step.tips[0])]
  }
  if(['alpha','weights','criterion','bootstrap','max_depth','n_estimators','n_neighbors'].includes(kind)){
   const call=Array.from(cleaned.matchAll(/\b(?:Ridge|KNeighborsRegressor|DecisionTreeRegressor|RandomForestRegressor)\s*\(([^()]*)\)/dg)).at(-1);
   if(call){
    const val=call[1].match(new RegExp('\\b'+kind+'\\s*=\\s*("[^"]*"|\\x27[^\\x27]*\\x27|[^,\\s)]+)','d'));
    if(val){
     const [from,to]=val.indices[1],at=call.indices[1][0];
     return [{start:at+from,end:at+to,title:'改 '+kind+' 右边的值',why:(/^["']/.test(val[1])?'替换选中的内容时保留英文引号。':'')+(bad||step.tips[0])}]
    }
    const at=call.indices[1][1];
    return [{start:at,end:at,title:'在括号内添加 '+kind,why:(call[1].trim()&&!call[1].trim().endsWith(',')?'先输入英文逗号，再写 ':'写入 ')+kind+' 和等号，再填值。'+(bad||step.tips[0])}]
   }
  }
  const token=Array.from(cleaned.matchAll(keys[kind]||new RegExp('\\b'+kind+'\\b','g'))).at(-1)||Array.from(cleaned.matchAll(keys.model)).at(-1);
  const start=token?.index??src.length,end=start+(token?.[0].length||0);
  return [{start,end,title:bad?'核对这一步':step.task.includes('复跑')?'从本课清单选方案':'自己动手改代码',why:bad||step.tips[0]}]
 }
 function hintForStep(){
  const j=info();if(!j)return false;
  const box=$('#hints');hint=Math.min(2,hint+1);box.hidden=false;
  box.innerHTML='<div class="row"><b>思路 '+hint+' / 2</b>'+tool('hideHint','close','收起提示')+'</div><p>'+format(j.tips[hint-1])+'</p>'+(hint===1?btn('help','再给一点提示','hint','link'):'');
  Directions.revealHelp(box);return true
 }
 function comparison(last){
  const d=doc(slot);if(!d||slot<6)return null;
  const l=lessons[slot],s=d.steps,k=s.length;
  let rows,mode='param',key=l.param;
  if(l.steps&&k)rows=[...d.base,s[0]];
  else if(l.challenge&&k){rows=[d.ref,s[0]];mode='columns'}
  else if(l.pair&&k){rows=[...d.base,s[0]];mode='columns'}
  else if(slot===20&&k>=5){rows=[s[3],s[4]];mode='models'}
  else if(slot===20&&k===4){rows=[s[2],s[3]];mode='columns'}
  else if(slot===20&&k){rows=[d.ref,...s.slice(0,2)];key=mainKey(d.ref)}
  else if(slot<18&&!l.challenge&&!l.steps&&k>=2){rows=[d.ref,s[1]];key=alternate(d.ref)[0]}
  if(!rows||rows.length<2||!rows.some(a=>match(a,last)))return null;
  rows=rows.map(a=>match(a,last)?last:a);
  if(mode==='param'&&rows.every(a=>typeof effectiveOption(a,key)==='number'))rows.sort((a,b)=>effectiveOption(a,key)-effectiveOption(b,key));
  return {last,rows,key,mode,best:best(rows)[0],worst:rows.reduce((a,b)=>a.r2<=b.r2?a:b)}
 }
 return {count,baseCount,done,doc,grade,migrate,summary,header,checklist,load,extra,progress,finished,directions,hintForStep,comparison,
  row:()=>doc(1)?doc(1).steps.length?7:4:isExtra(1)?1:0};
})();
Drill.migrate();
