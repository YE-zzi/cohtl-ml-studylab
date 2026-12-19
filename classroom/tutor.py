"""课堂 Python 子集。只解释列出的语法节点，不执行提交的源代码。"""
from __future__ import annotations

import ast
import math
import operator
import re
import warnings
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeRegressor
from threadpoolctl import threadpool_limits

from . import tuning


FEATURES = (
    "temperature_C", "biomass_fraction", "solids_wt_pct", "mix_C_dry_pct",
    "mix_H_dry_pct", "mix_N_dry_pct", "mix_ash_dry_pct", "time_min",
)
MODELS = {
    "LinearRegression": LinearRegression,
    "Ridge": Ridge,
    "KNeighborsRegressor": KNeighborsRegressor,
    "DecisionTreeRegressor": DecisionTreeRegressor,
    "RandomForestRegressor": RandomForestRegressor,
}
DEFAULTS = {
    "LinearRegression": {},
    "Ridge": dict(alpha=1.0),
    "KNeighborsRegressor": dict(n_neighbors=5, weights="uniform", p=2),
    "DecisionTreeRegressor": dict(max_depth=3, min_samples_leaf=1, random_state=42),
    "RandomForestRegressor": dict(n_estimators=30, max_depth=4, min_samples_leaf=1, random_state=42),
}
SHORT_NAMES = {"LinearRegression": "linear", "Ridge": "ridge", "KNeighborsRegressor": "knn",
               "DecisionTreeRegressor": "tree", "RandomForestRegressor": "forest"}
METRICS = {"mean_absolute_error": mean_absolute_error, "r2_score": r2_score,
           "root_mean_squared_error": root_mean_squared_error}
MODULES = {"numpy": "np", "pandas": "pd"}
ALLOWED_FROM = {
    "sklearn.linear_model": {"LinearRegression", "Ridge"},
    "sklearn.neighbors": {"KNeighborsRegressor"},
    "sklearn.tree": {"DecisionTreeRegressor"},
    "sklearn.ensemble": {"RandomForestRegressor"},
    "sklearn.metrics": set(METRICS),
}
NUMPY = {"mean": np.mean, "std": np.std, "abs": np.abs}
BUILTINS = {"len", "abs", "print", "round", *METRICS, *MODELS}
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
MAGNITUDE = 10 ** 12


def preamble() -> str:
    """与课堂相同的独立脚本前缀，后接已通过课堂校验的源代码。"""
    return f'''# 共水热液化模拟练习，只能用于方法学习。train.csv 包含整张模拟 A 表。
from functools import partial
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression as _LinearRegression, Ridge as _Ridge
from sklearn.neighbors import KNeighborsRegressor as _KNN
from sklearn.pipeline import make_pipeline as _make_pipeline
from sklearn.preprocessing import StandardScaler as _StandardScaler
from sklearn.tree import DecisionTreeRegressor as _Tree
from sklearn.ensemble import RandomForestRegressor as _Forest
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from threadpoolctl import threadpool_limits as _threadpool_limits

# 先按来源划分。每个体系留出编号 P4 的整篇模拟论文。
_threads = _threadpool_limits(limits=1)
np.set_printoptions(threshold=12, edgeitems=3)
pd.set_option("display.expand_frame_repr", False)
pd.set_option("display.max_columns", None)
_data = pd.read_csv(Path(__file__).resolve().with_name("train.csv"))
_is_valid = _data["paper_id"].str.endswith("-P4")
_cols = {list(FEATURES)!r}
train_data = _data.loc[~_is_valid, _cols].reset_index(drop=True).copy()
valid_data = _data.loc[_is_valid, _cols].reset_index(drop=True).copy()
train_y = _data.loc[~_is_valid, "yield_wt_pct"].to_numpy(dtype=float)
valid_y = _data.loc[_is_valid, "yield_wt_pct"].to_numpy(dtype=float)
# 缺失时间只用训练集估计。单列输入也要保留二维形状。
_median = train_data["time_min"].median()
for _frame in (train_data, valid_data):
    _frame["time_min"] = _frame["time_min"].fillna(_median)
train_X = train_data[["temperature_C"]].to_numpy(dtype=float)
valid_X = valid_data[["temperature_C"]].to_numpy(dtype=float)

# 匹配课堂默认值。下面写出的同名参数会替代默认值。
DecisionTreeRegressor = partial(_Tree, **{DEFAULTS["DecisionTreeRegressor"]!r})
RandomForestRegressor = partial(_Forest, **{DEFAULTS["RandomForestRegressor"]!r})

# 即便 copy_X=False 也只允许模型原地处理本次训练的副本。
class LinearRegression(_LinearRegression):
    def fit(self, X, y, **kwargs):
        return super().fit(np.array(X, dtype=float, order="C", copy=True), y.copy(), **kwargs)

    def predict(self, X):
        return super().predict(np.asarray(X, dtype=float))

# 岭回归和近邻回归在拟合时只用训练行学习各列的均值和标准差。
# 预测时流水线沿用相同的均值和标准差，再交给模型计算。
def Ridge(**params):
    return _make_pipeline(_StandardScaler(), _Ridge(**params))

def KNeighborsRegressor(**params):
    return _make_pipeline(_StandardScaler(), _KNN(**params))

# 你的练习
'''


def _allowed_import(node):
    """只核对语法并返回静态名称。这里不会载入模块或把模块对象交给学生代码。"""
    if isinstance(node, ast.Import):
        if any(item.name not in MODULES or item.asname != MODULES[item.name] for item in node.names):
            raise ValueError("请写 import numpy as np 或 import pandas as pd。课堂只支持这两种库简写。")
        return [item.asname for item in node.names]
    if node.level or node.module not in ALLOWED_FROM:
        raise ValueError("请从课堂的模型或指标模块导入，例如 from sklearn.linear_model import Ridge。")
    allowed = ALLOWED_FROM[node.module]
    if any(item.asname or item.name not in allowed for item in node.names):
        raise ValueError(f"{node.module} 只可直接导入 {'、'.join(sorted(allowed))}，请保留原名。")
    return [item.name for item in node.names]


def export_source(code: str) -> str:
    """为已通过 run(code) 的课堂代码生成独立脚本。按完整语句合并导入，支持跨行和分号。"""
    tree = _parse(code)
    body = []
    for node in tree.body:
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            _allowed_import(node)
        else:
            body.append(node)
    # 从已检查的语法节点重建代码，避免误删字符串中的 import 或同一行其他语句。
    clean = ast.unparse(ast.Module(body=body, type_ignores=[]))
    return (preamble()
            + "# 课堂的导入已合并到文件开头。此处重复导入模型会覆盖树的默认参数或岭回归、近邻的标准化。\n"
            + "# 以下代码按 Python 语法重新排版。原练习文件保留你写的注释和导入。\n"
            + clean + "\n")


@lru_cache(maxsize=1)
def _dataset():
    df = pd.read_csv(Path(__file__).resolve().parent.parent / "data" / "sim_project.csv")
    held = df["paper_id"].str.endswith("-P4")
    train, valid = (df.loc[mask].reset_index(drop=True) for mask in (~held, held))
    if len(train) != 216 or len(valid) != 72 or valid.paper_id.nunique() != 3:
        raise ValueError("模拟 A 表与课程不匹配，请检查 app/data/sim_project.csv。")
    median = float(train["time_min"].median())
    for part in (train, valid):
        part["time_min"] = part["time_min"].fillna(median)
    return train, valid, median


@dataclass
class _Cell:
    value: object
    role: str = ""  # 仅原始分区、特征列选择、原始标签带有训练权限
    columns: tuple = ()
    exposed: bool = False  # 数值取决于验证集标签，不能再用于猜测或设置参数
    # 跟练只跟踪实际数据流。来源和训练权限分离，切片绝不继承原始标签的训练权限。
    source: str = ""
    rows: range | int | None = None
    prediction_id: int | None = None
    guess_source: dict | None = None
    proof: dict | None = None  # 仅实际传入 print 时写入本次结果，不保存数组或代码


@dataclass
class _Model:
    name: str
    params: dict
    estimator: object
    columns: tuple = ()
    train_mae: float | None = None
    train_r2: float | None = None
    train_inputs: np.ndarray | None = None


def _distance_info(knn):
    """按拟合器实际采用的度量解释距离，metric_params.p 优先于顶层 p。"""
    metric, options = knn.effective_metric_, knn.effective_metric_params_
    powers = {"euclidean": 2, "l2": 2, "manhattan": 1, "l1": 1, "cityblock": 1}
    power = options.get("p", knn.p) if metric == "minkowski" else powers.get(metric)
    weights = options.get("w")
    if power is not None:
        middle = "乘以各列距离权重后" if weights is not None else ""
        formula = f"把每列差距取 {power:g} 次方，{middle}求和，再取总和的 1/{power:g} 次方。"
    else:
        formula = {
            "chebyshev": "取所有标准化差距中的最大值。",
            "cosine": "用 1 减去两组标准化输入的余弦相似度。零向量按模型实际距离处理。",
            "sqeuclidean": "把各列标准化差距平方后求和。",
            "canberra": "每列差距除以该列两个标准化值的绝对值之和，各列结果相加。两值都为零的列贡献为零。",
            "braycurtis": "将所有标准化差距相加，除以各列两个标准化值之和的绝对值的总和。",
            "hamming": "统计两条记录中标准化值不相同的列所占的比例。",
        }.get(metric, "距离由拟合后的近邻模型计算。")
    return dict(metric=metric, p=power, power=power, formula=formula,
                weight=None if weights is None else list(map(float, weights)))


def _trace(model, values, train_y):
    """在验证预测当下提取纯数值快照。之后重新拟合同一个对象不会改动旧记录。"""
    estimator, names = model.estimator, model.columns
    if model.name == "Ridge":
        scaler, ridge = estimator.steps[0][1], estimator.steps[1][1]
        z_values = scaler.transform(values)
        return [
            dict(kind="ridge", intercept=float(ridge.intercept_), terms=[
                dict(feature=feature, value=float(raw), mean=float(mu), scale=float(scale),
                     z=float(z), coef=float(coef))
                for feature, raw, mu, scale, z, coef in zip(
                    names, row, scaler.mean_, scaler.scale_, z_row, ridge.coef_, strict=True)
            ])
            for row, z_row in zip(values, z_values, strict=True)
        ]
    if model.name == "KNeighborsRegressor":
        scaler, knn = estimator.steps[0][1], estimator.steps[1][1]
        distances, indices = knn.kneighbors(scaler.transform(values), return_distance=True)
        if not np.isfinite(distances).all():
            raise ValueError("出现无穷距离，请把 metric 换成 euclidean 或降低 p 后再试。")
        info = _distance_info(knn)
        weights = np.ones_like(distances)
        if knn.weights == "distance":
            # 只要有零距离点，距离加权就只让这些完全重合的邻居平分权重。
            zero = distances == 0
            np.divide(1.0, distances, out=weights, where=~zero)
            exact = zero.any(axis=1)
            weights[exact] = zero[exact]
        weights /= weights.sum(axis=1, keepdims=True)
        return [
            dict(kind="knn", algorithm=knn._fit_method, distance_example=dict(
                **info, row=int(neighbors[-1])+1, distance=float(dist[-1]), terms=[
                    dict(feature=name, query=float(query), neighbor=float(other), scale=float(scale),
                         query_z=float((query-mu)/scale), neighbor_z=float((other-mu)/scale),
                         gap=float(abs(query-other)/scale))
                    for name, query, other, mu, scale in zip(names, raw, model.train_inputs[neighbors[-1]],
                                                            scaler.mean_, scaler.scale_, strict=True)
                ]), neighbors=[
                dict(row=int(i) + 1, distance=float(d), y=float(train_y[i]), weight=float(w))
                for i, d, w in zip(neighbors, dist, share, strict=True)
            ])
            for neighbors, dist, share, raw in zip(indices, distances, weights, values, strict=True)
        ]
    if model.name == "LinearRegression":
        return [
            dict(kind="linear", intercept=float(estimator.intercept_), terms=[
                dict(feature=feature, value=float(value), coef=float(coef))
                for feature, value, coef in zip(names, row, estimator.coef_, strict=True)
            ])
            for row in values
        ]
    if model.name == "RandomForestRegressor":
        votes = np.column_stack([tree.predict(values) for tree in estimator.estimators_])
        return [dict(kind="forest", votes=row.tolist()) for row in votes]
    tree = estimator.tree_
    paths = []
    for row in values:
        node, steps = 0, []
        while tree.children_left[node] != -1:
            feature = tree.feature[node]
            value = float(row[feature])
            threshold = float(tree.threshold[node])
            # sklearn 先把输入转换为 float32，再与树中保存的双精度阈值比较。
            left = float(np.float32(value)) <= threshold
            steps.append(dict(feature=names[feature], value=value, threshold=threshold,
                              left=left, n=int(tree.n_node_samples[node])))
            node = tree.children_left[node] if left else tree.children_right[node]
        paths.append(dict(kind="tree", steps=steps, leaf_n=int(tree.n_node_samples[node]),
                          leaf_value=float(tree.value[node, 0, 0]), criterion=estimator.criterion,
                          constrained=any(estimator.monotonic_cst or [])))
    return paths


def _number(val, exposed=False):
    if isinstance(val, np.generic):
        val = val.item()
    if isinstance(val, np.ndarray):
        if not val.size:
            raise ValueError("这个切片没有数据。可试 train_y[:3]。")
        ok = np.isfinite(val).all() and np.max(np.abs(val)) <= MAGNITUDE
    elif type(val) in (int, float):
        ok = abs(val) <= MAGNITUDE and math.isfinite(val)
    else:
        raise ValueError("这里需要数字或数值数组。可试 3.5 或 train_y。")
    if not ok:
        raise ValueError("数值过大或不是有限数，课堂只处理绝对值不超过 1e12 的数。")
    return _Cell(val, exposed=exposed)


def _numeric(cell):
    if type(cell.value) not in (int, float, np.ndarray):
        raise ValueError("运算需要数字或数组。可试 train_y.mean() 或 abs(valid_y - 35)。")
    return cell.value


def _integer(cell, label, lower, upper):
    if type(cell.value) is not int or not lower <= cell.value <= upper:
        raise ValueError(f"{label} 需要 {lower} 到 {upper} 之间的整数，去掉引号和小数点。")
    if cell.exposed:
        raise ValueError("这里的数值来自验证答案。请用预先选定的整数，避免泄漏。")
    return cell.value


def _literal_number(node):
    sign = 1
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        sign, node = (-1 if isinstance(node.op, ast.USub) else 1), node.operand
    if not isinstance(node, ast.Constant) or type(node.value) not in (int, float):
        raise ValueError("参数列表和字典内部只能直接写数字，不能填函数或变量。")
    return _number(sign * node.value).value


def _literal_vector(node):
    if not isinstance(node, ast.List) or not 1 <= len(node.elts) <= 20:
        raise ValueError("用方括号写 1 到 20 个数字，例如 [1, 0, -1]。")
    return [_literal_number(element) for element in node.elts]


def _distance_options(node):
    if len(node.keys) > 2:
        raise ValueError("metric_params 字典只支持 p 和 w。")
    options = {}
    for k, v in zip(node.keys, node.values, strict=True):
        if not isinstance(k, ast.Constant) or k.value not in ("p", "w") or k.value in options:
            raise ValueError("metric_params 的键只能是 'p' 或 'w'，不能重复。")
        options[k.value] = _literal_number(v) if k.value == "p" else _literal_vector(v)
    return options


def _check_inputs(model, n_rows, n_cols):
    p = model.params
    if p.get("n_neighbors", 1) > n_rows:
        raise ValueError(f"只有 {n_rows} 条训练记录，n_neighbors 请填 1–{n_rows}。")
    if type(p.get("max_samples")) is int and p["max_samples"] > n_rows:
        raise ValueError(f"每棵树抽取的条数不能超过 {n_rows} 条训练记录。请减小 max_samples。")
    for label, values in (("monotonic_cst", p.get("monotonic_cst")),
                          ("metric_params.w", (p.get("metric_params") or {}).get("w"))):
        if values is not None and len(values) != n_cols:
            raise ValueError(f"选了 {n_cols} 列输入，{label} 也需要按相同顺序填写 {n_cols} 个值。")


def _wire(params):
    return {key: "int:1" if key in ("max_features", "max_samples") and type(value) is int and value == 1
            else value for key, value in params.items()}


def _arguments(args, n, example):
    if len(args) != n:
        raise ValueError(f"这里需要 {n} 个参数。可试 {example}。")


class _Lesson:
    def __init__(self):
        self.train, self.valid, self.median = _dataset()
        self.env = {}
        self.word_values = {}
        self.line = 1
        for part, frame in (("train", self.train), ("valid", self.valid)):
            self.env[part + "_X"] = _Cell(
                frame[["temperature_C"]].to_numpy(dtype=float), part + "_X", ("temperature_C",),
                source=part + "_X", rows=range(len(frame)))
            self.env[part + "_y"] = _Cell(
                frame["yield_wt_pct"].to_numpy(dtype=float), part + "_y", exposed=part == "valid",
                source=part + "_y", rows=range(len(frame)))
            self.env[part + "_data"] = _Cell(frame[list(FEATURES)], part + "_data")
        self.fixed = set(self.env) | BUILTINS | set(MODULES.values())
        self.imports = []
        self.imported = set()
        self.calls = []
        self.lines = []
        self.notes = []
        self.prediction = None
        self.prediction_id = None
        self.printed = []
        self.one_error = None
        self.model_count = self.fit_count = self.tree_count = self.predict_count = 0
        self.time_used = False

    def statement(self, node):
        self.line = node.lineno
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name in self.fixed or name.startswith("_") or len(name) > 48:
                raise ValueError(f"“{name}”是预置名称、保留名称或太长。请另起变量名，例如 depth = 3。")
            cell = self.read(node.value)
            if cell is None:
                raise ValueError("print 只显示结果。先写 guess = 35，另起一行写 print(guess)。")
            if name == "guess":
                if type(cell.value) not in (int, float):
                    raise ValueError("guess 需要一个数字。可试 guess = train_y.mean()。")
                if cell.exposed:
                    raise ValueError("用验证答案计算 guess 会泄漏。可试 guess = train_y.mean()。")
                # 单独标记这次赋值，避免把来源变量也当成 guess。
                source = cell.guess_source or {"source": "number"}
                cell = _Cell(cell.value, "guess", guess_source=source,
                             proof=dict(kind="guess", value=cell.value, **source))
            self.env[name] = cell
            self.remember(node.targets[0], cell)
        elif isinstance(node, ast.Expr):
            self.read(node.value)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            self.imported.update(_allowed_import(node))
            self.imports.append(ast.unparse(node))
        else:
            raise ValueError("课堂支持逐行赋值和调用。先试 depth = 3，再写 print(depth)。")

    def remember(self, node, cell):
        """只摘取可展示的数值、形状或模型名。位置使用 AST 的行号与 UTF-8 字节偏移。"""
        if cell is None:
            return
        value = cell.value
        if isinstance(value, _Model):
            label = value.name
        elif isinstance(value, (pd.DataFrame, pd.Series, np.ndarray)):
            label = (f"{len(value)} 行 × {value.shape[1]} 列" if value.ndim == 2
                     else f"{value.size} 个数")
        elif type(value) in (int, float):
            label = f"{value:.10g}"
        elif isinstance(value, list):
            label = f"{len(value)} 项"
        else:
            return
        if isinstance(node, ast.Call):
            node = node.func
        if isinstance(node, ast.Attribute):
            line, offset = node.end_lineno, node.end_col_offset - len(node.attr.encode("utf-8"))
        elif isinstance(node, ast.Subscript):
            line, offset = node.slice.lineno, node.slice.col_offset
        elif isinstance(node, ast.Name):
            line, offset = node.lineno, node.col_offset
        else:
            return
        self.word_values[f"{line}.{offset}"] = label

    def read(self, node):
        original = self.line
        self.line = getattr(node, "lineno", original)
        result = self._read(node)
        self.remember(node, result)
        self.line = original
        return result

    def _read(self, node):
        if isinstance(node, ast.Name):
            if node.id not in self.env:
                raise ValueError(f"还不认识变量 “{node.id}”。检查大小写和先后顺序，例如先写 guess = 35。")
            return self.env[node.id]
        if isinstance(node, ast.Constant):
            if node.value is None or type(node.value) is bool:
                return _Cell(node.value)
            if type(node.value) is str and len(node.value) <= 120:
                if any(0xD800 <= ord(c) <= 0xDFFF for c in node.value):
                    raise ValueError("打印文字含无效字符。可试 print('误差', 3)。")
                return _Cell(node.value)
            return _number(node.value)
        if isinstance(node, ast.Dict):
            return _Cell(_distance_options(node))
        if isinstance(node, ast.List):
            if node.elts and not any(isinstance(v, ast.Constant) and type(v.value) is str for v in node.elts):
                return _Cell(_literal_vector(node), "numeric_option")
            if not (1 <= len(node.elts) <= len(FEATURES)) or not all(
                isinstance(v, ast.Constant) and type(v.value) is str for v in node.elts
            ):
                raise ValueError("这里要列出 1 到 8 个列名，例如 ['temperature_C', 'biomass_fraction']。")
            cols = [v.value for v in node.elts]
            if any(c not in FEATURES for c in cols):
                raise ValueError("请只选预测前已知的数值特征。可用列为 " + "、".join(FEATURES) + "。")
            if len(set(cols)) != len(cols):
                raise ValueError("同一特征只选一次。可试 ['temperature_C', 'biomass_fraction']。")
            return _Cell(cols)
        if isinstance(node, ast.Subscript):
            return self.subscript(self.required(node.value), node.slice)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            arg = self.required(node.operand)
            value = _numeric(arg)
            return _number(-value if isinstance(node.op, ast.USub) else value, arg.exposed)
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            a, b = self.required(node.left), self.required(node.right)
            x, y = _numeric(a), _numeric(b)
            if isinstance(x, np.ndarray) and isinstance(y, np.ndarray) and x.shape != y.shape:
                raise ValueError("两组数形状不同。请把同一分区的预测与答案配对，例如 valid_y - pred。")
            if isinstance(node.op, ast.Div) and np.any(y == 0):
                raise ValueError("除数不能为 0。请检查分母，例如 1 / 2。")
            result = _number(OPS[type(node.op)](x, y), a.exposed or b.exposed)
            if isinstance(node.op, (ast.Add, ast.Sub)):
                self.track_sum(node, a, b, result)
            return result
        if isinstance(node, ast.Call):
            return self.call(node)
        raise ValueError("课堂暂不支持这个写法。可用 +、-、*、/ 或写 print(train_y.mean())。")

    def required(self, node):
        value = self.read(node)
        if value is None:
            raise ValueError("print 只负责显示。请把数字或变量直接放进表达式。")
        return value

    @staticmethod
    def track_sum(node, a, b, result):
        """只延续有明确意义的加减，不把中间答案带入后续无关表达式。"""
        adding = isinstance(node.op, ast.Add)
        if a.proof and b.proof and a.proof["kind"] == b.proof["kind"] == "len":
            result.proof = dict(kind="len_add" if adding else "len_sub",
                                left=a.proof["part"], right=b.proof["part"], value=result.value)
        # 基数来自读入的另一个变量。不能仅凭最后的数字倒推执行过 +3 或 -3。
        if type(result.value) in (int, float) and not result.exposed:
            for operand, base, term in ((node.left, a, b), (node.right, b, a)):
                if not adding and operand is node.right:
                    break
                if (isinstance(operand, ast.Name) and operand.id != "guess"
                        and abs(term.value) == 3):
                    result.guess_source = dict(source="shift", base=base.value,
                                               offset=term.value if adding else -term.value)
                    break
        if adding:
            return
        actual, other = (a, b) if a.source == "valid_y" else (b, a)
        if actual.source != "valid_y":
            return
        if type(actual.rows) is int and other.role == "guess":
            result.role = "difference"
            result.proof = dict(kind="difference", index=actual.rows, actual=actual.value,
                                guess=other.value, reverse=other is a, value=result.value, **other.guess_source)
        elif other.source == "pred" and actual.rows == other.rows:
            # 两侧必须逐行对齐。切片长度相等不代表它们来自同一批记录。
            result.source, result.rows = "residual", actual.rows
            result.prediction_id = other.prediction_id

    def subscript(self, base, key):
        if base.role in ("train_data", "valid_data"):
            cols = self.required(key).value
            if not isinstance(cols, list) or any(c not in FEATURES for c in cols):
                raise ValueError("选列需要两层方括号，例如 train_data[['temperature_C']]。")
            self.time_used |= "time_min" in cols
            return _Cell(base.value[cols], base.role.replace("_data", "_X"), tuple(cols))
        array = base.value
        if not isinstance(array, np.ndarray):
            raise ValueError("请对数组按位置取值，例如 valid_y[0] 或 train_X[0, 0]。")
        keys = key.elts if isinstance(key, ast.Tuple) else [key]
        if not 1 <= len(keys) <= array.ndim:
            raise ValueError("下标个数不对。产率用 valid_y[0]，二维输入用 valid_X[0, 0]。")
        indexes = []
        for i, k in enumerate(keys):
            if isinstance(k, ast.Slice):
                specs = [_integer(self.required(n), "切片位置", -999, 999) if n else None
                         for n in (k.lower, k.upper, k.step)]
                if specs[-1] == 0:
                    raise ValueError("切片步长不能为 0。可试 train_y[:3]。")
                indexes.append(slice(*specs))
            else:
                size = array.shape[i]
                indexes.append(_integer(self.required(k), "下标（从 0 开始）", -size, size - 1))
        result = _number(array[tuple(indexes)], base.exposed)
        if base.rows is not None:
            # range 的切片保持原始行号。X[i][0] 的第二次下标只选列。
            result.rows = base.rows[indexes[0]] if isinstance(base.rows, range) else base.rows
            result.source, result.prediction_id = base.source, base.prediction_id
            if type(result.rows) is int and type(result.value) in (int, float):
                if result.source in ("train_y", "valid_y", "train_X", "valid_X", "pred", "pred_error"):
                    result.proof = dict(kind=result.source, index=result.rows, value=result.value)
            elif (result.source == "pred" and isinstance(result.rows, range)
                  and result.rows == range(len(result.rows))):
                result.proof = dict(kind="pred_slice", n=len(result.rows))
        return result

    def record_error(self, cell, printed):
        # 显示最后一次真正打印的单条误差。若都未打印，保留最后一次计算供提示使用。
        if printed or not (self.one_error and self.one_error["printed"]):
            p = cell.proof
            self.one_error = dict(index=p["index"], actual=p["actual"], guess=p["guess"],
                                  delta=p["value"], printed=printed)

    def absolute(self, arg, operation):
        result = _number(operation(_numeric(arg)), arg.exposed)
        if arg.role == "difference":
            result.role = "absolute_error"
            result.proof = dict(arg.proof, kind="absolute_error", value=result.value)
            self.record_error(result, False)
        elif arg.source == "residual":
            result.source, result.rows = "pred_error", arg.rows
            result.prediction_id = arg.prediction_id
            if type(arg.rows) is int:
                result.proof = dict(kind="pred_error", index=arg.rows, value=result.value)
        return result

    @staticmethod
    def mean_result(arg, value):
        result = _number(value, arg.exposed)
        if isinstance(arg.rows, range) and arg.rows == range(len(arg.rows)):
            n = len(arg.rows)
            if arg.source == "train_y":
                result.guess_source = dict(source="mean", n=n)
            elif arg.source == "pred_error":
                result.proof = dict(kind="manual_mae", n=n, value=result.value)
                result.prediction_id = arg.prediction_id
        return result

    def library_call(self, node):
        alias, name = node.func.value.id, node.func.attr
        if alias not in self.imported:
            example = "import numpy as np" if alias == "np" else "import pandas as pd"
            raise ValueError(f"先在上方写 {example}，再调用 {alias}。")
        if node.keywords or len(node.args) != 1:
            raise ValueError("这里仅接受一个位置参数，例如 np.mean(train_y) 或 pd.Series(train_y)。")
        if alias == "np" and name not in NUMPY:
            raise ValueError("课堂的 NumPy 支持 np.mean、np.std 和 np.abs。")
        if alias == "pd" and name != "Series":
            raise ValueError("课堂的 pandas 支持 pd.Series(train_y).describe()。")
        arg = self.required(node.args[0])
        self.calls.append(f"{alias}.{name}")
        if alias == "np":
            # 变换后的数组不能直接用于 fit；涉及验证答案的标记也必须随计算传递。
            if name == "abs":
                return self.absolute(arg, NUMPY[name])
            if name == "mean":
                return self.mean_result(arg, NUMPY[name](_numeric(arg)))
            return _number(NUMPY[name](_numeric(arg)), arg.exposed)
        if not isinstance(arg.value, np.ndarray) or arg.value.ndim != 1:
            raise ValueError("pd.Series 需要一维数组，例如 pd.Series(train_y)。")
        return _Cell(pd.Series(arg.value, copy=True), "series", exposed=arg.exposed)

    def call(self, node):
        if isinstance(node.func, ast.Name):
            name, receiver = node.func.id, None
            if name not in BUILTINS:
                raise ValueError(f"暂不支持调用 {name}。可试 print(train_y.mean()) 或 model = LinearRegression()。")
        elif (isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name)
              and node.func.value.id in ("np", "pd")):
            return self.library_call(node)
        elif isinstance(node.func, ast.Attribute) and node.func.attr in ("mean", "fit", "predict", "head", "describe"):
            name, receiver = node.func.attr, self.required(node.func.value)
        else:
            raise ValueError("课堂支持 .head()、.describe()、.mean()、.fit() 和 .predict()。可试 train_data.head(5)。")
        if name in MODELS:
            if node.args:
                raise ValueError("模型参数请写清名称，例如 DecisionTreeRegressor(max_depth=3)。")
            params = DEFAULTS[name].copy()
            short = SHORT_NAMES[name]
            supported = tuning.KEYS[short]
            lines = {}
            for kw in node.keywords:
                model_line, self.line = self.line, kw.lineno
                if kw.arg not in supported:
                    options = "、".join(supported)
                    raise ValueError(f"无法识别参数 {kw.arg or '**'}。这个模型支持的参数为 {options}。")
                if kw.arg in lines:
                    raise ValueError(f"参数 {kw.arg} 重复，请只留下一个值。")
                lines[kw.arg] = kw.lineno
                cell = self.required(kw.value)
                if cell.exposed:
                    raise ValueError("请先设定参数，不能用验证答案计算参数。")
                if cell.value is not None and type(cell.value) not in (int, float, str, bool, dict, list):
                    raise ValueError(f"{kw.arg} 请填写参数值，不能传入数据表、模型或数组对象。")
                params[kw.arg] = cell.value
                self.line = model_line
            try:
                params = tuning.normalize(short, params, wire=False)
            except ValueError as err:
                self.line = next((line for key, line in lines.items() if str(err).startswith(key)), self.line)
                raise
            self.model_count += 1
            if self.model_count > 4:
                raise ValueError("一次最多创建 4 个模型。建议每轮只改一个参数。")
            self.calls.append(name)
            estimator = MODELS[name](**params)
            if name in ("Ridge", "KNeighborsRegressor"):
                estimator = make_pipeline(StandardScaler(), estimator)
            return _Cell(_Model(name, params, estimator))
        if node.keywords or len(node.args) > 10:
            raise ValueError("这里按顺序传入参数，最多 10 项。可试 print('误差', mae)。")
        args = [self.required(arg) for arg in node.args]
        self.calls.append(name)
        if name == "print":
            self.display(args)
            return None
        if name == "head":
            if not isinstance(receiver.value, pd.DataFrame) or len(args) > 1:
                raise ValueError("head 用于预览数据表，例如 train_data.head(5)。")
            n = _integer(args[0], "预览行数", 1, 10) if args else 5
            return _Cell(receiver.value.head(n), exposed=receiver.exposed)
        if name == "describe":
            _arguments(args, 0, "pd.Series(train_y).describe()")
            if receiver.role != "series":
                raise ValueError("请把要统计的一列先交给 pd.Series，例如 pd.Series(train_y).describe()。")
            return _Cell(receiver.value.describe(), "description", exposed=receiver.exposed)
        if name == "mean":
            _arguments(args, 0, "train_y.mean()")
            if not isinstance(receiver.value, np.ndarray):
                raise ValueError("请对数组求平均值，例如 train_y.mean()。")
            return self.mean_result(receiver, receiver.value.mean())
        if name in ("fit", "predict"):
            return self.model_action(receiver, name, args)
        if name in METRICS:
            _arguments(args, 2, f"{name}(valid_y, pred)")
            a, b = args
            if a.role not in ("train_y", "valid_y") or b.role != a.role[:-1] + "pred":
                hint = "常数猜测用 abs(valid_y - guess).mean()。" if name == "mean_absolute_error" else ""
                raise ValueError(f"请把同组答案和预测配对，例如 {name}(valid_y, pred)。{hint}")
            result = _number(METRICS[name](a.value, b.value), a.exposed)
            if a.role == "valid_y":
                result.proof = dict(kind=name, value=result.value)
                result.prediction_id = b.prediction_id
            return result
        if name == "round":
            if len(args) not in (1, 2) or type(args[0].value) not in (int, float):
                raise ValueError("round 对一个数取整或保留小数。可试 round(train_y.mean(), 2)。")
            digits = _integer(args[1], "保留位数", 0, 12) if len(args) == 2 else None
            result = _number(round(args[0].value, digits), args[0].exposed)
            result.proof, result.prediction_id = args[0].proof, args[0].prediction_id
            result.guess_source = args[0].guess_source
            if args[0].role == "absolute_error":
                result.role = args[0].role
            return result
        _arguments(args, 1, f"{name}(train_y)")
        arg = args[0]
        if name == "abs":
            return self.absolute(arg, abs)
        if name == "len" and isinstance(arg.value, (np.ndarray, pd.DataFrame, list)):
            result = _number(len(arg.value))
            if arg.role in ("train_y", "valid_y"):
                result.proof = dict(kind="len", part=arg.role[:-2], value=result.value)
            return result
        raise ValueError("len 用来数行数或列名个数，例如 len(train_y)。")

    def model_action(self, receiver, name, args):
        model = receiver.value
        if not isinstance(model, _Model):
            raise ValueError("先创建模型，例如 model = LinearRegression()，再写 model.fit(train_X, train_y)。")
        if name == "fit":
            _arguments(args, 2, "model.fit(train_X, train_y)")
            x, y = args
            if x.role != "train_X" or y.role != "train_y":
                raise ValueError("训练只用训练输入和训练答案，不能混入验证集。可试 model.fit(train_X, train_y)。")
            self.fit_count += 1
            self.tree_count += model.params.get("n_estimators", 1 if "Tree" in model.name else 0)
            if self.fit_count > 4 or self.tree_count > 1000:
                raise ValueError("一轮最多训练 4 次，累计最多 1000 棵树。请减少训练次数或树的数量。")
            p = model.params
            _check_inputs(model, len(y.value), len(x.columns))
            if p.get("warm_start") and model.columns and model.columns != x.columns:
                raise ValueError("warm_start=True 会复用旧树。更换输入列时请重新创建模型。")
            if p.get("copy_X") is False:
                self.notes.append("copy_X=False 允许算法原地处理输入。课堂为本次训练单独提供了副本。")
            if ((model.name in ("DecisionTreeRegressor", "RandomForestRegressor")
                 or p.get("solver") in ("sag", "saga")) and p.get("random_state") is None):
                self.notes.append("random_state=None 使用本轮随机状态。不同轮次的结果可能有差异。")
            if "p" in (p.get("metric_params") or {}):
                self.notes.append("近邻距离使用 metric_params 中的 p，优先于外层的 p。")
            values = np.asarray(x.value, dtype=float)
            # 允许 copy_X=False，但训练不能改写预置输入或下一次预测所需的原值。
            with warnings.catch_warnings(record=True) as recorded:
                warnings.simplefilter("always")
                model.estimator.fit(values.copy(), y.value.copy())
            if hasattr(model.estimator, "oob_score_"):
                oob = float(model.estimator.oob_score_)
                if np.isfinite(oob):
                    self.notes.append(f"第 {self.fit_count} 次训练的袋外 R² 为 {oob:.4f}。袋外结果只用未抽到该样本的树估算。")
            for warning in recorded:
                if issubclass(warning.category, ConvergenceWarning):
                    self.notes.append("迭代没有收敛，试着增加 max_iter 或放宽 tol，再核对分数。")
                elif "OOB scores" in str(warning.message):
                    self.notes.append("部分训练记录没有袋外预测。树较少时，袋外分数不稳定。")
                elif "warm-start" in str(warning.message).lower():
                    self.notes.append("树数没有增加，warm_start 沿用上次训练的树。")
                elif "ill-conditioned" in str(warning.message).lower():
                    self.notes.append("输入列可能高度相关，系数不稳定。可尝试调大 alpha。")
            model.columns = x.columns
            model.train_inputs = values.copy() if model.name == "KNeighborsRegressor" else None
            if model.name == "KNeighborsRegressor" and p.get("n_neighbors") == 1:
                features, groups = np.unique(values, axis=0, return_inverse=True)
                for group in range(len(features)):
                    answers = y.value[groups.reshape(-1) == group]
                    if len(answers) > 1 and np.ptp(answers) > 0:
                        self.notes.append(
                            f"{len(values)} 条训练记录只有 {len(features)} 种不同输入。例如有 {len(answers)} 条的条件完全相同，"
                            f"油产率却从 {answers.min():.3f} 到 {answers.max():.3f}。只取一个邻居时，"
                            "模型无法靠这些条件区分它们，训练 R² 也可能低于 1。"
                        )
                        break
            fitted = model.estimator.predict(values)
            model.train_mae = float(mean_absolute_error(y.value, fitted))
            model.train_r2 = float(r2_score(y.value, fitted))
            return receiver
        _arguments(args, 1, "model.predict(valid_X)")
        if not model.columns:
            raise ValueError("模型还没训练。先写 model.fit(train_X, train_y)，再调用 predict。")
        x = args[0]
        if x.role not in ("train_X", "valid_X"):
            raise ValueError("预测要传入特征，不传答案。可试 pred = model.predict(valid_X)。")
        if model.columns != x.columns:
            raise ValueError(f"训练和预测必须用相同列、相同顺序。请按训练列 {list(model.columns)} 选择验证输入。")
        self.predict_count += 1
        if self.predict_count > 8:
            raise ValueError("一次最多预测 8 次。请保留一组训练预测和一组验证预测。")
        values = np.asarray(x.value, dtype=float)
        pred = model.estimator.predict(values)
        if x.role == "valid_X":
            self.prediction = (model.name, model.params, model.columns, model.train_mae,
                               model.train_r2, pred, _trace(model, values, self.env["train_y"].value))
            self.prediction_id = self.predict_count
            return _Cell(pred, "valid_pred", source="pred", rows=range(len(pred)),
                         prediction_id=self.prediction_id)
        return _Cell(pred, x.role[:-1] + "pred")

    def display(self, args):
        def render(v):
            if isinstance(v, np.ndarray):
                return np.array2string(v, threshold=12, edgeitems=3)
            if isinstance(v, pd.DataFrame):
                if len(v) <= 10:
                    return v.to_string()
                return v.head(4).to_string(index=False) + f"\n… 共 {len(v)} 行"
            if isinstance(v, _Model):
                return str(v.estimator)
            return str(v)
        line = " ".join(render(a.value) for a in args)
        if len(self.lines) >= 32 or sum(map(len, self.lines)) + len(line) > 4000:
            raise ValueError("打印内容过多。可用 print(valid_y[:3]) 只看前 3 行。")
        self.lines.append(line)
        for cell in args:
            if cell.proof:
                self.printed.append((cell.prediction_id, cell.proof))
            if cell.role == "absolute_error":
                self.record_error(cell, True)

    def summary(self):
        train_y, valid_y = self.env["train_y"].value, self.env["valid_y"].value
        mean_pred = np.full_like(valid_y, train_y.mean())
        result = dict(
            mode="number", model=None, params={}, features=[], mae=None, train=None, one_error=self.one_error,
            baseline=float(mean_absolute_error(valid_y, mean_pred)), points=[], calls=self.calls, imports=self.imports,
            r2=None, train_r2=None, baseline_r2=float(r2_score(valid_y, mean_pred)),
            values={k: v.value for k, v in self.env.items() if type(v.value) in (int, float)},
        )
        pred = None
        if self.prediction is not None:
            name, params, cols, training, training_r2, pred, trace = self.prediction
            result.update(mode="model", model=name, params=params, features=list(cols),
                          selected_inputs=self.valid[list(cols)].to_numpy(dtype=float).tolist(),
                          train=training, train_r2=training_r2, trace=trace)
        elif "guess" in self.env:
            guess = self.env["guess"].value
            pred = np.full_like(valid_y, guess)
            result.update(mode="constant", train=float(np.abs(train_y - guess).mean()),
                          train_r2=float(r2_score(train_y, np.full_like(train_y, guess))))
        if pred is not None:
            result["mae"] = float(mean_absolute_error(valid_y, pred))
            result["r2"] = float(r2_score(valid_y, pred))
            result["points"] = [
                dict(row=row.record_id, y=float(row.yield_wt_pct), pred=float(p),
                     group=row.paper_id, temp=float(row.temperature_C))
                for row, p in zip(self.valid.itertuples(index=False), pred, strict=True)
            ]
        if self.time_used:
            self.lines.append(f"停留时间的缺失值已用训练集的中位数 {self.median:g} 分钟填补，验证集沿用同一数值。")
        result["wordValues"] = self.word_values
        # 分数和页面展示的那一次验证预测对应，避免用另一个模型的打印结果交差。
        result["proof"] = [p for key, p in self.printed if key is None or key == self.prediction_id]
        result["wire_params"] = _wire(result["params"])
        result["notes"] = list(dict.fromkeys(self.notes))
        result["stdout"] = "\n".join(self.lines)
        return result


def _parse(code):
    if type(code) is not str or len(code) > 6000 or len(code.splitlines()) > 120:
        raise ValueError("第 1 行 · 一次最多 6000 个字符、120 行。请拆成几次小练习。")
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, RecursionError, UnicodeError) as err:
        line = getattr(err, "lineno", 1) or 1
        # 仅在补一个逗号足以恢复整段语法时，指出相邻两个参数之间的位置。
        if isinstance(err, SyntaxError):
            pattern = r"""\b([a-zA-Z_]\w*)\s*=\s*(?:[+-]?[\d.]+(?:[eE][+-]?\d+)?|True|False|None|["'][\w.]+["'])(\s+)([a-zA-Z_]\w*)\s*="""
            for match in re.finditer(pattern, code):
                at = match.start(2)
                if code.count("\n", 0, at) + 1 != line:
                    continue
                try:
                    ast.parse(code[:at] + "," + code[at:])
                except (SyntaxError, ValueError, RecursionError, UnicodeError):
                    continue
                column = at - code.rfind("\n", 0, at) - 1
                raise ValueError(f"第 {line} 行 · 第 {column} 个字符后缺少英文逗号。"
                                 f"请把 {match[1]} 和 {match[3]} 两个参数隔开。") from None
        raise ValueError(f"第 {line} 行 · 请检查这行和上一行的英文括号是否成对，再检查引号、逗号和缩进。") from None
    if not tree.body:
        raise ValueError("第 1 行 · 先写一条可运行的代码，例如 print(train_y[0])。")
    if sum(1 for _ in ast.walk(tree)) > 900:
        raise ValueError("第 1 行 · 一次运算太多。请拆成几次小练习。")
    return tree


def run(code: str) -> dict:
    """接收有界的教学语法，执行白名单运算。错误均携带中文行号提示。"""
    tree = _parse(code)
    lesson = _Lesson()
    try:
        with threadpool_limits(limits=1), np.errstate(divide="raise", invalid="raise", over="raise"):
            for node in tree.body:
                lesson.statement(node)
            return lesson.summary()
    except ValueError as err:
        raise ValueError(f"第 {lesson.line} 行 · {err}") from None
    except (ArithmeticError, TypeError, IndexError, RecursionError, KeyError, np.linalg.LinAlgError):
        raise ValueError(f"第 {lesson.line} 行 · 请检查数字大小、输入形状和嵌套层数。可试 print(valid_y[:3])。") from None
