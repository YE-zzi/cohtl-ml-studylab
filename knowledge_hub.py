"""机器学习科研方法全书速查模块：回归/分类/多目标、特征工程、验证谱系、算法调参与审稿防坑。"""

SECTIONS = [
    dict(
        title="1. 机器学习任务全景与选型决策树",
        summary="拿到任何新课题数据，第一步不是选 XGBoost，而是先定任务类型、样本结构与评价目标。",
        table_headers=["任务类型", "输出长什么样", "化工/共水热典型问题", "常用核心算法", "核心评价指标"],
        table_rows=[
            ["单目标回归（本课主线）", "连续实数", "预测生物原油质量产率（wt%）、热值 HHV（MJ/kg）", "Ridge/Lasso、RF/ET、SVR、GBDT/XGBoost", "MAE、RMSE、R²、预测区间覆盖率"],
            ["多目标回归", "同时预测多个连续值", "同时预测油产率 + 油热值 + 固相残渣率（需质量守恒核查）", "MultiOutputRegressor、链式回归、多输出RF/MLP", "逐目标 MAE/RMSE + 物理守恒约束检验"],
            ["二分类 / 多分类", "离散类别标签", "筛选“高产率(>40wt%) vs 低产率”、判断是否结焦/堵塞", "Logistic回归、RF/XGBoost分类器、SVC", "ROC-AUC、PR-AUC、F1、召回率、混淆矩阵"],
            ["无监督降维 / 聚类", "无标签输入矩阵", "原料 Van Krevelen 谱系聚类、工况空间 PCA 可视化/适用域", "PCA、UMAP、K-Means、层次聚类", "解释方差比、轮廓系数、领域可解释性"],
        ],
        tips="小样本铁律（N < 500 表格数据）：树集成（RF/ET/GBDT/XGBoost）与带缩放的核方法/线性正则（SVR/Ridge/Lasso）通常比深度神经网络更稳健、更易解释。",
    ),
    dict(
        title="2. EDA 探索性分析与化工特征工程",
        summary="特征决定了性能上限，模型只是逼近上限。做模型前必看分布、缺失、相关性与物理描述符。",
        table_headers=["步骤", "看什么 / 做什么", "为什么重要", "常见踩坑"],
        table_rows=[
            ["分布与偏度检查", "直方图、箱线图、偏度（|skew|>1 明显偏态）", "线性模型与 SVR 怕极端偏态和离群值；时间/压力常跨数量级", "直接按 3σ 删掉真实极端高温实验点"],
            ["缺失机制诊断", "缺失率统计、缺失是否集中在某篇论文", "区分完全随机缺失 vs 文献未报告（NR）vs 工艺不适用（NA）", "用全表均值填充后再切分数据（严重泄漏）；把 NR 填成 0"],
            ["相关性与共线性", "Pearson（线性）与 Spearman（单调）热力图、VIF", "高相关特征（如配比与混料C/H/灰分）会让线性系数失真、SHAP分摊", "误把高相关当成因果，或把事后油产物性质放进输入"],
            ["领域物理特征构造", "原子比 H/C、O/C、水热严苛度因子 log10(R0)、温×配比交互项", "把热化学先验注入小样本模型，往往比盲调超参数提分更稳", "构造包含预测目标 y 的特征（目标泄漏）"],
        ],
        tips="水热严苛度因子公式（Overend & Chornet）：$\\log_{10} R_0 = \\log_{10}(t) + \\frac{T - 100}{14.75 \\ln 10}$，将温度 $T$（℃）与停留时间 $t$（min）耦合为一个热历程强度指标。",
    ),
    dict(
        title="3. 预处理策略与交叉验证全谱系",
        summary="预处理必须放进 sklearn Pipeline 在每一折训练内部拟合；验证划分必须镜像真实上线场景。",
        table_headers=["策略 / 划分", "适用场景", "核心特点", "适用模型 / 避坑"],
        table_rows=[
            ["StandardScaler", "特征近似正态分布", "减均值除标准差（均0方差1）", "SVR / Ridge / Lasso / MLP 必用；树模型基本无感"],
            ["RobustScaler", "特征含真实离群点", "用中位数与四分位距缩放，抗异常值干扰", "文献汇总表存在少量高压/长时记录时优先对比"],
            ["KNNImputer vs 中位数", "连续特征少量缺失", "KNN 借相似样本估计缺失值，须先缩放", "绝不插补缺失的目标值 y；高缺失列(>40%)应先审慎评估"],
            ["KFold / StratifiedKFold", "样本完全独立同分布（i.i.d.）", "分类任务用 Stratified 保持各类比例一致", "多篇文献汇总表切忌直接用随机 KFold 冒充跨文献能力"],
            ["GroupKFold（本课核心）", "存在论文、批次、反应器等分组结构", "同一组绝不跨训练与验证，折数 ≤ 独立组数", "组数少于 5 时绝不强行 5 折"],
            ["Nested CV（嵌套交叉验证）", "极小样本既要自动调参又要无偏估误差", "内层 CV 选超参数，外层 CV 估泛化误差", "计算量大，但发表高水平小样本 ML 论文最受审稿人认可"],
        ],
        tips="记住一句口诀：任何涉及统计量（均值、中位数、标准差、编码词表、特征选择、网格搜索）的步骤，都只能在训练折里 `fit`，对验证/测试集只准 `transform`。",
    ),
    dict(
        title="4. 核心算法原理与高频调参清单",
        summary="调参不是盲目跑几千次组合，而是先看学习曲线与过拟合差值，再针对性调节复杂度与正则化。",
        table_headers=["模型", "核心机制", "最关键的 2—4 个超参数", "过拟合时怎么调？"],
        table_rows=[
            ["Ridge / Lasso（线性正则）", "加权线性组合 + L2(平滑) / L1(稀疏选特征)惩罚", "`alpha`（正则强度：0.01 → 100）", "调大 `alpha`；先确认已做标准化"],
            ["Decision Tree（决策树）", "递归按阈值切分特征空间", "`max_depth`、`min_samples_leaf`、`min_samples_split`", "减小 `max_depth`、增大 `min_samples_leaf`（如 3~10）"],
            ["Random Forest / ExtraTrees", "多棵自助采样树并行平均（Bagging 降方差）", "`n_estimators`(100–500)、`max_depth`、`min_samples_leaf`、`max_features`", "限制 `max_depth`、增大 `min_samples_leaf`、减小 `max_features`"],
            ["SVR（支持向量回归）", "RBF 核函数 + ε-不敏感容差带", "`C`(惩罚)、`epsilon`(容差带)、`gamma`(核宽度)", "减小 `C`、减小 `gamma`、适当增大 `epsilon`（必做缩放）"],
            ["GBDT / XGBoost（提升树）", "串行浅树逐步拟合残差（Boosting 降偏差）", "`learning_rate`(0.03–0.1)、`n_estimators`、`max_depth`(2–6)、`subsample`、`reg_lambda`", "降低 `max_depth`、调小 `learning_rate`、减小 `subsample`(0.7–0.8)、加大 `reg_lambda`"],
            ["MLP（神经网络）", "多层感知机非线性映射", "`hidden_layer_sizes`、`alpha`(L2正则)、`early_stopping`", "减小隐藏层神经元、增大 `alpha`、开启早停（小样本慎用）"],
        ],
        tips="如何用学习曲线决定下一步？① 训练MAE和验证MAE都很高且接近 → **欠拟合/缺关键特征**（补特征或换强模型）；② 训练MAE很低、验证MAE高且差距大 → **过拟合/数据不足**（加正则、降复杂度、补更多独立来源数据）。",
    ),
    dict(
        title="5. 论文发表与审稿人高频质疑 10 条避坑清单",
        summary="把以下 10 条当作你写毕业论文或投稿 Energy / Fuel / Bioresource Technology 时的自查红线。",
        table_headers=["审稿人高频质疑", "不规范写法（容易被拒）", "专业规范写法（拿高分）"],
        table_rows=[
            ["1. 随机划分数据泄漏", "把 15 篇论文 300 行随机 80/20 切分，报 R²=0.96", "同时报告按批次与按论文（GroupKFold）验证结果，如实呈现来源迁移误差"],
            ["2. 预处理泄漏", "先全表归一化/KNN填补再切分训练测试集", "明确写出所有插补、缩放、编码均封装在 Pipeline 内仅在训练折拟合"],
            ["3. 事后变量泄漏", "用生物原油 HHV 或含碳量去预测产率", "严格审查时间线，只保留实验前可测/可控的原料表征与工况输入"],
            ["4. 产率口径混杂", "把干基、湿基、%daf、GC面积%直接拼表", "统一分子分母与分离协议口径，保留原值与清洗日志，缺证据项暂缓"],
            ["5. 缺基线对比", "只报 XGBoost 的 MAE，不给简单参照", "必报同划分下的训练均值基准与线性正则（Ridge）基线"],
            ["6. 用测试集调参", "在测试集上反复调参并报告最高一次", "严格在开发集内部 CV/网格搜索选定并冻结唯一模型，测试集只评一次"],
            ["7. 过度解读 SHAP", "写“温度 SHAP 最高，证明升温促进自由基解聚机理”", "写“SHAP 反映模型对该输入的预测归因，化学机理仍需动力学/表征实验佐证”"],
            ["8. 混淆协同效应", "混料产率比纯生物质高就宣称正协同", "须给出同工况双单料对照的加权理论产率 Y_calc 及误差棒后再讨论协同"],
            ["9. 无不确定性与适用域", "把优化器外推极值直接当“工业最优工艺”", "给出预测区间（Bootstrap/分位数）、适用域/最近邻与水临界点等物理约束"],
            ["10. 无可复现性", "代码和随机种子不公开，表格无法追溯来源", "固定随机种子，留存完整预处理脚本、特征清单、版本快照与逐行来源记录"],
        ],
        tips="当你能把上面 10 条自然融入你自己的项目（并能看懂/改写导出的独立 Python 脚本），你就已经具备独立完成一篇规范共水热液化机器学习研究的核心能力！",
    ),
    dict(
        title="6. 实战代码模板库（模型保存 / 分类 / 多目标 / 期刊高清图）",
        summary="除了单目标回归主线，独立发论文常需保存冻结模型、做分类预警、多目标预测与导出 300 DPI 期刊图，可直接复用下方代码。",
        table_headers=["实战场景", "核心接口 / 工具", "方法论防坑要点", "输出物"],
        table_rows=[
            ["① 冻结模型保存与加载预测", "joblib.dump(pipe, 'model.joblib') / joblib.load()", "必须保存整个 Pipeline（含折内插补/缩放/编码器），切忌只存裸模型", ".joblib 模型文件 + 新候选预测表"],
            ["② 二分类（高产率筛选/结焦预警）", "RandomForestClassifier / XGBClassifier + GroupKFold", "分类阈值不能在测试集上调优；类别不平衡时必看 PR-AUC 与 F1", "ROC-AUC、F1、混淆矩阵"],
            ["③ 多目标回归（产率+热值+残渣率）", "MultiOutputRegressor / RegressorChain", "多个目标必须同时具备预测前输入；预测后需核查质量/能量守恒上限", "多目标联合预测与守恒核查表"],
            ["④ 期刊级 300/600 DPI 高清出图", "matplotlib.pyplot.savefig(..., dpi=300, bbox_inches='tight')", "Parity 图必画 1:1 虚线与 ±5 wt% 误差带，图注注明单位（百分点）与数据集身份", ".png (300 DPI) + .pdf 矢量图"],
        ],
        tips="下方附带 4 段可直接复制运行的独立 Python 代码模板，覆盖模型持久化、分组分类、多目标回归与 SCI 期刊级双联图导出。",
        code_templates=[
            (
                "① 保存完整冻结 Pipeline 并在新实验候选表上直接加载预测（joblib）",
                """import joblib
import pandas as pd

# 1. 训练并冻结后，将包含预处理器的整个 Pipeline 一并保存
joblib.dump(final_model, "cohtl_frozen_pipeline.joblib")

# 2. 日后在全新脚本中加载，直接对新候选工况表预测（自动应用当时训练集的插补与缩放参数）
loaded_pipe = joblib.load("cohtl_frozen_pipeline.joblib")
new_candidates = pd.DataFrame([
    {"system": "稻秆/PP", "biomass_fraction": 0.5, "temperature_C": 320, "time_min": 30,
     "solids_wt_pct": 15, "mix_C_dry_pct": 64.35, "mix_H_dry_pct": 10.05,
     "mix_N_dry_pct": 0.40, "mix_ash_dry_pct": 6.50, "separation_solvent": "二氯甲烷"}
])
new_candidates["pred_yield_wt_pct"] = loaded_pipe.predict(new_candidates)
print(new_candidates[["system", "temperature_C", "pred_yield_wt_pct"]])""",
            ),
            (
                "② 分组二分类实战模板（例如：筛选油产率 ≥ 40 wt% 的高产率工况）",
                """import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import roc_auc_score, f1_score, classification_report
from sklearn.model_selection import GroupKFold

# 构造二分类标签（严禁把实测产率放进特征 X！）
y_cls = (df["yield_wt_pct"] >= 40.0).astype(int)
groups = df["paper_id"].astype(str).to_numpy()

gkf = GroupKFold(n_splits=4)
aucs, f1s = [], []
for tr, va in gkf.split(df[FEATURES], y_cls, groups=groups):
    clf_pipe = build_pipeline(RandomForestClassifier(n_estimators=100, max_depth=6, class_weight="balanced", random_state=2026))
    clf_pipe.fit(df.iloc[tr][FEATURES], y_cls.iloc[tr])
    prob = clf_pipe.predict_proba(df.iloc[va][FEATURES])[:, 1]
    pred = (prob >= 0.5).astype(int)
    if len(np.unique(y_cls.iloc[va])) > 1:
        aucs.append(roc_auc_score(y_cls.iloc[va], prob))
    f1s.append(f1_score(y_cls.iloc[va], pred, zero_division=0))
print(f"按论文分组分类 CV | ROC-AUC = {np.mean(aucs):.3f} | F1 = {np.mean(f1s):.3f}")""",
            ),
            (
                "③ 多目标回归实战模板（同时预测生物原油产率 + 油产物热值 HHV）",
                """from sklearn.multioutput import MultiOutputRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error

# 注意：两个目标都必须是反应后测量量，且绝不能把其中一个目标放进输入特征 FEATURES！
TARGETS = ["yield_wt_pct", "oil_HHV_MJ_kg"]
multi_pipe = build_pipeline(MultiOutputRegressor(RandomForestRegressor(n_estimators=100, max_depth=7, random_state=2026)))
multi_pipe.fit(df.iloc[train_idx][FEATURES], df.iloc[train_idx][TARGETS])
preds = multi_pipe.predict(df.iloc[test_idx][FEATURES])
for i, col in enumerate(TARGETS):
    print(f"{col} 测试集 MAE = {mean_absolute_error(df.iloc[test_idx][col], preds[:, i]):.3f}")""",
            ),
            (
                "④ 期刊级 300 DPI 高清 Parity 图 + 残差双联图导出（matplotlib PNG & PDF 矢量图）",
                """import matplotlib.pyplot as plt
import numpy as np

plt.rcParams["font.sans-serif"] = ["SimHei", "Microsoft YaHei", "Arial"]
plt.rcParams["axes.unicode_minus"] = False

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.5), dpi=300)
lo, hi = min(y_test.min(), y_pred.min()) - 2, max(y_test.max(), y_pred.max()) + 2

# 左图：Parity Plot（含 1:1 线与 ±5 百分点误差带）
ax1.scatter(y_test, y_pred, c="#0f5c6e", alpha=0.8, edgecolors="white", s=55)
ax1.plot([lo, hi], [lo, hi], "--", color="#1e293b", lw=1.5, label="1:1 理想线")
ax1.fill_between([lo, hi], [lo - 5, hi - 5], [lo + 5, hi + 5], color="#94a3b8", alpha=0.18, label="±5 百分点带")
ax1.set_xlim(lo, hi); ax1.set_ylim(lo, hi)
ax1.set_xlabel("实测干基油产率 (wt%)"); ax1.set_ylabel("模型预测油产率 (wt%)")
ax1.set_title("(a) Parity 预测对比图"); ax1.legend(frameon=False)

# 右图：残差分布图
residuals = y_pred - y_test
ax2.scatter(y_pred, residuals, c="#d97706", alpha=0.8, edgecolors="white", s=55)
ax2.axhline(0, linestyle="--", color="#1e293b", lw=1.5)
ax2.set_xlabel("模型预测油产率 (wt%)"); ax2.set_ylabel("有符号残差 = 预测 - 实测 (百分点)")
ax2.set_title("(b) 残差诊断分布图")

plt.tight_layout()
fig.savefig("cohtl_parity_residual_300dpi.png", dpi=300, bbox_inches="tight")
fig.savefig("cohtl_parity_residual_vector.pdf", bbox_inches="tight")
print("已导出 300 DPI 高清图与 PDF 矢量图！")""",
            ),
        ],
    ),
]
