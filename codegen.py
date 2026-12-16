"""独立可运行 Python 机器学习脚本生成器：让你脱离本网页也能独立完成科研建模、模型保存与高清出图。"""
import json

DEFAULT_MODEL_PARAMS = {
    "LR": {"alpha": 1.0},
    "Lasso": {"alpha": 0.1},
    "DT": {"max_depth": 5},
    "RF": {"max_depth": 7, "n_estimators": 70},
    "ET": {"max_depth": 7, "n_estimators": 100},
    "SVR": {"C": 10.0, "epsilon": 0.3},
    "GBDT": {"n_estimators": 70, "learning_rate": 0.08, "max_depth": 2},
    "XGBoost": {"max_depth": 4, "n_estimators": 70, "learning_rate": 0.08},
    "ANN": {"alpha": 0.1},
}


def generate_standalone_script(
    data_file="data/sim_project.csv",
    target_col="yield_wt_pct",
    num_cols=None,
    cat_cols=None,
    group_col="paper_id",
    model_name="RF",
    model_params=None,
    imputer="median",
    scaler="standard",
    add_hc=False,
    add_severity=False,
    add_temp_ratio=False,
    test_size=0.2,
    max_folds=5,
    seed=20261116,
):
    num_cols = list(num_cols or [
        "biomass_fraction", "temperature_C", "time_min", "solids_wt_pct",
        "mix_C_dry_pct", "mix_H_dry_pct", "mix_N_dry_pct", "mix_ash_dry_pct",
    ])
    cat_cols = list(cat_cols or ["system", "separation_solvent"])
    params = dict(DEFAULT_MODEL_PARAMS.get(model_name, {}))
    if model_params:
        params.update(model_params)

    scaler_import_map = {
        "standard": ("from sklearn.preprocessing import StandardScaler, OneHotEncoder", "StandardScaler()"),
        "robust": ("from sklearn.preprocessing import RobustScaler, StandardScaler, OneHotEncoder", "RobustScaler()"),
        "minmax": ("from sklearn.preprocessing import MinMaxScaler, StandardScaler, OneHotEncoder", "MinMaxScaler()"),
        "none": ("from sklearn.preprocessing import StandardScaler, OneHotEncoder", "'passthrough'"),
    }
    sc_import, sc_expr = scaler_import_map.get(scaler, scaler_import_map["standard"])

    model_import_map = {
        "LR": ("from sklearn.linear_model import Ridge", f"Ridge(**{json.dumps(params, ensure_ascii=False)})"),
        "Lasso": ("from sklearn.linear_model import Lasso", f"Lasso(random_state=SEED, max_iter=5000, **{json.dumps(params, ensure_ascii=False)})"),
        "DT": ("from sklearn.tree import DecisionTreeRegressor", f"DecisionTreeRegressor(random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
        "RF": ("from sklearn.ensemble import RandomForestRegressor", f"RandomForestRegressor(n_jobs=1, random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
        "ET": ("from sklearn.ensemble import ExtraTreesRegressor", f"ExtraTreesRegressor(n_jobs=1, random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
        "SVR": ("from sklearn.svm import SVR", f"SVR(**{json.dumps(params, ensure_ascii=False)})"),
        "GBDT": ("from sklearn.ensemble import GradientBoostingRegressor", f"GradientBoostingRegressor(random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
        "XGBoost": ("from xgboost import XGBRegressor", f"XGBRegressor(n_jobs=1, random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
        "ANN": ("from sklearn.neural_network import MLPRegressor", f"MLPRegressor(hidden_layer_sizes=(16,), solver='lbfgs', max_iter=1800, max_fun=25000, random_state=SEED, **{json.dumps(params, ensure_ascii=False)})"),
    }
    m_import, m_expr = model_import_map.get(model_name, model_import_map["RF"])

    fe_lines = []
    if add_hc:
        fe_lines.append('if {"mix_H_dry_pct", "mix_C_dry_pct"} <= set(df.columns):')
        fe_lines.append('    df["H_C_atomic"] = (df["mix_H_dry_pct"] / 1.008) / (df["mix_C_dry_pct"].replace(0, np.nan) / 12.011)')
        fe_lines.append('    if "H_C_atomic" not in NUM_COLS: NUM_COLS.append("H_C_atomic")')
    if add_severity:
        fe_lines.append('if {"temperature_C", "time_min"} <= set(df.columns):')
        fe_lines.append('    df["severity_logR0"] = np.log10(df["time_min"].clip(lower=0.1)) + (df["temperature_C"] - 100.0) / (14.75 * np.log(10.0))')
        fe_lines.append('    if "severity_logR0" not in NUM_COLS: NUM_COLS.append("severity_logR0")')
    if add_temp_ratio:
        fe_lines.append('if {"temperature_C", "biomass_fraction"} <= set(df.columns):')
        fe_lines.append('    df["temp_ratio_inter"] = df["temperature_C"] * df["biomass_fraction"]')
        fe_lines.append('    if "temp_ratio_inter" not in NUM_COLS: NUM_COLS.append("temp_ratio_inter")')
    fe_block = "\n".join(fe_lines) if fe_lines else "# 未启用额外衍生特征；你可以按研究物理意义在此自行构造，如 H/C、严苛度因子或温×配比交互项。"

    use_group = bool(group_col and group_col != "（无分组列：按行随机）")
    split_block = (
        f'''# 按 {group_col!r} 分组划分，防止同一论文/批次跨集合泄漏（缺失分组自动隔离为独立组，防止 str/float 比较报错）
groups = np.asarray([
    f"__未标注来源组_{{i}}__" if pd.isna(v) or str(v).strip() in ("", "NR", "NA", "N/R", "nan", "None", "<NA>") else str(v).strip()
    for i, v in enumerate(df[{group_col!r}])
], dtype=str)
outer_test_size = 1 if ({group_col!r} == "system" and len(np.unique(groups)) <= 3) else TEST_SIZE
train_idx, test_idx = next(
    GroupShuffleSplit(n_splits=1, test_size=outer_test_size, random_state=SEED).split(df, groups=groups)
)
n_dev_groups = len(np.unique(groups[train_idx]))
n_folds = min(MAX_FOLDS, n_dev_groups)
cv_splits = list(GroupKFold(n_splits=n_folds).split(train_idx, groups=groups[train_idx]))
overlap = set(groups[train_idx]) & set(groups[test_idx])
assert len(overlap) == 0, f"发现分组泄漏: {{overlap}}"
print(f"分组划分完成：开发 {{len(train_idx)}} 行（{{n_dev_groups}} 组，{{n_folds}} 折 GroupKFold），最终测试 {{len(test_idx)}} 行，交集=0")'''
        if use_group
        else '''# 未指定分组列：按行随机划分（注意：若数据含多篇论文或重复批次，请务必改为 GroupKFold）
idx = np.arange(len(df))
train_idx, test_idx = train_test_split(idx, test_size=TEST_SIZE, random_state=SEED)
n_folds = min(MAX_FOLDS, max(2, len(train_idx) // 4))
cv_splits = list(KFold(n_splits=n_folds, shuffle=True, random_state=SEED + 1).split(train_idx))
print(f"随机划分完成：开发 {len(train_idx)} 行（{n_folds}折 KFold），最终测试 {len(test_idx)} 行")'''
    )

    script = f'''"""
共水热液化（Co-HTL）防泄漏端到端机器学习独立脚本
==================================================
由「共水热液化机器学习研究实训（改进版）」按你的配置自动生成。
你可以直接修改下方的文件路径、特征列、分组列和模型参数，用自己的真实已核验数据独立运行：
    python my_cohtl_ml_pipeline.py
"""
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.impute import KNNImputer, SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, KFold, train_test_split
from sklearn.pipeline import Pipeline
{sc_import}
{m_import}

# ==================== 1. 研究配置（按需改成你自己的数据） ====================
DATA_PATH = Path({data_file!r})
TARGET_COL = {target_col!r}
NUM_COLS = {json.dumps(num_cols, ensure_ascii=False)}
CAT_COLS = {json.dumps(cat_cols, ensure_ascii=False)}
IMPUTER_STRATEGY = {imputer!r}
TEST_SIZE = {test_size}
MAX_FOLDS = {int(max_folds)}
SEED = {seed}

# ==================== 2. 读取数据（自动识别 NR/NA 缺失标记）与特征工程 ====================
NA_TOKENS = ["NR", "NA", "N/R", "n.d.", "nd", "-", "—", "null", "None", ""]
if DATA_PATH.suffix.lower() in (".xlsx", ".xls"):
    df = pd.read_excel(DATA_PATH, na_values=NA_TOKENS)
else:
    df = pd.read_csv(DATA_PATH, na_values=NA_TOKENS)

df[TARGET_COL] = pd.to_numeric(df[TARGET_COL], errors="coerce")
df = df.dropna(subset=[TARGET_COL]).reset_index(drop=True)
print(f"已读取 {{DATA_PATH.name}}：有效样本 {{len(df)}} 行")

{fe_block}

NUM_COLS = [c for c in NUM_COLS if c in df.columns and c != TARGET_COL]
CAT_COLS = [c for c in CAT_COLS if c in df.columns and c != TARGET_COL]
for c in NUM_COLS:
    df[c] = pd.to_numeric(df[c], errors="coerce")
for c in CAT_COLS:
    df[c] = df[c].where(df[c].notna(), np.nan).astype(object)
FEATURES = NUM_COLS + CAT_COLS

# ==================== 3. 外层留出与开发内部交叉验证 ====================
{split_block}

# ==================== 4. 构建严格折内预处理流水线 ====================
class FoldNumericImputer(BaseEstimator, TransformerMixin):
    """折内数值插补器：KNN自动先在折内标准化空间找近邻再还原量纲；插补time_min后联动更新severity_logR0。"""
    def __init__(self, strategy="median", num_cols=None, n_neighbors=5):
        self.strategy = strategy
        self.num_cols = num_cols
        self.n_neighbors = n_neighbors

    def fit(self, X, y=None):
        arr = np.asarray(X, dtype=float)
        self.n_features_in_ = arr.shape[1]
        cols = list(self.num_cols or [])
        self._idx_t = cols.index("time_min") if "time_min" in cols else -1
        self._idx_T = cols.index("temperature_C") if "temperature_C" in cols else -1
        self._idx_sev = cols.index("severity_logR0") if "severity_logR0" in cols else -1
        if self.strategy == "knn":
            self._pre_scaler = StandardScaler()
            arr_sc = self._pre_scaler.fit_transform(arr)
            self._imputer = KNNImputer(n_neighbors=self.n_neighbors)
            self._imputer.fit(arr_sc)
        elif self.strategy == "mean":
            self._imputer = SimpleImputer(strategy="mean").fit(arr)
        else:
            self._imputer = SimpleImputer(strategy="median").fit(arr)
        return self

    def transform(self, X):
        arr_in = np.asarray(X, dtype=float)
        if self.strategy == "knn":
            arr = self._pre_scaler.inverse_transform(self._imputer.transform(self._pre_scaler.transform(arr_in)))
        else:
            arr = self._imputer.transform(arr_in).copy()
        if self._idx_t >= 0 and self._idx_T >= 0 and self._idx_sev >= 0:
            t_pos = np.clip(arr[:, self._idx_t], 0.1, None)
            arr[:, self._idx_sev] = np.log10(t_pos) + (arr[:, self._idx_T] - 100.0) / (14.75 * np.log(10.0))
        return arr


def build_pipeline(estimator):
    transformers = []
    if NUM_COLS:
        transformers.append((
            "num",
            Pipeline([("impute", FoldNumericImputer(strategy=IMPUTER_STRATEGY, num_cols=NUM_COLS)), ("scale", {sc_expr})]),
            NUM_COLS,
        ))
    if CAT_COLS:
        transformers.append((
            "cat",
            Pipeline([
                ("impute", SimpleImputer(strategy="most_frequent")),
                ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
            ]),
            CAT_COLS,
        ))
    return Pipeline([("preprocess", ColumnTransformer(transformers)), ("model", estimator)])


def evaluate_cv(estimator_fn, label):
    maes, rmses, r2s = [], [], []
    X, y = df[FEATURES], df[TARGET_COL]
    for a, b in cv_splits:
        tr, va = train_idx[a], train_idx[b]
        pipe = build_pipeline(estimator_fn())
        pipe.fit(X.iloc[tr], y.iloc[tr])
        pred = pipe.predict(X.iloc[va])
        maes.append(mean_absolute_error(y.iloc[va], pred))
        rmses.append(root_mean_squared_error(y.iloc[va], pred))
        if len(va) > 1 and np.var(y.iloc[va]) > 0:
            r2s.append(r2_score(y.iloc[va], pred))
    r2_val = float(np.mean(r2s)) if r2s else float("nan")
    print(f"[开发内部CV] {{label:10s}} | MAE={{np.mean(maes):.3f}} ± {{np.std(maes):.3f}} | RMSE={{np.mean(rmses):.3f}} | R²={{r2_val:.3f}}")
    return float(np.mean(maes))

# 先跑训练均值基准，再跑你选定的模型（所有模型共享相同划分与折内预处理）
evaluate_cv(lambda: DummyRegressor(strategy="mean"), "均值基准")
evaluate_cv(lambda: {m_expr}, {model_name!r})

# ==================== 5. 冻结后在全部开发集拟合，并在最终测试集评价一次 ====================
final_model = build_pipeline({m_expr})
final_model.fit(df.iloc[train_idx][FEATURES], df.iloc[train_idx][TARGET_COL])

X_test = df.iloc[test_idx][FEATURES]
y_test = df.iloc[test_idx][TARGET_COL]
y_pred = final_model.predict(X_test)
base_pred = np.repeat(float(df.iloc[train_idx][TARGET_COL].mean()), len(test_idx))
test_r2 = r2_score(y_test, y_pred) if len(y_test) > 1 and np.var(y_test) > 0 else float("nan")

print("\\n=== 最终测试集一次性评价 ===")
print(f"模型 MAE  = {{mean_absolute_error(y_test, y_pred):.3f}}")
print(f"模型 RMSE = {{root_mean_squared_error(y_test, y_pred):.3f}}")
print(f"模型 R²   = {{test_r2:.3f}}")
print(f"基准 MAE  = {{mean_absolute_error(y_test, base_pred):.3f}}")

# 保存逐条预测与误差表，方便画 Parity 图与残差诊断
out = df.iloc[test_idx].copy()
out["prediction"] = y_pred
out["signed_error"] = y_pred - y_test
out["abs_error"] = np.abs(out["signed_error"])
out_path = Path("final_test_predictions.csv")
out.to_csv(out_path, index=False, encoding="utf-8-sig")
print(f"逐条最终测试预测已保存至：{{out_path.resolve()}}")

# 保存完整冻结流水线（含折内插补器、缩放器、编码器与模型），后续新候选工况可直接 joblib.load 预测
model_path = Path("cohtl_frozen_pipeline.joblib")
joblib.dump(final_model, model_path)
print(f"已冻结完整预处理+模型流水线并保存至：{{model_path.resolve()}}")

# ==================== 6. 开发集内部置换重要性（严禁在外层最终测试集上做特征诊断） ====================
dev_tr_local, dev_va_local = cv_splits[-1]
diag_pipe = build_pipeline({m_expr})
diag_pipe.fit(df.iloc[train_idx[dev_tr_local]][FEATURES], df.iloc[train_idx[dev_tr_local]][TARGET_COL])
X_dev_val = df.iloc[train_idx[dev_va_local]][FEATURES]
y_dev_val = df.iloc[train_idx[dev_va_local]][TARGET_COL]
perm = permutation_importance(diag_pipe, X_dev_val, y_dev_val, scoring="neg_mean_absolute_error", n_repeats=5, random_state=SEED, n_jobs=1)
imp_df = pd.DataFrame({{"feature": FEATURES, "mae_increase": perm.importances_mean, "std": perm.importances_std}}).sort_values("mae_increase", ascending=False)
print("\\n=== 开发内部验证折 置换重要性 Top 5（仅作模型依赖诊断，不证明因果机理） ===")
print(imp_df.head(5).to_string(index=False))
'''
    return script
