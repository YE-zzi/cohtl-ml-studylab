"""课堂和实验室共用的参数白名单。只处理普通值，不分派用户函数或动态导入。"""
from math import isfinite

_BASE = ("fit_intercept", "copy_X", "tol", "positive")
_TREE = ("criterion", "max_depth", "min_samples_split", "min_samples_leaf",
         "min_weight_fraction_leaf", "max_features", "random_state", "max_leaf_nodes",
         "min_impurity_decrease", "ccp_alpha", "monotonic_cst")
KEYS = {
    "linear": (*_BASE, "n_jobs"),
    "ridge": (*_BASE, "alpha", "max_iter", "solver", "random_state"),
    "knn": ("n_neighbors", "weights", "algorithm", "leaf_size", "p", "metric", "metric_params", "n_jobs"),
    "tree": (*_TREE, "splitter"),
    "forest": (*_TREE, "n_estimators", "bootstrap", "oob_score", "n_jobs", "verbose", "warm_start", "max_samples"),
}
KD = ("minkowski", "euclidean", "l2", "manhattan", "l1", "cityblock", "chebyshev")
BALL = (*KD, "canberra", "braycurtis", "hamming")
METRICS = (*BALL, "cosine", "sqeuclidean")
CHOICES = {
    "solver": ("auto", "svd", "cholesky", "lsqr", "sparse_cg", "sag", "saga", "lbfgs"),
    "weights": ("uniform", "distance"),
    "algorithm": ("auto", "ball_tree", "kd_tree", "brute"),
    "metric": METRICS,
    "criterion": ("squared_error", "absolute_error", "poisson"),
    "splitter": ("best", "random"),
}
INTS = {"max_iter": (1, 100000), "random_state": (0, 4294967295),
        "n_neighbors": (1, 5000), "leaf_size": (1, 1000000), "max_depth": (1, 512),
        "max_leaf_nodes": (2, 1000000), "n_estimators": (1, 1000), "verbose": (0, 10)}
FLAGS = {"fit_intercept", "copy_X", "positive", "bootstrap", "oob_score", "warm_start"}
NULLABLE = {"n_jobs", "random_state", "max_iter", "weights", "p", "metric_params", "max_depth",
            "max_features", "max_leaf_nodes", "max_samples", "monotonic_cst"}


def _real(key, value, maximum=1e12, positive=False):
    if (type(value) not in (int, float) or not 0 <= value <= maximum
            or not isfinite(value) or positive and value == 0):
        interval = "大于 0" if positive else "不小于 0"
        raise ValueError(f"{key} 需要{interval}且不超过 {maximum:g} 的有限数字。")
    return value


def _count_or_fraction(key, value, wire):
    # JSON 的 1.0 往往以 1 传输。课堂 Python 则严格区分整数、浮点数。
    if wire and key in ("max_features", "max_samples") and type(value) is str and value == "int:1":
        return 1
    if wire and type(value) in (int, float) and value == 1:
        value = 1 if key == "min_samples_leaf" else 1.0
    if key == "max_features" and type(value) is str and value in ("sqrt", "log2"):
        return value
    low = 2 if key == "min_samples_split" else 1
    high = 5000 if key == "max_samples" else 1000000
    if type(value) is int and low <= value <= high:
        return value
    if type(value) is float and 0 < value <= 1 and (key != "min_samples_leaf" or value < 1):
        return value
    upper = "小于 1" if key == "min_samples_leaf" else "不超过 1"
    extra = "，也可选 sqrt 或 log2" if key == "max_features" else ""
    raise ValueError(f"{key} 请填 {low}–{high} 的整数，或大于 0 且{upper}的小数比例{extra}。")


def _options(value):
    if (type(value) is not dict or len(value) > 2
            or any(type(k) is not str or k not in ("p", "w") for k in value)):
        raise ValueError("metric_params 只接受字典，可填 p 和 w。")
    out = {}
    if "p" in value:
        out["p"] = _real("metric_params.p", value["p"], 64, positive=True)
    if "w" in value:
        w = value["w"]
        if type(w) is not list or not 1 <= len(w) <= 20:
            raise ValueError("metric_params.w 按输入列的顺序填写 1–20 个非负权重。")
        out["w"] = [_real("metric_params.w", n) for n in w]
        if not any(out["w"]):
            raise ValueError("metric_params.w 至少要有一个正权重。")
    return out


def _value(key, value, wire):
    if value is None and key in NULLABLE:
        return None
    if key in FLAGS:
        if type(value) is not bool:
            raise ValueError(f"{key} 需要布尔值 True 或 False。")
    elif key == "n_jobs":
        if type(value) is not int or not (value == -1 or 1 <= value <= 8):
            raise ValueError("n_jobs 可填 None、-1 或 1 到 8 的整数。")
    elif key in INTS:
        lo, hi = INTS[key]
        if type(value) is not int or not lo <= value <= hi:
            raise ValueError(f"{key} 需要 {lo} 到 {hi} 之间的整数。")
    elif key in CHOICES:
        if type(value) is not str or value not in CHOICES[key]:
            raise ValueError(f"{key} 请选择 {'、'.join(CHOICES[key])}。")
    elif key in ("min_samples_leaf", "min_samples_split", "max_features", "max_samples"):
        return _count_or_fraction(key, value, wire)
    elif key == "monotonic_cst":
        if (type(value) is not list or not 1 <= len(value) <= 20
                or any(type(v) is not int or v not in (-1, 0, 1) for v in value)):
            raise ValueError("monotonic_cst 按输入顺序填 1–20 个整数，每个只能是 -1、0 或 1。")
        return list(value)
    elif key == "metric_params":
        return _options(value)
    elif key == "p":
        return _real(key, value, 64, positive=True)
    elif key == "alpha" and type(value) is list:
        if len(value) != 1:
            raise ValueError("当前只预测一个目标，alpha 只需一个非负数字或单元素列表。")
        return [_real(key, value[0])]
    elif key in ("alpha", "tol", "ccp_alpha", "min_impurity_decrease", "min_weight_fraction_leaf"):
        return _real(key, value, .5 if key == "min_weight_fraction_leaf" else 1e12)
    else:
        raise ValueError("不支持这一项参数。")
    return value


def normalize(model, params, *, wire=False):
    """只返回显式参数。调用端可先合并教学默认值，未显式给出的联动项按库默认值核对。"""
    if type(model) is not str or model not in KEYS:
        raise ValueError("请选择线性回归、岭回归、近邻回归、决策树或随机森林。")
    if type(params) is not dict or not all(type(k) is str for k in params):
        raise ValueError("模型参数需要用参数名和值组成字典。")
    if type(wire) is not bool:
        raise ValueError("传输模式必须为布尔值。")
    for key in params:
        if key not in KEYS[model]:
            raise ValueError(f"模型 {model} 不支持参数 {key[:60]}。")
    cfg = {k: _value(k, v, wire) for k, v in params.items()}
    if model == "ridge":
        solver, positive = cfg.get("solver", "auto"), cfg.get("positive", False)
        if positive and solver not in ("auto", "lbfgs"):
            raise ValueError("positive=True 时 solver 只能选 auto 或 lbfgs。")
        if solver == "lbfgs" and not positive:
            raise ValueError("选择 lbfgs 时需同时设置 positive=True。")
    elif model == "forest" and not cfg.get("bootstrap", True):
        if cfg.get("oob_score", False) or cfg.get("max_samples") is not None:
            raise ValueError("bootstrap=False 时需关闭 oob_score 并将 max_samples 设为 None。")
    elif model == "knn":
        metric, algo = cfg.get("metric", "minkowski"), cfg.get("algorithm", "auto")
        opts = cfg.get("metric_params") or {}
        if metric != "minkowski" and opts:
            raise ValueError("本课堂只在 minkowski 距离下使用 metric_params 的 p 和 w。")
        if algo == "kd_tree" and (metric not in KD or "w" in opts):
            raise ValueError("kd_tree 不支持这个距离或特征权重，请改用 auto 或 brute。")
        if algo == "ball_tree" and metric not in BALL:
            raise ValueError("ball_tree 不支持这个距离，请改用 auto 或 brute。")
        if metric == "minkowski":
            p = opts.get("p", cfg.get("p", 2))
            if p is None:
                raise ValueError("minkowski 距离需要在 p 或 metric_params.p 中给出正数。")
            if p < 1 and algo not in ("auto", "brute"):
                raise ValueError("p 小于 1 时 algorithm 需选 auto 或 brute。")
    return cfg
