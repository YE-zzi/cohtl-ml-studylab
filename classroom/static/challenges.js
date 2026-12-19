'use strict';
// 在每个模型的单参数跟练之后，学生自行选列、选值并复跑最佳配置。
(() => {
  const options=[
    {after:8, g:2, model:'Ridge', name:'岭回归', file:'my_ridge.py',
      key:'alpha', low:0.001, high:1000, example:'Ridge(alpha=10.0)',
      sub:'自己决定把回归系数限制多紧。',
      detail:'alpha 可取 0.001 到 1000。先让几个值相差一个数量级，观察验证分数对限制强度是否敏感。'},
    {after:10, g:3, model:'KNeighborsRegressor', name:'近邻回归', file:'my_neighbors.py',
      key:'n_neighbors', low:1, high:50, example:'KNeighborsRegressor(n_neighbors=7, weights="uniform", p=2)',
      sub:'选择哪些条件代表相似，再决定参考几位邻居。',
      detail:'n_neighbors 是 1 到 50 的整数。固定距离算法 p 和权重 weights，去「预测拆解」看邻居是谁。'},
    {after:12, g:4, model:'DecisionTreeRegressor', name:'决策树', file:'my_tree.py',
      key:'min_samples_leaf', low:1, high:100, example:'DecisionTreeRegressor(max_depth=6, min_samples_leaf=4, random_state=42)',
      sub:'这次固定树深，决定每片叶子至少要有多少条训练记录。',
      detail:'min_samples_leaf 是 1 到 100 的整数。数值越大，能继续分开的节点可能越少。用「预测拆解」检查叶子里的记录数。'},
    {after:14, g:5, model:'RandomForestRegressor', name:'随机森林', file:'my_forest.py',
      key:'max_depth', low:1, high:20, example:'RandomForestRegressor(n_estimators=50, max_depth=6, random_state=42)',
      sub:'固定树的数量，只改森林中每棵树允许的最大深度。',
      detail:'max_depth 是 1 到 20 的整数。保持树数、随机种子和其他参数一致，看看加深树时验证分数怎么变。'}
  ];

  function challenge({g,model,name,file,key,low,high,example,sub,detail}){
    function match(r){
      if(!r||varyingSeed(r)||r.model!==model||!Array.isArray(r.features)||r.features.length<2||
         new Set(r.features).size!==r.features.length||!Array.isArray(r.calls))return false;
      const value=r.params?.[key];
      return Number.isFinite(value)&&value>=low&&value<=high&&(key==='alpha'||Number.isInteger(value))&&
        r.calls.filter(k=>k==='fit').length===1&&printedMetric(r);
    }
    function comparable(r,a){
      if(!match(a)||r.features.join()!==a.features.join())return false;
      return !otherChanges(r,a,key).length;
    }
    function latest(r,history){
      const byValue=new Map();
      for(const item of history)if(comparable(r,item))byValue.set(item.params[key],item);
      return [...byValue.values()].sort((a,b)=>a.params[key]-b.params[key]);
    }
    // 页面先写入本课历史再判定。历史只保留轻量字段，不能用对象引用辨认本次。
    function rounds(r,h=[]){
      if(!match(r))return [];
      const logged=h.some(a=>a===r||(a.stamp===r.stamp&&a.code===r.code&&a.r2===r.r2));
      return latest(r,logged?h:[...h,r]);
    }
    function accept(r,h=[]){
      if(varyingSeed(r))return 'random_state=None 会让抽样或分支随运行改变。给它一个固定整数，再比较和复跑。';
      if(!match(r))return '用'+name+'选至少两列，训练一个模型并打印验证 R²。';
      const prior=latest(r,h.slice(0,-1));
      const current=rounds(r,h);
      const recent=h.slice(0,-1).findLast(match);
      const changed=recent?otherChanges(recent,r,key):[];
      if(current.length<3)return (changed.length?'你还改了 '+changed.join('、')+'，这组单独比较。':'')+'同条件已试 '+current.length+' 档。保持输入和其他参数不变，只改 '+key+'。';
      if(prior.length<3||!prior.some(a=>a.params[key]===r.params[key]))
        return '比较已试方案的验证 R²，选最高的一次，加载那次代码再运行。';
      const best=Math.max(...prior.map(a=>a.r2));
      return prior.some(a=>a.params[key]===r.params[key]&&Math.abs(a.r2-best)<1e-10)&&Math.abs(r.r2-best)<1e-10||
        '当前没有复现最高分。请按验证 R² 选出已试方案里的最高分，重新运行。';
    }
    return {
      g,challenge:true,param:key,match,rounds,accept,file,nav:'自主挑战 · '+name,title:'自己调一组'+name+'参数',
      sub,task:'任选至少两列，只改 '+key+' 试三档，再复跑验证 R² 最高的一档。',
      code:[
        '# 1. 在 cols 中写下你选的列名。从训练表和验证表各取出这些列。',
        '# 2. 新建'+name+'模型，自己设置 '+key+'。',
        '# 3. 训练、预测，打印验证 R²。'
      ].join('\n'),
      tips:[
        '先写 cols = ["temperature_C", "biomass_fraction"]，也可换列。再分两行写 X = train_data[cols] 和 V = valid_data[cols]。',
        '写 model = '+example+'。接着分行写 model.fit(X, train_y)、pred = model.predict(V) 和 print(r2_score(valid_y, pred))。'
      ],
      idea:detail+' 验证分数并列时任选一个复跑。这里选出的方案还要用新数据检验。',
      answer:lessonScript(example,['temperature_C','biomass_fraction'])
    };
  }
  for(const spec of options.reverse())lessons.splice(spec.after,0,challenge(spec));
})();
