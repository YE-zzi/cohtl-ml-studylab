'use strict';
const sameParam=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const Pro=(()=>{
 const db='zx.model-defaults.1',cat=ParamCatalog;
 const entries=Object.entries,clone=x=>structuredClone(x);
 const cls=name=>Object.keys(classes).find(m=>classes[m]===name);
 const mixed=d=>['features','samples','leaf','split'].includes(d.type);
 const fields=m=>Object.keys(cat[m]);
 const base=m=>Object.fromEntries(entries(cat[m]).map(([k,d])=>[k,d.base]));
 const teacher=m=>({...base(m),...defaults[m],...(['tree','forest'].includes(m)?{random_state:42}:{})});
 const lessonBase=m=>({...base(m),...({tree:{max_depth:3,random_state:42},forest:{n_estimators:30,max_depth:4,random_state:42}}[m]||{})});
 const full=(m,p)=>Object.fromEntries(fields(m).map(k=>[k,Object.hasOwn(p,k)?p[k]:cat[m][k].base]));
 const terms=name=>entries(cat[cls(name)]||{}).map(([k,d])=>k+' '+d.label).join(' ');
 const count=name=>fields(cls(name)).length;
 const className=cls;
 const mine=m=>{try{const v=JSON.parse(localStorage.getItem(db+'.'+m));if(v?.params)return full(m,v.params)}catch{}return null};
 const start=m=>mine(m)||teacher(m);
 const python=(k,v)=>v===null?'None':typeof v==='boolean'?(v?'True':'False'):v==='int:1'?'1':
  v===1&&['max_samples','max_features','min_samples_split'].includes(k)?'1.0':JSON.stringify(v);
 const code=(m,p,name='model')=>{
  const args=entries(p).map(([k,v])=>k+'='+python(k,v));
  const line=name+' = '+classes[m]+'(';
  return line+(args.join(', ').length+line.length<76?args.join(', '):'\n    '+args.join(',\n    ')+'\n')+')'
 };
 const option=(v,t,current)=>`<option value="${esc(v)}" ${String(v)===String(current)?'selected':''}>${esc(t)}</option>`;
 function snippet(b){
  const m=Object.keys(classes).find(k=>Pieces.modelInfo[classes[k]]?.[1]===b.id);
  const saved=m&&mine(m);return saved?code(m,saved):b.code
 }
 function chips(token,nums){
  const m=cls(token),keep=new Set([...Object.keys(defaults[m]),'random_state']);
  return nums.flatMap((field,i)=>{
   if(!keep.has(field.key))return [];
   if(['max_features','max_samples'].includes(field.key)&&/^\d+$/.test(field.value)){
    const title=field.key==='max_features'?'特征数':'抽样数';
    return [inlineNumber(field,i,true).replace('>'+pieceNames[field.key]+'<','>'+title+'<')]
   }
   return [inlineNumber(field,i,true)]
  })
 }
 // 对照受限 Python 字面量。这里只读模型调用，不执行文本，也不改动相邻语句。
 function commaParts(s){
  let quote='',depth=0,buf='',out=[];
  for(let i=0;i<s.length;i++){
   const ch=s[i];
   if(quote){buf+=ch;if(ch==='\\')buf+=s[++i]||'';else if(ch===quote)quote='';continue}
   if(ch==='#'){while(i+1<s.length&&s[i+1]!=='\n')i++;continue}
   if(ch==="'"||ch==='"')quote=ch;
   else if('([{'.includes(ch))depth++;
   else if(')]}'.includes(ch))depth--;
   if(!depth&&ch===','){out.push(buf.trim());buf=''}else buf+=ch
  }
  if(buf.trim())out.push(buf.trim());return out
 }
 function literal(k,s){
  if(s==='None')return null;
  if(s==='True'||s==='False')return s==='True';
  if(/^(['"])[\w-]+\1$/.test(s))return s.slice(1,-1);
  if(/^[\[{]/.test(s)){
   try{return JSON.parse(s.replace(/'([pw])'/g,'"$1"').replace(/,\s*([}\]])/g,'$1'))}catch{throw Error(k+' 请使用数字列表或字典，例如 [1, 0, -1]。')}
  }
  if(!/^[+\-]?(?:\d+\.?\d*|\.\d+)(?:e[+\-]?\d+)?$/i.test(s))throw Error(k+' 需要明确的值。用变量或表达式设置的参数，请在 Python 区修改。');
  if(['max_features','max_samples'].includes(k)&&s==='1')return 'int:1';
  if(k==='min_samples_split'&&s==='1')throw Error('min_samples_split 的整数从 2 起，比例 1 请写 1.0。');
  if(['max_features','max_samples','min_samples_leaf','min_samples_split'].includes(k)&&/[.e]/i.test(s)&&(Number(s)>1||k==='min_samples_leaf'&&Number(s)===1))throw Error(k+' 比例超出范围，请用整数表示数量。');
  return Number(s)
 }
 function parse(raw,expected,lesson=false){
  const r=raw.match(/^(\s*)([a-zA-Z_]\w*)\s*=\s*(\w+)\s*\(([\s\S]*)\)(\s*(?:#[^\n]*)?)$/);
  if(!r||!className(r[3])||expected&&classes[expected]!==r[3]||!lesson&&r[2]!=='model')throw Error('保留 model = 模型名(参数名=值) 的结构。');
  const m=cls(r[3]),p=lesson?lessonBase(m):base(m),seen=new Set();
  for(const pair of commaParts(r[4])){
   const arg=pair.match(/^([a-zA-Z_]\w*)\s*=\s*([\s\S]+)$/);
   if(!arg||!Object.hasOwn(cat[m],arg[1])||seen.has(arg[1]))throw Error('请检查未知或重复的参数 '+pair.slice(0,52));
   seen.add(arg[1]);p[arg[1]]=literal(arg[1],arg[2].trim());
  }
  const annotations=(r[4].match(/#[^\n]*/g)||[]).map(t=>r[1]+t+'\n').join('');
  return {m,p,lead:annotations+r[1],name:r[2],tail:r[5]}
 }
 function validate(m,k,v){
  const d=cat[m][k],bad=t=>{throw Error(k+' · '+d.label+' '+t)};
  if(v===null&&d.nullable)return v;
  if(d.type==='bool'){if(typeof v!=='boolean')bad('只支持 True、False');return v}
  if(d.type==='enum'){if(!d.choices.includes(v))bad('请选择 '+d.choices.join(' / '));return v}
  if(d.type==='list'){if(!Array.isArray(v)||!v.length||v.some(x=>![-1,0,1].includes(x)))bad('按特征顺序填写 -1、0 或 1 组成的列表');return v}
  if(d.type==='dict'){if(!v||typeof v!=='object'||Array.isArray(v))bad('请填入字典');return v}
  if(mixed(d)){
   if(d.type==='features'&&['sqrt','log2'].includes(v)||['features','samples'].includes(d.type)&&v==='int:1')return v;
   if(typeof v==='number'&&v>0&&v<=1)return v
  }
  if(k==='alpha'&&Array.isArray(v)&&v.length===1)return validate(m,k,v[0]);
  if(!Number.isFinite(v)||v<d.min||v>d.max||(['int','leaf','split','features','samples'].includes(d.type)&&!Number.isInteger(v))||k==='p'&&v<=0||k==='n_jobs'&&v===0)bad('请检查取值和单位。'+d.help);
  return v
 }
 function check(m,p){
  for(const k of fields(m))validate(m,k,p[k]);
  if(m==='forest'&&!p.bootstrap&&(p.oob_score||p.max_samples!==null))throw Error('关闭 bootstrap 时需要 oob_score=False 和 max_samples=None。');
  if(m==='ridge'&&((p.positive&&!['auto','lbfgs'].includes(p.solver))||(!p.positive&&p.solver==='lbfgs')))throw Error('非负系数要搭配 auto 或 lbfgs。lbfgs 要求 positive=True。');
  return p
 }
 function modeFor(d,v){
  if(v===null)return 'none';
  if(mixed(d)){
   if(typeof v==='string'&&v!=='int:1')return v;
   if(v==='int:1'||v>1||d.type==='leaf'&&v===1)return 'count';
   return 'ratio'
  }
  return 'number'
 }
 const groupNames=m=>[...new Set(Object.values(cat[m]).map(d=>d.group))];
 const quick={linear:['fit_intercept','positive','tol'],ridge:['alpha','fit_intercept','positive'],knn:['n_neighbors','weights','p'],tree:['max_depth','min_samples_leaf','min_samples_split','max_features'],forest:['n_estimators','max_depth','min_samples_leaf','max_features']};
 function removeFeature(c,key){
  const i=c.features.indexOf(key);if(i<0)return;
  if(Array.isArray(c.params.monotonic_cst))c.params.monotonic_cst.splice(i,1);
  if(Array.isArray(c.params.metric_params?.w))c.params.metric_params.w.splice(i,1);
  c.features.splice(i,1)
 }
 let edit=null;
 const command=(id,title,cl='outline',icon='')=>`<button type="button" data-pro="${id}" class="${cl}">${icon?ic(icon,16):''}${esc(title)}</button>`;
 const fieldSelect=(k,opts,v,mode=false)=>`<select data-${mode?'promode':'proval'}="${k}" aria-label="${k}${mode?' 取值方式':''}">${opts.map(([key,name])=>option(key,name,v)).join('')}</select>`;
 const enumLabel=s=>({true:'开启 · True',false:'关闭 · False',uniform:'等权 · uniform',distance:'距离加权 · distance',squared_error:'平方误差',absolute_error:'绝对误差',poisson:'泊松偏差',best:'最优切分',random:'随机切分',auto:'自动 · auto',brute:'遍历 · brute'}[s]||s);
 function widget(k,d,v){
  const mode=modeFor(d,v);
  if(d.type==='bool')return fieldSelect(k,[[true,enumLabel('true')],[false,enumLabel('false')]],v);
  if(d.type==='enum')return fieldSelect(k,[...(d.nullable?[['None','None']]:[]),...d.choices.map(s=>[s,enumLabel(s)])],v??'None');
  const opts=d.nullable?[['none','None']]:[];
  if(mixed(d)){
   opts.push(['count','数量'],['ratio','比例']);if(d.type==='features')opts.push(['sqrt','sqrt'],['log2','log2']);
  }else if(d.nullable)opts.push(['number',d.type==='dict'?'字典':d.type==='list'?'按列':'指定值']);
  let html=opts.length?fieldSelect(k,opts,mode,true):'';
  if(['none','sqrt','log2'].includes(mode))return html;
  if(d.type==='dict'||d.type==='list')return html+`<input type="text" data-proval="${k}" aria-label="${k}" value="${esc(JSON.stringify(v))}" autocomplete="off" spellcheck="false">`;
  const value=v==='int:1'?1:Array.isArray(v)?v[0]:v;
  return html+`<input type="number" data-proval="${k}" aria-label="${k}" value="${esc(value)}" min="${mode==='ratio'?0:d.min}" max="${mode==='ratio'?1:d.max}" step="${mode==='count'||d.type==='int'?1:'any'}" autocomplete="off">`
 }
 function vectorFields(k,v){
  if(!edit.features.length||v===null||!['metric_params','monotonic_cst'].includes(k))return '';
  const mono=k==='monotonic_cst',values=mono?v:v?.w;
  if(!Array.isArray(values)||values.length!==edit.features.length)return command('align:'+k,mono?'按当前输入列生成方向':'按当前输入列生成权重','link','layers');
  return edit.features.map((col,i)=>{
   const title=names[col]||col;
   const attr=`data-vector="${k}" data-colnum="${i}" aria-label="${esc(title)} ${mono?'方向':'权重'}"`;
   const body=mono?`<select ${attr}>${[[-1,'不升高'],[0,'不限制'],[1,'不降低']].map(([n,t])=>option(n,t,values[i])).join('')}</select>`:`<input type="number" min="0" step="any" ${attr} value="${esc(values[i])}">`;
   return `<label>${esc(title)}${body}</label>`
  }).join('')
 }
 function rowHTML(k){
  const {m,p}=edit,d=cat[m][k],v=p[k];
  return `<section class="proRow" data-field="${k}"><div class="proTitle"><b>${esc(d.label)}</b><code>${k}</code><button class="oneDefault" data-pro="one:${k}" title="还原本项为库默认值" aria-label="还原 ${k}">${ic('reset',14)}</button></div>
  <div class="proInput">${widget(k,d,v)}</div>${['dict','list'].includes(d.type)?'<div class="proVector">'+vectorFields(k,v)+'</div>':''}<p>${esc(d.help)}</p><small>库默认　<code>${esc(python(k,d.base))}</code></small></section>`
 }
 function formHTML(){
  const m=edit.m;
  return groupNames(m).map((g,j)=>`<div class="proGroup" data-section="${j}"><h3>${esc(g)}</h3>${fields(m).filter(k=>cat[m][k].group===g).map(rowHTML).join('')}</div>`).join('')
 }
 function render(){
  const {m}=edit,saved=mine(m);
  dialog(models[m]+' · 全部参数',`<div id="proPane">
  <div class="proTop"><label>${ic('find')}<input type="search" placeholder="查中文名或 Python 参数" aria-label="搜索参数" id="proFind" autocomplete="off"></label><div class="proPreset"><span>载入</span>${command('teaching','教学预设')}${command('library','库默认')}${command('mine','我的默认','soft')}</div></div>
  <div class="proGrid"><nav class="proMenu">${command('all','全部 '+fields(m).length+' 项','proTab selected')}${groupNames(m).map((g,i)=>command('section:'+i,g,'proTab')).join('')}${command('diff','仅看改动','proTab')}<div><small>scikit-learn 1.9.1</small><code>${classes[m]}</code></div></nav>
  <div class="proFields">${formHTML()}<div id="proEmpty" hidden>没有匹配的参数</div></div>
  <div class="proSide"><div class="proSummary"><b>Python 预览</b>${command('copy','复制','link','copy')}</div><pre id="proCode"></pre><p id="proNote"></p></div></div>
  <div class="proFooter"><div><span id="proInfo"></span>${command('forget','清除我的默认','link')}</div><div>${command('save','设为我的默认','outline','save')}${command('apply','应用参数','primary','check')}</div></div><div id="proError" role="alert"></div></div>`);
  $('#proFind').oninput=()=>filter('all',false);
  refreshSaved();refresh()
 }
 function refreshSaved(){
  const m=edit.m,has=!!mine(m);
  $('[data-pro="mine"]').disabled=!has;
  $('[data-pro="forget"]').hidden=!has;
  $('[data-pro="save"]').title='保存并应用。新建'+models[m]+'时自动使用，按模型分开保存在本浏览器。'
 }
 function filter(group='all',clear=true){
  if(clear)$('#proFind').value='';
  const text=$('#proFind').value.trim().toLowerCase(),{m,p}=edit;edit.group=group;
  all('.proTab').forEach(b=>b.classList.toggle('selected',b.dataset.pro===group));
  let count=0;
  for(const section of all('.proGroup')){
   let shown=0;
   for(const row of section.querySelectorAll('.proRow')){
    const k=row.dataset.field,d=cat[m][k],match=(k+' '+d.label+' '+d.group+' '+(d.choices||[]).join(' ')).toLowerCase().includes(text);
    row.hidden=!(match&&(group==='all'||group==='section:'+section.dataset.section||group==='diff'&&!sameParam(p[k],edit.initial[k])));
    if(!row.hidden)shown++
   }
   section.hidden=!shown;count+=shown
  }
  $('#proEmpty').hidden=!!count;$('.proFields').scrollTop=0
 }

 function refresh(msg=''){
  const {m,p,initial}=edit;
  let changes=0,err=Object.values(edit.invalid)[0]||'';
  for(const row of all('.proRow')){
   const k=row.dataset.field,dirty=!sameParam(p[k],initial[k]);if(dirty)changes++;
   row.classList.toggle('dirty',dirty);row.classList.toggle('incorrect',!!edit.invalid[k]);
   const off=m==='forest'&&!p.bootstrap&&['max_samples','oob_score'].includes(k);
   row.classList.toggle('unavailable',off);
   row.querySelectorAll('select,input,button').forEach(el=>el.disabled=off)
  }
  if(!err)try{check(m,p)}catch(e){err=e.message}
  $('#proCode').innerHTML=hi(code(m,p,edit.name));
  const deps=m==='forest'&&!p.bootstrap?'关闭有放回抽样时，袋外评分关闭，抽样量为 None。':
   m==='knn'&&p.metric!=='minkowski'?'当前距离不使用 p。':
   p.random_state===null&&['tree','forest'].includes(m)?'种子为 None。重复训练可能不同，做参数对照时建议固定整数。':'';
  $('#proNote').textContent=msg||deps||(edit.features.length?'输入顺序　'+edit.features.map(x=>names[x]||x).join('、'):'个人默认只作用于该模型。');
  $('#proInfo').textContent='改动 '+changes+' 项　·　'+(mine(m)?'已保存个人默认':'默认值按模型保存在本浏览器');
  $('#proError').textContent=err;$('#proError').hidden=!err;
  for(const b of all('#proPane [data-pro="save"],#proPane [data-pro="apply"]'))b.disabled=!!err;
 }
 function replaceWidget(k){
  const row=$('.proRow[data-field="'+k+'"]');
  row.querySelector('.proInput').innerHTML=widget(k,cat[edit.m][k],edit.p[k]);
  const vec=row.querySelector('.proVector');if(vec)vec.innerHTML=vectorFields(k,edit.p[k]);
  delete edit.invalid[k]
 }
 function updateField(el){
  const k=el.dataset.proval||el.dataset.promode,d=cat[edit.m][k],p=edit.p;
  let value=el.value,mode=el.closest('.proInput').querySelector('[data-promode]')?.value;
  try{
   if(el.dataset.promode){
    const fill={number:d.type==='list'?Array(edit.features.length || 1).fill(0):d.type==='dict'?{}:k==='random_state'?42:k==='max_iter'?1000:k==='max_depth'?5:k==='p'?2:k==='max_leaf_nodes'?16:1,
     count:d.min===1&&d.type!=='leaf'?'int:1':d.min,ratio:0.5,sqrt:'sqrt',log2:'log2',none:null};
    p[k]=fill[mode];replaceWidget(k)
   }else{
    if(d.type==='bool')value=value==='true';
    else if(d.type==='enum')value=value==='None'?null:value;
    else if(d.type==='list'||d.type==='dict')value=literal(k,value.trim());
    else{
     if(value.trim()==='')throw Error(k+' 还没有填写数值。');
     value=Number(value);
     if(mode==='count'){
      if(!Number.isInteger(value)||value<d.min)throw Error(k+' 数量必须是至少 '+d.min+' 的整数。');
      if(value===1&&d.type!=='leaf')value='int:1'
     }
     if(mode==='ratio'&&(!(value>0&&value<=1)||d.type==='leaf'&&value===1))throw Error(k+' 比例必须大于 0，'+(d.type==='leaf'?'小于 1。':'不超过 1。'))
    }
    validate(edit.m,k,value);p[k]=value;
    const vec=el.closest('.proRow').querySelector('.proVector');if(vec)vec.innerHTML=vectorFields(k,value)
   }
   delete edit.invalid[k];
   if(k==='bootstrap'&&!p.bootstrap){
    p.oob_score=false;p.max_samples=null;replaceWidget('oob_score');replaceWidget('max_samples')
   }
  }catch(e){edit.invalid[k]=e.message}
  refresh()
 }
 function open(m,p,context){
  edit={m,p:clone(p),initial:clone(p),group:'all',invalid:{},name:'model',features:[],...context};
  render()
 }
 function openEditor(index){
  const ed=$('#editor');if(!ed)return;
  const parts=Pieces.split(ed.value),options=parts.map((r,i)=>r.kind==='model'?i:-1).filter(i=>i>=0);
  if(index===undefined&&options.length>1){
   dialog('选择要设置的模型',`<div class="actions">${options.map(i=>command('row:'+i,'第 '+parts[i].line+' 行 · '+parts[i].title+' · '+models[cls(parts[i].token)])).join('')}</div>`);return
  }
  const i=index??options[0],row=parts[i];
  if(!row){
   if(slot!==-1&&!isKit())toggleBlockMode();
   if(isKit()){kitState.category='models';$('#pieceSearch').value='';renderShelf();pieceTip('先添加一个模型，再点它的「全参数」。')}
   toast('先在积木库中选一个模型。');return
  }
  let parsed;try{parsed=parse(row.raw,null,true)}catch(e){toast(e.message);return}
  const cols=parts.findLast(p=>p.kind==='cols'),fit=parts.find(p=>p.kind==='fit'&&p.raw.includes(parsed.name+'.fit'));
  if(fit?.token==='train_X')parsed.single=true;
  open(parsed.m,parsed.p,{...parsed,i,slot,origin:ed.value,features:parsed.single?['temperature_C']:cols?.token||['temperature_C']})
 }
 function openLabForm(){
  parseEditor();
  open(cfg.model,cfg.params,{lab:true,features:[...cfg.features]})
 }
 function applyLab(m,p){
  cfg.params=clone(p);bank[m]=clone(p);invalidate();labPage();
 }
 function storeDefault(m,p){
  localStorage.setItem(db+'.'+m,JSON.stringify({params:p,saved:now()}));
 }
 async function commit(keep){
  const ctx=edit,{m,p}=ctx;
  if(Object.keys(ctx.invalid).length)throw Error('请先修正标出的参数。');
  check(m,p);
  let next;
  if(!ctx.lab){
   if($('#editor')?.value!==ctx.origin||slot!==ctx.slot)throw Error('原代码已改变，请关闭并重开设置。');
   next=Pieces.change(ctx.origin,ctx.i,ctx.lead+code(m,p,ctx.name)+ctx.tail);
   if(next.length>6000||next.split('\n').length>120)throw Error('应用后程序超过 6000 字或 120 行。请先缩短代码。')
  }
  const el=$('#proPane');el.inert=true;
  try{
   await api('parameters',{model:m,params:p});
   if(!$('#dialog').open||edit!==ctx||!el.isConnected)return;
   if(keep)storeDefault(m,p);
   $('#dialog').close();
   if(ctx.lab)applyLab(m,p);
   else if(isKit()){writePieces(next,ctx.i);renderShelf()}
   else{$('#editor').value=next;changed()}
   toast(keep?'已应用并保存为'+models[m]+'的个人默认值。':'参数已应用，请重新运行。')
  }finally{el.inert=false}
 }
 async function dispatch(id){
  const [op,k]=id.split(':');
  if(op==='open'){openLabForm();return }
  if(op==='row'){openEditor(Number(k));return}
  if(op==='useDefault'){applyLab(cfg.model,start(cfg.model));toast(mine(cfg.model)?'已恢复我的默认值。':'已恢复教学预设。');return}
  if(op==='fastSave'){
   if(pending)return;
   parseEditor();const m=cfg.model,p=clone(cfg.params);check(m,p);
   await api('parameters',{model:m,params:p});storeDefault(m,p);paintControls();toast('下次新建'+models[m]+'时将自动使用这组参数。');return
  }
  if(!edit)return;
  const {m,p}=edit;
  if(op==='forget'){
   localStorage.removeItem(db+'.'+m);refreshSaved();refresh('已清除该模型的个人默认值。当前编辑内容保留，新建模型将使用预设。');return
  }
  if(op==='align'){
   const n=edit.features.length;
   p[k]=k==='monotonic_cst'?Array(n).fill(0):{...p[k],w:Array(n).fill(1)};
   replaceWidget(k);refresh();return
  }
  if(op==='one'){
   p[k]=cat[m][k].base;replaceWidget(k);refresh();return
  }
  if(op==='copy'){await navigator.clipboard.writeText(code(m,p,edit.name));refresh('已复制 Python 模型代码。');return}
  if(['all','diff','section'].includes(op)){filter(id);return}
  if(['library','teaching','mine'].includes(op)){
   const v=op==='library'?base(m):op==='mine'?mine(m):teacher(m);
   if(!v)return;
   edit.p=v;edit.invalid={};$('.proFields').innerHTML=formHTML();filter();
   refresh('已载入'+({library:'库默认值',mine:'我的默认值',teaching:'教学预设'})[op]+'。应用后才会修改程序。');return
  }
  if(op==='apply'||op==='save')await commit(op==='save')
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-pro]');if(!b||pending)return;
  try{await dispatch(b.dataset.pro)}
  catch(err){const n=$('#dialog[open] #proError')||$('#labError');if(n){n.textContent=err.message;n.hidden=false}else toast(err.message)}
 });
 document.addEventListener('input',e=>{if(e.target.matches('#proPane input[data-proval]'))updateField(e.target)});
 document.addEventListener('change',e=>{
  const el=e.target;if(!el.closest('#proPane'))return;
  if(el.dataset.vector){
   const k=el.dataset.vector,vec=k==='metric_params'?edit.p[k].w:edit.p[k];
   const n=Number(el.value);
   if(el.value===''||!Number.isFinite(n)||k==='metric_params'&&n<0){el.value=vec[+el.dataset.colnum];return}
   vec[+el.dataset.colnum]=n;
   const raw=$('[data-proval="'+k+'"]');raw.value=JSON.stringify(edit.p[k]);updateField(raw);
  }else if(el.matches('select'))updateField(el)
 });
 return {base,teacher,fields,mine,start,quick,check,parse,code,validate,python,openEditor,snippet,terms,count,chips,removeFeature,command,modeFor,enumLabel}
})();
