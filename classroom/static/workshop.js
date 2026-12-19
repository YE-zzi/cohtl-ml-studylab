'use strict';
// 从模仿转向自行写代码。第一步通过后按课保存进度，查看完整参考会留下标记。
const extraPractice=[
 {task:'另选一个整数给 guess。让 72 条记录的平均绝对误差小于 4 个百分点，打印猜测。',tips:['图上每个点都是一条记录。把虚线移到点群中间附近，再看右下角的平均误差。','试一个略高于 40 的整数。只换数字，保留 print(guess)。'],answer:'guess = 42\nprint(guess)',check:r=>r.mode==='constant'&&Number.isInteger(r.values.guess)&&r.values.guess!==40&&r.mae<4&&shows(r,r.values.guess)||'用 40 以外的整数，再看平均绝对误差能否小于 4。'},
 {task:'猜测仍是 40。计算并打印第 2 条验证记录的绝对误差。',tips:['找到 valid_y 后面的方括号。[0] 是第 1 条，[1] 是第 2 条。','变动 valid_y 方括号里的数字。保留 abs 和 print。'],answer:'guess = 40\nactual = valid_y[1]\nerror = abs(actual - guess)\nprint(error)',check:r=>{
   const e=r.one_error;
   if(e&&e.guess!==40&&e.index!==1)return '这次猜了 '+e.guess+'，取了第 '+(e.index+1)+' 条。把 guess 改回 40，再把下标改成 1，取第 2 条。';
   if(r.mode!=='constant'||r.values.guess!==40||(e&&e.guess!==40))return '把 guess 改回 40，并用它计算第 2 条的误差。';
   if(!e)return '用 valid_y[1] 取第 2 条答案，再用 abs() 包住它与 guess 的减法。';
   if(e.index!==1)return '这次取了第 '+(e.index+1)+' 条。请保留 guess = 40，把下标改成 1，取第 2 条。';
   return e.printed||'第 2 条的绝对误差算出来了。用 print() 打印刚才算出的值。';
 }},
 {task:'保留训练均值作 guess。用上一课的方法打印它对第 1 条验证记录的绝对误差。',tips:['不要改动训练用的 train_y。第一条验证答案是 valid_y[0]。','用 abs 包住第一条答案与 guess 的差，再打印它。'],answer:'guess = train_y.mean()\nprint(abs(valid_y[0] - guess))',check:r=>r.mode==='constant'&&has(r,'mean')&&Math.abs(r.mae-r.baseline)<1e-7&&has(r,'abs')&&shows(r,Math.abs(r.values.guess-35.798),.005)||'保留 guess = train_y.mean()，再打印第 1 条的绝对误差。'},
 {task:'自己加一行，打印验证表最后一条记录的温度和对应油产率。',tips:['最后一行可以用下标 -1。温度是二维输入的第 0 列。','验证条件叫 valid_X，答案叫 valid_y。参照第一行的写法。'],answer:'print(valid_X[-1, 0], valid_y[-1])',check:r=>/valid_X\s*\[/.test(r.code)&&/valid_y\s*\[/.test(r.code)&&shows(r,340)&&shows(r,43.644,.001)||'取验证表最后一行。X 需要同时指定行和列，y 只需要行。'},
 {task:'保留训练和预测，另起一行打印第 1 条预测与答案的绝对误差。',tips:['pred[0] 是第一条预测，valid_y[0] 是同一条的答案。','先相减，再用 abs 把负差值转成正数。'],answer:linear+'\nprint(abs(pred[0] - valid_y[0]))',check:r=>isLin(r)&&has(r,'abs')&&shows(r,Math.abs(r.points[0].pred-r.points[0].y),.005)||'用线性回归预测后，把第 1 条的预测与记录值相减，打印其绝对值。'},
 {task:'保留原来的 MAE，再写一行，用减法、abs 和 mean 自己算出相同的平均误差。',tips:['valid_y - pred 会让 72 对数字逐一相减。abs 会逐一取绝对值。','对整组绝对误差调用 .mean()，把结果打印在第二行。'],answer:linear+'\n'+score+'\nprint(abs(valid_y - pred).mean())',check:r=>isLin(r)&&printedMetric(r,'mean_absolute_error')&&has(r,'abs')&&has(r,'mean')&&(r.stdout.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)||[]).filter(x=>Math.abs(Number(x)-r.mae)<.005).length>=2||'把函数算出的 MAE 和自己算出的平均绝对误差都打印出来。'}
];
const isExtra=i=>Boolean(extraPractice[i]&&state.warm?.[i]);
const taskInfo=()=>isExtra(slot)?extraPractice[slot]:current();
function missionName(i){
 if(extraPractice[i])return isExtra(i)?'自己试 2/2':'跟做 1/2';
 const l=lessons[i];return l.challenge?'自主实验':l.param?'单参对照':l.g===6?'独立建模':'代码实验';
}
function markTask(i,r,h){
 if(!extraPractice[i])return lessons[i].accept(r,h);
 if(isExtra(i))return extraPractice[i].check(r);
 const pass=lessons[i].accept(r,h);
 if(pass!==true)return pass;
 state.warm??={};state.warm[i]=r.code;hint=0;$('#hints').hidden=true;
 $('.missionLabel').textContent=missionName(i);
 $('.missionText').innerHTML=format(extraPractice[i].task);
 const msgs=['现在看虚线和点群，自选一个猜测。','第 1 条相差 4.202 个百分点。保持猜测 40，下一步只换记录。','训练均值给所有记录同一个预测。','216 条训练，72 条验证。','已经得到 72 个预测。','你已经会调用计算平均误差的函数。'];
 return '第一步完成。'+msgs[i]+' 接着做上方第 2 步。';
}
function lessonName(r){return courseNames[lessonModels.indexOf(r.model)]||'线性回归'}
function historyChanges(prev,last){
 if(!prev||!last)return '';
 if(prev.model!==last.model)return '已换模型。请保证输入和验证记录相同。';
 if(!prev.model)return '';
 const changes=otherChanges(prev,last);
 if(varyingSeed(prev)||varyingSeed(last))return '使用了随机种子 None，变化也可能来自重新抽样。';
 return changes.length>1?'同时改了多项，不能单独归因。':changes.length===1?'本次只改了 '+changes[0]+'。':'';
}
function labRowSet(l,h){
 if(!h.length)return '';
 const last=h.at(-1);
 if(l.models){
  const choices=l.models.map(m=>h.findLast(r=>r.model===m&&l.match(r)));
  const best=Math.max(...choices.filter(Boolean).map(r=>r.r2));
  return `<div class="race" aria-label="四种模型的课堂对照">${choices.map((r,i)=>`<div class="${r&&Math.abs(r.r2-best)<1e-10?'high':''}"><strong>${courseNames[i]}</strong><b>${r?num(r.r2,4):'待训练'}</b><small>${r?'MAE '+num(r.mae,3):'保持相同三列'}</small></div>`).join('')}</div><p>每个模型只显示最后一次符合要求的运行。上排数字是验证 R²。</p>`
 }
 if(l.pair&&l.match(last)){
   const [a,b]=l.pair(last,h);if(a&&b)return `<p class="insightLine">加入干基碳含量，验证 R² 变化 ${signed(b.r2-a.r2)}，平均绝对误差变化 ${signed(b.mae-a.mae)} 个百分点。</p>`;
 }
 if(!l.challenge)return '';
 const rows=l.rounds(last,h);
 if(!rows.length)return '<p>先在自己选的输入列上训练、预测并打印验证 R²。</p>';
 const points=rows.map(r=>({value:r.params[l.param],train:r.train_r2,score:r.r2}));
 const precise=rows.some((a,i)=>rows.some((b,j)=>i!==j&&a.r2!==b.r2&&num(a.r2,5)===num(b.r2,5)));
 return `<div class="insight"><b>${spec[l.param][0]} · ${rows.length} 个可比取值</b>
 ${rows.length>=2&&rows.length<=10?curve(points,last.params[l.param],false):''}
 <p>同模型、同输入、其他参数相同。查看分数，点下方代码可载入后重跑。</p>
 <div class="restoreRound">${rows.map(r=>btn('retryCode-'+h.indexOf(r),esc(l.param)+' = '+r.params[l.param]+'　验证 R² '+(precise?String(r.r2):num(r.r2,5)),'code','outline')).join('')}</div></div>`;
}
function carryCode(i){
 const r=hist()[i];if(!r)return;
 const ed=$('#editor');ed.value=r.code;changed();ed.setSelectionRange(0,0);ed.focus({preventScroll:true});ed.scrollLeft=0;ed.scrollTop=0;sync();ed.scrollIntoView({block:'center'});
}
function repeatForModel(r){
 const m=Object.keys(classes).find(k=>classes[k]===r.model);
 if(!m)return '';
 return btn('transfer','用这组设置做三折验证','flask','outline');
}
async function transfer(){
 const r=live,m=Object.keys(classes).find(k=>classes[k]===r?.model);
 if(!r||!m||r.code!==$('#editor').value)throw Error('先运行当前模型，再做三折验证。');
 if(data&&!sample()){toast('实验室中有自带表。先保存需要的结果，再在实验室切回模拟 A 表。');return}
 const params={...Pro.base(m),...structuredClone(r.wire_params||r.params)};
 page='lab';serial++;renderHeader();window.scrollTo(0,0);
 if(!data){const d=await api('table',new FormData());data=d;uploadName='模拟 A 表'}
 cfg={...newConfig(data),model:m,params,features:[...r.features]};resetLab();labPage();await runView(true);
 toast('已带入模型与输入列。实验室换成三折验证，请在相同划分下比较。');
}
