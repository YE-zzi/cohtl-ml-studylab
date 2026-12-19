'use strict';
// 程序只有一份原文。积木记录每条语句在原文中的位置，对不认识的语句保持原样。
const Pieces=(()=>{
 const library=blockGroups.flatMap(g=>g.items.map(b=>({...b,group:g.id})));
 const byId=Object.fromEntries(library.map(it=>[it.id,it]));
 const modelInfo={
  LinearRegression:['线性回归','modelLinear'],Ridge:['岭回归','modelRidge'],KNeighborsRegressor:['近邻回归','modelKnn'],
  DecisionTreeRegressor:['决策树','modelTree'],RandomForestRegressor:['随机森林','modelForest']
 };
 const scores={mean_absolute_error:'MAE 平均绝对误差',r2_score:'R² 决定系数',root_mean_squared_error:'RMSE 均方根误差'};
 const features=['temperature_C','biomass_fraction','solids_wt_pct','time_min','mix_C_dry_pct','mix_H_dry_pct','mix_N_dry_pct','mix_ash_dry_pct'];
 const normalize=s=>s.trim().replace(/\s+/g,'').replaceAll("'",'"');
 const exact=new Map(library.filter(i=>!i.code.includes('\n')).map(i=>[normalize(i.code),i]));
 // 只在辅助副本中遮住注释和字符串，保留 UTF-16 偏移和所有原始换行。
 // clean 保留列名字符串，mask 用来寻找真正的函数调用与可编辑数字。
 function scan(code){
  const clean=code.split(''),mask=clean.slice(),ends=[];
  let depth=0,quote='',line=1,continued=false;
  for(let i=0;i<code.length;i++){
   const ch=code[i];
   if(ch==='\n'){
    if(quote.length===1&&!continued)quote='';
    if(!depth&&!quote&&!continued)ends.push([i,line]);
    line++;continued=false;continue;
   }
   if(quote){
    if(ch==='\\'){
     mask[i]=' ';
     if(code[i+1]==='\n'||code.startsWith('\r\n',i+1))continued=true;
     else if(i+1<code.length)mask[++i]=' ';
    }else if(code.startsWith(quote,i)){
     mask.fill(' ',i,i+quote.length);i+=quote.length-1;quote='';
    }else mask[i]=' ';
   }else if(ch==='#'){
    while(i<code.length&&code[i]!=='\n'){clean[i]=mask[i]=' ';i++}
    i--;
   }else if(ch==='"'||ch==="'"){
    quote=code.startsWith(ch.repeat(3),i)?ch.repeat(3):ch;
    mask.fill(' ',i,i+quote.length);i+=quote.length-1;
   }else if('([{'.includes(ch))depth++;
   else if(')]}'.includes(ch))depth=Math.max(0,depth-1);
   else if(ch==='\\'&&(code[i+1]==='\n'||code.startsWith('\r\n',i+1)))continued=true;
  }
  ends.push([code.length,line]);
  return {clean:clean.join(''),mask:mask.join(''),ends};
 }
 function split(code){
  const lex=scan(code),parts=[];
  let start=0,line=1;
  for(const [end,last] of lex.ends){
   const raw=code.slice(start,end);
   const fields={clean:lex.clean.slice(start,end),mask:lex.mask.slice(start,end)};
   parts.push({raw,line,last,start,end,blank:!raw.trim(),...describe(raw,fields)});
   start=end+1;line=last+1;
  }
  return parts;
 }
 function describe(raw,lex=scan(raw)){
  const clean=raw.trim(),s=lex.clean.trim(),mask=lex.mask.trim();
  const known=exact.get(normalize(raw));
  let group=known?.group||'raw',title=known?.title||'自写 Python',help=known?.help||'可以直接修改右侧的 Python，也可以双击这一块。';
  let kind='line',model,metric,cols,token;
  if(clean.startsWith('#')){
   group='note';title=clean.slice(1).trim()||'注释';kind='note';help='注释用于记录想法，运行时跳过。'
  }else if(/^(from\s+\S+\s+import|import\s+)/.test(s)&&!mask.includes(';')){
   group='imports';kind='import';
   const mod=s.match(/^from\s+(\S+)/)?.[1];
   token=mod?s.replace(/^from\s+\S+\s+import\s+/,'').replace(/[()]/g,'').replace(/\s+/g,' ').trim():s.slice(7);
   title=mod?mod.replace('sklearn.',''):s.includes('numpy')?'NumPy':s.includes('pandas')?'pandas':'模块';
   help=known?.help||'导入本次需要的类或函数。课堂只接受积木库中列出的导入。';
  }else if((model=s.match(/^([a-zA-Z_]\w*)\s*=\s*(LinearRegression|Ridge|KNeighborsRegressor|DecisionTreeRegressor|RandomForestRegressor)\s*\(/))){
   group='models';kind='model';title=model[1];token=model[2];help=known?.help||byId[modelInfo[token][1]].help;
  }else if((cols=s.match(/^(\w+)\s*=\s*\[\s*((?:['"][\w]+['"]\s*,?\s*)+)\]$/))){
   group='features';kind='cols';title=cols[1];token=[...cols[2].matchAll(/['"](\w+)['"]/g)].map(m=>m[1]);help='点击列名选择输入。训练和验证要用同一组列、同一顺序。';
  }else if((metric=s.match(/^print\(\s*(mean_absolute_error|r2_score|root_mean_squared_error)\s*\(/))){
   group='scores';kind='score';title='打印';token=metric[1];help=known?.help||'用相同验证记录比较分数。R² 越高越好，MAE 和 RMSE 越低越好。';
  }else if(/^(\w+)\.fit\(/.test(s)){
   group='fit';kind='fit';title='训练 '+s.split('.')[0];token=s.match(/\.fit\(\s*([^,)]*)/)?.[1].trim();
   help='第一个参数是训练输入，第二个是对应的答案。';
  }else if(/\.predict\(/.test(mask)){
   group='fit';kind='predict';title='预测';token=s.match(/\.predict\(\s*([^)]*)/)?.[1].trim();help='预测时只给模型看条件，不把答案交给它。';
  }else if(/^[XV]\s*=/.test(s)){
   group='features';title=s.startsWith('X')?'取训练输入':'取验证输入';
  }else if(/^(guess|actual|error|difference)\s*=/.test(s)){
   group='basic';title=({guess:'设预测值',actual:'取记录值',error:'计算误差',difference:'算偏差'})[s.split('=')[0].trim()];
  }else if(!known&&s.startsWith('print(')){
   group=/(\.head\(|\.describe\(|len\()/.test(mask)?'data':'basic';title='显示结果';
  }
  return {kind,group,title,help,token,known:known?.id};
 }
 function importParts(src){
  const text=scan(src).clean.replace(/\\\r?\n/g,' ').trim();
  const from=text.match(/^from\s+(\S+)\s+import\b/);
  const prefix=from?'from '+from[1]+' import ':'import ';
  const list=from?text.slice(from[0].length):text.replace(/^import\s+/,'');
  const names=list.replace(/[()]/g,'').split(',').map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
  return {prefix,keys:names.map(k=>prefix+k)};
 }
 function required(src){
  const names=new Set(),mask=scan(src).mask;
  for(const b of library.filter(b=>b.group==='imports')){
   const nm=b.code.match(/(?:import|as)\s+(\w+)$/)?.[1];
   if(nm&&new RegExp('(?<![\\p{L}\\p{N}_.])'+nm+'\\s*'+(nm==='np'||nm==='pd'?'\\.':'\\('),'u').test(mask))names.add(b.code);
  }
  return [...names]
 }
 function insert(code,index,snippet,{auto=true,replace=-1}={}){
  const rows=code===''?[]:split(code),add=split(snippet);
  const explicit=add.some(p=>p.kind==='import');
  if(replace>=0){
   if(rows[replace]?.raw===snippet)return {code,index:replace,added:0,explicit};
   rows.splice(replace,1);index=replace;
  }
  index=Math.max(0,Math.min(index,rows.length));
  const extra=[],other=[],existing=new Map();
  for(const row of rows)if(row.kind==='import'){
   for(const key of importParts(row.raw).keys)if(!existing.has(key))existing.set(key,row);
  }
  // 只补当前插入内容所需的库。已有的课堂短代码和手写行不参与依赖推断。
  const need=auto?required(add.filter(p=>p.kind!=='import').map(p=>p.raw).join('\n')):[];
  const neededRows=new Set(need.map(k=>existing.get(k)).filter(Boolean));
  function include(row,dest){
   const {prefix,keys}=importParts(row.raw);
   const missing=keys.filter(k=>!existing.has(k));
   if(keys.length&&!missing.length)return;
   if(missing.length!==keys.length){
    const body=missing.map(k=>k.slice(prefix.length)).join(', ');
    row={...row,raw:prefix+body};
   }
   dest.push(row);
   for(const key of missing)existing.set(key,row);
  }
  for(const part of add){
   if(part.kind!=='import')other.push(part);
   else include(part,other.length||replace>=0?other:extra);
  }
  for(const src of need)if(!existing.has(src))include({kind:'import',raw:src},extra);
  // 插在所依赖的导入之前时，新语句放在导入后。替换原位代码则只提前所需导入。
  if(replace<0){
   for(const prior of neededRows)index=Math.max(index,rows.indexOf(prior)+1);
  }else{
   const later=rows.slice(index).filter(row=>neededRows.has(row));
   for(const row of later)rows.splice(rows.indexOf(row),1);
   rows.splice(index,0,...later);index+=later.length;
  }
  rows.splice(index,0,...other);
  let top=0;while(top<rows.length&&rows[top].kind==='import')top++;
  rows.splice(top,0,...extra);
  const focus=other.find(p=>!p.blank)||extra[0]||other[0];
  return {code:rows.map(p=>p.raw).join('\n'),index:rows.indexOf(focus),added:extra.length,explicit};
 }
 function change(code,i,raw,auto=false){
  const rows=split(code);if(!rows[i])return code;
  if(auto)return insert(code,i,raw,{replace:i}).code;
  return code.slice(0,rows[i].start)+raw+code.slice(rows[i].end);
 }
 function numberFields(raw){
  const out=[],mask=scan(raw).mask;
  for(const m of mask.matchAll(/(?<![\p{L}\p{N}_.])(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?(?![\p{L}\p{N}_.])/gu)){
    let start=m.index;
    const end=start+m[0].length;
    if(mask[start-1]==='-'&&/(?:^|[=+\-*/%(:,\[{<>])\s*$/.test(mask.slice(0,start-1)))start--;
    const key=mask.slice(0,start).match(/([a-z_]\w*)\s*=\s*$/i)?.[1]||'';
    out.push({key,start,end,value:raw.slice(start,end)});
  }
  return out;
 }
 function move(code,from,before){
  const a=split(code);if(!a[from])return code;
  const [row]=a.splice(from,1);a.splice(before>from?before-1:before,0,row);return a.map(p=>p.raw).join('\n');
 }
 return {library,byId,modelInfo,scores,features,split,describe,required,insert,change,numberFields,move}
})();
