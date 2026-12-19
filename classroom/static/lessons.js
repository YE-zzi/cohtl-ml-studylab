'use strict';
const stages=['从一行代码开始','训练与验证','岭回归','近邻回归','决策树','随机森林','独立建模'];
const cols=['temperature_C','biomass_fraction','mix_C_dry_pct'];
const linear=`model = LinearRegression()
model.fit(train_X, train_y)
pred = model.predict(valid_X)`;
const score='print(mean_absolute_error(valid_y, pred))';
const tree=(d,l=1,forest=false)=>`cols = ["temperature_C", "biomass_fraction",
        "mix_C_dry_pct"]
X = train_data[cols]
V = valid_data[cols]
model = ${forest?'RandomForestRegressor':'DecisionTreeRegressor'}(
    ${forest?'n_estimators=10,\n    ':''}max_depth=${d}, min_samples_leaf=${l},
    random_state=42)
model.fit(X, train_y)
pred = model.predict(V)
print(r2_score(valid_y, pred))`;
const has=(r,name)=>r.calls.includes(name);
const shows=(r,x,tol=1e-5)=>(r.stdout.match(/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g)||[]).some(v=>Math.abs(Number(v)-x)<tol);
const isLin=r=>r.model==='LinearRegression'&&r.features.join()==='temperature_C';
const isTree=r=>r.model==='DecisionTreeRegressor';
const fixedTreeOptions=r=>(r.params.min_samples_split??2)===2&&(r.wire_params?.max_features??r.params.max_features??1)===1&&(r.params.ccp_alpha??0)===0;
const sameCols=r=>r.features.join()===cols.join()&&fixedTreeOptions(r);
const lessonModels=['Ridge','KNeighborsRegressor','DecisionTreeRegressor','RandomForestRegressor'];
const courseNames=['岭回归','近邻回归','决策树','随机森林'];
const lessonScript=(model,features=cols)=>`cols = ${JSON.stringify(features).replaceAll(',',', ')}
X = train_data[cols]
V = valid_data[cols]
model = ${model}
model.fit(X, train_y)
pred = model.predict(V)
print(r2_score(valid_y, pred))`;
const lessonRidge=a=>lessonScript('Ridge(alpha='+a+')');
const lessonKnn=k=>lessonScript('KNeighborsRegressor(n_neighbors='+k+', weights="uniform", p=2)');

// 运行记录包含代码、实际调用和分数，历史记录不含逐行预测。
// 同时检查调用、数值与打印表达式，兼容保存分数后再打印或 round()。
function printedMetric(r,name='r2_score'){
  if(Array.isArray(r.scored))return r.scored.includes(name);
  if(Array.isArray(r.proof))return r.proof.some(p=>p.kind===name);
  const value=name==='r2_score'?r.r2:r.mae;
  if(!Number.isFinite(value)||!['fit','predict',name,'print'].every(k=>has(r,k))||!shows(r,value,0.005))return false;
  const src=(r.code||'').replace(/#[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g,' ');
  const named=new Set(), metric=new RegExp('\\b'+name+'\\s*\\(');
  const scored=expr=>metric.test(expr)||(expr.match(/[\p{L}_][\p{L}\p{N}_]*/gu)||[]).some(v=>named.has(v));
  let line='',depth=0;
  for(const ch of src+'\n'){
    if(ch==='('||ch==='[')depth++;
    if(ch===')'||ch===']')depth--;
    if(depth||!(ch==='\n'||ch===';')){line+=ch;continue;}
    const text=line.trim();line='';
    const assignment=text.match(/^([\p{L}_][\p{L}\p{N}_]*)\s*=\s*([\s\S]+)$/u);
    if(assignment){
      const [,key,expr]=assignment;
      if(scored(expr))named.add(key);else named.delete(key);
    }else if(/^print\s*\(/.test(text)&&scored(text))return true;
  }
  return false;
}
const courseRun=r=>lessonModels.includes(r.model)&&printedMetric(r);
const threeColsRun=r=>courseRun(r)&&sameCols(r);
const ridgeRun=r=>r.model==='Ridge'&&threeColsRun(r);
const knnRun=r=>r.model==='KNeighborsRegressor'&&threeColsRun(r)&&r.params.weights==='uniform'&&r.params.p===2;
const treeRun=r=>isTree(r)&&threeColsRun(r)&&r.params.min_samples_leaf===1&&r.params.random_state===42;
const forestRun=r=>r.model==='RandomForestRegressor'&&threeColsRun(r)&&r.params.max_depth===5&&r.params.min_samples_leaf===2&&r.params.random_state===42;
// 只让控制条件相同的实验进入同一条曲线。服务端保留整数 1 与比例 1.0 的区别。
function effectiveOption(run,k){
 const group=['ridge','knn','tree','forest'][lessonModels.indexOf(run.model)];
 const base=typeof ParamCatalog==='undefined'?undefined:ParamCatalog[group]?.[k]?.base;
 const raw=run.wire_params||run.params;
 const v=Object.hasOwn(raw,k)?raw[k]:base;
 if(k==='max_features'&&v===null)return 1;
 if(k==='weights'&&v==null)return 'uniform';
 if(k==='metric_params'&&v&&typeof v==='object')return Object.keys(v).length?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):null;
 return v
}
function otherChanges(a,b,except){
 if(!a||!b||!a.model||a.model!==b.model)return ['模型'];
 const changed=[...new Set([...Object.keys(a.params),...Object.keys(b.params)])].filter(k=>k!==except&&
  JSON.stringify(effectiveOption(a,k))!==JSON.stringify(effectiveOption(b,k)));
 if(except!=='输入列'&&a.features.join()!==b.features.join())changed.unshift('输入列');
 return changed
}
function varyingSeed(r){
 return r?.params?.random_state===null&&(['DecisionTreeRegressor','RandomForestRegressor'].includes(r.model)||['sag','saga'].includes(r.params.solver))
}
function controlledHistory(l,run,h){
 const list=h.filter(l.match);
 const ref=l.match(run)?run:list.at(-1);
 return list.filter(row=>otherChanges(ref,row,l.param).length===0)
}
function sweep(key,steps,allowed){
  const match=r=>Boolean(r&&allowed(r)&&steps.includes(r.params[key])&&!varyingSeed(r));
  return {param:key,steps,match,accept:(r,h)=>{
    if(varyingSeed(r))return '请固定 random_state 后再对照，让不同档位使用相同的随机设置。';
    if(!match(r))return '保留三列输入和打印验证 R² 的代码，只改 '+key+'，试 '+steps.join('、')+'。';
    const seen=new Set(controlledHistory({match,param:key},r,h).map(a=>a.params[key]));
    const prev=h.slice(0,-1).findLast(match);
    const changed=prev?otherChanges(prev,r,key):[];
    const need=steps.filter(v=>!seen.has(v));
    return need.length?(changed.length?'同时改变了 '+changed.join('、')+'，已分开计数。同一设置下还需试 ':'已记录。再试 ')+key+' = '+need.join('、')+'。':true;
  }};
}
const featureSets=['temperature_C','temperature_C,mix_C_dry_pct'];
const featureRun=r=>courseRun(r)&&!varyingSeed(r)&&featureSets.includes(r.features.join());
function featurePair(r,h){
  return featureSets.map(f=>h.findLast(a=>a.model===r.model&&a.features.join()===f&&featureRun(a)&&
    !otherChanges(r,a,'输入列').length));
}
const comparisonRun=r=>courseRun(r)&&r.features.join()===cols.join()&&r.calls.filter(k=>k==='fit').length===1;
const fourExamples=lessonScript(`Ridge(alpha=1.0)
# 另外三次，分别用下面一行替换上一条 model 赋值，去掉行首的 #
# model = KNeighborsRegressor(n_neighbors=5, weights="uniform", p=2)
# model = DecisionTreeRegressor(max_depth=5, min_samples_leaf=1, random_state=42)
# model = RandomForestRegressor(n_estimators=50, max_depth=5, min_samples_leaf=2, random_state=42)`);
const lessons=[
{g:0,nav:'第一次预测',title:'猜一个油产率',file:'first_guess.py',
 sub:'先给每条模拟记录同一个预测值。',
 task:'把 guess 设为 40，点击「运行代码」。',
 code:`# 给每次实验猜一个油产率（wt%）
guess = 30

# 把猜测显示出来
print(guess)`,
 tips:['选中 30，输入 40。保留左边的 guess。','guess 是变量名。等号把右边的值存进去，print(guess) 显示这个值。'],
 idea:'100 克干原料回收 40 克油，油产率为 40 wt%。点离预测线越远，误差越大。',
 answer:'guess = 40\nprint(guess)',accept:r=>r.mode==='constant'&&r.values.guess===40&&has(r,'print')&&shows(r,40)||'请让 guess 存下 40，再用 print(guess) 显示它。'},
{g:0,nav:'算出预测误差',title:'猜偏了多少？',file:'one_error.py',
 sub:'绝对误差只看偏差大小。',
 task:'固定猜测值 40，计算并打印第 1 条记录的绝对误差。',
 code:`guess = 40
actual = valid_y[0]
error = actual - guess
print(error)`,tips:['valid_y 是留出来的答案。Python 从 0 开始数，[0] 取第一条。','把 actual - guess 整体放进括号。abs(-3) 得到 3。'],
 idea:'35 wt% 和 32 wt% 相差 3 个百分点。高估或低估 3 个百分点，绝对误差都等于 3。',
 answer:'guess = 40\nactual = valid_y[0]\nerror = abs(actual - guess)\nprint(error)',
 accept:r=>{
   const e=r.one_error;
   if(r.mode!=='constant'||r.values.guess!==40||(e&&e.guess!==40))return '保留 guess = 40，用它和第 1 条验证答案计算误差。';
   if(!e)return '用 valid_y[0] 取第 1 条答案，再用 abs() 包住它与 guess 的减法。';
   if(e.index!==0)return '这次取了第 '+(e.index+1)+' 条。第 1 条的下标是 0，请改成 valid_y[0]。';
   return e.printed||'绝对误差算出来了。用 print() 打印刚才算出的值。';
 }},
{g:0,nav:'用均值预测',title:'用训练均值预测',file:'baseline.py',
 sub:'给后面的模型设一个比较起点。',
 task:'把 40 换成 train_y.mean()。',
 code:'guess = 40\nprint(guess)',tips:['train_y 存着 216 个训练答案。mean() 求它们的平均数。','把 72 个验证绝对误差相加再除以 72，得到平均绝对误差 MAE。越小越好。'],
 idea:'把猜 40 和猜训练均值的验证 MAE 放在一起。哪一种平均偏差更小？训练均值会作为后续模型的固定参照。',
 answer:'guess = train_y.mean()\nprint(guess)',accept:r=>r.mode==='constant'&&has(r,'mean')&&Math.abs(r.mae-r.baseline)<1e-7&&has(r,'print')&&shows(r,r.values.guess,0.005)||'在等号右边用训练标签求平均。不要用 valid_y 选猜测。'},
{g:1,nav:'读懂输入与答案',title:'数一数验证记录',file:'read_rows.py',
 sub:'X 放实验条件，y 放油产率。',
 task:'打印训练和验证的记录数，第二次用 valid_y。',
 code:'print(train_X[0, 0], train_y[0])\nprint(len(train_y))\nprint(len(train_y))',
 tips:['train_X[0, 0] 取第一行温度，train_y[0] 取对应油产率。','len() 数行数。第二行数训练记录，第三行数验证记录，合起来应有 288 条。'],
 idea:'每个原料体系留出第 4 个模拟来源验证。整组留出能避免同一论文的相似记录分到两边。',
 answer:'print(train_X[0, 0], train_y[0])\nprint(len(train_y))\nprint(len(valid_y))',
 accept:r=>has(r,'len')&&/280/.test(r.stdout)&&/30\.107/.test(r.stdout)&&/216[\s\S]*72/.test(r.stdout)||'依次打印第一对输入和答案、训练行数、验证行数。注意 train 与 valid 的区别。'},
{g:1,nav:'训练与预测',title:'用温度预测油产率',file:'fit_predict.py',
 sub:'训练时给答案，预测时只给温度。',
 task:'在 predict() 里填入 valid_X。',
 code:linear.replace('predict(valid_X)','predict()')+'\nprint(pred[:3])',
 tips:['LinearRegression() 新建线性回归模型。fit 用训练温度和油产率拟合直线。','predict 返回预测值，存进 pred。[:3] 取前三个。'],
 idea:'预测值 = 斜率 × 温度 + 截距。这里只给了温度，所以同温度的记录预测相同。',
 answer:linear+'\nprint(pred[:3])',accept:r=>isLin(r)&&has(r,'predict')&&has(r,'print')&&r.points.slice(0,3).every(p=>shows(r,p.pred,0.005))||'按 fit → predict → print 顺序，使用温度训练线性回归。'},
{g:1,nav:'用 MAE 比模型',title:'直线能赢过均值吗？',file:'compare.py',
 sub:'在同一批验证记录上，MAE 越小越好。',
 task:'打印 mean_absolute_error(valid_y, pred)。',
 code:linear+'\nprint(pred[:3])',tips:['函数先接收答案 valid_y，再接收预测 pred。','把整个计算放进 print() 显示误差。'],
 idea:'比较模型和训练均值的验证 MAE。只看训练误差，无法判断模型遇到新来源时的表现。',
 answer:linear+'\n'+score,accept:r=>isLin(r)&&has(r,'mean_absolute_error')&&shows(r,r.mae,0.005)||'请用 mean_absolute_error 对照验证答案和预测，并打印返回值。'},
{g:2,nav:'三列输入与 R²',title:'让岭回归一起看三列',file:'ridge.py',
 sub:'把温度、配比、混料碳含量一起用来预测。',
 task:'把 mean_absolute_error 换成 r2_score。',
 code:lessonRidge('1.0').replace('r2_score','mean_absolute_error'),
 tips:['cols 列出三列。X 取训练输入，V 取相同顺序的验证输入。模型只从训练表学习每列的平均值和尺度。','写 print(r2_score(valid_y, pred))。完全猜对得 1，平方误差与猜验证均值相同得 0，更差得负分。'],
 idea:'岭回归给各列分配系数，再把各项相加。打开「预测拆解」看一行怎么算。R² 越接近 1 越好，不能读成准确率。',
 answer:lessonRidge('1.0'),match:r=>ridgeRun(r)&&r.params.alpha===1,accept:r=>ridgeRun(r)&&r.params.alpha===1||'保留三列和 alpha=1.0，打印验证 R²。'},
{g:2,nav:'收紧系数',title:'系数要限制多紧？',file:'alpha.py',
 sub:'alpha 越大，对大系数的限制越强。',
 task:'只改 alpha，依次运行 0.01、1、100。',
 code:lessonRidge(0.01),...sweep('alpha',[0.01,1,100],ridgeRun),
 tips:['先运行 0.01，再把 alpha= 后面的数依次换成 1 和 100。','每次看验证 R²，再看训练 R²。若两者一起下降，限制可能太强。'],
 idea:'温度和配比的单位不同。先按训练数据统一尺度，让限制对各列更公平。对照「预测拆解」里的系数。',
 answer:lessonRidge(1)},
{g:3,nav:'找相似实验',title:'让邻居帮忙预测',file:'neighbors.py',
 sub:'近邻回归找条件相似的训练记录，用它们的油产率预测。',
 task:'把 n_neighbors 从 1 改成 5。',
 code:lessonKnn(1),answer:lessonKnn(5),
 tips:['这里的邻居指三列条件最相似的记录。打开「预测拆解」看找到了哪几条。','weights="uniform" 表示每条邻居分量相同。5 个邻居的油产率相加再除以 5，就是预测值。'],
 idea:'先用训练表统一尺度，再计算距离。否则温度数值大，可能盖过配比的变化。p=2 表示用直线距离。',
 match:r=>knnRun(r)&&r.params.n_neighbors===5,accept:r=>knnRun(r)&&r.params.n_neighbors===5||'保留三列、等权和 p=2，找 5 个邻居并打印验证 R²。'},
{g:3,nav:'改变邻居数',title:'该参考几条记录？',file:'neighbor_count.py',
 sub:'邻居越多，每条记录对平均值的影响越小。',
 task:'只改 n_neighbors，依次运行 1、5、15。',
 code:lessonKnn(1),...sweep('n_neighbors',[1,5,15],knnRun),
 tips:['先运行原代码。保留 weights="uniform" 和 p=2。','比较三次验证 R²。再看只找 1 个邻居时，训练 R² 和验证 R² 差多少。'],
 idea:'只看最近一条容易受偶然误差影响。看太多条又可能把条件差得很远的实验算进去。',
 answer:lessonKnn(5)},
{g:4,nav:'读懂分支',title:'修好第一棵决策树',file:'first_tree.py',
 sub:'决策树按条件分组，用最后一组的平均油产率预测。',
 task:'先运行看报错，再把 max_dept 改成 max_depth。',
 code:tree(2).replace('max_depth','max_dept'),answer:tree(2),
 tips:['max_depth=2 允许从起点到终点最多分两次。模型自己学出每一步按什么条件分。','打开「预测拆解」，跟着一条记录走到终点。终点叫叶子，min_samples_leaf 限制每片叶子至少有几条训练记录。'],
 idea:'同一片叶子里的记录会得到相同预测。换一条记录，看看哪一步走向了不同的分支。',
 match:r=>treeRun(r)&&r.params.max_depth===2,accept:r=>treeRun(r)&&r.params.max_depth===2||'还原示例，只修正参数名，再打印验证 R²。'},
{g:4,nav:'调整树的深度',title:'树越深越好吗？',file:'depth.py',
 sub:'对照训练 R²，看验证 R² 还能提高多少。',
 task:'只改 max_depth，依次运行 2、5、12。',
 code:tree(2),...sweep('max_depth',[2,5,12],treeRun),
 tips:['先运行原代码。把 max_depth= 后面的数字改成 5、12，各运行一次。','保持 min_samples_leaf=1 和 random_state=42。你设定的最大深度叫超参数。'],
 idea:'训练分数提高，验证分数却下降，可能出现了过拟合。若验证分数很接近，换一批来源再比较。',
 answer:tree(5)},
{g:5,nav:'多棵树一起预测',title:'让 10 棵树一起预测',file:'first_forest.py',
 sub:'随机森林让多棵树分别预测，再取平均。',
 task:'把 n_estimators 改成 10。',
 code:tree(5,2,true).replace('n_estimators=10','n_estimators=1'),answer:tree(5,2,true),
 tips:['n_estimators 指森林里有几棵树。每棵树抽到的训练记录可能不同。','打开「预测拆解」看同一行的 10 个预测。把它们相加再除以 10，就得到森林的预测。'],
 idea:'max_depth 和 min_samples_leaf 控制每一棵树。random_state 固定随机种子，便于复现实验。',
 match:r=>forestRun(r)&&r.params.n_estimators===10,accept:r=>forestRun(r)&&r.params.n_estimators===10||'保留深度 5 和叶子最少 2 条，用 10 棵树预测并打印验证 R²。'},
{g:5,nav:'改变森林树数',title:'更多树值得吗？',file:'forest.py',
 sub:'多训练一些树，验证 R² 能提高多少？',
 task:'只改 n_estimators，依次运行 10、50、100。',
 code:tree(5,2,true),...sweep('n_estimators',[10,50,100],forestRun),
 tips:['保留最大深度 5、叶子至少 2 条和随机种子 42。只换树数。','对照训练 R² 与验证 R²。树数增加，验证分数不一定持续提高。'],
 idea:'若两次验证分数接近，可以再比较运行时间，或到参数实验室换组复核。',
 answer:tree(5,2,true).replace('n_estimators=10','n_estimators=50')},
{g:6,nav:'增减输入列',title:'加碳含量有帮助吗？',file:'features.py',
 sub:'选定一个模型，固定参数，只改变输入。',
 task:'先用温度运行，再加 "mix_C_dry_pct" 重跑。',
 code:tree(5,2).replace(/cols = [\s\S]*?\]/,'cols = ["temperature_C"]'),
 tips:['可用示例决策树，也可选岭回归、近邻或森林。两次要用同一模型、同一组参数。','第二次写 cols = ["temperature_C", "mix_C_dry_pct"]。比较两次验证 R²。'],
 idea:'混料碳含量也携带原料体系的信息。预测改善不能证明碳含量导致产率变化。',
 answer:tree(5,2).replace(/cols = [\s\S]*?\]/,'cols = ["temperature_C", "mix_C_dry_pct"]'),
 match:featureRun,pair:featurePair,
 accept:(r,h)=>featureRun(r)&&featurePair(r,h).every(Boolean)||'保持模型和参数相同，分别用温度一列、温度与碳含量两列预测并打印验证 R²。'},
{g:6,nav:'比较四个模型',title:'同一份数据，谁预测得更准？',file:'compare_four.py',
 sub:'固定三列和验证来源，按验证 R² 比较四个模型。',
 task:'每次只换 model 那一行，四个模型各运行一次。',
 models:lessonModels,match:comparisonRun,code:lessonRidge('1.0'),answer:fourExamples,
 tips:['先运行岭回归。再从前几课选出近邻、决策树、随机森林各自的参数，依次替换 model 那一行。','保留 cols、fit、predict 和最后一行。每次只训练一个模型，同一模型重复运行只算一种。'],
 idea:'在相同验证数据上看 R²，再用 MAE 看平均偏差有几个百分点。两个指标对大误差的敏感程度不同。',
 accept:(r,h)=>{
    if(!comparisonRun(r))return '保留示例的三列。每次训练一个模型，预测后打印验证 R²。';
    const seen=new Set(h.filter(comparisonRun).map(a=>a.model));
    const missing=courseNames.filter((_,i)=>!seen.has(lessonModels[i]));
    return missing.length?'还需运行'+missing.join('、')+'。':true;
 }},
{g:6,nav:'从空白写预测',title:'独立写一次预测',file:'my_model.py',
 sub:'任选前面四种模型之一，自己选输入。',
 task:'从空白写到打印验证 R² 或 MAE。',
 code:'# 在这里写代码，变量名可以自己取\n',
 tips:['先选输入。只用温度可直接用 train_X 和 valid_X。选多列时，训练和验证要用同一份 cols。','例如 model = Ridge(alpha=1.0)。再写 fit、predict，最后打印 r2_score(valid_y, pred) 或 mean_absolute_error(valid_y, pred)。'],
 idea:'把方案带到参数实验室，换来源分组再验证。确认方案后，才用此前没参与调参的新表检验。',
 answer:lessonKnn(5),accept:r=>lessonModels.includes(r.model)&&(printedMetric(r)||printedMetric(r,'mean_absolute_error'))||'选岭回归、近邻、决策树或随机森林，完成训练、预测，再打印验证 R² 或 MAE。'}
];
