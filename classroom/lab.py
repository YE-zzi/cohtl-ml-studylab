"""知行独立实践台。表格只在内存中读取，所有建模与导出复用同一段代码。"""
import csv
import hashlib
import inspect
import io
import json
import math
import re
import time
import warnings as warning_log
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.exceptions import ConvergenceWarning
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeRegressor
from threadpoolctl import threadpool_limits
from . import tuning

DATA = Path(__file__).resolve().parent.parent / "data"
MISSING = {"", "NR", "NA", "N/A", "NaN", "nan", "NULL", "未报告"}
LIMIT = 5 * 1024 * 1024
# 只有旧课堂与包默认不同的参数需要补齐。显式传来的 None、False 和 0 均不能被覆盖。
_OLD_TREE = {"max_depth": 4, "min_samples_leaf": 2, "max_features": 1.0, "random_state": 42}
_OLD = {"tree": _OLD_TREE, "forest": {**_OLD_TREE, "n_estimators": 50}}
IMPORTANCE_SECONDS = 30
ID_COLUMN = re.compile(
    r"(^|[\W_])(id|doi|uuid|index|no|row|serial|record|paper|batch|ref|reference|sample)([\W_]|$)"
    r"|(?:paper|sample|row|record|run|batch|source|exp|trial|group|study)(?:id|no|number)$"
    r"|编号|序号|组号|行号|记录号|实验号|样本号|论文号|文献号|文献来源|标识符|^来源$|^批次$"
    r"|^data_kind$|^target_definition$|^unnamed", re.I
)


def _cell(value, row):
    if value is None:
        return None
    text = str(value).strip()
    if len(text) > 512 or re.search(r"[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", text):
        raise ValueError(f"第 {row} 行有超长文本或控制字符。请只保留建模表，去掉长备注和单元格换行。")
    if text.startswith(("=", "@", "+", "-")):
        try:
            float(text)
        except ValueError:
            raise ValueError(f"第 {row} 行有疑似公式。请先在副本中核对并粘贴为值，缺失格请留空。") from None
    return text


def _excel_rows(raw):
    from openpyxl import load_workbook
    from openpyxl.utils.exceptions import InvalidFileException

    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            files = archive.infolist()
            if (len(files) > 200 or sum(f.file_size for f in files) > 25 * 1024 * 1024
                    or any(f.flag_bits & 1 or f.filename.lower().endswith(".bin") for f in files)):
                raise ValueError("工作簿包含宏、加密项或解压后过大。请另存为纯数据 CSV。")
        book = load_workbook(io.BytesIO(raw), read_only=True, data_only=False, keep_links=False)
    except (zipfile.BadZipFile, InvalidFileException, KeyError, OSError) as exc:
        raise ValueError("工作簿无法读取。请选择未加密的 .xlsx 或 .csv 文件。") from exc
    try:
        sheet = book.worksheets[0]
        if (sheet.max_row or 0) > 5001 or (sheet.max_column or 0) > 80:
            raise ValueError("第一张工作表超过 5000 行数据或 80 列。请清除空白尾行和尾列，或另存为 CSV。")
        for i, cells in enumerate(sheet.iter_rows(), 1):
            if any(c.data_type in ("f", "e") for c in cells):
                raise ValueError(f"第一张工作表的第 {i} 行含公式或错误值。请另存副本，核对后粘贴为值。")
            yield [c.value for c in cells]
    finally:
        book.close()


def _rows(raw, name):
    if str(name).lower().endswith(".xlsx"):
        yield from _excel_rows(raw)
    elif str(name).lower().endswith(".csv"):
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = raw.decode("gb18030")
            except UnicodeError:
                raise ValueError("编码无法识别。请另存为 UTF-8 CSV。") from None
        yield from csv.reader(io.StringIO(text, newline=""), strict=True)
    else:
        raise ValueError("请选择逗号分隔的 .csv 或第一张表为数据的 .xlsx 文件。")


def load_table(raw=None, name=""):
    """首行作列名，不从上传文件名解析任何本机路径。"""
    if raw is None:
        name = "sim_project.csv"
        raw = (DATA / name).read_bytes()
    if not isinstance(raw, bytes) or not raw or len(raw) > LIMIT:
        raise ValueError("文件为空或大于 5 MiB。请只保留需要的表格。")
    header, rows = [], []
    try:
        for i, row in enumerate(_rows(raw, name), 1):
            if i > 5001 or len(row) > 80:
                raise ValueError("每张表最多接收 5000 行数据、80 列。")
            cells = [_cell(v, i) for v in row]
            if i == 1:
                header = cells
                if len(header) < 3 or not all(header) or any(len(k) > 100 for k in header):
                    raise ValueError("第一行至少需要三列，分别用于输入、目标和分组。列名需非空且不超过 100 字。")
                if len({k.casefold() for k in header}) != len(header):
                    raise ValueError("首行有重复列名。请先区分各列的含义或单位，再重新导入。")
                continue
            if not any(cells):
                continue
            if len(cells) != len(header):
                raise ValueError(f"第 {i} 行的列数和标题行不同，请检查逗号分隔符或引号。")
            rows.append([None if v in MISSING else v for v in cells])
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("表格解析失败，请检查分隔符、引号或工作簿格式后重新另存。") from exc
    if not rows:
        raise ValueError("没有可用数据。请将标题放在首行，记录从第二行开始。")
    df = pd.DataFrame(rows, columns=header)
    for col in header:
        values = df[col].dropna()
        if values.empty or values.str.match(r"^0\d+$").any():
            continue  # 001 之类的来源编号必须保留前导零
        try:
            numbers = pd.to_numeric(df[col], errors="raise")
        except ValueError:
            continue
        if not np.isfinite(numbers.dropna()).all():
            raise ValueError(f"「{col}」含无穷大或非法值，先核对原表。")
        df[col] = numbers
    return df


def _kind(series):
    return "num" if pd.api.types.is_numeric_dtype(series) else "cat"


def describe(df):
    """内容标识与列顺序、行顺序、CSV 编码无关，保留重复样本的次数。"""
    columns = [{"name": c, "kind": _kind(df[c]), "missing": int(df[c].isna().sum()),
                "unique": int(df[c].nunique())} for c in df.columns]
    for info in columns:
        series = df[info["name"]].dropna()
        if info["kind"] == "num" and len(series):
            info.update(min=float(series.min()), max=float(series.max()))
        elif info["kind"] == "cat" and info["unique"] <= 80:
            info["options"] = sorted(set(series.astype(str)))
    canonical = df.reindex(sorted(df.columns), axis=1)
    records = pd.util.hash_pandas_object(canonical, index=False).to_numpy()
    digest = hashlib.sha256(json.dumps(list(canonical.columns)).encode() + np.sort(records).tobytes())
    return {"rows": len(df), "columns": columns, "preview": json.loads(df.head(6).to_json(orient="values")),
            "id": digest.hexdigest()}


def contact_id(df):
    """保守判断是否接触过同表，允许换行列顺序、数值末位舍入和整数浮点互换。

    仅用于接触记录和识别模拟表。模型输入与实验结果仍用原值和 describe 的精确标识。
    """
    def canonical(v):
        if isinstance(v, str):
            return v  # 前导零等来源编号保留原样
        if pd.isna(v):
            return None
        return "0" if v == 0 else format(v, ".13g")

    cols = sorted(df.columns)
    digest = hashlib.sha256(json.dumps(cols, ensure_ascii=False).encode("utf-8"))
    rows = []
    for row in df[cols].itertuples(index=False, name=None):
        text = json.dumps([canonical(v) for v in row], ensure_ascii=False, separators=(",", ":"))
        rows.append(hashlib.sha256(text.encode("utf-8")).digest())
    for fingerprint in sorted(rows):
        digest.update(fingerprint)
    return digest.hexdigest()


def _params(model, params):
    given = tuning.normalize(model, params, wire=True)
    return {**_OLD.get(model, {}), **given}


def _numbers(series, name):
    vals = pd.to_numeric(series, errors="coerce").to_numpy(dtype=float)
    if not np.isfinite(vals).all() or np.any(np.abs(vals) > 1e12):
        raise ValueError(f"「{name}」应为有限数值，绝对值不超过 10¹²。请确认单位、空格和符号。")
    return vals


def _validate(df, cfg, external=None):
    if not isinstance(cfg, dict):
        raise ValueError("请先选择数据列和模型。")
    y, g, features, model = [cfg.get(k) for k in ("target", "group", "features", "model")]
    params = _params(model, cfg.get("params", {}))
    if not all(isinstance(k, str) and k in df for k in (y, g)) or y == g:
        raise ValueError("请分别选择目标列和来源分组列，两者不能相同。")
    if ID_COLUMN.search(y):
        raise ValueError("目标应是要预测的数值，请勿选择编号或来源字段。")
    if (not isinstance(features, list) or not 1 <= len(features) <= 20
            or not all(isinstance(k, str) and k in df for k in features) or len(set(features)) != len(features)):
        raise ValueError("请选择 1 至 20 个不同的输入列。数据源变更后请重新选择。")
    if y in features or g in features:
        raise ValueError("请从输入中去掉目标和分组列。它们分别是答案和区分来源的标记。")
    if len(df) < 6:
        raise ValueError("训练表至少需要 6 行数据和 3 个独立来源。")
    nums = [k for k in features if _kind(df[k]) == "num"]
    cats = [k for k in features if k not in nums]
    warnings = []
    mono = params.get("monotonic_cst")
    weights = (params.get("metric_params") or {}).get("w")
    for key, vector in (("monotonic_cst", mono), ("metric_params.w", weights)):
        if vector is not None and len(vector) != len(features):
            raise ValueError(f"{key} 要按所选的 {len(features)} 列顺序逐项填写。类别特征按原始列数计。")
    if mono is not None and any(v and col in cats for col, v in zip(features, mono)):
        raise ValueError("类别特征没有数值大小顺序，请将对应的 monotonic_cst 设为 0。")
    if cats and (mono is not None or weights is not None):
        warnings.append("向量按输入列顺序解释。每折只展开训练中见过的类别，同一类别列的各个编码沿用该列的值。")
    if params.get("warm_start"):
        warnings.append("为隔离各折，每折和每轮比较都从新模型开始，warm_start 不会沿用上一折的树。")
    if params.get("oob_score"):
        warnings.append("袋外分数在每折训练部分按行计算，不能代替按来源隔离的验证 R²。")
    if "p" in (params.get("metric_params") or {}):
        warnings.append("近邻的实际距离阶数以 metric_params 中的 p 为准。")
    for label, frame in (("训练表", df), ("外部表", external)):
        if frame is None:
            continue
        missing = [k for k in [y, g, *features] if k not in frame]
        if missing:
            raise ValueError(f"{label}缺少列「{missing[0]}」。请核对两张表的列名和单位。")
        if not len(frame) or frame[[y, g]].isna().any().any() or (frame[[y, g]].astype(str).apply(lambda s: s.str.strip()) == "").any().any():
            raise ValueError(f"{label}的目标或分组有缺失。请回查原始记录，不要给答案或来源做插补。")
        _numbers(frame[y], y)
        for k in nums:
            _numbers(frame[k].dropna(), k)
        empty_rows = frame[features].isna().all(axis=1)
        if empty_rows.any():
            warnings.append(f"{label}中有 {int(empty_rows.sum())} 行全部输入缺失，预测完全依赖插补。")
    if df[y].nunique() < 2:
        raise ValueError("训练目标没有变化，无法学习不同输入下的差别。")
    group_values = _groups(df[g])
    if group_values.nunique() < 3:
        raise ValueError("三折分组验证至少需要 3 个不同来源，请补充来源或检查分组列。")
    if group_values.nunique() == len(df):
        warnings.append("每行都是一个组，效果接近按行划分。请确认同源记录确实没有被拆开。")
    if external is not None:
        overlap = set(group_values) & set(_groups(external[g]))
        if overlap:
            raise ValueError(f"训练表与外部表有 {len(overlap)} 个重叠来源，如「{sorted(overlap)[0]}」。请换用独立来源。")
    for k in features:
        col = df[k]
        if ID_COLUMN.search(k):
            raise ValueError(f"「{k}」疑似编号、来源或说明字段。请从输入中移除，避免模型记住样本。")
        if col.isna().all():
            raise ValueError(f"「{k}」没有可用值，请去掉这一列。")
        if (_groups(col).equals(group_values) or _groups(col).equals(_groups(df[y]))
                or (k in nums and np.array_equal(col.to_numpy(dtype=float), _numbers(df[y], y)))):
            raise ValueError(f"「{k}」与目标或分组完全相同。请移除该列，以免泄漏。")
        if col.nunique() == 1:
            warnings.append(f"「{k}」仅有一个已知取值，不能区分样本。")
        if col.isna().any():
            warnings.append(f"「{k}」有 {int(col.isna().sum())} 个缺失，插补只参考对应训练行。")
        if k in cats:
            if col.nunique() > 80 or (len(df) >= 10 and col.nunique() > .85 * len(df)):
                raise ValueError(f"「{k}」类别过多。请排查编号、自由文本或数值混入单位。")
            if 0 < pd.to_numeric(col, errors="coerce").count() < col.count():
                warnings.append(f"「{k}」同时含文本和数字，按类别处理。请确认是否误带了单位。")
            if external is not None:
                unseen = set(external[k].dropna().astype(str)) - set(col.dropna().astype(str))
                if unseen:
                    warnings.append(f"外部表「{k}」有 {len(unseen)} 个新类别，相应独热编码全部为 0。")
        elif external is not None:
            values = _numbers(external[k].dropna(), k)
            count = ((values < col.min()) | (values > col.max())).sum()
            if count:
                warnings.append(f"外部表「{k}」有 {count} 行超出训练范围，属于外推。")
    if not any(df[k].nunique() > 1 for k in features):
        raise ValueError("所有输入均为常量，请至少选择一个随样本变化的特征。")
    duplicated = df.duplicated(subset=[g, *features, y]).sum()
    if duplicated:
        warnings.append(f"同组内有 {duplicated} 行输入与目标重复，请区分独立重复实验与重复转录。")
    return y, g, nums, cats, model, params, warnings


def _groups(series):
    # 数值编号 1 和 1.0 在不同文件里也不能分到训练与验证两边。
    return series.astype(str).str.strip().str.casefold().str.replace(r"^([+-]?\d+)\.0+$", r"\1", regex=True)


def _inputs(table, numeric, category):
    x = table[numeric + category].copy()
    for name in numeric:
        x[name] = x[name].astype(float)
    for name in category:
        x[name] = x[name].astype(str).where(x[name].notna(), np.nan).astype(object)
    return x


def _pipeline(numeric, category, estimator, order, train_x, train_y):
    # 始终克隆未训练的构造参数。即使打开暖启动，各折也不会共享已训练的树。
    model = clone(estimator)
    n = len(train_x)
    if getattr(model, "n_neighbors", 1) > n:
        raise ValueError(f"训练行只有 {n} 条，请调小 n_neighbors。")
    count = getattr(model, "max_samples", None)
    if type(count) is int and count > n:
        raise ValueError(f"训练行只有 {n} 条，max_samples 的整数值不能超过此数。")
    if getattr(model, "criterion", None) == "poisson" and (np.min(train_y) < 0 or np.max(train_y) <= 0):
        raise ValueError("poisson 要求每折的训练目标非负，并且至少有一个正值。")
    # 一棵树最多有 n 个非空叶节点，避免为无效的超大上限预分配空间。
    if (getattr(model, "max_leaf_nodes", None) or 0) > n:
        model.set_params(max_leaf_nodes=max(n, 2))

    def expand(vector):
        # 预处理的实际列顺序为数值列在前，类别列在后。众数插补不会引入新类别。
        lookup = dict(zip(order, vector, strict=True))
        return [lookup[c] for c in numeric] + [
            lookup[c] for c in category for _ in range(train_x[c].nunique())
        ]

    if getattr(model, "monotonic_cst", None) is not None:
        model.set_params(monotonic_cst=expand(model.monotonic_cst))
    options = getattr(model, "metric_params", None) or {}
    if "w" in options:
        model.set_params(metric_params={**options, "w": expand(options["w"])})
    # 预处理输出独立稠密矩阵，兼容正系数回归、全部求解器和树索引。copy_X=False 也不会改原表。
    prep = ColumnTransformer([
        ("numbers", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numeric),
        ("categories", make_pipeline(SimpleImputer(strategy="most_frequent"),
            OneHotEncoder(handle_unknown="ignore")), category),
    ], sparse_threshold=0)
    return make_pipeline(prep, model)


def _r2(actual, predicted):
    # 一组答案完全相同时总离差为零，保留未定义，避免误报为 0 或 1。
    if len(actual) < 2 or np.ptp(actual) == 0:
        return None
    score = float(r2_score(actual, predicted))
    if not np.isfinite(score):
        raise ValueError("R² 超出数值范围。请检查目标列的单位和变化幅度。")
    return score


def _evaluate(data, test, target, group, numeric, category, estimator, order, on_validation=None):
    """每一行只用未见过其来源的模型预测。外部测试时只训练一次。"""
    x, y = _inputs(data, numeric, category), data[target].to_numpy(dtype=float)
    groups = _groups(data[group])
    if test is None:
        # 每个来源仅在一折中验证。折间样本量可以不同。
        held, x_val = data, x
        splits = GroupKFold(n_splits=3).split(x, y, groups)
    else:
        if set(groups) & set(_groups(test[group])):
            raise ValueError("外部表含训练中出现过的来源。")
        held, x_val = test, _inputs(test, numeric, category)
        splits = [(np.arange(len(data)), np.arange(len(test)))]
    truth = held[target].to_numpy(dtype=float)
    predictions, baseline = np.empty(len(held)), np.empty(len(held))
    fold_id = np.empty(len(held), dtype=int)
    folds, train_actual, train_predicted = [], [], []
    for fold, (tr, va) in enumerate(splits, 1):
        # 先切分，再用本折训练部分学中位数、均值和类别。
        train_x, train_y = x.iloc[tr], y[tr]
        for name in train_x:
            if train_x[name].isna().all():
                raise ValueError(f"第 {fold} 折的「{name}」在训练部分全空，无法插补。请去掉这列或补原始数据。")
        try:
            pipe = _pipeline(numeric, category, estimator, order, train_x, train_y)
            pipe.fit(train_x, train_y)
        except ValueError as err:
            raise ValueError(f"第 {fold} 折无法训练，请检查参数与数据。{err}") from err
        valid_x = x_val.iloc[va]
        predictions[va] = pipe.predict(valid_x)
        fold_id[va] = fold
        # 与只猜本折训练均值的简单方法比较。
        baseline[va] = train_y.mean()
        train_actual.append(train_y)
        train_predicted.append(pipe.predict(train_x))
        folds.append(dict(fold=fold, train_n=len(tr), val_n=len(va),
                          mae=float(mean_absolute_error(truth[va], predictions[va])),
                          r2=_r2(truth[va], predictions[va]),
                          groups=sorted(set(held[group].iloc[va].astype(str)))))
        if hasattr(pipe[-1], "oob_score_"):
            oob = float(pipe[-1].oob_score_)
            folds[-1]["oob_r2"] = oob if np.isfinite(oob) else None
        if on_validation is not None:
            # 可选的置换分析只接收本折已拟合的模型和验证输入。
            on_validation(fold, pipe, va, valid_x)
    # 按记录汇总，每条验证记录只算一次。训练误差按每次参与训练的行加权。
    train_truth, train_pred = np.concatenate(train_actual), np.concatenate(train_predicted)
    scores = dict(mae=float(mean_absolute_error(truth, predictions)),
                  rmse=float(np.sqrt(mean_squared_error(truth, predictions))),
                  r2=_r2(truth, predictions), train_r2=_r2(train_truth, train_pred),
                  baseline_r2=_r2(truth, baseline),
                  train=float(mean_absolute_error(train_truth, train_pred)),
                  baseline=float(mean_absolute_error(truth, baseline)))
    rows = pd.DataFrame(dict(row=np.arange(1, len(held) + 1), group=held[group].astype(str).to_numpy(),
                             y=truth, pred=predictions, fold=fold_id))
    return scores, folds, rows


MODELS = {"linear": LinearRegression, "tree": DecisionTreeRegressor, "forest": RandomForestRegressor,
          "ridge": Ridge, "knn": KNeighborsRegressor}


def run(df, cfg, external=None):
    y, g, nums, cats, model, params, warnings = _validate(df, cfg, external)
    with threadpool_limits(limits=1), warning_log.catch_warnings(record=True) as notices:
        warning_log.simplefilter("always")
        scores, folds, rows = _evaluate(df, external, y, g, nums, cats, MODELS[model](**params), cfg["features"])
    if any(issubclass(w.category, ConvergenceWarning) for w in notices):
        warnings.append("部分训练未收敛。请增加 max_iter、调整 tol，或改用其他求解器核对。")
    if any("OOB" in str(w.message) for w in notices):
        warnings.append("部分训练行缺少袋外预测，请增加树数后再解读袋外指标。")
    if scores["r2"] is None:
        warnings.append("评估目标没有变化，R² 无定义，请看绝对误差。")
    if not all(math.isfinite(v) for v in scores.values() if v is not None):
        raise ValueError("误差计算超出数值范围，请检查目标列和单位。")
    return dict(**scores, folds=folds, points=rows.to_dict("records"), warnings=warnings)


def importance(df, cfg, repeats=5):
    """验证折内逐列置换，合并三折预测后计算 R² 下降。只在开发数据上调用。"""
    if type(repeats) is not int or not 1 <= repeats <= 10:
        raise ValueError("置换重复次数需为 1 至 10 的整数。")
    deadline = time.monotonic() + IMPORTANCE_SECONDS
    target, group, nums, cats, model, params, _ = _validate(df, cfg)
    features = nums + cats
    shuffled = np.empty((len(features), repeats, len(df)), dtype=float)

    def check_time():
        if time.monotonic() >= deadline:
            raise ValueError("置换分析用时较长，已停止并舍弃不完整的计算。请减少输入列或树的数量再试。")

    def permute_fold(fold, pipe, indices, valid_x):
        check_time()
        n = len(indices)
        # 用每次打乱后的完整验证折排成一批。其他列、行顺序和缺失位置保持原样。
        batch = pd.concat([valid_x] * repeats, ignore_index=True)
        batch_size = 1024 if model == "knn" else 10000
        for j, name in enumerate(features):
            # 只打乱当前原始列，缺失随该列一起移动。类别在这之后才经过独热编码。
            # 种子包含折号、列号和重复编号。不同折各自重排，增加重复次数不改变前几次结果。
            order = np.concatenate([np.random.default_rng([42, fold, j, r]).permutation(n)
                                    for r in range(repeats)])
            changed = batch.copy(deep=False)
            changed[name] = valid_x[name].to_numpy()[order]
            pieces = []
            for start in range(0, len(changed), batch_size):
                check_time()
                pieces.append(pipe.predict(changed.iloc[start:start + batch_size]))
            shuffled[j][:, indices] = np.concatenate(pieces).reshape(repeats, n)
        check_time()

    # 复用与普通验证完全相同的拟合和划分。每折只训练一次，置换时不重新估计任何参数。
    with threadpool_limits(limits=1):
        scores, _, rows = _evaluate(df, None, target, group, nums, cats, MODELS[model](**params), cfg["features"],
                                    on_validation=permute_fold)
    truth, original = rows["y"].to_numpy(), scores["r2"]
    if original is None:
        raise ValueError("目标没有变化，无法计算 R² 的下降。")
    items = []
    for name, predictions in zip(features, shuffled):
        values = [original - _r2(truth, pred) for pred in predictions]
        items.append(dict(feature=name, drop=float(np.mean(values)), sd=float(np.std(values, ddof=0)),
                          values=values))
    items.sort(key=lambda item: item["drop"], reverse=True)
    return dict(r2=original, repeats=repeats, items=items)


def predict(df, cfg, values):
    """固定一套配置，全表训练并预测用户填写的一行。距离只与实际同类完整行比较。"""
    y, _, nums, cats, model, params, warnings = _validate(df, cfg)
    if not isinstance(values, dict) or set(values) != set(nums + cats):
        raise ValueError("新记录需要逐项填写当前的全部输入列，不能填入目标或分组。")
    if params.get("n_neighbors", 1) > len(df):
        raise ValueError(f"只有 {len(df)} 行训练数据，请调小 n_neighbors。")
    x = _inputs(df, nums, cats)
    eligible = x.notna().all(axis=1).to_numpy(copy=True)
    candidate, distances = {}, np.zeros(len(x))
    for name in nums + cats:
        value = values[name]
        if not isinstance(value, str) or value.strip() in MISSING or len(value) > 512:
            raise ValueError(f"请填写「{name}」的实际值，不要用缺失标记。")
        value = value.strip()
        if name in cats:
            match = (x[name] == value).to_numpy(dtype=bool)
            if not match.any():
                raise ValueError(f"训练表未见过「{name}」的这个类别，请选择已有类别。")
            eligible &= match
            candidate[name] = value
            continue
        number = float(_numbers(pd.Series([value]), name)[0])
        lo, hi = x[name].min(), x[name].max()
        if not lo <= number <= hi:
            warnings.append(f"「{name}」超出训练范围 {lo:g} 至 {hi:g}，此处为外推，误差可能更大。")
        if hi > lo:
            distances = np.maximum(distances, np.abs(x[name].to_numpy() - number) / (hi - lo))
        else:
            eligible &= (x[name] == number).to_numpy(dtype=bool)
        candidate[name] = number
    if not eligible.any():
        warnings.append("没有类别和常量条件一致且各输入均已记录的训练行。单列在范围内也不能保证这个组合可靠。")
    else:
        nearest = int(np.argmin(np.where(eligible, distances, np.inf)))
        distance = distances[nearest]
        if distance > 1e-12:
            warnings.append(f"最近的同类完整训练记录是第 {nearest + 1} 行。各数值差除以各自训练极差后，"
                            f"其中最大值为 {distance:.1%}，这个距离不代表预测误差。")
        else:
            warnings.append(f"第 {nearest + 1} 行已有相同输入。这里是拟合已有条件，不能作为独立验证。")
    with threadpool_limits(limits=1):
        train_y = df[y].to_numpy(dtype=float)
        pipe = _pipeline(nums, cats, MODELS[model](**params), cfg["features"], x, train_y)
        pipe.fit(x, train_y)
        pred = float(pipe.predict(pd.DataFrame([candidate]))[0])
    if not math.isfinite(pred):
        raise ValueError("预测超出数值范围。请核对输入和单位。")
    return {"pred": pred, "warnings": warnings}


def script(df, cfg, external=False):
    """只拼入已约束的参数与 repr 序列化的列名，不读取上传表中的程序。"""
    y, g, nums, cats, model, params, _ = _validate(df, cfg)
    klass = MODELS[model].__name__
    module = {"linear": "linear_model", "tree": "tree", "forest": "ensemble",
              "ridge": "linear_model", "knn": "neighbors"}[model]
    kwargs = ", ".join(f"{k}={v!r}" for k, v in params.items())
    return f'''"""在解压后的目录运行 python reproduce.py。需要 numpy、pandas、scikit-learn。
内置 SIM 数据仅供教学。自带表需先核实目标定义、预测时可用性和来源独立性。
方法为{"使用训练表建模，再评估独立测试表" if external else "按来源分组的三折交叉验证"}。重复查看一张测试表后调参属于探索。
"""
from pathlib import Path
import json
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.{module} import {klass}
from threadpoolctl import threadpool_limits

# 第一步，读取导出的表。组名和类别原样保留，数值列在 _inputs 中再转换。
folder = Path(__file__).resolve().parent
def read_table(filename):
    return pd.read_csv(folder / filename, encoding="utf-8-sig", dtype=str,
                       keep_default_na=False, na_values=[""])

data = read_table("train.csv")
test = {"read_table('test.csv')" if external else "None"}
target = {y!r}
group = {g!r}
numeric = {nums!r}
category = {cats!r}
order = {cfg["features"]!r}  # 原始选择顺序，单调约束和距离权重都按此顺序输入。

# 第二步，修改一个参数，保持其他条件一致。请在开发表上调参。
model = {klass}({kwargs})

# 第三步，按来源验证，逐折拟合流水线。
{inspect.getsource(_groups)}

{inspect.getsource(_inputs)}

{inspect.getsource(_pipeline)}

{inspect.getsource(_r2)}

{inspect.getsource(_evaluate)}

# 第四步，保存逐行预测。row 为不含列名、从 1 开始的数据行号。
with threadpool_limits(limits=1):
    scores, folds, rows = _evaluate(data, test, target, group, numeric, category, model, order)
rows.to_csv(folder / "predictions.csv", index=False, encoding="utf-8-sig")
for part in folds:
    print("第", part["fold"], "折，训练行", part["train_n"], "验证行", part["val_n"], "MAE", part["mae"], "R²", part["r2"])
print("mae 平均绝对误差，rmse 均方根误差，r2 决定系数，train 训练 MAE，baseline 均值基准 MAE")
print("train_r2 合并各折训练记录的 R²，baseline_r2 逐折训练均值预测的 R²，null 表示答案无变化。")
print(json.dumps(scores, ensure_ascii=False, allow_nan=False))
'''
