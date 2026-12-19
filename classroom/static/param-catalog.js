'use strict';

// base 逐项对应 scikit-learn 1.9.1 的无参构造结果。界面预设可以另选参数。
// min、max 为本机实验室的数值边界。计数与比例兼容时，这两个值描述计数范围。
// 特殊值还受类型和数据约束。比例 1.0 在 JS 中是 1，单个特征、单次抽样的整数 1 由界面另作标记。
// 对照值只提供实验起点。不要按验证成绩选择随机种子或并行数。
const ParamCatalog = {
  linear: {
    fit_intercept: {
      label:'拟合截距', group:'拟合', type:'bool', base:true, sweep:[true,false],
      help:'开启后可学习一个起点。关闭会强制模型在输入全为零时预测零，先确认零点在处理后的数据里有意义。'
    },
    positive: {
      label:'系数非负', group:'拟合', type:'bool', base:false, sweep:[false,true],
      help:'限制所有输入的系数大于或等于零。只有各输入都不应产生负向影响时才适合开启。预测值仍可能为负。'
    },
    tol: {
      label:'求解容差', group:'求解精度', type:'float', base:1e-6, min:0, max:1e12,
      help:'普通稠密输入用它判断矩阵中哪些方向可以忽略。输入列高度相关时，改变容差可能改变系数。先保留默认值。'
    },
    copy_X: {
      label:'复制输入', group:'计算资源', type:'bool', base:true,
      help:'开启可保留交给模型的输入矩阵。关闭可能节省内存，但求解器可能在原矩阵上修改数值。'
    },
    n_jobs: {
      label:'并行任务数', group:'计算资源', type:'int', base:null, nullable:true, min:-1, max:8,
      help:'None 沿用默认设置，1 至 8 指定任务数，−1 使用全部可用处理器，不能填 0。本实验只预测一列，增加并行数通常没有收益。'
    }
  },
  ridge: {
    alpha: {
      label:'正则化强度', group:'拟合', type:'float', base:1, min:0, max:1e12, sweep:[0.001,0.01,0.1,1,10,100,1000],
      help:'越大越限制系数大小。每次放大 10 倍，观察验证误差是否下降。若训练和验证一起变差，限制可能过强。零惩罚可用普通线性回归。'
    },
    fit_intercept: {
      label:'拟合截距', group:'拟合', type:'bool', base:true, sweep:[true,false],
      help:'截距给预测提供起点。取消后，处理过的输入全为零时预测也为零。目标仍有非零均值时通常保留截距。'
    },
    positive: {
      label:'系数非负', group:'拟合', type:'bool', base:false, sweep:[false,true],
      help:'开启后所有输入系数都不能为负，求解器须选 auto 或 lbfgs。若某列升高可能使产率降低，先保留关闭。'
    },
    solver: {
      label:'求解器', group:'求解方法', type:'enum', base:'auto',
      choices:['auto','svd','cholesky','lsqr','sparse_cg','sag','saga','lbfgs'],
      help:'先用 auto。列之间高度相关时可比较 svd，较大数据可试迭代法 lsqr。lbfgs 专用于开启系数非负的情形。'
    },
    max_iter: {
      label:'最多迭代次数', group:'求解方法', type:'int', base:null, nullable:true, min:1, max:100000,
      help:'迭代求解器最多更新多少次。None 沿用求解器默认值。出现未收敛提示时再增加，svd 和 cholesky 不使用此项。'
    },
    tol: {
      label:'收敛容差', group:'求解方法', type:'float', base:0.0001, min:0, max:1e12,
      help:'迭代求解器据此判断何时停止。减小容差通常需要更多计算。svd 和 cholesky 不使用此项。'
    },
    random_state: {
      label:'随机种子', group:'复现与内存', type:'int', base:null, nullable:true, min:0, max:4294967295,
      help:'仅 sag、saga 用它打乱训练顺序。对照时固定同一整数，None 不固定随机顺序。'
    },
    copy_X: {
      label:'复制输入', group:'复现与内存', type:'bool', base:true,
      help:'默认在副本上处理输入。关闭可能节省内存，也可能让求解器改动传入的矩阵。'
    }
  },
  knn: {
    n_neighbors: {
      label:'邻居数量', group:'邻居与权重', type:'int', base:5, min:1, max:5000, sweep:[1,2,3,5,8,12,20,35,50],
      help:'参考最相似的几条训练记录。数量少时容易受个别记录影响，过多可能抹平差异。不能超过最小训练折的行数。'
    },
    weights: {
      label:'邻居权重', group:'邻居与权重', type:'enum', base:'uniform', nullable:true,
      choices:['uniform','distance'], sweep:['uniform','distance'],
      help:'uniform 和 None 让每个邻居同等参与平均。distance 让更近的邻居影响更大。比较时固定邻居数量。'
    },
    metric: {
      label:'距离度量', group:'距离计算', type:'enum', base:'minkowski',
      choices:['minkowski','euclidean','l2','manhattan','l1','cityblock','chebyshev','cosine','canberra','braycurtis','hamming','sqeuclidean'],
      help:'用什么规则判断两条记录相似。minkowski 可调 p，euclidean 看直线距离，manhattan 把各列绝对差相加。cosine 和 sqeuclidean 仅配 auto 或 brute。'
    },
    p: {
      label:'距离阶数', group:'距离计算', type:'float', base:2, nullable:true, min:0, max:64, sweep:[1,2,3,4],
      help:'用于 minkowski。两列相差 3 和 4 时，p=1 得 7，p=2 得 5。须大于 0，小于 1 时用 auto 或 brute。设为 None 时须换度量或在附加参数中给出 p。'
    },
    metric_params: {
      label:'距离附加参数', group:'距离计算', type:'dict', base:null, nullable:true,
      help:'None 或 {} 使用当前设置。仅 minkowski 可加 p 覆盖上方阶数，或用 w 按所选原始列顺序给权重。权重非负且至少一项为正，使用 w 时不能选 kd_tree。'
    },
    algorithm: {
      label:'近邻搜索算法', group:'搜索与资源', type:'enum', base:'auto', choices:['auto','ball_tree','kd_tree','brute'],
      help:'auto 自动选算法，brute 逐条比较。kd_tree 和 ball_tree 建索引加快查找，但能使用的距离度量较少。先固定度量再比较耗时。'
    },
    leaf_size: {
      label:'索引叶大小', group:'搜索与资源', type:'int', base:30, min:1, max:1000000,
      help:'调整 ball_tree 或 kd_tree 索引的分块大小，影响内存与查找速度。预测时参考几条记录仍由邻居数量决定。'
    },
    n_jobs: {
      label:'并行任务数', group:'搜索与资源', type:'int', base:null, nullable:true, min:-1, max:8,
      help:'影响查找邻居的并行度。None 用默认设置，1 至 8 指定任务数，−1 使用全部可用处理器，不能填 0。'
    }
  },
  tree: {
    max_depth: {
      label:'最大深度', group:'树的大小', type:'int', base:null, nullable:true, min:1, max:512, sweep:[1,2,3,4,5,6,8,10,12],
      help:'限制从树根到预测结果最多做几次判断。None 不限深度。若加深后训练分升高而验证分下降，试着减小深度。'
    },
    min_samples_leaf: {
      label:'叶子最少样本', group:'树的大小', type:'leaf', base:1, min:1, max:1000000, sweep:[1,2,4,8,12,20,30],
      help:'每个叶子至少要有多少条训练记录。整数 1 表示一条。比例须大于 0 且小于 1，乘训练行数后向上取整，1.0 无效。'
    },
    min_samples_split: {
      label:'分裂最少样本', group:'树的大小', type:'split', base:2, min:2, max:1000000, sweep:[2,4,8,12,20,30,40],
      help:'节点至少要有多少条记录才可继续分裂。整数从 2 起，1 无效。比例大于 0 且不超过 1，1.0 表示要达到全部训练行数。'
    },
    max_leaf_nodes: {
      label:'最多叶子数', group:'树的大小', type:'int', base:null, nullable:true, min:2, max:1000000, sweep:[2,4,8,16,32,64],
      help:'限制全树最终能分出的组数。None 不限。设上限时优先拆分能带来较大改善的节点，便于控制树的规模。'
    },
    criterion: {
      label:'分裂准则', group:'分裂方式', type:'enum', base:'squared_error', choices:['squared_error','absolute_error','poisson'],
      help:'平方误差用叶内均值，绝对误差用中位数。poisson 要求每个训练折的目标都非负且总和为正。看同一批验证记录上的误差再选。'
    },
    splitter: {
      label:'切分策略', group:'分裂方式', type:'enum', base:'best', choices:['best','random'], sweep:['best','random'],
      help:'best 寻找收益最高的切分，random 从随机候选中挑选。固定种子做对照，再核对换种子后结论是否稳定。'
    },
    max_features: {
      label:'候选特征数', group:'分裂方式', type:'features', base:null, nullable:true, min:1, max:1000000, sweep:[0.1,0.25,0.4,0.6,0.8,1],
      help:'每次切分考虑多少个编码后的特征。整数 1 表示一列，比例 1.0 或 None 表示全部。也可选 sqrt 或 log2。比例须大于 0 且不超过 1。'
    },
    min_weight_fraction_leaf: {
      label:'叶子最低权重占比', group:'分裂方式', type:'float', base:0, min:0, max:0.5, sweep:[0,0.01,0.025,0.05,0.1,0.2],
      help:'叶子的样本权重合计至少占训练总权重的多少。权重相同时填 0.05，相当于每个叶子至少覆盖 5% 的训练行。'
    },
    ccp_alpha: {
      label:'剪枝强度', group:'剪枝与约束', type:'float', base:0, min:0, max:1e12, sweep:[0,0.01,0.05,0.1,0.5,1,2,5],
      help:'树长好后去掉改善较小的分支。0 不做这一步剪枝。逐渐增加，观察验证误差是否下降。合适的强度与目标量纲有关。'
    },
    min_impurity_decrease: {
      label:'分裂最低收益', group:'剪枝与约束', type:'float', base:0, min:0, max:1e12, sweep:[0,0.001,0.01,0.05,0.1,0.5,1],
      help:'切分带来的加权不纯度降幅达到门槛才继续生长。增大门槛能减少细小分支。数值尺度取决于目标单位和分裂准则。'
    },
    monotonic_cst: {
      label:'单调约束', group:'剪枝与约束', type:'list', base:null, nullable:true,
      help:'按输入列顺序各填一个整数。其他条件不变时，1 代表预测不下降，−1 代表不升高，0 不限制。类别列填 0。无可靠先验时用 None。'
    },
    random_state: {
      label:'随机种子', group:'复现', type:'int', base:null, nullable:true, min:0, max:4294967295,
      help:'控制候选特征顺序和随机切分。即使用 best，并列切分也可能产生不同结果。对照时固定同一整数，None 不固定。'
    }
  },
  forest: {
    n_estimators: {
      label:'树的数量', group:'森林规模', type:'int', base:100, min:1, max:1000, sweep:[5,10,20,50,100,150],
      help:'把多棵树的预测取平均。逐步加树，看验证分数何时趋稳。树更多通常需要更多时间和内存。'
    },
    max_depth: {
      label:'最大深度', group:'森林规模', type:'int', base:null, nullable:true, min:1, max:512, sweep:[1,2,3,4,5,6,8,10,12],
      help:'限制每棵树从树根到预测结果最多做几次判断。None 不限深度。训练分持续升高而验证分回落时，尝试较浅的树。'
    },
    min_samples_leaf: {
      label:'叶子最少样本', group:'森林规模', type:'leaf', base:1, min:1, max:1000000, sweep:[1,2,4,8,12,20,30],
      help:'每个叶子至少要有多少条记录。整数 1 表示一条。比例须大于 0 且小于 1，乘训练行数后向上取整，1.0 无效。'
    },
    max_features: {
      label:'候选特征数', group:'森林规模', type:'features', base:1, nullable:true, min:1, max:1000000, sweep:[0.1,0.25,0.4,0.6,0.8,1],
      help:'每次切分考虑多少个编码后的特征。整数 1 表示一列，比例 1.0 或 None 表示全部。也可选 sqrt 或 log2。比例须大于 0 且不超过 1。'
    },
    bootstrap: {
      label:'有放回抽样', group:'样本抽取', type:'bool', base:true, sweep:[false,true],
      help:'开启后同一行可能被重复抽到。关闭后每棵树用整份训练数据，此时每棵树抽样量须为 None，袋外评分须关闭。'
    },
    max_samples: {
      label:'每棵树抽样量', group:'样本抽取', type:'samples', base:null, nullable:true, min:1, max:5000, sweep:[0.1,0.25,0.4,0.6,0.8,1],
      help:'有放回抽样时，整数 1 表示只抽一次，1.0 或 None 表示按训练行数抽取，可能重复。整数不能超过最小训练折行数，比例大于 0 且不超过 1。'
    },
    oob_score: {
      label:'袋外评分', group:'样本抽取', type:'bool', base:false,
      help:'只在有放回抽样时可用。每条训练记录交给未抽到它的树评分。树太少时估计不稳，评估新文献仍要看分组验证。'
    },
    criterion: {
      label:'分裂准则', group:'分裂方式', type:'enum', base:'squared_error', choices:['squared_error','absolute_error','poisson'],
      help:'每棵树按此准则切分。平方误差用叶内均值，绝对误差用中位数。poisson 要求训练目标非负且总和为正。'
    },
    min_samples_split: {
      label:'分裂最少样本', group:'分裂方式', type:'split', base:2, min:2, max:1000000, sweep:[2,4,8,12,20,30,40],
      help:'节点至少要有多少条记录才可分裂。整数从 2 起，1 无效。比例大于 0 且不超过 1，1.0 要求达到全部训练行数，可能使树无法分裂。'
    },
    max_leaf_nodes: {
      label:'最多叶子数', group:'分裂方式', type:'int', base:null, nullable:true, min:2, max:1000000, sweep:[2,4,8,16,32,64],
      help:'限制每棵树最终能分出的组数。None 不限。设定上限有助于控制大森林的内存占用。'
    },
    min_weight_fraction_leaf: {
      label:'叶子最低权重占比', group:'分裂方式', type:'float', base:0, min:0, max:0.5, sweep:[0,0.01,0.025,0.05,0.1,0.2],
      help:'叶内样本权重至少占这棵树训练总权重的多少。重复抽到的记录会增加权重，因此权重占比可能与不重复行数占比不同。'
    },
    min_impurity_decrease: {
      label:'分裂最低收益', group:'剪枝与约束', type:'float', base:0, min:0, max:1e12, sweep:[0,0.001,0.01,0.05,0.1,0.5,1],
      help:'只有切分带来的加权不纯度降幅达到门槛才继续生长。增大门槛通常让树更简单，合适数值受目标单位影响。'
    },
    ccp_alpha: {
      label:'剪枝强度', group:'剪枝与约束', type:'float', base:0, min:0, max:1e12, sweep:[0,0.01,0.05,0.1,0.5,1,2,5],
      help:'分别对每棵树去掉改善较小的分支。0 不做这一步剪枝。固定树数和随机种子，比较剪枝前后的验证误差。'
    },
    monotonic_cst: {
      label:'单调约束', group:'剪枝与约束', type:'list', base:null, nullable:true,
      help:'按输入列顺序各填一个整数。其他条件相同时，1 表示预测不下降，−1 表示不升高，0 不限制。类别列填 0。无可靠先验时用 None。'
    },
    random_state: {
      label:'随机种子', group:'运行与复现', type:'int', base:null, nullable:true, min:0, max:4294967295,
      help:'控制各树抽样和候选特征选择。对照时固定同一整数，None 不固定随机过程。可换几个种子复核结果是否稳定。'
    },
    n_jobs: {
      label:'并行任务数', group:'运行与复现', type:'int', base:null, nullable:true, min:-1, max:8,
      help:'允许多棵树同时训练或预测。None 沿用默认设置，1 至 8 指定任务数，−1 使用全部可用处理器，不能填 0。并行越多可能越占内存。'
    },
    verbose: {
      label:'日志详细程度', group:'运行与复现', type:'int', base:0, min:0, max:10,
      help:'控制训练和预测过程的日志量。0 最安静。增加日志便于排查运行问题，不会提高预测分数。'
    },
    warm_start: {
      label:'保留已有树', group:'运行与复现', type:'bool', base:false,
      help:'同一模型对象再次拟合时，可保留旧树并增加树数。实验室每折、每次实验均新建模型，开启后也不会沿用上一次的树。'
    }
  }
};
