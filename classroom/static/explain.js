'use strict';
function walk(){
 const l=current();
 const msg=s=>{
  if(s.startsWith('#'))return '注释。写给自己或合作者看的文字，Python 跳过这一行。';
  if(s.includes('train_y.mean()'))return '对 216 个训练答案求平均，把这个数当成每条新记录的猜测。没有借用验证答案。';
  if(s.includes('guess ='))return '等号是赋值。把右边的数存进左边叫 guess 的变量，以后只改这里，后面的计算就会跟着变。';
  if(/\babs\s*\(/.test(s)&&s.includes('-'))return '先算括号里的差，再取绝对值。正负号表示方向，绝对值表示差距有多大。';
  const index=s.match(/valid_y\s*\[\s*(\d+)\s*\]/);
  if(index)return '读取验证表第 '+(Number(index[1])+1)+' 条的实际油产率。方括号从 0 开始编号。';
  if(s.includes('valid_y[0]'))return '取验证集第 1 条油产率。Python 从 0 数起，所以索引 0 就是第一条。';
  if(s.includes('actual -'))return '用记录值减猜测。试着把减法包进 abs( )，负数也会变成正的误差大小。';
  if(s.includes('len('))return 'len 数出括号里有多少条记录。train 是模型学过的部分，valid 是留出来验证的部分。';
  if(s.includes('train_X[0'))return '第一个 0 选第一行，第二个 0 选第一列。接着从 train_y 取同一行的油产率。';
  if(s.includes('LinearRegression('))return '创建一条还没定好斜率和截距的直线。左侧的 model 是之后使用这个模型的名字。';
  if(s.includes('Ridge('))return '岭回归把多列输入加权相加。alpha 越大，模型越倾向使用较小的系数。这里先用训练数据把每列统一尺度。';
  if(s.includes('KNeighborsRegressor('))return '近邻回归从训练记录中找相似条件。n_neighbors 决定参考几条，uniform 给它们同样的权重，distance 让近处有更大影响。';
  if(s.includes('DecisionTreeRegressor('))return '新建一棵用来预测数值的决策树。左括号还没闭合时，下面几行继续写模型设置。';
  if(s.includes('RandomForestRegressor('))return '创建随机森林。让多棵决策树分别学习和预测，最后对各棵树的结果求平均。';
  if(s.includes('n_estimators'))return '森林中树的数量。只改这个数，比较更多树能否让验证误差下降。';
  if(s.includes('max_dep'))return 'max_depth 限制连续提问的次数，min_samples_leaf 限制每个答案至少由多少条训练记录支持。做对照时只改其中一个。';
  if(s.includes('random_state'))return '固定随机种子。42 只是一种可复现的选择。末尾右括号结束模型设置。';
  if(s.includes('.fit('))return '训练模型。第一个参数是模型可以看到的条件，第二个参数是同一批实验的答案。模型在这一步学习规律。';
  if(s.includes('.predict('))return '把留出的 72 行条件交给训练好的模型。它为每行给出一个预测，按原顺序存进 pred。这里不要传入验证答案。';
  if(s.includes('r2_score'))return '把同一批验证答案、预测值传入 r2_score。越接近 1 越好，负值代表不如直接猜这批答案的均值。';
  if(s.includes('mean_absolute_error'))return '把第 1 个答案和第 1 个预测配对，依次算出 72 个绝对差，再求平均。外层 print 显示算出来的误差。';
  if(s.includes('[:3]'))return '[:3] 取最前面三个预测值。完整的 72 个值仍保存在 pred 里。';
  if(s.includes('train_data'))return '从训练表取出选中的输入列，组成 X。每行对应一次实验。';
  if(s.includes('valid_data'))return '从验证表取出同样的列，顺序必须和训练表一致。把这张小表取名为 V。';
  if(s.includes('cols ='))return '方括号中是列名清单，英文引号标记文字，逗号分开各列。temperature_C 是温度，biomass_fraction 是生物质干质量分数。';
  if(s.includes('mix_C_dry_pct'))return '这一列描述反应前混合原料的干基碳含量。最后的 ] 结束列名清单。';
  if(s.startsWith('print('))return '把括号中变量当前保存的值显示到控制台。小括号是英文半角符号。';
  return '执行这一行的表达式。'
 };
 dialog('逐行读当前代码',`<p>第 ${pad(slot+1)} 课 · 下面是你编辑框里的代码。点击行号可以回到编辑区的对应位置。你改过的内容会保留。</p>${$('#editor').value.split('\n').map((s,i)=>s.trim()?`<section class="walkstep">${btn('jumpLine-'+i,'第 '+(i+1)+' 行','','link')}<div><code>${esc(s)}</code><p>${esc(msg(s.trim()))}</p></div></section>`:'').join('')}`)
}
function jumpLine(i){
 $('#dialog').close();const ed=$('#editor'),lines=ed.value.split('\n');
 i=Math.min(i,lines.length-1);
 const begin=lines.slice(0,i).reduce((n,l)=>n+l.length+1,0);
 requestAnimationFrame(()=>Directions.select(begin,begin+lines[i].length));
}
function explainPrediction(i=0){
 if(!live||live.code!==$('#editor').value)throw Error('代码有变动，先运行再看预测。');
 const p=live.points[i],t=live.trace?.[i],params=live.params||{};
 let body='';
 if(!t)body=`<p>这轮还没训练模型，每次都猜 ${num(p.pred,3)} wt%。在其他记录间切换，观察猜测和误差谁在改变。</p>`;
 else if(t.kind==='linear'||t.kind==='ridge'){
  const start=params.fit_intercept===false?'fit_intercept=False 把截距固定为 0。':'模型从训练数据中学出一个起点，叫截距。';
  const constraint=params.positive?'positive=True 要求各列系数都不小于 0。':'';
  if(t.kind==='linear'){
   body=`<h3>用拟合好的系数算出预测</h3><p>${start}把每列的值分别乘以系数，再和截距相加。${constraint}</p><pre>${num(t.intercept,5)}（截距）\n${t.terms.map(c=>'+ '+num(c.value,4)+' × '+num(c.coef,6)+'  '+esc(names[c.feature]||c.feature)).join('\n')}\n≈ ${num(p.pred,3)} wt%</pre>`;
  }else{
   const penalty=Number(params.alpha)===0?'alpha = 0 时不惩罚系数大小。':'alpha 越大，训练时对大系数的惩罚越重。';
   body=`<h3>把条件换成相同尺度，再按系数相加</h3><p>标准化值 =（输入 − 训练均值）÷ 训练尺度。每项贡献等于标准化值乘系数。</p>
   ${tablesHTML(['输入','原值','训练均值','尺度','标准化值','系数','贡献'],t.terms.map(a=>[names[a.feature]||a.feature,...[a.value,a.mean,a.scale,a.z,a.coef,a.z*a.coef].map(x=>num(x,4))]))}
   <p>截距 ${num(t.intercept,4)} ${t.terms.map(a=>signed(a.z*a.coef)).join(' ')} ≈ <b>${num(p.pred,3)} wt%</b></p><p>${start}${penalty}${constraint}</p>`;
  }
 }else if(t.kind==='knn'){
  const ex=t.distance_example,weighted=Array.isArray(ex.weight);
  const gaps=ex.terms.map(c=>num(c.gap,4));
  let formula=esc(ex.formula);
  if(!weighted&&ex.p===2)formula='p = 2，先平方再求和开方，√('+gaps.map(x=>x+'²').join(' + ')+')';
  if(!weighted&&ex.p===1)formula='p = 1，把各列差距相加，'+gaps.join(' + ');
  const vote=params.weights==='distance'?'按距离的倒数分配投票权重。如果有距离为零的邻居，只有它们平分权重。':'每条邻居记录的投票权重相同。';
  body=`<h3>从训练表找出 ${t.neighbors.length} 条相近的记录</h3><p>先用训练数据统一各列的尺度。按 ${esc(ex.metric)} 距离找邻居，实际搜索方式为 ${esc(t.algorithm)}。${vote}</p>
  ${tablesHTML(['训练行','距离','油产率','投票权重','油产率 × 权重'],t.neighbors.map(n=>[n.row,num(n.distance,4),num(n.y,3),num(n.weight,4),num(n.y*n.weight,4)]))}
  <p>把最后一列相加，得到 <b>${num(p.pred,3)} wt%</b>。只改邻居数，看看同一行参考了谁。</p>
  <details><summary>第 ${ex.row} 个训练样本，距离怎么算？</summary><p>标准化值 =（输入 − 训练均值）÷ 训练尺度。差距取两个标准化值之差的绝对值。${weighted?'列权重 w 影响每列对距离的贡献，投票权重决定邻居对预测的贡献。':''}</p>
  ${tablesHTML(['条件','验证值','训练值','验证标准化值','训练标准化值','差距',...(weighted?['列权重 w']:[])],ex.terms.map((c,j)=>[names[c.feature]||c.feature,...[c.query,c.neighbor,c.query_z,c.neighbor_z,c.gap,...(weighted?[ex.weight[j]]:[])].map(x=>num(x,4))]))}
  <p>${formula} 距离 ≈ ${num(ex.distance,4)}。</p></details>`;
 }else if(t.kind==='tree'){
  const leaf=t.constrained?'单调约束可能修正叶子的预测值。':t.criterion==='absolute_error'?'用叶子中油产率的中位数预测。':'用叶子中油产率的平均值预测。';
  const path=t.steps.length?tablesHTML(['步骤','输入','本行与分界值','经过此节点的训练行'],t.steps.map((a,j)=>[j+1,names[a.feature]||a.feature,+a.value.toPrecision(6)+(a.left?' ≤ ':' > ')+(+a.threshold.toPrecision(7)),a.n])):'<p>当前参数下没有分支，所有训练行落在同一个叶子。</p>';
  body=`<h3>按这棵树学到的条件往下走</h3><p>每个分支会把训练记录分成两组。${leaf}</p>${path}<p>走到叶子时剩 <b>${t.leaf_n}</b> 条，叶子给出的预测为 <b>${num(t.leaf_value,3)} wt%</b>。试试只改最小叶子样本数，再回来看这条记录。</p>`;
 }else{
  const sum=t.votes.reduce((a,b)=>a+b,0);
  const sampling=params.bootstrap===false?'每棵树都使用全部训练行。':'每棵树有放回地抽取训练行，同一行可以被多次抽中。';
  const leaf=params.monotonic_cst?.some(Boolean)?'单调约束可能修正每棵树的叶子预测。':params.criterion==='absolute_error'?'每棵树用叶子中的中位数预测。':'每棵树用叶子中的平均值预测。';
  body=`<h3>把每棵树的预测相加，再除以树数</h3><p>${num(sum,3)} ÷ ${t.votes.length} ≈ ${num(p.pred,3)} wt%。${sampling}${leaf}</p><details><summary>展开各棵树的预测</summary>${tablesHTML(['编号','预测 wt%'],t.votes.map((v,j)=>[j+1,num(v,4)]))}</details>`;
 }
 if(live.notes?.length)body+=`<div class="subtle">${live.notes.map(esc).join('<br>')}${Number.isInteger(live.trial_seed)&&live.notes.some(note=>note.includes('random_state=None'))?'<br>本轮随机种子为 '+live.trial_seed+'。':''}</div>`;
 dialog('这个预测是怎么算的？',`<label>选择一条验证记录<select id="pickrow">${options(i,live.points.map((a,j)=>[j,(j+1)+' · '+a.row]))}</select></label>${live.selected_inputs?'<p class="comparisonValues">本次输入　'+esc(inputValues(live,live.selected_inputs[i]))+'</p>':''}${body}<div class="subtle">预测 ${num(p.pred,3)} wt%　记录 ${num(p.y,3)} wt%<br>绝对误差 = |${num(p.pred,3)} − ${num(p.y,3)}| ≈ ${num(Math.abs(p.y-p.pred),3)} 个百分点。把 72 个绝对误差取平均，得到 MAE ${num(live.mae,3)}。</div>${btn('worst','定位误差最大的一行','target','link')}`);
 $('#pickrow').onchange=e=>explainPrediction(Number(e.target.value));
}
function sweepInsight(l,h){
 const key=l.param;
 if(!key||!l.steps)return '';
 const group=controlledHistory(l,h.at(-1),h);
 const rows=l.steps.map(v=>group.findLast(r=>r.params[key]===v));
 if(rows.some(r=>!r))return '';
 const points=rows.map(r=>({value:r.params[key],train:r.train_r2,score:r.r2}));const d=points[2].score-points[1].score;
 return `<section class="insight"><b>${spec[key][0]} · 分数越高越好</b>${curve(points,h.at(-1).params[key],false)}<p>从 ${points[1].value} 到 ${points[2].value}，验证 R² 变化 ${signed(d)}，MAE 变化 ${signed(rows[2].mae-rows[1].mae)} 个百分点。${Math.abs(d)<.01?'两次验证分数接近，建议换组复核。':''}</p></section>`;
}
