"""共水热液化（Co-HTL）方法实训计算引擎（改进版）：隔离测试、折内预处理、可重现计算、可视化支撑。仅模拟数据。"""
from pathlib import Path
import hashlib
import json
import math
import warnings
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor, ExtraTreesRegressor
from sklearn.impute import SimpleImputer, KNNImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge, Lasso
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, KFold, train_test_split
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler, RobustScaler, MinMaxScaler
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor
from build_data import PROFILES, profile, TARGET_DEFINITION

ROOT = Path(__file__).resolve().parent
NUMERIC = [
    "biomass_fraction", "temperature_C", "time_min", "solids_wt_pct",
    "mix_C_dry_pct", "mix_H_dry_pct", "mix_N_dry_pct", "mix_ash_dry_pct",
]
CATEGORICAL = ["system", "separation_solvent"]
FEATURES = NUMERIC + CATEGORICAL
TARGET = "yield_wt_pct"
SEED = 20261116
WATER_CRITICAL_C = 374.0

LABELS = {
    "biomass_fraction": "生物质干质量分数（0—1）",
    "temperature_C": "温度（℃）",
    "time_min": "停留时间（min）",
    "solids_wt_pct": "含固率（wt%）",
    "mix_C_dry_pct": "混料碳（干基wt%）",
    "mix_H_dry_pct": "混料氢（干基wt%）",
    "mix_N_dry_pct": "混料氮（干基wt%）",
    "mix_ash_dry_pct": "混料灰分（干基wt%）",
    "system": "原料体系",
    "separation_solvent": "分离溶剂（协议条件）",
}
MODE_LABELS = {
    "row": "按行随机（泄漏风险教学对照）",
    "batch": "按实验批次留出：已见体系新批次/工况",
    "paper": "按模拟论文留出：新文献来源迁移",
    "system": "按原料体系留出：未见原料组合迁移",
}
MODEL_SPECS = {
    "LR": {"label": "岭回归线性参照", "parameter": "alpha", "values": [0.01, 1.0, 100.0], "default": {"alpha": 1.0}},
    "DT": {"label": "决策树", "parameter": "max_depth", "values": [2, 5, 12], "default": {"max_depth": 5}},
    "RF": {"label": "随机森林", "parameter": "max_depth", "values": [3, 7, 14], "default": {"max_depth": 7, "n_estimators": 70}},
    "SVR": {"label": "支持向量回归", "parameter": "C", "values": [0.5, 10.0, 100.0], "default": {"C": 10.0, "epsilon": 0.3}},
    "GBDT": {"label": "梯度提升树", "parameter": "n_estimators", "values": [20, 70, 140], "default": {"n_estimators": 70, "learning_rate": 0.08, "max_depth": 2}},
    "XGBoost": {"label": "XGBoost", "parameter": "max_depth", "values": [2, 4, 8], "default": {"max_depth": 4, "n_estimators": 70, "learning_rate": 0.08}},
    "ANN": {"label": "神经网络（选学）", "parameter": "alpha", "values": [0.0001, 0.1, 10.0], "default": {"alpha": 0.1}},
}

def dataset(independent=False):
    return pd.read_csv(ROOT / "data" / ("sim_independent.csv" if independent else "sim_project.csv"))

def metrics(y, pred):
    a = np.asarray(y, dtype=float)
    b = np.asarray(pred, dtype=float)
    if a.shape != b.shape or not np.isfinite(a).all() or not np.isfinite(b).all():
        raise ValueError("真实值与预测值须等长且为有限数值")
    return {
        "MAE（百分点）": float(mean_absolute_error(a, b)),
        "RMSE（百分点）": float(root_mean_squared_error(a, b)),
        "R²": float(r2_score(a, b)) if len(a) > 1 and np.var(a) > 0 else None,
    }

def score_numeric(answer, expected, unit=None, expected_unit=None, atol=.01):
    if answer is None or (isinstance(answer, str) and not answer.strip()):
        return {"status": "incomplete", "ok": False, "message": "尚未填写。先按本题单位计算，再核对。"}
    try:
        value = float(answer)
    except (ValueError, TypeError):
        return {"status": "wrong", "ok": False, "message": "请输入数字；单位请在单位栏选择。"}
    if not math.isfinite(value):
        return {"status": "wrong", "ok": False, "message": "请输入有限数字，不能用NaN或无穷大。"}
    if expected_unit and unit != expected_unit:
        return {"status": "wrong", "ok": False, "message": f"单位不匹配。本题数值差为{expected_unit}；产率为wt%，其差不是相对百分比。"}
    ok = math.isclose(value, float(expected), abs_tol=atol, rel_tol=0)
    return {
        "status": "correct" if ok else "wrong",
        "ok": ok,
        "message": f"核对正确（允许±{atol:g}）。" if ok else "数值尚不正确。检查先求差、取绝对值还是平方，以及最后的平均/开方步骤。",
    }

def _clean_group_array(series):
    """将分组列安全转换为纯字符串 numpy 数组；缺失值赋予独立组号，杜绝 str/float 混杂崩溃与伪合并。"""
    out = []
    missing_cnt = 0
    for i, v in enumerate(series):
        if pd.isna(v) or str(v).strip() in ("", "NR", "NA", "N/R", "nan", "None", "<NA>"):
            missing_cnt += 1
            out.append(f"__未标注来源组_{i}__")
        else:
            out.append(str(v).strip())
    return np.asarray(out, dtype=str), missing_cnt

def split_plan(mode="batch", frame=None):
    df = dataset() if frame is None else frame.reset_index(drop=True).copy()
    if mode not in MODE_LABELS:
        raise ValueError("未知划分方案")
    if len(df) < 8:
        raise ValueError("至少需要8行，教学才有可用验证样本")
    group_col = {"row": "batch_id", "batch": "batch_id", "paper": "paper_id", "system": "system"}[mode]
    groups, _ = _clean_group_array(df[group_col])
    indices = np.arange(len(df))
    if mode == "row":
        train, test = train_test_split(indices, test_size=.2, random_state=SEED)
        cv = list(KFold(n_splits=min(4, len(train)), shuffle=True, random_state=SEED + 1).split(train))
    else:
        if len(np.unique(groups)) < 3:
            raise ValueError("外层分组留出及训练内部验证至少需3个组，不能强行五折")
        train, test = next(GroupShuffleSplit(n_splits=1, test_size=1 if mode == "system" else .2, random_state=SEED).split(indices, groups=groups))
        n_groups = len(np.unique(groups[train]))
        folds = min(4, n_groups)
        if folds < 2:
            raise ValueError("训练部分不足2组，无法进行分组交叉验证")
        cv = list(GroupKFold(n_splits=folds).split(train, groups=groups[train]))
    overlaps = {col: len(set(df.iloc[train][col]) & set(df.iloc[test][col])) for col in ["paper_id", "batch_id", "system"]}
    summary = {
        "方案": MODE_LABELS[mode],
        "训练行数": len(train),
        "最终测试行数": len(test),
        "训练内部折数": len(cv),
        "训练组数": len(set(groups[train])),
        "测试组数": len(set(groups[test])),
        "重叠论文数": overlaps["paper_id"],
        "重叠批次数": overlaps["batch_id"],
        "重叠体系数": overlaps["system"],
        "分组字段": group_col,
    }
    return {"train": train, "test": test, "cv": cv, "groups": groups, "summary": summary, "mode": mode}

def split_matrix(mode="batch", frame=None):
    """生成用于可视化热力图的批次归属矩阵（直观展示来源隔离 vs 跨集合泄漏）。"""
    df = dataset() if frame is None else frame.reset_index(drop=True).copy()
    plan = split_plan(mode, df)
    tr_set = set(plan["train"].tolist())
    te_set = set(plan["test"].tolist())
    fold_of = {}
    for fold_idx, (_, val_local) in enumerate(plan["cv"], 1):
        for pos in plan["train"][val_local]:
            fold_of[int(pos)] = f"开发·第{fold_idx}折"
    rows = []
    for (paper, batch, sys_name), grp in df.groupby(["paper_id", "batch_id", "system"], sort=True):
        idxs = set(grp.index.tolist())
        in_tr = len(idxs & tr_set)
        in_te = len(idxs & te_set)
        if in_tr and in_te:
            role = "跨训练/测试混入！"
        elif in_te:
            role = "外层最终测试（锁定）"
        else:
            f_labels = sorted({fold_of.get(i, "开发训练") for i in idxs})
            role = f_labels[0] if len(f_labels) == 1 else "开发（多折混入）"
        batch_short = batch.split("-")[-1]
        rows.append({
            "论文来源": paper,
            "批次": batch_short,
            "完整批次": batch,
            "原料体系": sys_name,
            "归属角色": role,
            "训练行数": in_tr,
            "测试行数": in_te,
        })
    return pd.DataFrame(rows)

def make_model(name, params=None):
    if name not in ["均值基准", *MODEL_SPECS]:
        raise ValueError("未知模型")
    p = {} if name == "均值基准" else dict(MODEL_SPECS[name]["default"])
    p.update(params or {})
    if name == "均值基准":
        estimator = DummyRegressor(strategy="mean")
    elif name == "LR":
        # 兼容旧作业JSON的 fit_intercept 与改进版 alpha 岭回归正则参数
        estimator = Ridge(**p)
    elif name == "DT":
        estimator = DecisionTreeRegressor(random_state=SEED, **p)
    elif name == "RF":
        estimator = RandomForestRegressor(n_jobs=1, random_state=SEED, **p)
    elif name == "SVR":
        estimator = SVR(**p)
    elif name == "GBDT":
        estimator = GradientBoostingRegressor(random_state=SEED, **p)
    elif name == "XGBoost":
        from xgboost import XGBRegressor
        estimator = XGBRegressor(n_jobs=1, random_state=SEED, **p)
    else:
        estimator = MLPRegressor(hidden_layer_sizes=(16,), solver="lbfgs", max_iter=1800, max_fun=25000, random_state=SEED, **p)
    numerical = Pipeline([("impute", SimpleImputer(strategy="median")), ("scale", StandardScaler())])
    category = Pipeline([("impute", SimpleImputer(strategy="most_frequent")), ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False))])
    prep = ColumnTransformer([("num", numerical, NUMERIC), ("cat", category, CATEGORICAL)])
    return Pipeline([("preprocess", prep), ("model", estimator)])

def _signature(df, name, params, mode):
    body = df.to_csv(index=False) + json.dumps({"name": name, "params": params, "mode": mode, "seed": SEED}, sort_keys=True)
    return hashlib.sha256(body.encode()).hexdigest()

def model_experiment(name, params=None, mode="batch", frame=None):
    df = dataset() if frame is None else frame.reset_index(drop=True).copy()
    split = split_plan(mode, df)
    tr = split["train"]
    X = df[FEATURES]
    y = df[TARGET]
    records = []
    warning_messages = []
    for fold, (a, b) in enumerate(split["cv"], 1):
        t, v = tr[a], tr[b]
        m = make_model(name, params)
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            m.fit(X.iloc[t], y.iloc[t])
        warning_messages.extend(str(w.message) for w in caught)
        record = {"折": fold, "训练行数": len(t), "验证行数": len(v), **metrics(y.iloc[v], m.predict(X.iloc[v]))}
        records.append(record)
    cv_scores = pd.DataFrame(records)
    model = make_model(name, params)
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        model.fit(X.iloc[tr], y.iloc[tr])
    warning_messages.extend(str(w.message) for w in caught)
    train_m = metrics(y.iloc[tr], model.predict(X.iloc[tr]))
    cv_mae = float(cv_scores["MAE（百分点）"].mean())
    row = {
        "模型": name,
        "训练MAE（百分点）": train_m["MAE（百分点）"],
        "CV_MAE（百分点）": cv_mae,
        "CV_RMSE（百分点）": float(cv_scores["RMSE（百分点）"].mean()),
        "CV_R²": float(cv_scores["R²"].mean()),
        "折间MAE标准差": float(cv_scores["MAE（百分点）"].std(ddof=0)),
        "过拟合差值（百分点）": cv_mae - train_m["MAE（百分点）"],
        "折数": len(records),
    }
    return {
        "model": model,
        "table": pd.DataFrame([row]),
        "cv_scores": cv_scores,
        "split": split,
        "signature": _signature(df, name, params, mode),
        "features": FEATURES,
        "params": params or {},
        "name": name,
        "mode": mode,
        "frame": df,
        "warnings": list(dict.fromkeys(warning_messages)),
    }

def compare_parameter(name, param, values, mode="batch", frame=None):
    if name not in MODEL_SPECS or param != MODEL_SPECS[name]["parameter"]:
        raise ValueError("请使用该模型本课指定的参数")
    rows = []
    for value in values:
        exp = model_experiment(name, {param: value}, mode, frame)
        row = exp["table"].iloc[0].to_dict()
        row["参数"] = param
        row["参数值"] = value
        rows.append(row)
    return pd.DataFrame(rows)

def final_evaluation(experiment):
    df = experiment["frame"]
    tr = experiment["split"]["train"]
    te = experiment["split"]["test"]
    pred = experiment["model"].predict(df.iloc[te][FEATURES])
    result = df.iloc[te][["record_id", "paper_id", "batch_id", "system", TARGET]].copy()
    result["prediction_wt_pct"] = pred
    result["signed_error_pp"] = pred - result[TARGET]
    result["absolute_error_pp"] = result["signed_error_pp"].abs()
    baseline = np.repeat(float(df.iloc[tr][TARGET].mean()), len(te))
    scores = metrics(df.iloc[te][TARGET], pred)
    scores["均值基准MAE（百分点）"] = float(mean_absolute_error(df.iloc[te][TARGET], baseline))
    return scores, result.reset_index(drop=True)

def independent_evaluation(experiment, frame=None):
    """冻结模型用于新来源B；不在B拟合、选型或调整范围。"""
    b = dataset(independent=True) if frame is None else frame.reset_index(drop=True).copy()
    if set(b["record_id"]) & set(experiment["frame"]["record_id"]):
        raise ValueError("独立应用材料与建模材料ID重叠，需先核对来源")
    candidates = b.copy()
    candidates["candidate_id"] = candidates["record_id"]
    result, nearest = predict_candidates(candidates, experiment)
    joined = b[["record_id", "paper_id", "batch_id", "system", TARGET]].reset_index(drop=True).copy()
    for col in ["prediction_wt_pct", "最近距离", "状态", "依据"]:
        joined[col] = result[col].to_numpy()
    joined["signed_error_pp"] = joined["prediction_wt_pct"] - joined[TARGET]
    joined["absolute_error_pp"] = joined["signed_error_pp"].abs()
    supported = joined.dropna(subset=["prediction_wt_pct"])
    scores = metrics(supported[TARGET], supported["prediction_wt_pct"]) if len(supported) > 1 else {}
    scores.update({"总行数": len(joined), "可计算预测行数": len(supported), "被支持检查拒绝行数": len(joined) - len(supported)})
    by_source = supported.groupby("paper_id", as_index=False).agg(样本数=(TARGET, "size"), 平均绝对误差_百分点=("absolute_error_pp", "mean"), 平均有符号误差_百分点=("signed_error_pp", "mean"))
    return {
        "metrics": scores,
        "predictions": joined,
        "source_errors": by_source,
        "nearest": nearest,
        "scope": "独立模拟B新论文与改变的条件网格；模型未在B重新训练，部分条件超训练范围；不能外推真实研究性能",
    }

def split_comparison():
    return pd.DataFrame([split_plan(m)["summary"] for m in MODE_LABELS])

def diagnostic_experiment(mode="batch", name="RF", params=None, imputer="median", scaler="standard"):
    """开发集内部诊断：外层测试从未用于误差定位、重要性或候选生成。"""
    df = dataset()
    outer = split_plan(mode, df)
    dev = df.iloc[outer["train"]].reset_index(drop=True)
    group_field = {"row": "batch_id", "batch": "batch_id", "paper": "paper_id", "system": "system"}[mode]
    if mode == "row":
        a, b = train_test_split(np.arange(len(dev)), test_size=.25, random_state=SEED + 9)
    else:
        dev_groups, _ = _clean_group_array(dev[group_field])
        a, b = next(GroupShuffleSplit(n_splits=1, test_size=1 if mode == "system" else .25, random_state=SEED + 9).split(dev, groups=dev_groups))
    tr_dev = dev.iloc[a].copy()
    val_dev = dev.iloc[b].copy()
    if imputer == "median" and scaler == "standard" and name in ["均值基准", *MODEL_SPECS]:
        model = make_model(name, params).fit(tr_dev[FEATURES], tr_dev[TARGET])
    else:
        model = make_custom_pipeline(name, params, imputer=imputer, scaler=scaler).fit(tr_dev[FEATURES], tr_dev[TARGET])
    pred = model.predict(val_dev[FEATURES])
    errors = val_dev.copy()
    errors["prediction_wt_pct"] = pred
    errors["signed_error_pp"] = pred - errors[TARGET]
    errors["absolute_error_pp"] = errors["signed_error_pp"].abs()
    errors["有输入缺失"] = errors[FEATURES].isna().any(axis=1).map({True: "是", False: "否"})
    cond_cols = ["biomass_fraction", "temperature_C", "time_min", "solids_wt_pct"]
    dists = []
    same_sys_flags = []
    for _, row in errors.iterrows():
        sub = tr_dev[tr_dev["system"] == row["system"]]
        if sub.empty:
            same_sys_flags.append("否（未见体系，按跨体系工况算距离）")
            ref_pool = tr_dev
        else:
            same_sys_flags.append("是")
            ref_pool = sub
        if ref_pool.empty or row[cond_cols].isna().any():
            dists.append(np.nan)
            continue
        lo = ref_pool[cond_cols].min()
        hi = ref_pool[cond_cols].max()
        scales = (hi - lo).replace(0, 1).astype(float)
        cur = row[cond_cols].astype(float)
        d_series = np.sqrt((((ref_pool[cond_cols].astype(float) - cur) / scales) ** 2).sum(axis=1, min_count=len(cond_cols))).dropna()
        dists.append(round(float(d_series.min()), 4) if len(d_series) else np.nan)
    errors["最近训练距离"] = dists
    errors["同体系训练支持"] = same_sys_flags
    ordered = errors.sort_values("absolute_error_pp", ascending=False)
    source_errors = errors.groupby("paper_id", as_index=False).agg(
        样本数=(TARGET, "size"),
        平均绝对误差_百分点=("absolute_error_pp", "mean"),
        平均有符号误差_百分点=("signed_error_pp", "mean"),
    ).sort_values("平均绝对误差_百分点", ascending=False)
    scope_note = "外层训练部分的内部留出诊断；最终测试未读；内部按" + group_field
    if mode == "system":
        scope_note += "（按体系留出时内部验证集为未见原料体系，无同体系训练样本，最近训练距离按跨体系反应工况计算）"
    return {
        "model": model,
        "train": tr_dev,
        "validation": val_dev,
        "errors": ordered,
        "predictions": ordered,
        "metrics": metrics(val_dev[TARGET], pred),
        "source_errors": source_errors,
        "scope": scope_note,
        "outer_test_ids": df.iloc[outer["test"]]["record_id"].tolist(),
    }

def explanation_experiment(feature="temperature_C", mode="batch"):
    if feature not in ["temperature_C", "time_min", "biomass_fraction"]:
        raise ValueError("解释本课支持温度、时间和配比")
    d = diagnostic_experiment(mode)
    model = d["model"]
    train = d["train"]
    valid = d["validation"]
    importance = permutation_importance(model, valid[FEATURES], valid[TARGET], scoring="neg_mean_absolute_error", n_repeats=4, random_state=SEED, n_jobs=1)
    it = pd.DataFrame({
        "feature": FEATURES,
        "变量": [LABELS[x] for x in FEATURES],
        "MAE增加（百分点）": importance.importances_mean,
        "重复间标准差": importance.importances_std,
    }).sort_values("MAE增加（百分点）", ascending=False)
    sample_full = valid.head(16).reset_index(drop=True)
    sample = sample_full[FEATURES].copy()
    sample_meta = sample_full[["record_id", "paper_id", "batch_id", "system", "biomass_fraction", "temperature_C", "time_min", "solids_wt_pct", TARGET]].copy()
    lo = float(train[feature].min())
    hi = float(train[feature].max())
    grid = np.linspace(lo, hi, 16)
    ice = []
    for _, row in sample.iterrows():
        frame = pd.DataFrame([row.to_dict() for _ in grid])
        frame[feature] = grid
        if feature == "biomass_fraction":
            for i, r in enumerate(grid):
                for col, val in profile(row["system"], r).items():
                    if col in FEATURES:
                        frame.at[i, col] = val
        ice.append(model.predict(frame[FEATURES]))
    ice = np.array(ice)
    import shap
    transformed = model.named_steps["preprocess"].transform(sample)
    shap_names = model.named_steps["preprocess"].get_feature_names_out().tolist()
    explainer = shap.TreeExplainer(model.named_steps["model"])
    sv = explainer(transformed)
    base = np.asarray(sv.base_values).reshape(-1)
    shap_values = pd.DataFrame(sv.values, columns=shap_names)
    return {
        **d,
        "importance": it,
        "shap_values": shap_values,
        "shap_base": base,
        "sample": sample.reset_index(drop=True),
        "sample_meta": sample_meta,
        "pdp": ice.mean(axis=0),
        "ice": ice,
        "grid": grid,
        "feature": feature,
        "shap_predictions": model.predict(sample),
        "scope": d["scope"] + "；PDP为本课16个诊断样本的ICE平均；配比联动原料属性",
    }

def candidate_frame(system="稻秆/PP", biomass_fraction=.5, temperature_C=320, time_min=30, solids_wt_pct=15, separation_solvent="二氯甲烷"):
    row = {
        "candidate_id": "候选1",
        "system": system,
        "biomass_fraction": biomass_fraction,
        "temperature_C": temperature_C,
        "time_min": time_min,
        "solids_wt_pct": solids_wt_pct,
        "reaction_solvent": "水",
        "separation_solvent": separation_solvent,
    }
    if system in PROFILES and np.isfinite(biomass_fraction):
        row.update(profile(system, biomass_fraction))
    return pd.DataFrame([row])

def predict_candidates(candidates, experiment=None):
    exp = model_experiment("RF") if experiment is None else experiment
    df = exp["frame"].iloc[exp["split"]["train"]].copy()
    model = exp["model"]
    output = []
    neighbours = []
    for i, row in candidates.iterrows():
        rid = row.get("candidate_id", f"候选{i+1}")
        reasons = []
        hard = []
        system = row.get("system", "")
        numeric_cols = ["biomass_fraction", "temperature_C", "time_min", "solids_wt_pct"]
        try:
            vals = {k: float(row[k]) for k in numeric_cols}
        except (KeyError, ValueError, TypeError):
            vals = {}
            hard.append("必填数字缺失或格式错误")
        if vals and not all(np.isfinite(list(vals.values()))):
            hard.append("输入含非有限数字")
        if system not in PROFILES or system not in set(df["system"]):
            hard.append("训练中未支持的原料体系")
        if row.get("reaction_solvent", "水") != "水":
            hard.append("反应介质不属于本课水体系")
        if vals:
            r = vals["biomass_fraction"]
            if not 0 < r < 1:
                hard.append("共同进料比例须在0和1之间，单原料只能另做对照")
            if not 250 <= vals["temperature_C"] <= 380:
                hard.append("温度超出本课设备约束250—380℃（水的临界点为374℃）")
            if not 10 <= vals["time_min"] <= 90:
                hard.append("时间超出本课工艺约束10—90min")
            if not 5 <= vals["solids_wt_pct"] <= 25:
                hard.append("含固率超出本课约束5—25wt%")
        result = {
            "candidate_id": rid,
            **{k: row.get(k) for k in ["system", *numeric_cols]},
            "separation_solvent": row.get("separation_solvent", "二氯甲烷"),
            "prediction_wt_pct": None,
            "最近距离": None,
            "状态": "不允许比较",
            "依据": "",
        }
        if hard:
            result["依据"] = "；".join(hard)
            output.append(result)
            continue
        sub = df[df["system"] == system].copy()
        prepared = candidate_frame(system, **vals, separation_solvent=row.get("separation_solvent", "二氯甲烷")).iloc[0]
        for c in [k for k in NUMERIC if k.startswith("mix_")]:
            if c in row and pd.notna(row[c]) and not math.isclose(float(row[c]), float(prepared[c]), abs_tol=.001):
                hard.append("原料属性与当前体系/配比不一致")
        if hard:
            result["依据"] = "；".join(hard)
            output.append(result)
            continue
        if vals["temperature_C"] > WATER_CRITICAL_C:
            reasons.append("温度高于水临界点374℃（已进入超临界区间，气化增强、相态变化，需额外安全与工艺核实）")
        solvent = prepared["separation_solvent"]
        if solvent not in set(sub["separation_solvent"]):
            reasons.append("该体系下未见的分离协议")
        lo = sub[numeric_cols].min()
        hi = sub[numeric_cols].max()
        for c in numeric_cols:
            if not lo[c] <= vals[c] <= hi[c]:
                reasons.append(f"{LABELS[c]}超出该体系训练范围[{lo[c]:g},{hi[c]:g}]")
        scales = (hi - lo).replace(0, 1)
        distance = np.sqrt((((sub[numeric_cols] - pd.Series(vals)) / scales) ** 2).sum(axis=1, min_count=len(numeric_cols)))
        nearest = distance.dropna().nsmallest(3)
        if len(nearest):
            result["最近距离"] = round(float(nearest.iloc[0]), 4)
            if nearest.iloc[0] > .45:
                reasons.append("相近实验稀疏（教学距离阈值0.45）")
            for idx, dist in nearest.items():
                neighbours.append({
                    "candidate_id": rid,
                    "record_id": sub.loc[idx, "record_id"],
                    "paper_id": sub.loc[idx, "paper_id"],
                    "system": sub.loc[idx, "system"],
                    "distance": round(float(dist), 4),
                    **sub.loc[idx, numeric_cols + [TARGET]].to_dict(),
                })
        result["prediction_wt_pct"] = round(float(model.predict(pd.DataFrame([prepared])[FEATURES])[0]), 3)
        result["状态"] = "需谨慎/补充实验" if reasons else "训练域内候选；仍需验证"
        result["依据"] = "；".join(reasons) if reasons else "体系受支持，单变量范围内，存在相近模拟记录；不保证联合支持或真实可行性"
        output.append(result)
    return pd.DataFrame(output), pd.DataFrame(neighbours)

def cleaning_preview(frame, decisions):
    """decisions按record_id给 action/reason；保留全部原值与依据。"""
    clean = []
    logs = []
    for _, r in frame.iterrows():
        d = decisions.get(r["record_id"], {})
        action = d.get("action", "待判断")
        reason = d.get("reason", "")
        raw_summary = (
            f"T={r['temperature_raw']}{r['temperature_unit']}; t={r['time_raw']}{r['time_unit']}; "
            f"配比={r['ratio_raw']}; 产率={r['yield_raw']}({r['yield_basis']}); "
            f"介质={r['reaction_solvent']}; 催化剂={r['catalyst_raw']}({r['catalyst_status']})"
        )
        log = {
            "record_id": r["record_id"],
            "paper_id": r["paper_id"],
            "action": action,
            "reason": reason,
            "raw_summary": raw_summary,
            "converted_summary": "",
            "operations": [],
        }
        if action not in ["纳入", "暂缓", "排除", "对照"] or not str(reason).strip():
            log["status"] = "未完成：需选择处置并写依据"
            logs.append(log)
            continue
        if action != "纳入":
            if action == "对照" and "重复" in str(r.get("note", "")):
                log["status"] = "需修正处置：重复转录记录不是对照实验，应选择“排除”并写明同实验ID依据"
            elif action == "对照" and r["reaction_solvent"] == "水" and (r["yield_basis"] != "干进料基" or "-" in str(r["yield_raw"]) or r["ratio_raw"] == "70:40"):
                log["status"] = "需修正处置：该行属于口径/配比/数值待核对记录，不是对照实验，建议选“暂缓”"
            else:
                log["status"] = "已保留原值与处置记录；未进入建模表"
            logs.append(log)
            continue
        try:
            temp = float(r["temperature_raw"])
            tunit = r["temperature_unit"]
            if tunit == "K":
                temp -= 273.15
                log["operations"].append("K减273.15为℃")
            elif tunit == "℉":
                temp = (temp - 32) * 5 / 9
                log["operations"].append("(℉-32)×5/9为℃")
            elif tunit != "℃":
                raise ValueError("温度单位未确认")
            minutes = float(r["time_raw"])
            unit = r["time_unit"]
            if unit == "h":
                minutes *= 60
                log["operations"].append("h乘60为min")
            elif unit == "s":
                minutes /= 60
                log["operations"].append("s除60为min")
            elif unit != "min":
                raise ValueError("时间单位未确认")
            a, b = [float(v) for v in r["ratio_raw"].split(":")]
            if a <= 0 or b <= 0 or (not math.isclose(a + b, 100) and not math.isclose(a + b, 1)):
                raise ValueError("配比总和不是1或100，需查原文；不能自动归一化")
            log["operations"].append(f"已确认干质量比{a:g}:{b:g}，生物质分数={a/(a+b):g}")
            yield_value = float(r["yield_raw"])
            if not 0 <= yield_value <= 100:
                raise ValueError("产率超出教学质量产率范围，需回查")
            if r["yield_basis"] != "干进料基":
                raise ValueError("产率基准不同，缺乏换算依据；暂不能并表")
            if r["reaction_solvent"] != "水":
                raise ValueError("非水反应介质，不纳入目标项目")
            if "重复" in str(r.get("note", "")):
                raise ValueError("已标记同实验重复转录，不可当独立样本")
            log["operations"].append("催化剂状态原样保留；NR/NA不填0")
            clean.append({
                "record_id": r["record_id"],
                "paper_id": r["paper_id"],
                "temperature_raw": r["temperature_raw"],
                "temperature_unit": r["temperature_unit"],
                "temperature_C": round(temp, 4),
                "time_raw": r["time_raw"],
                "time_unit": r["time_unit"],
                "time_min": round(minutes, 4),
                "ratio_raw": r["ratio_raw"],
                "biomass_fraction": round(a / (a + b), 6),
                "yield_raw": r["yield_raw"],
                "yield_basis": r["yield_basis"],
                "yield_wt_pct": yield_value,
                "catalyst_raw": r["catalyst_raw"],
                "catalyst_status": r["catalyst_status"],
                "reaction_solvent": r["reaction_solvent"],
                "separation_solvent": r["separation_solvent"],
                "decision_reason": reason,
            })
            log["converted_summary"] = f"T={temp:g}℃; t={minutes:g}min; 生物质分数={a/(a+b):g}; 产率={yield_value:g}wt%(干进料基)"
            log["status"] = "完成：保留原值并按有依据的单位转换写入教学结果"
        except (ValueError, TypeError, KeyError) as exc:
            log["status"] = "需修正处置：" + str(exc)
        logs.append(log)
    return pd.DataFrame(clean), pd.DataFrame(logs)

def cleaning_records(variant="A"):
    if variant not in ["A", "B"]:
        raise ValueError("请选择A或B")
    return pd.read_csv(ROOT / "data" / f"cleaning_{variant}_raw.csv", keep_default_na=False)

def clean_records(frame, decisions):
    return cleaning_preview(frame, decisions)

PARAM_EXPERIMENTS = MODEL_SPECS

# ==============================================================================
# 进阶科研实战引擎：EDA、Co-HTL特征工程、预处理消融、自由调参、2D网格、学习曲线、预测区间、BYOD
# ==============================================================================

DERIVED_LABELS = {
    "H_C_atomic": "混料原子比 H/C（Van Krevelen 描述符）",
    "severity_logR0": "水热严苛度因子 log10(R0)（温时耦合）",
    "temp_ratio_inter": "温度×生物质配比交互项",
}

def engineer_features(frame, add_hc=False, add_severity=False, add_temp_ratio=False):
    """基于物理/化学意义构造 Co-HTL 衍生特征（不触碰预测目标，无目标泄漏）。"""
    df = frame.copy()
    added = []
    if add_hc and {"mix_H_dry_pct", "mix_C_dry_pct"} <= set(df.columns):
        df["H_C_atomic"] = (df["mix_H_dry_pct"] / 1.008) / (df["mix_C_dry_pct"].replace(0, np.nan) / 12.011)
        added.append("H_C_atomic")
    if add_severity and {"temperature_C", "time_min"} <= set(df.columns):
        # 经典 Overend & Chornet 反应严苛度因子 log10(t * exp((T - 100) / 14.75))
        t_pos = df["time_min"].clip(lower=0.1)
        df["severity_logR0"] = np.log10(t_pos) + (df["temperature_C"] - 100.0) / (14.75 * np.log(10.0))
        added.append("severity_logR0")
    if add_temp_ratio and {"temperature_C", "biomass_fraction"} <= set(df.columns):
        df["temp_ratio_inter"] = df["temperature_C"] * df["biomass_fraction"]
        added.append("temp_ratio_inter")
    return df, added

def eda_summary(frame=None, target=TARGET):
    """完整 EDA 统计摘要：缺失率、均值、标准差、中位数、偏度、极值与 Pearson/Spearman 相关矩阵。"""
    df = dataset() if frame is None else frame.copy()
    num_cols = [c for c in df.select_dtypes(include=[np.number]).columns]
    rows = []
    for c in num_cols:
        s = df[c]
        rows.append({
            "字段": c,
            "中文说明": LABELS.get(c, DERIVED_LABELS.get(c, "预测目标（干进料基油产率 wt%）" if c == TARGET else c)),
            "非空数": int(s.notna().sum()),
            "缺失数": int(s.isna().sum()),
            "缺失率%": round(float(s.isna().mean() * 100), 2),
            "均值": round(float(s.mean()), 3) if s.notna().any() else None,
            "标准差": round(float(s.std()), 3) if s.notna().sum() > 1 else None,
            "最小值": round(float(s.min()), 3) if s.notna().any() else None,
            "中位数": round(float(s.median()), 3) if s.notna().any() else None,
            "最大值": round(float(s.max()), 3) if s.notna().any() else None,
            "偏度": round(float(s.skew()), 3) if s.notna().sum() > 2 else None,
        })
    corr_pearson = df[num_cols].corr(method="pearson") if num_cols else pd.DataFrame()
    corr_spearman = df[num_cols].corr(method="spearman") if num_cols else pd.DataFrame()
    return {
        "stats": pd.DataFrame(rows),
        "corr_pearson": corr_pearson,
        "corr_spearman": corr_spearman,
        "numeric_cols": num_cols,
        "categorical_cols": [c for c in df.select_dtypes(exclude=[np.number]).columns],
    }

def _build_estimator(name, params=None):
    p = {} if name in ("均值基准", "Lasso", "ET") else dict(MODEL_SPECS.get(name, {}).get("default", {}))
    p.update(params or {})
    if name == "均值基准":
        return DummyRegressor(strategy="mean")
    if name == "LR":
        return Ridge(**p)
    if name == "Lasso":
        return Lasso(random_state=SEED, max_iter=5000, **p)
    if name == "DT":
        return DecisionTreeRegressor(random_state=SEED, **p)
    if name == "RF":
        return RandomForestRegressor(n_jobs=1, random_state=SEED, **p)
    if name == "ET":
        return ExtraTreesRegressor(n_jobs=1, random_state=SEED, **p)
    if name == "SVR":
        return SVR(**p)
    if name == "GBDT":
        return GradientBoostingRegressor(random_state=SEED, **p)
    if name == "XGBoost":
        from xgboost import XGBRegressor
        return XGBRegressor(n_jobs=1, random_state=SEED, **p)
    if name == "ANN":
        return MLPRegressor(hidden_layer_sizes=(16,), solver="lbfgs", max_iter=1800, max_fun=25000, random_state=SEED, **p)
    raise ValueError(f"未知模型：{name}")

class _FoldNumericImputer(BaseEstimator, TransformerMixin):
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
            self._imputer = SimpleImputer(strategy="mean")
            self._imputer.fit(arr)
        else:
            self._imputer = SimpleImputer(strategy="median")
            self._imputer.fit(arr)
        return self

    def transform(self, X):
        arr_in = np.asarray(X, dtype=float)
        if self.strategy == "knn":
            arr_sc = self._pre_scaler.transform(arr_in)
            arr_imp_sc = self._imputer.transform(arr_sc)
            arr = self._pre_scaler.inverse_transform(arr_imp_sc)
        else:
            arr = self._imputer.transform(arr_in).copy()
        if self._idx_t >= 0 and self._idx_T >= 0 and self._idx_sev >= 0:
            t_pos = np.clip(arr[:, self._idx_t], 0.1, None)
            temp_c = arr[:, self._idx_T]
            arr[:, self._idx_sev] = np.log10(t_pos) + (temp_c - 100.0) / (14.75 * np.log(10.0))
        return arr

    def get_feature_names_out(self, input_features=None):
        if input_features is not None:
            return np.asarray(input_features, dtype=object)
        return np.asarray(list(self.num_cols or []), dtype=object)


def make_custom_pipeline(name, params=None, num_cols=None, cat_cols=None, imputer="median", scaler="standard"):
    """支持自选插补、自选缩放、自选特征列的严格折内预处理流水线。"""
    num_cols = list(NUMERIC) if num_cols is None else list(num_cols)
    cat_cols = list(CATEGORICAL) if cat_cols is None else list(cat_cols)
    if not num_cols and not cat_cols:
        raise ValueError("至少需要选择 1 个数值或类别特征列")
    imp_step = ("impute", _FoldNumericImputer(strategy=imputer, num_cols=num_cols))
    scaler_map = {
        "standard": ("scale", StandardScaler()),
        "robust": ("scale", RobustScaler()),
        "minmax": ("scale", MinMaxScaler()),
        "none": ("scale", "passthrough"),
    }
    if scaler not in scaler_map:
        raise ValueError(f"不支持的缩放方式：{scaler}")
    transformers = []
    if num_cols:
        transformers.append(("num", Pipeline([imp_step, scaler_map[scaler]]), num_cols))
    if cat_cols:
        cat_pipe = Pipeline([
            ("impute", SimpleImputer(strategy="most_frequent")),
            ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ])
        transformers.append(("cat", cat_pipe, cat_cols))
    return Pipeline([("preprocess", ColumnTransformer(transformers)), ("model", _build_estimator(name, params))])

def custom_model_experiment(name, params=None, mode="batch", frame=None, num_cols=None, cat_cols=None, imputer="median", scaler="standard", target=TARGET):
    """在严格分组开发集上用自定义特征/预处理/超参数运行 CV 与开发训练拟合（外层测试永不参与）。"""
    df = dataset() if frame is None else frame.reset_index(drop=True).copy()
    split = split_plan(mode, df)
    tr = split["train"]
    num_cols = [c for c in (NUMERIC if num_cols is None else num_cols) if c in df.columns]
    cat_cols = [c for c in (CATEGORICAL if cat_cols is None else cat_cols) if c in df.columns]
    feats = num_cols + cat_cols
    X = df[feats]
    y = df[target]
    records = []
    warning_messages = []
    for fold, (a, b) in enumerate(split["cv"], 1):
        t, v = tr[a], tr[b]
        m = make_custom_pipeline(name, params, num_cols, cat_cols, imputer=imputer, scaler=scaler)
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            m.fit(X.iloc[t], y.iloc[t])
        warning_messages.extend(str(w.message) for w in caught)
        records.append({"折": fold, "训练行数": len(t), "验证行数": len(v), **metrics(y.iloc[v], m.predict(X.iloc[v]))})
    cv_scores = pd.DataFrame(records)
    model = make_custom_pipeline(name, params, num_cols, cat_cols, imputer=imputer, scaler=scaler)
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        model.fit(X.iloc[tr], y.iloc[tr])
    warning_messages.extend(str(w.message) for w in caught)
    train_m = metrics(y.iloc[tr], model.predict(X.iloc[tr]))
    cv_mae = float(cv_scores["MAE（百分点）"].mean())
    row = {
        "模型": name,
        "插补": imputer,
        "缩放": scaler,
        "特征数": len(feats),
        "训练MAE（百分点）": round(train_m["MAE（百分点）"], 3),
        "CV_MAE（百分点）": round(cv_mae, 3),
        "CV_RMSE（百分点）": round(float(cv_scores["RMSE（百分点）"].mean()), 3),
        "CV_R²": round(float(cv_scores["R²"].mean()), 3),
        "折间MAE标准差": round(float(cv_scores["MAE（百分点）"].std(ddof=0)), 3),
        "过拟合差值（百分点）": round(cv_mae - train_m["MAE（百分点）"], 3),
        "折数": len(records),
    }
    return {
        "model": model, "table": pd.DataFrame([row]), "cv_scores": cv_scores,
        "split": split, "features": feats, "num_cols": num_cols, "cat_cols": cat_cols,
        "params": params or {}, "name": name, "mode": mode, "frame": df,
        "imputer": imputer, "scaler": scaler, "warnings": list(dict.fromkeys(warning_messages)),
    }

def feature_ablation(selected_num, selected_cat, add_hc=False, add_severity=False, add_temp_ratio=False, model_name="RF", mode="batch", imputer="median", scaler="standard"):
    """同划分对比：仅工况特征 vs 全部默认特征 vs 学习者自选+衍生特征（+均值基准）。"""
    base_df = dataset()
    eng_df, added = engineer_features(base_df, add_hc=add_hc, add_severity=add_severity, add_temp_ratio=add_temp_ratio)
    user_num = list(dict.fromkeys([c for c in selected_num if c in eng_df.columns] + added))
    user_cat = [c for c in selected_cat if c in eng_df.columns]
    if not user_num and not user_cat:
        raise ValueError("请至少保留一个特征列再进行消融实验")
    configs = [
        ("训练均值基准", "均值基准", NUMERIC, CATEGORICAL),
        ("仅反应工况（4数值）", model_name, ["biomass_fraction", "temperature_C", "time_min", "solids_wt_pct"], []),
        ("默认全部特征（8数值+2类别）", model_name, NUMERIC, CATEGORICAL),
        (f"你的自选方案（{len(user_num)}数值+{len(user_cat)}类别）", model_name, user_num, user_cat),
    ]
    rows = []
    for label, mname, nc, cc in configs:
        ex = custom_model_experiment(mname, mode=mode, frame=eng_df, num_cols=nc, cat_cols=cc, imputer=imputer, scaler=scaler)
        r = ex["table"].iloc[0].to_dict()
        r["特征方案"] = label
        r["包含特征"] = ", ".join(nc + cc)
        rows.append(r)
    return pd.DataFrame(rows)

def preprocessing_ablation(mode="batch", imputer="median", scalers=("none", "standard", "robust", "minmax")):
    """在完全相同分组 CV 下实测缩放策略对 SVR / 岭回归 / 随机森林的影响。"""
    rows = []
    for mname in ["LR", "SVR", "RF"]:
        for sc in scalers:
            ex = custom_model_experiment(mname, mode=mode, imputer=imputer, scaler=sc)
            r = ex["table"].iloc[0].to_dict()
            rows.append(r)
    return pd.DataFrame(rows)

def grid_search_2d(name, param1, vals1, param2, vals2, mode="batch", imputer="median", scaler="standard"):
    """开发集内部 2D 超参数网格搜索（外层最终测试绝不参与）。"""
    rows = []
    for v1 in vals1:
        for v2 in vals2:
            cfg = {param1: v1, param2: v2}
            ex = custom_model_experiment(name, params=cfg, mode=mode, imputer=imputer, scaler=scaler)
            t = ex["table"].iloc[0]
            rows.append({
                "模型": name,
                param1: v1,
                param2: v2,
                "param1_str": str(v1),
                "param2_str": str(v2),
                "训练MAE（百分点）": float(t["训练MAE（百分点）"]),
                "CV_MAE（百分点）": float(t["CV_MAE（百分点）"]),
                "CV_RMSE（百分点）": float(t["CV_RMSE（百分点）"]),
                "CV_R²": float(t["CV_R²"]),
                "折间SD": float(t["折间MAE标准差"]),
                "过拟合差值": float(t["过拟合差值（百分点）"]),
            })
    return pd.DataFrame(rows)

def learning_curve_experiment(name="RF", params=None, mode="batch", imputer="median", scaler="standard"):
    """开发集内部学习曲线：固定内部验证组，按体系分层交错逐步增加训练组比例，判断该补数据还是改模型。"""
    d = diagnostic_experiment(mode=mode, name=name, params=params, imputer=imputer, scaler=scaler)
    tr_full = d["train"].reset_index(drop=True)
    val = d["validation"].reset_index(drop=True)
    group_field = {"row": "batch_id", "batch": "batch_id", "paper": "paper_id", "system": "system"}[mode]
    rng = np.random.default_rng(SEED + 23)
    unique_groups = list(tr_full[group_field].unique())
    # 按原料体系分层交错排列分组，避免按原表顺序切片导致前35%/55%完全缺失第3体系
    if "system" in tr_full.columns and mode not in ("system",):
        sys_buckets = []
        for sys_name in tr_full["system"].unique():
            g_list = list(tr_full[tr_full["system"] == sys_name][group_field].unique())
            rng.shuffle(g_list)
            sys_buckets.append(g_list)
        ordered_groups = []
        max_len = max((len(b) for b in sys_buckets), default=0)
        for idx_g in range(max_len):
            for b in sys_buckets:
                if idx_g < len(b) and b[idx_g] not in ordered_groups:
                    ordered_groups.append(b[idx_g])
    else:
        ordered_groups = list(unique_groups)
        rng.shuffle(ordered_groups)
    perm_rows = rng.permutation(len(tr_full))
    rows = []
    fracs = [0.35, 0.55, 0.75, 1.0] if len(tr_full) >= 40 else [0.5, 0.75, 1.0]
    for frac in fracs:
        if mode == "system" or len(ordered_groups) <= 2:
            n_sub = max(12, int(round(len(tr_full) * frac)))
            sub_idx = perm_rows[:min(n_sub, len(tr_full))]
            sub = tr_full.iloc[sub_idx]
        else:
            n_g = max(2, int(round(len(ordered_groups) * frac)))
            chosen_g = ordered_groups[:n_g]
            sub = tr_full[tr_full[group_field].isin(chosen_g)]
        pipe = make_custom_pipeline(name, params=params, imputer=imputer, scaler=scaler)
        pipe.fit(sub[FEATURES], sub[TARGET])
        tr_m = metrics(sub[TARGET], pipe.predict(sub[FEATURES]))
        va_m = metrics(val[TARGET], pipe.predict(val[FEATURES]))
        rows.append({
            "训练比例": f"{int(round(frac * 100))}%",
            "训练样本数": int(len(sub)),
            "训练MAE（百分点）": round(tr_m["MAE（百分点）"], 3),
            "验证MAE（百分点）": round(va_m["MAE（百分点）"], 3),
            "差距（百分点）": round(va_m["MAE（百分点）"] - tr_m["MAE（百分点）"], 3),
        })
    return pd.DataFrame(rows)

def uncertainty_experiment(mode="batch", name="RF", params=None, n_boot=25, alpha=0.10, imputer="median", scaler="standard"):
    """基于开发内部留出集的自助法（Bootstrap模型波动 + 袋外OOB残差噪声）90%预测区间与经验覆盖率评估（外层测试不参与）。"""
    d = diagnostic_experiment(mode=mode, name=name, params=params, imputer=imputer, scaler=scaler)
    tr_dev = d["train"].reset_index(drop=True)
    val_dev = d["validation"].reset_index(drop=True)
    rng = np.random.default_rng(SEED + 77)
    preds = []
    oob_residuals = []
    all_indices = np.arange(len(tr_dev))
    for b in range(n_boot):
        idx = rng.integers(0, len(tr_dev), size=len(tr_dev))
        if imputer == "median" and scaler == "standard" and name in ["均值基准", *MODEL_SPECS]:
            m = make_model(name, params)
        else:
            m = make_custom_pipeline(name, params, imputer=imputer, scaler=scaler)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            m.fit(tr_dev.iloc[idx][FEATURES], tr_dev.iloc[idx][TARGET])
        preds.append(m.predict(val_dev[FEATURES]))
        oob_idx = np.setdiff1d(all_indices, np.unique(idx))
        if len(oob_idx) > 0:
            oob_pred = m.predict(tr_dev.iloc[oob_idx][FEATURES])
            oob_residuals.append(tr_dev.iloc[oob_idx][TARGET].to_numpy(dtype=float) - oob_pred)
    arr = np.vstack(preds)
    mean_pred = arr.mean(axis=0)
    std_pred = arr.std(axis=0, ddof=1)
    ci_lo = np.quantile(arr, alpha / 2.0, axis=0)
    ci_hi = np.quantile(arr, 1.0 - alpha / 2.0, axis=0)
    mean_ci_width = float((ci_hi - ci_lo).mean())
    if oob_residuals:
        all_oob = np.concatenate(oob_residuals)
        # 结合 Bootstrap 模型均值抽样分布与开发训练集袋外（OOB）残差分布构造单次观测预测区间（绝不触碰 val_dev 实测值）
        pred_dist = (arr[:, None, :] + all_oob[None, :, None]).reshape(-1, len(val_dev))
        lo = np.quantile(pred_dist, alpha / 2.0, axis=0)
        hi = np.quantile(pred_dist, 1.0 - alpha / 2.0, axis=0)
    else:
        lo, hi = ci_lo, ci_hi
    y_true = val_dev[TARGET].to_numpy(dtype=float)
    covered = (y_true >= lo) & (y_true <= hi)
    frame = val_dev[["record_id", "paper_id", "batch_id", "system", TARGET]].copy()
    frame["预测均值"] = np.round(mean_pred, 3)
    frame["模型抽样SD"] = np.round(std_pred, 3)
    frame["预测标准差"] = np.round(std_pred, 3)
    frame["区间下界"] = np.round(lo, 3)
    frame["区间上界"] = np.round(hi, 3)
    frame["区间宽度"] = np.round(hi - lo, 3)
    frame["是否覆盖实测"] = np.where(covered, "是", "否")
    return {
        "frame": frame,
        "target_coverage": round((1.0 - alpha) * 100, 1),
        "empirical_coverage": round(float(covered.mean() * 100), 1),
        "mean_width": round(float((hi - lo).mean()), 3),
        "mean_ci_width": round(mean_ci_width, 3),
        "n_boot": n_boot,
        "scope": d["scope"] + f"；{n_boot}次Bootstrap模型波动叠加开发集袋外(OOB)残差估计{int((1-alpha)*100)}%单样本预测区间（仅均值波动带平均宽{mean_ci_width:.2f}百分点）",
    }

COMMON_NA_STRINGS = {"NR", "NA", "N/R", "N.D.", "ND", "-", "—", "NULL", "NONE", "NAN", ""}

def prepare_byod_dataframe(df):
    """清洗自带数据表中的常见文献缺失标记（如 NR / NA / -），自动识别被缺失字符污染的数值列。"""
    clean = df.copy()
    converted_cols = []
    na_token_cells = 0
    for col in clean.columns:
        if pd.api.types.is_numeric_dtype(clean[col]):
            continue
        s_raw = clean[col]
        non_null = s_raw.dropna()
        if len(non_null) == 0:
            continue
        s_str = s_raw.astype(str).str.strip()
        is_token = s_str.str.upper().isin(COMMON_NA_STRINGS) & s_raw.notna()
        s_masked = s_raw.mask(is_token, np.nan)
        valid_after_mask = s_masked.dropna()
        if len(valid_after_mask) == 0:
            continue
        s_num = pd.to_numeric(valid_after_mask, errors="coerce")
        if s_num.notna().mean() >= 0.60:
            clean[col] = pd.to_numeric(s_masked, errors="coerce")
            token_cnt = int(is_token.sum())
            if token_cnt > 0:
                converted_cols.append(f"{col}({token_cnt}处NR/NA转缺失)")
                na_token_cells += token_cnt
    return clean, converted_cols, na_token_cells

def byod_run_pipeline(df, target_col, num_cols, cat_cols, group_col=None, model_names=("LR", "RF", "GBDT"), imputer="median", scaler="standard", test_size=0.2):
    """通用防泄漏端到端建模引擎：支持学习者上传自己的已核验 CSV/Excel 表独立完成 ML 实战。"""
    work, converted_cols, na_token_cells = prepare_byod_dataframe(df)
    work[target_col] = pd.to_numeric(work[target_col], errors="coerce")
    dropped_na_y = int(work[target_col].isna().sum())
    work = work.dropna(subset=[target_col]).reset_index(drop=True)
    if len(work) < 12:
        raise ValueError("有效目标行不足 12 条，无法可靠划分训练、交叉验证与留出测试集。")
    num_cols = [c for c in num_cols if c != target_col and c in work.columns]
    cat_cols = [c for c in cat_cols if c != target_col and c in work.columns]
    for c in num_cols:
        work[c] = pd.to_numeric(work[c], errors="coerce")
    for c in cat_cols:
        work[c] = work[c].where(work[c].notna(), np.nan).astype(object)
    if not num_cols and not cat_cols:
        raise ValueError("请至少选择 1 个输入特征列。")
    feats = num_cols + cat_cols
    idx = np.arange(len(work))
    if group_col and group_col in work.columns and group_col != "（无分组列：按行随机）":
        groups, missing_grp_cnt = _clean_group_array(work[group_col])
        n_g = len(np.unique(groups))
        if n_g < 3:
            raise ValueError(f"分组列 {group_col} 只有 {n_g} 个唯一组，至少需要 3 组才能分组留出+交叉验证。")
        tr, te = next(GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=SEED).split(idx, groups=groups))
        tr_g = len(np.unique(groups[tr]))
        folds = min(5, tr_g)
        if folds < 2:
            raise ValueError("开发训练集不足 2 个独立组，无法分组交叉验证。")
        cv = list(GroupKFold(n_splits=folds).split(tr, groups=groups[tr]))
        grp_note = f"；其中 {missing_grp_cnt} 行分组缺失已按独立组隔离" if missing_grp_cnt else ""
        split_desc = f"按 `{group_col}` 分组留出（开发 {len(tr)} 行/{tr_g} 组，{folds} 折 GroupKFold；留出测试 {len(te)} 行/{len(set(groups[te]))} 组，交集=0{grp_note}）"
    else:
        tr, te = train_test_split(idx, test_size=test_size, random_state=SEED)
        folds = min(5, max(2, len(tr) // 4))
        cv = list(KFold(n_splits=folds, shuffle=True, random_state=SEED + 1).split(tr))
        split_desc = f"按行随机划分（开发 {len(tr)} 行，{folds} 折 KFold；留出测试 {len(te)} 行；若存在同论文/同批次行请改选分组列）"

    X = work[feats]
    y = work[target_col]
    board = []
    fitted = {}
    dev_importances = {}
    used_params = {}
    last_tr_local, last_va_local = cv[-1]
    dev_tr_idx, dev_va_idx = tr[last_tr_local], tr[last_va_local]
    for mname in ["均值基准", *model_names]:
        default_p = {} if mname in ("均值基准", "Lasso", "ET") else dict(MODEL_SPECS.get(mname, {}).get("default", {}))
        used_params[mname] = default_p
        fold_maes, fold_rmses, fold_r2s = [], [], []
        last_fold_pipe = None
        for a, b in cv:
            t, v = tr[a], tr[b]
            pipe = make_custom_pipeline(mname, params=default_p, num_cols=num_cols, cat_cols=cat_cols, imputer=imputer, scaler=scaler)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                pipe.fit(X.iloc[t], y.iloc[t])
            mm = metrics(y.iloc[v], pipe.predict(X.iloc[v]))
            fold_maes.append(mm["MAE（百分点）"])
            fold_rmses.append(mm["RMSE（百分点）"])
            if mm["R²"] is not None:
                fold_r2s.append(mm["R²"])
            last_fold_pipe = pipe
        if mname != "均值基准" and last_fold_pipe is not None:
            pi = permutation_importance(last_fold_pipe, X.iloc[dev_va_idx], y.iloc[dev_va_idx], scoring="neg_mean_absolute_error", n_repeats=4, random_state=SEED, n_jobs=1)
            dev_importances[mname] = pd.DataFrame({"特征": feats, "MAE增加": pi.importances_mean, "标准差": pi.importances_std}).sort_values("MAE增加", ascending=False)
        full_pipe = make_custom_pipeline(mname, params=default_p, num_cols=num_cols, cat_cols=cat_cols, imputer=imputer, scaler=scaler)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            full_pipe.fit(X.iloc[tr], y.iloc[tr])
        tr_m = metrics(y.iloc[tr], full_pipe.predict(X.iloc[tr]))
        cv_mae = float(np.mean(fold_maes))
        board.append({
            "模型": mname,
            "训练MAE": round(tr_m["MAE（百分点）"], 3),
            "CV_MAE": round(cv_mae, 3),
            "CV_RMSE": round(float(np.mean(fold_rmses)), 3),
            "CV_R²": round(float(np.mean(fold_r2s)), 3) if fold_r2s else None,
            "折间MAE标准差": round(float(np.std(fold_maes, ddof=0)), 3),
            "过拟合差值": round(cv_mae - tr_m["MAE（百分点）"], 3),
            "折数": len(cv),
        })
        fitted[mname] = full_pipe
    board_df = pd.DataFrame(board).sort_values("CV_MAE").reset_index(drop=True)
    return {
        "board": board_df,
        "fitted": fitted,
        "dev_importances": dev_importances,
        "model_params": used_params,
        "work": work,
        "train_idx": tr,
        "test_idx": te,
        "cv": cv,
        "features": feats,
        "num_cols": num_cols,
        "cat_cols": cat_cols,
        "target_col": target_col,
        "split_desc": split_desc,
        "dropped_na_y": dropped_na_y,
        "converted_cols": converted_cols,
        "na_token_cells": na_token_cells,
    }



# ==============================================================================
# 组会科研拓展引擎：多种子鲁棒性、全局 SHAP、2D PDP、正向/反向寻优、批量预测
# ==============================================================================

def seed_robustness_experiment(mode="batch", name="RF", params=None, n_seeds=15, imputer="median", scaler="standard"):
    """在开发集内部做多种子 + 行顺序打乱鲁棒性分析（严格不碰外层测试集），评估划分与随机种子敏感性。"""
    df = dataset()
    outer = split_plan(mode, df)
    dev = df.iloc[outer["train"]].reset_index(drop=True)
    group_col = "batch_id" if mode == "batch" else ("paper_id" if mode == "paper" else "batch_id")
    n_groups = int(dev[group_col].nunique())
    n_seeds = max(5, min(int(n_seeds), 30))
    rows = []
    for seed in range(1, n_seeds + 1):
        rng = np.random.RandomState(seed)
        # 按组在开发集内部做 75/25 留出，并对训练行顺序随机打乱，同时检验划分与数据排列顺序的影响
        if n_groups >= 4:
            gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed)
            tr_idx, va_idx = next(gss.split(dev, dev[TARGET], dev[group_col]))
        else:
            tr_idx, va_idx = train_test_split(np.arange(len(dev)), test_size=0.25, random_state=seed)
        tr_idx = rng.permutation(tr_idx)
        seed_params = dict(params or {})
        pipe = make_custom_pipeline(name, seed_params, NUMERIC, CATEGORICAL, imputer=imputer, scaler=scaler)
        est = pipe.named_steps["model"]
        if hasattr(est, "random_state"):
            try:
                est.set_params(random_state=seed)
            except ValueError:
                pass
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            pipe.fit(dev.iloc[tr_idx][FEATURES], dev.iloc[tr_idx][TARGET])
        pred = pipe.predict(dev.iloc[va_idx][FEATURES])
        mm = metrics(dev.iloc[va_idx][TARGET], pred)
        rows.append({
            "随机种子": seed,
            "验证MAE（百分点）": round(float(mm["MAE（百分点）"]), 3),
            "验证RMSE（百分点）": round(float(mm["RMSE（百分点）"]), 3),
            "验证R²": round(float(mm["R²"]), 3) if mm["R²"] is not None else None,
        })
    tbl = pd.DataFrame(rows)
    mae_s = tbl["验证MAE（百分点）"]
    r2_s = tbl["验证R²"].dropna()
    summary = {
        "n_seeds": n_seeds,
        "mae_mean": round(float(mae_s.mean()), 3),
        "mae_std": round(float(mae_s.std(ddof=0)), 3),
        "mae_min": round(float(mae_s.min()), 3),
        "mae_max": round(float(mae_s.max()), 3),
        "mae_span": round(float(mae_s.max() - mae_s.min()), 3),
        "r2_mean": round(float(r2_s.mean()), 3) if len(r2_s) else None,
        "r2_std": round(float(r2_s.std(ddof=0)), 3) if len(r2_s) else None,
        "r2_min": round(float(r2_s.min()), 3) if len(r2_s) else None,
        "r2_max": round(float(r2_s.max()), 3) if len(r2_s) else None,
        "scope": f"严格在开发集内部（{len(dev)}行，按 {group_col} 分组 75/25 留出 + 训练行顺序打乱），共跑 {n_seeds} 个随机种子；外层最终测试未参与",
    }
    return {"table": tbl, "summary": summary}


def global_shap_experiment(mode="batch"):
    """计算开发集内部全验证样本的全局 SHAP 汇总（平均绝对贡献 + 蜂群分布散点数据）。"""
    d = diagnostic_experiment(mode)
    model = d["model"]
    valid = d["validation"].reset_index(drop=True)
    X_val = valid[FEATURES].copy()
    import shap
    transformed = model.named_steps["preprocess"].transform(X_val)
    raw_names = model.named_steps["preprocess"].get_feature_names_out().tolist()
    readable = []
    for col in raw_names:
        field = col.removeprefix("num__").removeprefix("cat__")
        readable.append(LABELS.get(field, field.replace("system_", "体系=").replace("separation_solvent_", "分离协议=")))
    explainer = shap.TreeExplainer(model.named_steps["model"])
    sv = explainer(transformed)
    vals = np.asarray(sv.values)
    abs_mean = np.abs(vals).mean(axis=0)
    pos_ratio = (vals > 0).mean(axis=0) * 100.0
    summary_df = pd.DataFrame({
        "特征": readable,
        "平均绝对SHAP（百分点）": np.round(abs_mean, 3),
        "正贡献比例%": np.round(pos_ratio, 1),
    }).sort_values("平均绝对SHAP（百分点）", ascending=False).reset_index(drop=True)

    top_feats = summary_df["特征"].head(10).tolist()
    rng = np.random.RandomState(SEED)
    bee_rows = []
    for j, fname in enumerate(readable):
        if fname not in top_feats:
            continue
        col_vals = np.asarray(transformed[:, j], dtype=float)
        cmin, cmax = float(np.nanmin(col_vals)), float(np.nanmax(col_vals))
        norm_vals = (col_vals - cmin) / (cmax - cmin) if cmax > cmin else np.full_like(col_vals, 0.5)
        jitter = rng.uniform(-0.24, 0.24, size=len(col_vals))
        for i in range(len(col_vals)):
            bee_rows.append({
                "特征": fname,
                "SHAP值（百分点）": round(float(vals[i, j]), 4),
                "特征值高低（0低→1高）": round(float(norm_vals[i]), 3),
                "抖动偏移": round(float(jitter[i]), 3),
                "样本ID": str(valid.loc[i, "record_id"]),
                "实测产率": round(float(valid.loc[i, TARGET]), 2),
            })
    beeswarm_df = pd.DataFrame(bee_rows)
    return {
        "summary": summary_df,
        "beeswarm": beeswarm_df,
        "top_features": top_feats,
        "n_samples": len(valid),
        "scope": d["scope"] + f"；全局 SHAP 基于开发内部验证集全部 {len(valid)} 条样本汇总",
    }


def pdp_2d_experiment(feat_x="temperature_C", feat_y="biomass_fraction", mode="batch", n_grid=11):
    """计算二维双变量部分依赖（2D PDP），当涉及生物质配比时自动联动原料元素分析。"""
    allowed = ["temperature_C", "biomass_fraction", "time_min", "solids_wt_pct"]
    if feat_x not in allowed or feat_y not in allowed or feat_x == feat_y:
        raise ValueError("请选择两个不同的连续工艺变量用于 2D PDP 分析")
    d = diagnostic_experiment(mode)
    model = d["model"]
    train = d["train"]
    sample = d["validation"].head(16)[FEATURES].reset_index(drop=True)
    gx = np.linspace(float(train[feat_x].min()), float(train[feat_x].max()), int(n_grid))
    gy = np.linspace(float(train[feat_y].min()), float(train[feat_y].max()), int(n_grid))
    rows = []
    for xv in gx:
        for yv in gy:
            frame = sample.copy()
            frame[feat_x] = float(xv)
            frame[feat_y] = float(yv)
            if feat_x == "biomass_fraction" or feat_y == "biomass_fraction":
                r_val = float(xv) if feat_x == "biomass_fraction" else float(yv)
                for idx_r, row in frame.iterrows():
                    if row["system"] in PROFILES:
                        for col, val in profile(row["system"], r_val).items():
                            if col in FEATURES:
                                frame.at[idx_r, col] = val
            pred_mean = float(model.predict(frame[FEATURES]).mean())
            rows.append({
                "x值": round(float(xv), 3),
                "y值": round(float(yv), 3),
                "x标签": f"{xv:.2f}" if abs(xv) < 10 else f"{xv:.0f}",
                "y标签": f"{yv:.2f}" if abs(yv) < 10 else f"{yv:.0f}",
                "预测平均产率（wt%）": round(pred_mean, 2),
            })
    grid_df = pd.DataFrame(rows)
    best_row = grid_df.loc[grid_df["预测平均产率（wt%）"].idxmax()].to_dict()
    return {
        "grid_df": grid_df,
        "feat_x": feat_x,
        "feat_y": feat_y,
        "label_x": LABELS[feat_x],
        "label_y": LABELS[feat_y],
        "best_row": best_row,
        "scope": d["scope"] + "；2D PDP 基于 16 条开发诊断样本平均预测，含配比时已联动原料元素",
    }


def process_optimization_experiment(
    experiment,
    system="稻秆/PP",
    separation_solvent="二氯甲烷",
    target_yield=None,
    fixed_time=30.0,
    fixed_solids=15.0,
    n_grid=13,
):
    """基于阶段6冻结模型执行正向等步长网格寻优 + 反向优化算法（差分进化 DE），严格限制在亚临界与适用域内。"""
    from scipy.optimize import differential_evolution

    exp = model_experiment("RF") if experiment is None else experiment
    tr_df = exp["frame"].iloc[exp["split"]["train"]].copy()
    sub = tr_df[tr_df["system"] == system].copy()
    if len(sub) == 0:
        raise ValueError(f"当前冻结模型的训练集中不包含原料体系“{system}”，无法进行域内寻优")
    model = exp["model"]
    numeric_cols = ["biomass_fraction", "temperature_C", "time_min", "solids_wt_pct"]
    lo = sub[numeric_cols].min()
    hi = sub[numeric_cols].max()
    scales = (hi - lo).replace(0, 1)

    t_lo = max(250.0, float(lo["temperature_C"]))
    t_hi = min(370.0, float(hi["temperature_C"]))  # 严守 374℃ 亚临界红线
    r_lo = max(0.10, float(lo["biomass_fraction"]))
    r_hi = min(0.90, float(hi["biomass_fraction"]))
    tm_lo = max(10.0, float(lo["time_min"]))
    tm_hi = min(90.0, float(hi["time_min"]))
    s_lo = max(5.0, float(lo["solids_wt_pct"]))
    s_hi = min(25.0, float(hi["solids_wt_pct"]))

    def _eval_point(t_val, tm_val, r_val, s_val):
        cand = candidate_frame(
            system=system,
            biomass_fraction=float(r_val),
            temperature_C=float(t_val),
            time_min=float(tm_val),
            solids_wt_pct=float(s_val),
            separation_solvent=separation_solvent,
        )
        pred_y = float(model.predict(cand[FEATURES])[0])
        vals_s = pd.Series({"biomass_fraction": r_val, "temperature_C": t_val, "time_min": tm_val, "solids_wt_pct": s_val})
        dists = np.sqrt((((sub[numeric_cols] - vals_s) / scales) ** 2).sum(axis=1, min_count=len(numeric_cols))).dropna()
        nn_dist = float(dists.min()) if len(dists) else 9.99
        return pred_y, nn_dist

    # 1. 正向等步长网格扫描（温度 × 生物质配比）
    grid_t = np.linspace(t_lo, t_hi, int(n_grid))
    grid_r = np.linspace(r_lo, r_hi, int(n_grid))
    grid_rows = []
    for tv in grid_t:
        for rv in grid_r:
            py, nd = _eval_point(tv, fixed_time, rv, fixed_solids)
            grid_rows.append({
                "温度(℃)": round(float(tv), 1),
                "生物质配比": round(float(rv), 3),
                "温度标签": f"{tv:.0f}",
                "配比标签": f"{rv:.2f}",
                "预测产率(wt%)": round(py, 2),
                "最近训练距离": round(nd, 3),
                "适用域状态": "域内支持" if nd <= 0.45 else "稀疏谨慎",
            })
    fwd_grid = pd.DataFrame(grid_rows)
    in_domain = fwd_grid[fwd_grid["最近训练距离"] <= 0.45]
    top_pool = in_domain if len(in_domain) >= 5 else fwd_grid
    if target_yield is not None:
        top_pool = top_pool.assign(目标差值=(top_pool["预测产率(wt%)"] - float(target_yield)).abs()).sort_values("目标差值")
        fwd_top5 = top_pool.head(5).drop(columns=["温度标签", "配比标签"]).reset_index(drop=True)
    else:
        fwd_top5 = top_pool.sort_values("预测产率(wt%)", ascending=False).head(5).drop(columns=["温度标签", "配比标签"]).reset_index(drop=True)

    # 2. 反向全局优化（差分进化 DE，4维连续工艺空间寻优 + 适用域距离惩罚）
    def _objective(x):
        tv, tmv, rv, sv = x
        py, nd = _eval_point(tv, tmv, rv, sv)
        penalty = max(0.0, nd - 0.45) * 20.0
        if target_yield is not None:
            return abs(py - float(target_yield)) + penalty
        return -py + penalty

    bounds = [(t_lo, t_hi), (tm_lo, tm_hi), (r_lo, r_hi), (s_lo, s_hi)]
    opt = differential_evolution(_objective, bounds=bounds, seed=SEED, maxiter=28, popsize=8, tol=0.02, polish=False)
    bt, btm, br, bs = [float(v) for v in opt.x]
    inv_cand = pd.DataFrame([{
        "candidate_id": "反向最优解",
        "system": system,
        "temperature_C": round(bt, 1),
        "time_min": round(btm, 1),
        "biomass_fraction": round(br, 3),
        "solids_wt_pct": round(bs, 1),
        "separation_solvent": separation_solvent,
    }])
    inv_checked, inv_near = predict_candidates(inv_cand, exp)
    return {
        "forward_grid": fwd_grid,
        "forward_top5": fwd_top5,
        "inverse_result": inv_checked,
        "inverse_nearest": inv_near,
        "mode_label": f"反向定向目标 {target_yield:.1f} wt%" if target_yield is not None else "最大化预测油产率（带适用域约束）",
        "bounds_note": f"温度 [{t_lo:.0f}, {t_hi:.0f}]℃（严守≤374℃）、时间 [{tm_lo:.0f}, {tm_hi:.0f}] min、配比 [{r_lo:.2f}, {r_hi:.2f}]、固含率 [{s_lo:.0f}, {s_hi:.0f}] wt%",
    }


def batch_predict_candidates(upload_df, experiment, n_boot=15):
    """批量导入待测工况表：一键输出预测产率、Bootstrap 90% 预测区间与适用域状态，供批量导出/Origin 绘图。"""
    exp = model_experiment("RF") if experiment is None else experiment
    work = upload_df.copy()
    if "candidate_id" not in work.columns:
        work.insert(0, "candidate_id", [f"B{i+1}" for i in range(len(work))])
    if "separation_solvent" not in work.columns:
        work["separation_solvent"] = "二氯甲烷"
    res_df, _ = predict_candidates(work, exp)

    # 在开发集训练数据上用快速 Bootstrap 估计每条有效候选的 90% 预测区间
    tr_df = exp["frame"].iloc[exp["split"]["train"]].reset_index(drop=True)
    name = exp["name"]
    params = exp.get("params") or {}
    imputer = exp.get("imputer", "median")
    scaler = exp.get("scaler", "standard")
    rng = np.random.RandomState(SEED)

    valid_mask = res_df["prediction_wt_pct"].notna()
    lo_list = [None] * len(res_df)
    hi_list = [None] * len(res_df)
    if valid_mask.any():
        valid_rows = []
        valid_positions = []
        for pos, row in res_df[valid_mask].iterrows():
            cf = candidate_frame(
                system=row["system"],
                biomass_fraction=float(row["biomass_fraction"]),
                temperature_C=float(row["temperature_C"]),
                time_min=float(row["time_min"]),
                solids_wt_pct=float(row["solids_wt_pct"]),
                separation_solvent=row["separation_solvent"],
            )
            valid_rows.append(cf.iloc[0])
            valid_positions.append(pos)
        X_cand = pd.DataFrame(valid_rows)[FEATURES]
        boot_preds = []
        oob_res = []
        n_tr = len(tr_df)
        for _ in range(int(n_boot)):
            idx = rng.randint(0, n_tr, size=n_tr)
            oob = np.setdiff1d(np.arange(n_tr), np.unique(idx))
            pipe = make_custom_pipeline(name, params, NUMERIC, CATEGORICAL, imputer=imputer, scaler=scaler)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                pipe.fit(tr_df.iloc[idx][FEATURES], tr_df.iloc[idx][TARGET])
            boot_preds.append(pipe.predict(X_cand))
            if len(oob):
                oob_res.extend((tr_df.iloc[oob][TARGET].to_numpy(dtype=float) - pipe.predict(tr_df.iloc[oob][FEATURES])).tolist())
        bp = np.asarray(boot_preds)
        noise_q = float(np.quantile(np.abs(oob_res), 0.90)) if oob_res else 0.0
        for k, pos in enumerate(valid_positions):
            p_lo = float(np.quantile(bp[:, k], 0.05)) - noise_q * 0.5
            p_hi = float(np.quantile(bp[:, k], 0.95)) + noise_q * 0.5
            lo_list[pos] = round(max(0.0, p_lo), 2)
            hi_list[pos] = round(min(100.0, p_hi), 2)
    res_df["90%预测下界(wt%)"] = lo_list
    res_df["90%预测上界(wt%)"] = hi_list
    return res_df


def diagnose_single_record(record_id, mode="batch", name="RF", params=None, imputer="median", scaler="standard"):
    """针对开发内部诊断集中的任意单条大误差记录，一键生成 4 步侦探排查证据（来源偏移 / 缺失插补 / 最近5条相似实验 / 跨模型对照）。"""
    d = diagnostic_experiment(mode=mode, name=name, params=params, imputer=imputer, scaler=scaler)
    preds = d["predictions"].reset_index(drop=True)
    train = d["train"].reset_index(drop=True)
    valid = d["validation"].reset_index(drop=True)
    hit = preds[preds["record_id"] == record_id]
    if hit.empty:
        raise ValueError(f"在当前诊断集中未找到记录 {record_id}")
    row = hit.iloc[0]
    raw_row = valid[valid["record_id"] == record_id].iloc[0]

    # 线索 1：来源/批次系统偏移检查
    same_paper = preds[preds["paper_id"] == row["paper_id"]]
    same_batch = preds[preds["batch_id"] == row["batch_id"]]
    p_mean_bias = float(same_paper["signed_error_pp"].mean())
    p_same_sign = int(((same_paper["signed_error_pp"] * float(row["signed_error_pp"])) > 0).sum())
    b_mean_bias = float(same_batch["signed_error_pp"].mean())
    if len(same_paper) >= 3 and abs(p_mean_bias) >= 2.0 and p_same_sign / len(same_paper) >= 0.7:
        c1_verdict = f"高度怀疑来源/协议系统偏移：同论文 {len(same_paper)} 条中有 {p_same_sign} 条同向偏离，平均偏差 {p_mean_bias:+.2f} 百分点。建议优先查该论文的萃取溶剂、旋蒸条件与产率分母口径。"
    elif len(same_batch) >= 3 and abs(b_mean_bias) >= 2.5:
        c1_verdict = f"同批次整体存在偏移（该批 {len(same_batch)} 条平均偏差 {b_mean_bias:+.2f} 百分点），但跨批次未必一致；建议查该批次原料含水/灰分或温控记录。"
    else:
        c1_verdict = f"不像整篇论文系统偏移（同论文 {len(same_paper)} 条平均偏差仅 {p_mean_bias:+.2f} 百分点），更偏孤立个案，请重点继续看线索 2–4。"

    # 线索 2：逐列缺失与训练折插补参考
    miss_rows = []
    missing_cols = []
    for col in FEATURES:
        val = raw_row[col]
        is_na = bool(pd.isna(val))
        if col in NUMERIC:
            ref = round(float(train[col].median()), 3)
            disp_val = "缺失 (NaN)" if is_na else f"{float(val):g}"
        else:
            ref = str(train[col].mode().iloc[0]) if not train[col].mode().empty else ""
            disp_val = "缺失 (NaN)" if is_na else str(val)
        if is_na:
            missing_cols.append(LABELS.get(col, col))
        miss_rows.append({
            "输入特征": LABELS.get(col, col),
            "该条原始值": disp_val,
            "是否缺失": "是 ⚠️" if is_na else "否",
            "训练折中位数/众数参考": str(ref),
        })
    miss_df = pd.DataFrame(miss_rows)
    if missing_cols:
        c2_verdict = f"发现 {len(missing_cols)} 列输入缺失（{'、'.join(missing_cols)}），预测时已被折内插补替代；若真实值远离训练中位数，会直接拉偏预测。建议查原文补录或测试 KNN 插补。"
    else:
        c2_verdict = "全部 10 列输入均完整无缺失，可以排除“缺失值插补失真”这一原因。"

    # 线索 3：最近 5 条相似训练样本对比
    cond_cols = ["biomass_fraction", "temperature_C", "time_min", "solids_wt_pct"]
    sub_tr = train[train["system"] == raw_row["system"]].copy()
    cross_sys = False
    if sub_tr.empty:
        sub_tr = train.copy()
        cross_sys = True
    scales = (sub_tr[cond_cols].max() - sub_tr[cond_cols].min()).replace(0, 1)
    target_vec = pd.Series({c: float(raw_row[c]) if pd.notna(raw_row[c]) else float(sub_tr[c].median()) for c in cond_cols})
    dists = np.sqrt((((sub_tr[cond_cols].fillna(sub_tr[cond_cols].median()) - target_vec) / scales) ** 2).sum(axis=1))
    sub_tr["工况距离"] = np.round(dists, 4)
    near5 = sub_tr.nsmallest(5, "工况距离")[["record_id", "paper_id", "system", "biomass_fraction", "temperature_C", "time_min", "solids_wt_pct", "separation_solvent", TARGET, "工况距离"]].copy()
    near5 = near5.rename(columns={TARGET: "实测产率(wt%)"})
    min_d = float(near5["工况距离"].iloc[0]) if len(near5) else 9.99
    near_y_mean = float(near5["实测产率(wt%)"].mean()) if len(near5) else float("nan")
    gap_to_near = float(raw_row[TARGET]) - near_y_mean
    if cross_sys:
        c3_verdict = f"按体系留出下训练集完全没有“{raw_row['system']}”的样本，属于跨原料外推，大误差主要来自未见体系迁移风险。"
    elif min_d > 0.45:
        c3_verdict = f"最近训练距离达 {min_d:.3f}（>0.45 稀疏线），说明该工况附近几乎没有训练样本支撑（边缘稀疏/外推）；最有效改法是补充该温压/配比区间的实验数据。"
    else:
        c3_verdict = f"最近训练距离仅 {min_d:.3f}（训练覆盖充足），但最相近 5 条训练实验平均产率为 {near_y_mean:.2f} wt%，而本条实测为 {float(raw_row[TARGET]):.2f} wt%（相差 {gap_to_near:+.2f} 百分点）——强烈提示存在未记录隐藏变量（如升温速率/催化剂/设备差异）、分离协议偏移或原文录入待核。"

    # 线索 4：跨模型同折对照（当前模型 vs 岭回归 vs 随机森林）
    cmp_rows = [{
        "对比模型": f"当前诊断模型 ({name})",
        "预测产率(wt%)": round(float(row["prediction_wt_pct"]), 2),
        "有符号误差(百分点)": round(float(row["signed_error_pp"]), 2),
        "绝对误差(百分点)": round(float(row["absolute_error_pp"]), 2),
    }]
    for alt_name, alt_label, alt_params in [("LR", "线性参照：岭回归(LR, alpha=10)", {"alpha": 10.0}), ("RF", "非线性参照：随机森林(RF, depth=7)", {"max_depth": 7, "n_estimators": 70})]:
        if alt_name == name:
            continue
        pipe_alt = make_custom_pipeline(alt_name, alt_params, NUMERIC, CATEGORICAL, imputer=imputer, scaler=scaler)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            pipe_alt.fit(train[FEATURES], train[TARGET])
        p_alt = float(pipe_alt.predict(pd.DataFrame([raw_row[FEATURES]]))[0])
        err_alt = p_alt - float(raw_row[TARGET])
        cmp_rows.append({
            "对比模型": alt_label,
            "预测产率(wt%)": round(p_alt, 2),
            "有符号误差(百分点)": round(err_alt, 2),
            "绝对误差(百分点)": round(abs(err_alt), 2),
        })
    cmp_df = pd.DataFrame(cmp_rows)
    cur_ae = float(row["absolute_error_pp"])
    min_other_ae = float(cmp_df["绝对误差(百分点)"].iloc[1:].min()) if len(cmp_df) > 1 else cur_ae
    if cur_ae - min_other_ae >= 2.0:
        c4_verdict = f"跨模型差异明显：当前模型偏了 {cur_ae:.2f} 百分点，但参照模型在同一条上只偏了 {min_other_ae:.2f} 百分点——说明问题主要出在**当前模型表达力不足（欠拟合）或局部过拟合**，建议换模型或补充非线性/交互特征。"
    else:
        c4_verdict = f"线性与非线性模型在这一条上都猜偏了（最小绝对误差也有 {min(cur_ae, min_other_ae):.2f} 百分点）——说明**光换更复杂的算法解决不了这条误差**，根因在数据侧（协议偏移、缺失或隐藏变量）。"

    return {
        "record": {
            "record_id": str(row["record_id"]),
            "paper_id": str(row["paper_id"]),
            "batch_id": str(row["batch_id"]),
            "system": str(row["system"]),
            "actual": round(float(row["yield_wt_pct"]), 2),
            "pred": round(float(row["prediction_wt_pct"]), 2),
            "signed_err": round(float(row["signed_error_pp"]), 2),
            "abs_err": round(float(row["absolute_error_pp"]), 2),
        },
        "clue1": {"paper_n": int(len(same_paper)), "paper_bias": round(p_mean_bias, 2), "paper_same_sign": p_same_sign, "batch_bias": round(b_mean_bias, 2), "verdict": c1_verdict},
        "clue2": {"table": miss_df, "missing_cols": missing_cols, "verdict": c2_verdict},
        "clue3": {"neighbors": near5, "min_dist": round(min_d, 4), "near_y_mean": round(near_y_mean, 2), "verdict": c3_verdict},
        "clue4": {"table": cmp_df, "verdict": c4_verdict},
    }
