'use strict';
// 每项先给学习理由和操作目标。«…» 标记由学生补出的部分。整段练习另换条件。
const WritingCourse=(()=>{
 const list=[];
 const lesson=(title,aim,from,steps)=>list.push({title,aim,from,steps});
 const read=(title,why,lines)=>({kind:'read',title,why,code:lines.map(v=>v[0]).join('\n'),notes:lines.map(v=>v[1]),task:'点代码行看它的作用，再运行示范，核对输出。'});
 function fill(title,why,task,source,tip,kind='piece'){
  const holes=[...source.matchAll(/«([^»]+)»/g)];
  if(!holes.length)throw Error(title);
  return {kind,title,why,task,tip,source,code:source.replace(/«([^»]+)»/g,'$1'),answers:holes.map(x=>x[1])}
 }
 const line=(...a)=>fill(...a,'line');
 const build=(title,why,pairs,tip)=>({kind:'build',title,why,task:'照着中文步骤连写，不用背变量名。点步骤就能去对应的行。想多写几行，可选「合并为编辑器」。',tip,code:pairs.map(x=>x[0]).join('\n'),notes:pairs.map(x=>x[1]),answers:pairs.map(x=>x[0])});
 const linear='model = LinearRegression()\nmodel.fit(train_X, train_y)\npred = model.predict(valid_X)';
 const L=[['model = LinearRegression()','创建一个线性回归模型。'],['model.fit(train_X, train_y)','让它用训练温度和对应的训练答案学习。'],['pred = model.predict(valid_X)','只给验证温度，把预测存起来。']];
 const mae='print(mean_absolute_error(valid_y, pred))',r2='print(r2_score(valid_y, pred))';
 const single=i=>'print(abs(pred['+i+'] - valid_y['+i+']))';
 const row=i=>['print(pred['+i+'], valid_y['+i+'])','按顺序打印第 '+(i+1)+' 条预测和真实值。'];
 const err=i=>[single(i),'再打印第 '+(i+1)+' 条预测和真实值的绝对误差。'];
 const mLine=[mae,'打印整批验证 MAE。先放真实值，再放预测。'];
 const rLine=[r2,'打印整批验证 R²。先放真实值，再放预测。'];
 lesson('从第一行开始写','给一条模拟实验猜一个油产率，把它存下来，再让电脑显示。',[],[
  read('存一个数，再显示它','100 克干料产出 35 克油，油产率就是 35%。课堂用 guess 存猜测。假如记录是 30、40、50，都猜 40，差距是 10、0、10，平均约 6.67。这就是平均绝对误差 MAE，越小越好。',[
   ['guess = 35','从上往下执行。先算等号右边的 35，再把它存到左边叫 guess 的名字下。这样的名字叫变量。'],
   ['print(guess)','print 是显示结果的函数。英文圆括号里写变量名，就会显示刚才存下的 35。只存不打印，控制台就看不到它。']]),
  fill('把名字交给 print','变量名可以反复用。改一次存进去的数，后面读这个名字就能得到新值。','上面存了 38。把变量名放进括号，显示它的值。','guess = 38\nprint(«guess»)','只填名字。直接写 38 就跟上面那行断开了。'),
  line('自己写赋值行','先有变量，后面才能读取。Python 区分大小写，变量名中不能夹空格。','第一行把 41 存进 guess。下一行已经替你写好。','«guess = 41»\nprint(guess)','英文等号左边写名字，右边写要保存的数。'),
  line('自己写输出行','英文圆括号要成对。点词块可以把词放到光标处，自己键入也可以。','在空行里写一条完整语句，显示 guess。','guess = 36\n«print(guess)»','函数名后接左括号、变量名、右括号。'),
  read('让一个名字用到另一个名字','猜 34，想试比它高 3 个百分点的预测。用 + 加上增量，用 - 减去差值。保留起点就能反复使用。',[
   ['base = 34','base 是自己取的名字，表示起点。英文单词没有魔法，下一行要用同一个名字。'],
   ['guess = base + 3','先读取 base 的值 34，再加 3，算出 37 后存进 guess。把 + 换成 - 就是减法。'],
   ['print(guess)','这里显示计算后的 37。# 开头的文字叫注释，电脑跳过它，主要给人看。']]),
  fill('把起点调低','写下计算关系，之后换起点时只改第一行就行。','用 base 减去 2 得到猜测。这里要用变量，不能直接填计算结果。','base = 39\nguess = «base - 2»\nprint(guess)','先写已存的名字，再写减号和要减的数。'),
  build('连写三行，换一个起点','先保留旧猜测，再算新猜测，最后让人看到。每行做一件事。',[
   ['start = 37','起点取 37，给它取个名字，例如 start。'],['guess = start + 4','用起点加 4，把结果存到课堂画图用的 guess。'],['print(guess)','显示 guess 的值。']],'第一行存起点，第二行读取第一行的名字做加法。换行用 Enter。')]);
 lesson('从答案中取一条，算出偏差','先看高估还是低估，再算偏了多少。',[[1,'变量、加减和打印']],[
  read('验证答案从哪来','课堂已把没给模型看过的 72 个答案放进 valid_y。方括号 [ ] 用来取数，编号从 0 开始。',[
   ['guess = 40','先猜 40。只有在猜完后，才打开答案核对。'],
   ['actual = valid_y[0]','第 1 条编号是 0。把这个实际油产率取出来，存为 actual。'],
   ['gap = actual - guess','实际值减猜测。结果为负表示猜高了，正数表示猜低了。'],
   ['print(gap)','保留正负号，看看猜偏的方向。']]),
  fill('第几条和下标','要取第 4 条，数一数前面有几条。方括号里填的是前面那几条的数量。','把第 4 条验证答案取出来。写出完整的取值表达式。','actual = «valid_y[3]»\nprint(actual)','从答案列名开始。方括号内是 4 减 1。'),
  line('自己算带符号差值','取数后，actual 就能像之前的 base 一样用来做减法。','把实际值减去 guess 的结果存到 gap。','guess = 42\nactual = valid_y[2]\n«gap = actual - guess»\nprint(gap)','左边存 gap，右边按实际减猜测的顺序相减。'),
  read('把负号去掉','不论多猜 3 还是少猜 3，都偏了 3。abs 是取绝对值的函数。',[
   ['guess = 39','先固定猜测。'],['actual = valid_y[1]','下标 1 指第 2 条。'],['gap = actual - guess','先保留方向。'],
   ['error = abs(gap)','把 gap 交给 abs，得到非负数，存到 error。'],
   ['print(gap, error)','英文逗号把要显示的两项隔开，左边显示带符号差，右边显示绝对误差。'],
   ['print(abs(actual - guess))','也可从里往外读，先减，再取绝对值，最外层负责显示。结果和上一行的右边相同。']]),
  fill('把减法放进函数','一对括号表示一次函数调用。','用 actual 和 guess 写出取绝对误差的表达式。','guess = 41\nactual = valid_y[3]\nerror = «abs(actual - guess)»\nprint(error)','把减法整个放进 abs 的括号。'),
  line('一次打印两项','逗号连接同一次调用中的两个输入。','先显示答案 actual，再显示误差 error。只写一个 print。','guess = 40\nactual = valid_y[4]\nerror = abs(actual - guess)\n«print(actual, error)»','先写函数名，括号里按要求排两个名字。'),
  build('核对另一条记录','最后一次显示三项，和显示两项一样，在相邻两项间加英文逗号。',[
   ['guess = 38','把猜测 38 存到 guess。'],['actual = valid_y[5]','取第 6 条验证答案，自己取名。'],['gap = actual - guess','用实际值减去 guess，保存差值。'],['error = abs(gap)','另存绝对误差。'],['print(actual, gap, error)','依次打印真实值、带符号差和绝对误差。']],'只记得分步写法也可以。真实值减猜测，先后顺序影响正负号。')]);
 lesson('先取一段，再求平均','不需要提前看验证答案。用训练记录的平均产率做一个起点。',[[1,'赋值和调用'],[2,'下标与绝对误差']],[
  read('一个数和一段数','train_y 是课堂预置的 216 个训练答案。用它来确定猜测。valid_y 的 72 条只用来检查。',[
   ['print(train_y[3])','方括号里只有 3，取第 4 个数。'],
   ['print(train_y[:3])','加英文冒号，从开头取到下标 3 之前，包含下标 0、1、2。这种取一段的写法叫切片。']]),
  fill('只取开头的答案','前 5 个数和下标为 5 的数不是同一件事。','把训练答案的前 5 条存到 part。','part = «train_y[:5]»\nprint(part)','要取一段，在方括号里的数字前面加冒号。'),
  read('点号后面写要做的事','三个数 30、40、50 的平均数是总和 120 除以 3，结果 40。mean 可以替你做这个运算。',[
   ['part = train_y[:4]','先取一段，保留在 part。'],['guess = part.mean()','点号表示对左侧的这组数做运算。mean 后的空括号表示现在求平均，不需再填数字。'],
   ['print(guess)','显示用于预测的一个数。'],['print(train_y[:4].mean())','不用中间变量也可以。先取前 4 条，接着求平均。去掉切片就会对全部训练答案求平均。']]),
  line('切片与均值写在一行','看清冒号的位置，mean 需要放在切片之后。','只用训练答案前 7 条的均值作 guess。','«guess = train_y[:7].mean()»\nprint(guess)','右侧由训练答案、前七条切片、点号、求均值的方法组成。'),
  line('用同一个猜测检查两条','固定猜测会给每条记录相同的预测，但实际的答案不同。','示例已打印第 1 条误差。补一行打印第 4 条的绝对误差。','guess = train_y.mean()\nprint(abs(valid_y[0] - guess))\n«print(abs(valid_y[3] - guess))»','用第 2 课的从里往外读法，第 4 条下标是 3。'),
  build('换一段训练数据，查两条误差','输出的第一个数是预测，后两个是误差。',[
   ['guess = train_y[:9].mean()','用前 9 条训练答案的平均数作 guess。'],['print(guess)','打印这个猜测。'],['print(abs(valid_y[1] - guess))','计算并打印验证第 2 条的绝对误差。'],['print(abs(valid_y[6] - guess))','再独立核对第 7 条。']],'训练答案决定均值。验证答案只出现在后两项比较里。')]);
 lesson('把实验条件和答案配对','一行代表一次实验。先找同一行的温度和产率，再数两张表各有多少行。',[[1,'加减与存结果'],[2,'下标和逗号打印']],[
  read('方括号里的逗号','X 是条件，y 是答案。train_X 和 valid_X 只有一列温度，也要按行、列取值。下标 -1 表示最后一条。',[
   ['temp = train_X[0, 0]','第一个 0 选第 1 行，第二个 0 选第 1 列。两项都从 0 开始。'],
   ['oil = train_y[0]','答案是一列数，只用行下标。它与上面的温度来自同一条训练记录。'],
   ['print(temp, oil)','圆括号里的逗号分开要显示的两个量。方括号里的逗号分开行和列。'],
   ['print(valid_X[-1, 0], valid_y[-1])','负下标从末尾数，-1 代表最后一条。验证温度要配验证答案。']]),
  fill('让两个行号对齐','先确认前缀是 train 还是 valid，再对齐行号。','验证第 5 条的温度已经取好。取出对应的真实油产率。','temp = valid_X[4, 0]\noil = «valid_y[4]»\nprint(temp, oil)','答案只写行号，不用写列号。'),
  line('从另一张表找一对','这次不先给两个数取名，直接在打印时取值。','打印训练第 2 条的温度和产率。','«print(train_X[1, 0], train_y[1])»','先取 X 的行和列，再取相同行的 y，放在一个 print 中。'),
  read('让程序自己数行','len 会数出一组记录的长度。算出来的数和手写的数一样可以拿来做加减。',[
   ['a = len(train_y)','数训练答案有多少条。'],['b = len(valid_y)','数验证答案有多少条。'],['print(a + b, a - b)','先显示两组的合计，再显示两者的数量差。']]),
  line('用两张表的长度计算','把长度分别存好，换表以后程序仍然能算。','自己写出两行，分别数训练答案、验证答案的长度，存成 n 和 m。','«n = len(train_y)»\n«m = len(valid_y)»\nprint(n + m, n - m)','len 后的圆括号里是整列的名字。'),
  build('独立核对两对数据和样本量','两个下标分别属于两张表，不能混用。',[
   ['print(train_X[4, 0], train_y[4])','打印训练第 5 条的温度、产率。'],['print(valid_X[2, 0], valid_y[2])','打印验证第 3 条的温度、产率。'],['n = len(train_y)','数训练答案，存为一个变量。'],['m = len(valid_y)','数验证答案，另取名字。'],['print(n + m, n - m)','用刚才两个长度打印合计和训练比验证多几条。']],'别把 216 和 72 写死。用 len 从表里计算。')]);

 lesson('让电脑从温度学一条直线','创建模型、交给它训练数据、让它预测。每一步的输入都不同。',[[3,'一段数和点号'],[4,'训练表与验证表'],[2,'误差']],[
  read('三个动作不能颠倒','课堂已准备好 LinearRegression 这个名字。它表示线性回归，尝试学出一条用温度估计产率的直线。',[
   [L[0][0],'在类名后加一对空括号，创建一个还没有学过数据的模型。用 model 保存它。'],
   [L[1][0],'点号左边是刚才那个模型。fit 让它学习，先放训练温度，再放对应的训练产率，中间用英文逗号分开。训练这行不需要等号。'],
   [L[2][0],'同一个 model 的 predict 会给出一列预测。只给验证温度，不把验证答案提前告诉它。用 pred 保存结果。'],
   ['print(pred[:3])','先看前三条预测。pred[3] 只会取出第 4 个数。']]),
  fill('新建模型','类名要拼对，圆括号表示真正创建它。','用线性回归创建模型，填等号右边。',linear.replace('LinearRegression()','«LinearRegression()»')+'\nprint(pred[0])','类名是 LinearRegression，最后要有一对空括号。'),
  fill('把对应的数据交给模型','训练可以看答案。做验证预测时只能看条件。','在 fit 里放训练条件和答案。在 predict 里只放验证条件。','model = LinearRegression()\nmodel.fit(«train_X, train_y»)\npred = model.predict(«valid_X»)\nprint(pred[:2])','大写 X 是温度，小写 y 是产率。前缀 train 和 valid 不能混。'),
  line('写出训练和预测两行','训练会改变同一个模型。用它来预测，保存到 pred。','模型已经建好。先写训练语句，再写保存预测的语句。','model = LinearRegression()\n«model.fit(train_X, train_y)»\n«pred = model.predict(valid_X)»\nprint(pred[:4])','第一行从 model 和点号开始。第二行要在左边存 pred。'),
  line('同一行才能算误差','pred[1] 和 valid_y[1] 来自同一条记录。对错了行，就算代码能运行也没有比较意义。','第 2 条的预测和真实值已打印。再用它们计算并打印绝对误差。',linear+'\nprint(pred[1], valid_y[1])\n«'+single(1)+'»','把第 2 课的猜测换成这条记录的预测。'),
  build('从建模型写到核对一条','不用记住前几条的预测数值，交给程序计算。',[...L,row(3),err(3)],'先创建，再训练，再保存预测。第 4 条的两个下标都应是 3。')]);
 lesson('从一条误差算到整批 MAE','比较同一批验证记录。MAE 是每条绝对误差的平均值，越低越好。',[[2,'取绝对值'],[3,'切片和均值'],[5,'训练与预测']],[
  read('一整列也能相减','两组数按位置一一配对。例如误差是 -2、1、-6，先取绝对值得 2、1、6，相加得到 9，再除以 3 条，平均是 3。先看三条再看整批。',[
   ...L,['gap = valid_y[:3] - pred[:3]','两个切片长度要相等。减法分别发生在第 1、2、3 对数上。'],['print(gap)','这里还有正负，直接平均会抵消。'],
   ['errors = abs(gap)','abs 也能把一列数逐项变成非负数。'],['print(errors)','对照上一行输出，看看负号去了哪里。'],['print(errors.mean())','把三项绝对误差加起来，除以 3。这是局部 MAE。']]),
  fill('切出相同的一段','验证表和预测都从第 1 条开始。','用前 4 条验证答案减去前 4 条预测。按顺序写两段切片和减号。',linear+'\ngap = «valid_y[:4] - pred[:4]»\nprint(abs(gap).mean())','相减的两侧分别使用答案和预测。冒号在数字前。'),
  line('先绝对值，再平均','先取平均再取绝对值，正负会互相抵消。','给 errors 赋值，保存每一条的绝对误差。然后打印这些数的平均值。',linear+'\ngap = valid_y - pred\n«errors = abs(gap)»\n«print(errors.mean())»','先调用 abs。第二句要对 errors 调用 mean。'),
  read('用现成的评分函数复核','课堂已提供 mean_absolute_error。它需要完整、配对的两列数。手算式可以连起来写。',[
   ...L,['print(abs(valid_y - pred).mean())','先相减，调用 abs，再对结果求均值，最后打印。'],[mae,'函数的第一个输入是真实答案，第二个输入是预测。和上一行一样，计算的是整批 72 条。']]),
  line('一次运行比两种算法','两行都用整批验证记录。比较输出是否一致。','补出两行。先直接打印整批的手算式，再用评分函数打印整批 MAE。',linear+'\n«print(abs(valid_y - pred).mean())»\n«'+mae+'»','手算按减法、绝对值、平均的顺序。函数名较长，可以从词块里找。'),
  build('局部和整体分开看','开头几条的误差可能特别小，整个验证集更能反映这批实验的表现。',[...L,['print(abs(valid_y[:5] - pred[:5]).mean())','用切片、减法、绝对值和均值打印前 5 条的 MAE。'],mLine,err(6)],'切片只用于第一个输出，最后一行只核对一条。')]);
 const temp='temperature_C',carbon='mix_C_dry_pct',mix='biomass_fraction',ash='mix_ash_dry_pct',nit='mix_N_dry_pct',time='time_min';
 const duo=[temp,carbon],three=[temp,mix,carbon];
 const what={temperature_C:'温度',mix_C_dry_pct:'进料碳',biomass_fraction:'生物质占比',mix_ash_dry_pct:'灰分',mix_N_dry_pct:'进料氮',time_min:'停留时间'};
 const colText=fs=>fs.map(f=>what[f]+' '+f).join('、');
 const listOf=fs=>'['+fs.map(f=>'"'+f+'"').join(', ')+']';
 const head=fs=>[['cols = '+listOf(fs),'按这个顺序把列名写成列表，存成 cols。'+colText(fs)+'。'],['X = train_data[cols]','从训练表取出这些列，存为 X。'],['V = valid_data[cols]','验证表也取相同的列，存为 V。']];
 const fit=[['model.fit(X, train_y)','用刚选的训练条件和训练答案拟合。'],['pred = model.predict(V)','用验证条件预测，保存为 pred。']];
 const modelParts=(fs,m,why,extra=[])=>[...head(fs),['model = '+m,why],...fit,rLine,mLine,...extra];
 const program=(fs,m,extra=[])=>modelParts(fs,m,'',extra).map(v=>v[0]).join('\n');
 const addHole=(code,s)=>{if(!code.includes(s))throw Error('找不到写入位置 '+s);return code.replace(s,'«'+s+'»')};
 const ridge=(n,b='')=>'Ridge(alpha='+n+(b?', fit_intercept='+b:'')+')';
 const knn=(k,w='uniform')=>'KNeighborsRegressor(n_neighbors='+k+', weights="'+w+'", p=2)';
 const tree=(d,l=2,c='')=>'DecisionTreeRegressor(max_depth='+d+', min_samples_leaf='+l+(c?', criterion="'+c+'"':'')+', random_state=42)';
 const forest=(k,d,extra='')=>'RandomForestRegressor(n_estimators='+k+', max_depth='+d+', min_samples_leaf=2'+extra+', random_state=42)';
 lesson('从一列温度到多列条件','列名是一段文字。先列一份清单，用同一份清单去两张表取数据。',[[4,'条件与答案'],[5,'模型的三个动作'],[6,'评分函数']],[
  read('先学会写列名清单','课堂提供完整的 train_data 和 valid_data。列名要加英文引号，变量名不加。把多段文字放入一对方括号，逗号隔开，就得到列表。',[
   ['cols = ["temperature_C", "mix_C_dry_pct"]','等号左边的 cols 是你起的名字。右边依次写温度和进料碳的列名。双引号内的字母和下划线必须完全一致。'],
   ['X = train_data[cols]','把 cols 放在表名后面的方括号里，按清单取多列。X 现在有两列条件。'],
   ['V = valid_data[cols]','同样的顺序取出验证输入。不要把答案列选进去。'],['print(cols)','显示清单，检查是否取对列名和顺序。']]),
  fill('把两段文字写成列表','列名在引号里，变量放在引号外面。','先放温度 temperature_C，再放生物质占比 biomass_fraction。填入整个列表。','cols = «'+listOf([temp,mix])+'»\nprint(cols)','先写左方括号，放两个带引号的名字，用英文逗号分隔，最后合上方括号。'),
  line('两张表用同一份列名','X 对应学习，V 对应验证。','先取训练表的 cols 存为 X，再取验证表的 cols 存为 V。','cols = '+listOf(three)+'\n«X = train_data[cols]»\n«V = valid_data[cols]»\nprint(cols)','取列是在表名后面加方括号。这里使用变量 cols，不加引号。'),
  read('在括号内设置参数','岭回归把各列的贡献加起来。括号里用等号给参数设值。alpha 越大，对大系数的限制越强。验证 R² 看高，MAE 看低。',[
   ...head(duo),['model = Ridge(alpha=2)','课堂先用训练表的统计量统一各列尺度。外面的等号把模型存进 model。里面的等号给名为 alpha 的参数设值，数字越大，对大系数的限制越强。'],
   ...fit,[r2,'r2_score 比较预测和真实值。1 表示全对，0 与猜这批答案平均值的平方误差相同，负数表示更差。它不是准确率。'],
   [mae,'再用同一批预测算 MAE。R² 看高，MAE 看低，比较时输入和验证数据要对齐。']]),
  line('写模型和两个评分','两种指标都用刚得到的验证预测。','写出 alpha 为 4 的岭回归，再按先 R² 后 MAE 的顺序写两个打印语句。',addHole(program(duo,ridge(4)),'model = Ridge(alpha=4)').replace(r2,'«'+r2+'»').replace(mae,'«'+mae+'»'),'先用 Ridge 创建模型。两次评分都先放 valid_y，再放 pred。'),
  line('核对一个预测和整体分数','整批评分不能告诉你某一条是高估还是低估。','已经打印整批分数。再补两行，先打印验证第 2 条预测和真实值，再打印它的绝对误差。',program(duo,ridge(4))+'\n«'+row(1)[0]+'»\n«'+single(1)+'»','两项都用下标 1，绝对值函数要包住整个减法。'),
  build('换列后从头写岭回归','沿用已经练过的步骤，多加一列，重新训练。',modelParts([temp,carbon,mix],ridge(6),'创建岭回归，alpha 取 6。',[row(4),err(4)]),'第 1–3 行负责输入。模型只用 X 学习，用 V 预测。两项指标都与验证答案比较。')]);

 // A 是上一步真实运行的代码。B 只改变一项，随后按指定指标选回并复跑原方案。
 function compareStep(item,metric,change){
  item.pair={metric,change};
  return item
 }
 function lab(n,title,aim,from,q){
  const {a,b,c,feat=duo,next=[temp,ash],name,why,task,part,metric,change,note,guide,tryIt,extra=[]}=q;
  const sample=read('先看这一次改什么',note,modelParts(feat,a,why));
  const base=program(feat,a),alt=program(feat,b);
  const missing=fill('把参数写回模型',guide,task,addHole(base,part),q.tip||'先看参数名。括号里的每个参数都有自己的值，参数之间用英文逗号。');
  const start=line('亲手写出方案 A','先取得一组能比较的分数。课堂另外计算训练 R²，代码打印的是验证集的两项成绩。',q.aTask+' 再打印验证 R² 和 MAE，各写一行。',addHole(addHole(addHole(base,'model = '+a),r2),mae),'先写模型赋值。再在两处打印函数中分别使用两种评分，都是先给真实值，再给预测。');
  const second=compareStep(line('写方案 B，再按分数选回',tryIt,q.bTask+' 输入和其余设置不变。',addHole(alt,'model = '+b),'和上一步对照，重写模型行。想不起某一项时可回看 A 的设置。'),metric,change);
  const end=build('换一组输入，连写完整程序',q.end||'这一次不提供起始程序。先把中文任务逐行变成代码，遇到生词再翻前课。',modelParts(next,c,q.cTask,[...(q.row?[row(q.row-1)]:[]),err((q.row||n+1)-1)]),'列名加引号，参数名不加。先建模型，再训练，之后预测和评分。最后核对指定的那一行。');
  lesson(title,aim,from,[sample,missing,...extra,start,second,end])
 }
 const R=[7,'列清单、岭回归、双评分'],K=[10,'邻居、权重和距离'],D=[13,'树深、叶子与随机种子'],F=[16,'树数与抽样'];
 const curve=[8,'固定条件、对照和复跑'];
 lab(8,'只改变一项，结果能差多少','把两个方案放在相同的验证数据上比较，然后亲手选回一组。',[R,[6,'MAE 越小越好']],{
  a:ridge(0.2),b:ridge(40),c:ridge(12),next:[temp,mix],name:'岭回归',part:'alpha=0.2',metric:'r2',change:'alpha',
  note:'训练分看学过的记录，验证分看未参与训练的记录。比如验证 R² 为 -0.1 和 -0.3，较高的是 -0.1，但两组都不及验证均值参照。',
  why:'alpha 是限制系数的强度。0.2 是小数写法。模型名称和参数名称的大小写都要保持。',guide:'验证 R² 越高越好。它对少数大偏差更敏感，MAE 则平均每条误差的绝对值。',
  task:'在岭回归括号内写出参数名和数值，把惩罚强度定为 0.2。',aTask:'用惩罚强度 0.2 创建岭回归。',bTask:'新建同一模型，惩罚强度改为 40。',tryIt:'复跑就是选回实测过的整组设置，再训练和打分。这一步按验证 R² 选。不要把训练分当作验证分。',cTask:'创建岭回归，惩罚强度 12。'
 });
 lab(9,'截距要不要保留','尝试一个开关，同时学会写多个具名参数。',[R,curve],{
  a:ridge(3,'True'),b:ridge(3,'False'),c:ridge(15,'True'),next:[temp,nit,carbon],part:'fit_intercept=True',metric:'mae',change:'fit_intercept',
  note:'回归用一个起点加各列贡献得到预测。这个起点叫截距。这里输入都变成训练均值时，各列贡献为零。没有截距时预测也只能是零。',
  why:'alpha 和 fit_intercept 是两个参数，用英文逗号分开。True 是开，False 是关，首字母大写，布尔值不加引号。',guide:'fit_intercept 是截距开关。True 表示开，False 表示关。两者首字母要大写，都不加引号。用英文逗号区分各个参数。',
  task:'在 alpha 后设置拟合截距的开关为开。补全参数名、等号和布尔值。',aTask:'写岭回归，alpha 取 3，显式打开拟合截距。',bTask:'保留 alpha 为 3，只关闭截距。',tryIt:'观察两组平均偏差，再按 MAE 选。若这一轮很差，也要保存对照，才能看出为什么。',cTask:'创建岭回归，alpha 取 15，明确开启截距。',
  extra:[line('在变量名和参数名之间传值','变量名由你取。比如 alpha=strength，等号右边是已存好数值的变量，不加引号。左边的 alpha 是固定参数名。','先把 7 存进 strength，再把它传给岭回归的 alpha。保留截距。',program(duo,ridge('strength','True')).replace('model = Ridge(alpha=strength, fit_intercept=True)','«strength = 7»\n«model = Ridge(alpha=strength, fit_intercept=True)»'),'先写变量赋值。下一行括号里是 alpha=strength，变量名不加引号。')]
 });
 lab(10,'让相似实验有不同的发言权','用同一组邻居，比较平分权重和距离加权。',[R,[9,'多参数及开关']],{
  a:knn(5),b:knn(5,'distance'),c:knn(4,'distance'),next:[temp,mix],part:'weights="uniform"',metric:'mae',change:'weights',row:6,
  note:'n_neighbors 决定找几个邻居，p 决定怎样量距离，weights 决定如何分权。固定 p=2 用直线距离，才能单看权重的影响。',
  why:'KNeighborsRegressor 创建近邻回归。n_neighbors 是邻居数，weights 是分权方式。p=2 表示用直线距离，决定谁近。',guide:'邻居的产率为 30、42。uniform 平分得 36。若距离是 1 和 2，distance 按距离倒数分权，得到 34。文字选项要用英文引号。',
  task:'补出表示平分权重的参数名和值。',aTask:'创建近邻回归，5 个邻居、等权、p 取 2。',bTask:'仍然用 5 个邻居、p 取 2，只改成距离加权。',tryIt:'按 MAE 选。距离正好为零时，只有重合的邻居分配权重。选更多邻居也不一定改变预测。',cTask:'创建近邻回归，4 个邻居、距离加权、p 取 2。',
  extra:[fill('换成距离加权','改权重不会改变距离的计算方法。','填写权重的文字取值，让近的邻居权重大。',addHole(program(duo,knn(3,'distance')),'"distance"'),'距离对应 distance。文字要带一对英文引号。')]
 });
 lab(11,'多听几位邻居的意见','只增加邻居数量，检查训练和验证分数的变化是否一致。',[K,curve],{
  a:knn(2),b:knn(11),c:knn(7),feat:[temp,mix],next:[temp,carbon,nit],part:'n_neighbors=2',metric:'r2',change:'n_neighbors',
  note:'邻居少，某一条异常实验可能影响很大。邻居多，又可能把性质不同的实验混在一起。',why:'保留等权和 p=2。只动 n_neighbors，才知道邻居数量的影响。',guide:'课堂挑战的邻居数可选 1 到 50 的整数。',task:'用参数名指定只找两个邻居。',aTask:'取 2 个邻居、等权、p 取 2。',bTask:'保持等权和 p 取 2，只改为 11 个邻居。',tryIt:'先看看训练分，再按验证 R² 选方案。增大邻居数没有固定的最优方向。',cTask:'创建近邻回归，7 个邻居、等权、p 取 2。'
 });
 lab(12,'把控制的条件和改动的条件分开','先学会一次只动一个参数。换实验问题时，再选另一项作为变量。',[K,[11,'只动邻居数']],{
  a:knn(8),b:knn(8,'distance'),c:knn(6,'distance'),feat:[temp,ash],next:[temp,carbon,mix],part:'n_neighbors=8, weights="uniform"',metric:'mae',change:'weights',
  note:'跟练挑战中固定权重、换邻居数。这里反过来，固定邻居数，只改变权重。先看题目要研究什么。',why:'同样是 8 个邻居，A 的每个邻居占 1/8。B 将按距离重新分配权重。',guide:'只取 1 个邻居时，无论什么权重都只能看它。比较权重时先选至少 2 个。',task:'取 8 个邻居并平分权重。写出两个参数，中间用英文逗号。',aTask:'写 8 个邻居、等权、p 取 2。',bTask:'仍用 8 个邻居、p 取 2，改成按距离分权。',tryIt:'不要同时把邻居数改成 6。这里选平均偏差更小的方案。',cTask:'重新建模，6 个邻居、距离权重、p 取 2。'
 });
 lab(13,'让决策树按条件分组','先控制树能连续问几次，再控制每个最终分组至少有多少条记录。',[R,[9,'多个具名参数']],{
  a:tree(3,2,'squared_error'),b:tree(3,2,'absolute_error'),c:tree(4,3),next:[temp,nit],part:'max_depth=3, min_samples_leaf=2',metric:'r2',change:'criterion',row:3,
  note:'树会自己学分界线，如温度是否不高于 310 ℃。满足与不满足的样本走向两个分支，最后停下的组叫叶子。固定 random_state=42 让随机选择可复现。',
  why:'DecisionTreeRegressor 是单棵树。max_depth 限制路径长度，min_samples_leaf 是最小叶子样本数。criterion 指分裂准则。',guide:'深度为 3 表示最多经过 3 次判断，叶子下限 2 表示不允许分出只有一条记录的叶子。',
  task:'先写最大深度 3，再写最小叶子样本数 2，两个参数之间加逗号。',aTask:'写深度 3、每叶至少 2 条、准则 squared_error、随机种子 42 的决策树。',bTask:'保留深度 3、每叶至少 2 条、随机种子 42。只换成 absolute_error 准则。',tryIt:'squared_error 在叶内取均值，absolute_error 取中位数。切换名字要带引号。评估时仍按验证 R² 选。',cTask:'创建决策树，最大深度 4，叶子最小样本数 3，种子 42。准则参数省略，使用默认平方误差。',
  extra:[read('读懂多行括号和报错','圆括号内能换行，参数间用英文逗号。省略 criterion 默认用 "squared_error"，叶内取均值。设为 "absolute_error" 则取中位数。比如 6、2、4 排成 2、4、6，中间的 4 就是中位数。',[
   ...head(duo),['model = DecisionTreeRegressor(','左括号还没有合上，接下来的配置仍属于这棵树。'],['    max_depth=3, min_samples_leaf=2,','注意 max_depth 末尾的 h。最后的逗号告诉 Python 参数还没写完。'],['    random_state=42)','固定种子，再闭合括号。42 是选定的整数，并没有特别的含义。'],...fit,rLine]),
   fill('补出分裂准则和随机种子','括号内换行仍是同一次调用。criterion 取文字选项，种子用整数。','显式写出平方误差准则，再写随机种子 42。各填参数名、等号和值。',program(duo,tree(3,2,'squared_error')).replace('criterion="squared_error", random_state=42)', '\n    «criterion="squared_error"»,\n    «random_state=42»)'),'准则名取 squared_error，别忘记英文引号。种子参数是 random_state。')]
 });
 lab(14,'树更深，验证会更好吗','程序会自动给出训练分。用自己的两行代码显示验证指标，再对照训练表现。',[D,curve],{
  a:tree(2),b:tree(9),c:tree(6),feat:three,end:'停留时间 time_min 有缺失。课堂用训练集的中位数填补，两张表都用这个数。',next:[temp,time],part:'max_depth=2',metric:'r2',change:'max_depth',
  note:'若训练 R² 从 0.5 升到 0.9，验证 R² 却从 0.3 降到 0.1，可能是模型记住了训练数据的偶然特点。这叫过拟合。',why:'先用一棵浅树记录结果。树深限制每条路径上的判断次数。',guide:'不要把深度写成叶子数。叶子下限和深度是两个独立参数。',task:'用参数限制最多判断两次。',aTask:'创建决策树，深度 2、每叶至少 2 条、种子 42。',bTask:'只把深度改为 9，保留每叶至少 2 条和种子 42。',tryIt:'按验证 R² 选。即使训练表现变好，也要检查验证分是否同时变好。',cTask:'创建决策树，深度 6、每叶至少 2 条、种子 42。'
 });
 lab(15,'每片叶子至少留几条','控制树深不变，单独看叶子最小样本数。',[D,[14,'深度对照']],{
  a:tree(6,1),b:tree(6,9),c:tree(7,5),feat:[temp,nit],next:duo,part:'min_samples_leaf=1',metric:'mae',change:'min_samples_leaf',
  note:'只有 1 条记录的叶子很容易跟着这条记录的误差走。提高下限可以让叶子更稳定，但也可能抹掉真正的差别。',why:'深度 6 和种子 42 都固定。最小叶子样本数写整数 1。',guide:'若第二轮同时从深度 6 调到 3，从叶子下限 1 调到 9，就无法单独解释叶子下限的影响。',task:'设置最终组至少 1 条记录。写出参数名和整数。',aTask:'创建决策树，深度 6、每叶至少 1 条、种子 42。',bTask:'保持深度 6、种子 42，每叶改成至少 9 条。',tryIt:'模型里另一个带 min 的参数可能是分裂条件，本轮只用 min_samples_leaf。按 MAE 选回方案。',cTask:'创建决策树，深度 7、每叶至少 5 条、种子 42。'
 });

 lab(16,'从一棵树改成一片森林','先认出保留的参数，再加上树数和抽样方式。',[D,[9,'布尔开关']],{
  a:forest(10,4,', bootstrap=True'),b:forest(10,4,', bootstrap=False'),c:forest(25,5),feat:three,next:[temp,mix],part:'n_estimators=10',metric:'r2',change:'bootstrap',row:8,
  note:'森林把多棵树的预测取平均。3 棵树分别预测 35、40、39，平均是 38。默认有放回抽样，抽 3 次可能抽到第 2、2、1 行。同一条能重复出现。',why:'把单树名称换成 RandomForestRegressor。n_estimators 决定树数。bootstrap=True 表示允许有放回抽样，一条记录可能被抽到多次。',guide:'n_estimators 是树数，max_depth 是每棵树的深度。bootstrap=True 允许一条记录被反复抽到，False 表示每棵树都用全部训练行。',task:'填写控制树数的参数名和值，训练 10 棵树。',aTask:'创建 10 棵树的森林，深度 4、每叶至少 2 条、种子 42。明确开启有放回抽样。',bTask:'仍用 10 棵树、深度 4、每叶至少 2 条、种子 42，只关闭有放回抽样。',tryIt:'关闭 bootstrap 后每棵树使用全部训练行。若分支也相似，多棵树的预测可能非常接近。按验证 R² 选。',cTask:'创建随机森林，25 棵树、最大深度 5、每叶至少 2 条、种子 42。抽样使用默认值，不写这个开关。',
  extra:[fill('从树模型迁移过去','例子中深度、叶子和种子都已经写好。需要替换模型名，给森林增加树数。','填上随机森林模型名，设置 18 棵树，再显式写出开启有放回抽样的参数名和值。',program(duo,forest(18,3,', bootstrap=True')).replace('RandomForestRegressor(n_estimators=18','«RandomForestRegressor»(«n_estimators=18»').replace('bootstrap=True','«bootstrap=True»'),'模型名用 RandomForestRegressor。树数用 n_estimators。')]
 });
 lab(17,'给森林增加树数','固定每棵树的条件，再检查更多树是否值得。',[F,curve],{
  a:forest(12,5),b:forest(60,5),c:forest(32,4),next:[temp,ash,carbon],part:'n_estimators=12, max_depth=5',metric:'r2',change:'n_estimators',
  note:'树越多，计算量通常越大，预测未必更准。验证分相近时，可以再换验证来源看看。',why:'把每棵树的深度保持在 5，树数取 12，另一次取 60。',guide:'写多个参数时用英文逗号隔开，不能只留第一个参数名。',task:'先写树数 12，再写最大深度 5。',aTask:'创建 12 棵树的森林，深度 5、每叶至少 2 条、种子 42。',bTask:'仍用深度 5、每叶至少 2 条、种子 42，只把树数加到 60。',tryIt:'按验证 R² 选择。还要看两档的差值，实测耗时包含网络、服务器调度和数据准备，只作参考。',cTask:'创建随机森林，32 棵树、深度 4、每叶至少 2 条、种子 42。'
 });
 lab(18,'树数不动，只改每棵树的深度','辨别森林本身的设置与单棵树的设置。',[F,[17,'固定树深调树数']],{
  a:forest(35,2),b:forest(35,7),c:forest(40,6),feat:[temp,mix],next:[temp,time,carbon],part:'max_depth=2, min_samples_leaf=2',metric:'mae',change:'max_depth',
  note:'上次控制的是树数。这次固定树数，研究每棵树能问几次。每次都沿用同样的输入顺序和种子。',why:'35 棵树都受 max_depth 和 min_samples_leaf 限制。两项各有自己的含义，恰好都取 2。',guide:'最大深度和叶子最小样本数不是同一个开关。',task:'先写最大深度 2，再写每片叶子至少 2 条。',aTask:'创建 35 棵树的森林，深度 2、每叶至少 2 条、种子 42。',bTask:'保留 35 棵树、每叶至少 2 条和种子 42。只改成深度 7。',tryIt:'按验证 MAE 选。重跑时要用当时的列、顺序、模型参数和随机种子。',cTask:'创建随机森林，40 棵树、深度 6、每叶至少 2 条、种子 42。'
 });
 const two=[temp,mix],more=[...two,carbon];
 const hideScores=s=>addHole(addHole(s,r2),mae);
 const scoreTip='评分函数都先放 valid_y，再放 pred。R² 选高，MAE 选低。';
 lesson('多给模型一个条件','这次保留全部模型参数，只改变输入列表。',[[7,'同序取列'],D,curve],[
  read('两张表共用一份清单','同一轮里训练和验证要用完全相同的列和顺序。跨轮比较时先固定模型，再试着增减一个输入。',modelParts(two,tree(4),'先看温度与生物质占比，用深度 4 的决策树。')),
  fill('加列时保留原顺序','在原来最后一个引号后面先加逗号，再写新列，收好右方括号。','在清单末尾接上进料碳 mix_C_dry_pct。连同英文逗号一起补上。',addHole(program(more,tree(4)),', "mix_C_dry_pct"'),'要插在右方括号里面。列名用引号包起来。'),
  line('去掉刚加的列，得到 A','删去列名时连着它前面的逗号一起删。重新取两张表，重新训练。','把 cols 写成只含温度 temperature_C 和生物质占比 biomass_fraction 的列表，再写出 X、V 两行。',head(two).map(([s])=>'«'+s+'»').join('\n')+'\n'+program(two,tree(4)).split('\n').slice(3).join('\n'),'这三行共用一个名字 cols，分别由 train_data 和 valid_data 取列。'),
  compareStep(line('为 B 多加一个条件','检查额外的进料碳信息能否改善这批验证预测。','整行写 cols。按温度、生物质占比、进料碳的顺序。补齐两个验证指标，先 R² 后 MAE。',hideScores(addHole(program(more,tree(4)),head(more)[0][0])),scoreTip),'r2','输入列'),
  build('重建一份包含新列的方案','不要把油产率选进输入。课堂有缺失值的停留时间会用训练集的中位数填好。',modelParts([temp,time,carbon],tree(5),'创建决策树，深度 5、每叶至少 2 条、种子 42。',[err(8)]),'先列好三段带引号的名字。两张表都用这份清单。')]);
 lesson('同一张表，换个模型','保留输入和验证记录。替换整个模型调用，包括它专属的参数。',[[7,'岭回归'],K,F],[
  read('先确认哪些行可以原样保留','模型都能 fit 和 predict，所以通常只替换 model 那一行。若模型调用分成多行，一直换到它配对的右括号。',modelParts(duo,ridge(8),'先建岭回归。alpha 是它的参数，换成近邻时不能留下。')),
  fill('改用完全不同的参数','近邻使用邻居数、权重与距离。换模型时不要把 alpha 塞进近邻的括号。','赋值右侧改用 5 邻居、等权、p 取 2 的近邻回归。模型名和括号也要写。',addHole(program(duo,knn(5)),knn(5)),'先找到 KNeighborsRegressor，再依次写 n_neighbors、weights 和 p。'),
  line('用近邻作方案 A','接下来只换模型，比较两类算法。','创建 9 邻居、等权、p 取 2 的近邻模型，再打印验证 R² 和 MAE。',hideScores(addHole(program(duo,knn(9)),'model = '+knn(9))),scoreTip),
  compareStep(line('用森林作方案 B','这里按 MAE 选。跟练区接着比较四种模型时，先按 R² 选一次，再排除已选方案，按 MAE 看其余方案。','只重写模型行。森林用 30 棵树、深度 5、每叶至少 2 条、种子 42。',addHole(program(duo,forest(30,5)),'model = '+forest(30,5)),'不要保留近邻专用的三个参数。'),'mae','模型'),
  build('把比较方法迁到另一组列','现在换成岭回归。完成后在跟练里把另一种算法放进同一个位置。',modelParts([temp,nit],ridge(10),'创建岭回归，alpha 取 10。',[err(11)]),'保留选列、训练、预测和评估的先后关系。模型名称要与参数对应。')]);
 const endCols=[temp,carbon,mix],endA=forest(20,4),endB=forest(55,4);
 lesson('独立写程序前，最后搭一次','从选择输入、建模、训练、预测，一直写到双指标、调参和换模型。',[[8,'岭回归的 alpha'],[11,'邻居数'],[14,'树深'],[17,'森林树数'],[19,'增减输入'],[20,'换模型']],[
  read('哪些名字可以换','train_data、valid_data、train_y 和 valid_y 由课堂提供。自己创建的变量可以改名，后面所有引用都要一起改，模型名和函数名保持原样。',[
   ['fields = ["temperature_C", "mix_C_dry_pct"]','用 fields 代替 cols。'],['study = train_data[fields]','用 study 代替 X。'],['exam = valid_data[fields]','用 exam 代替 V。'],
   ['reg = Ridge(alpha=5)','用 reg 表示模型。'],['reg.fit(study, train_y)','训练要用新名字 study。'],['oil = reg.predict(exam)','用 exam 预测，结果叫 oil。'],
   ['print(r2_score(valid_y, oil))','R² 比较真实答案和 oil。'],['print(mean_absolute_error(valid_y, oil))','MAE 也要用 oil。']]),
  fill('把刚才定义的名字用起来','先找到保存模型的变量名，再看验证输入叫什么。','把模型命名为 reg。用同一个名字训练、预测，再把预测变量交给评分函数。','fields = '+listOf(duo)+'\nstudy = train_data[fields]\nexam = valid_data[fields]\n«reg» = Ridge(alpha=6)\n«reg».fit(study, train_y)\noil = «reg.predict(exam)»\nprint(mean_absolute_error(valid_y, «oil»))','调用预测时从 reg 开始。这一行只需要验证输入 exam。'),
  line('写出选列和训练','按步骤检查。训练和验证输入是否取了同样的列？训练给的是哪张表的答案？','按温度、进料碳、生物质占比写 cols。写取列的 X 与 V。最后补训练和预测两句，预测存到 pred。',modelParts(endCols,endA,'').map(([s],j)=>[0,1,2,4,5].includes(j)?'«'+s+'»':s).join('\n'),'模型行和评分行已经给出。训练使用 X，预测使用 V。'),
  line('重建方案 A','独立复验的主要参数分别是岭回归的 alpha、近邻的 n_neighbors、决策树的 max_depth、森林的 n_estimators。','用森林 20 棵、深度 4、每叶至少 2 条、种子 42。手写模型并打印验证 R² 和 MAE。',hideScores(addHole(program(endCols,endA),'model = '+endA)),scoreTip),
  compareStep(line('只调一个参数得到 B','把方案和两项成绩对应好，先按 R² 选回一次。','保留深度 4、每叶至少 2 条和种子 42，只改森林为 55 棵树。',addHole(program(endCols,endB),'model = '+endB),'改树数，不改深度。'),'r2','n_estimators'),
  build('换成近邻，独立连写','在相同三列上换模型。跟练里还会练改一列。独立复验时自己定主指标，保持同列，做两档、换模型，再按事先选的指标复跑。',modelParts(endCols,knn(8,'distance'),'创建近邻，8 个邻居、距离加权、p 取 2。',[row(5),err(5)]),'从列名清单开始。不会下一句时，先找出上一句保存了什么。')]);
 return list;
})();
