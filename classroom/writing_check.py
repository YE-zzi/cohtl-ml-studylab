"""分步编程练习的结构核对。只解析课堂语法，执行和数值判定由 tutor 负责。"""

from __future__ import annotations

import ast
import math
from textwrap import dedent
from dataclasses import dataclass

_MODELS = {"LinearRegression", "Ridge", "KNeighborsRegressor", "DecisionTreeRegressor",
           "RandomForestRegressor"}
_METRICS = {"r2_score", "mean_absolute_error", "root_mean_squared_error"}
_METHODS = {"fit", "predict", "mean", "head", "describe"}
_FUNCTIONS = _MODELS | _METRICS | {"len", "abs", "round"}
_INPUTS = {"train_X", "valid_X", "train_y", "valid_y", "train_data", "valid_data"}
_OPERATORS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.USub: "-", ast.UAdd: "+"}
# 这些参数的整数表示个数，浮点数表示比例。
_COUNTS = {"max_features", "max_samples", "min_samples_leaf", "min_samples_split"}


class _Issue(Exception):
    def __init__(self, line, message):
        super().__init__(message)
        self.line = max(1, line or 1)


def _parse(src):
    if type(src) is not str or len(src) > 6000 or len(src.splitlines()) > 120:
        raise _Issue(1, "请拆成短一些的代码，一次最多 6000 个字符、120 行。")
    try:
        tree = ast.parse(dedent(src))
    except SyntaxError as exc:
        raise _Issue(exc.lineno, "检查这一行和上一行的括号、逗号、引号和缩进。") from None
    if not tree.body:
        raise _Issue(1, "先写出这一步需要的代码，再运行。")
    stack, count = [(tree, 0)], 0
    while stack:
        node, depth = stack.pop()
        count += 1
        if count > 900 or depth > 48:
            raise _Issue(getattr(node, "lineno", 1), "这段计算太复杂，试着拆成几行或删去重复部分。")
        stack.extend((child, depth + 1) for child in ast.iter_child_nodes(node))
    return tree


@dataclass(eq=False, slots=True)
class _Term:
    kind: str
    value: object
    line: int
    parts: tuple
    symbol: int
    exposed: bool


class _Program:
    """把中间变量指向原表达式，保留赋值位置和有先后关系的操作。"""

    def __init__(self, tree, symbols, flexible):
        self.symbols = symbols
        self.flexible = flexible
        self.bindings = {}
        self.events = []
        self.action_id = self.guess_id = 0
        for statement in tree.body:
            self.statement(statement)
        # 暂时未使用的赋值不抢先报错。若把 predict 的 V 错写成 X，
        # 真正需要改的是预测那一行，而不是定义了 V 的那一行。
        self.unused = [v for v in self.events if v is not None and v.kind == "unused"]
        self.events = [v for v in self.events if v is not None and v.kind != "unused"]
        self.last = tree.body[-1].end_lineno or tree.body[-1].lineno

    def term(self, kind, value, line, *parts, exposed=False):
        # 同一比较中的两份程序共享编号。只对直接子节点的整数编号做哈希，
        # 不复制变量的表达式树，连续使用 a = a + a 也只增加一个运算节点。
        key = (kind, value, tuple(p.symbol for p in parts))
        symbol = self.symbols.setdefault(key, len(self.symbols))
        return _Term(kind, value, line, parts, symbol, exposed or any(p.exposed for p in parts))

    def statement(self, s):
        line = s.lineno
        if isinstance(s, ast.Assign) and len(s.targets) == 1 and isinstance(s.targets[0], ast.Name):
            name = s.targets[0].id
            if name in _INPUTS | _FUNCTIONS | {"print"} or name.startswith("_"):
                raise _Issue(line, "这个名称有固定用途，请把结果存到另一个变量。")
            value = self.expression(s.value)
            if name == "guess" and value.exposed:
                raise _Issue(line, "猜测时还不知道验证答案。请只用题目给的数或训练数据。")
            idx = len(self.events)
            if not self.flexible or name == "guess":
                self.events.append(self.term("assign", name, line, value))
                # guess 要用于画图，输出同值的常量不能替代对它的引用。
                self.bindings[name] = (value, None)
                if name == "guess":
                    self.guess_id += 1
            else:
                # 暂存未使用的赋值。只有确实被后面的语句引用时，才能当作中间变量消去。
                self.events.append(self.term("unused", None, line, value))
                self.bindings[name] = (value, idx)
            return
        if not isinstance(s, ast.Expr):
            raise _Issue(line, "本步只需要赋值、调用和打印。检查是否多写了其他语句。")
        e = s.value
        if isinstance(e, ast.Call) and isinstance(e.func, ast.Name) and e.func.id == "print":
            if e.keywords or not e.args:
                raise _Issue(line, "把要显示的结果放到 print 的括号里，多项之间用逗号。")
            for arg in e.args:
                item = self.expression(arg)
                self.events.append(self.term("print", None, arg.lineno, item))
        else:
            value = self.expression(e)
            if not (self.flexible and isinstance(e, ast.Call)
                    and isinstance(e.func, ast.Attribute) and e.func.attr == "fit"):
                self.events.append(self.term("expr", None, line, value))

    def expression(self, e):
        line = e.lineno
        if isinstance(e, ast.Name):
            binding = self.bindings.get(e.id)
            if binding and binding[1] is not None:
                value, idx = binding
                self.events[idx] = None
                return value
            exposed = e.id == "valid_y" or bool(binding and binding[0].exposed)
            if e.id == "guess":
                return self.term("guess", self.guess_id, line, exposed=exposed)
            return self.term("name", e.id, line, exposed=exposed)
        if isinstance(e, ast.Constant):
            v = e.value
            if type(v) in (int, float):
                if isinstance(v, float) and not math.isfinite(v):
                    raise _Issue(line, "数字过大，请核对小数点和指数。")
                return self.term("number", v, line)
            if type(v) in (str, bool, type(None)):
                return self.term("literal", v, line)
        if isinstance(e, (ast.List, ast.Tuple)):
            return self.term("items", type(e).__name__, line, *(self.expression(x) for x in e.elts))
        if isinstance(e, ast.Subscript):
            return self.term("index", None, line, self.expression(e.value), self.expression(e.slice))
        if isinstance(e, ast.Slice):
            blank = self.term("empty", None, line)
            start, stop, step = (self.expression(x) if x else blank for x in (e.lower, e.upper, e.step))
            # 正向逐条取数时，[:n]、[0:n]、[0:n:1] 同义。倒序切片不能这样省略起点。
            if step.kind == "number" and type(step.value) is int and step.value == 1:
                step = blank
            if step is blank and start.kind == "number" and type(start.value) is int and start.value == 0:
                start = blank
            return self.term("slice", None, line, start, stop, step)
        if isinstance(e, (ast.UnaryOp, ast.BinOp)) and type(e.op) in _OPERATORS:
            args = [e.operand] if isinstance(e, ast.UnaryOp) else [e.left, e.right]
            terms = [self.expression(x) for x in args]
            # 整段练习允许把两个加数换序。保留原来的分组、减法方向以及各次调用。
            if self.flexible and isinstance(e.op, ast.Add) and all(
                    t.kind not in {"items", "literal"} for t in terms):
                terms.sort(key=lambda part: part.symbol)
            return self.term("op", _OPERATORS[type(e.op)], line, *terms)
        if isinstance(e, ast.Call):
            return self.call(e)
        raise _Issue(line, "检查这处写法，请只用本课的变量、数字、取值和函数。")

    def call(self, e):
        line = e.lineno
        if isinstance(e.func, ast.Name) and e.func.id in _FUNCTIONS:
            name, args = e.func.id, []
        elif isinstance(e.func, ast.Attribute) and e.func.attr in _METHODS:
            name, args = e.func.attr, [self.expression(e.func.value)]
        else:
            raise _Issue(line, "核对函数名和调用对象，使用课堂里介绍的函数。")
        args.extend(self.expression(x) for x in e.args)
        options = {}
        for kw in e.keywords:
            key = kw.arg
            if not key or key in options:
                raise _Issue(kw.lineno, "每项参数只写一次，直接用参数名指定。")
            value = self.expression(kw.value)
            tag = "ratio" if key in _COUNTS and type(value.value) is float else "option"
            options[key] = self.term(tag, key, kw.lineno, value)
        args.extend(options[k] for k in sorted(options))
        if name == "abs" and len(args) == 1:
            diff = args[0]
            if diff.kind == "op" and diff.value == "-" and len(diff.parts) == 2:
                # 只在 abs 使用处对称处理。原差值若同时被直接打印，仍需核对符号。
                operands = sorted(diff.parts, key=lambda part: part.symbol)
                args[0] = self.term("op", "-", diff.line, *operands)
        term = self.term("call", name, line, *args)
        if name in _MODELS | {"fit", "predict"}:
            if term.exposed:
                raise _Issue(line, "请把验证答案留到评估时使用，建模、训练和预测时都不能用它。")
            if self.flexible:
                # 这些调用即使得到相同数值也不能重复或省略。给每个模型及预测单独编号。
                self.events.append(term)
                self.action_id += 1
                if name == "fit":
                    return args[0]
                return self.term("ref", (name, self.action_id), line)
        return term


def _hint(actual, wanted, context):
    if wanted.kind == "assign":
        if wanted.value == "guess":
            return "请把猜测值存进 guess，课堂要靠这个名字画图。"
        return f"这一步要把结果存进 {wanted.value}。检查等号左边的名称和书写顺序。"
    if wanted.kind == "guess":
        return "请使用刚才存下的 guess，检查是否把变量换成了固定数字。"
    if wanted.kind == "print":
        return "这里需要显示上一步的结果。检查 print 的位置和输出顺序。"
    if wanted.kind == "call":
        name = wanted.value
        if name in _METRICS:
            return f"本步用 {name} 评分。核对指标、验证答案和预测值的顺序。"
        if name in _MODELS:
            return f"检查是否选用了 {name}，以及参数名和参数个数是否符合本步要求。"
        if name in ("fit", "predict"):
            return ("先用 fit 训练模型，检查训练输入和训练答案。" if name == "fit"
                    else "请用训练好的模型调用 predict，检查传入的验证输入。")
        return f"检查是否在这里调用了 {name}，括号里要放本步要处理的值。"
    if wanted.kind in ("option", "ratio"):
        if actual.value == wanted.value and actual.kind != wanted.kind:
            return f"{wanted.value} 的整数表示个数，小数表示比例。请核对本步想用哪一种。"
        return f"核对参数 {wanted.value} 的拼写，其余参数保持不变。"
    if wanted.kind in ("index", "slice", "empty") or context in ("slice", "index"):
        return "检查方括号里的位置和冒号。第一条编号是 0，切片不含结束位置。"
    if wanted.kind == "name":
        return f"检查这里用到的 {wanted.value}，留意训练和验证、输入和答案的区别。"
    if wanted.kind == "ref":
        return "核对用的是哪次创建的模型、哪次计算的预测。"
    if wanted.kind == "op":
        return f"这里需要用 {wanted.value} 计算。检查两边的值和先后顺序。"
    if wanted.kind == "items" or context == "items":
        return "检查列表里的列名、顺序和数量。训练和验证要用同样的列。"
    if context.startswith("option:"):
        return f"核对参数 {context[7:]} 的值。本步没有要求改动的参数请保留原值。"
    if wanted.kind in ("number", "literal"):
        return "检查这一步使用的数值或文字，注意小数点、引号和正负号。"
    return "这行和本步的操作对不上，请核对变量、计算和输出顺序。"


def _difference(actual, wanted, unused):
    # 每轮只沿一个不符的子节点向下，避免在共享子表达式上反复展开。
    context = ""
    while actual.kind == wanted.kind and actual.value == wanted.value:
        if len(actual.parts) != len(wanted.parts):
            break
        pairs = [(a, b) for a, b in zip(actual.parts, wanted.parts) if a.symbol != b.symbol]
        if not pairs:
            break
        if any(b.symbol in unused for _, b in pairs):
            return _Issue(actual.line, "前面已经算出了需要的值。检查这里是否用了对应的变量。")
        if len(pairs) > 1 and sorted(a.symbol for a, _ in pairs) == sorted(b.symbol for _, b in pairs):
            return _Issue(actual.line, "值都找到了，请检查计算两边或传入参数的先后顺序。")
        if actual.kind in ("option", "ratio"):
            context = "option:" + actual.value
        elif actual.kind in ("slice", "index", "items"):
            context = actual.kind
        actual, wanted = min(pairs, key=lambda pair: pair[0].line)
    line = actual.line
    if actual.kind == "print" and wanted.kind == "assign":
        line = min(line, actual.parts[0].line)
    return _Issue(line, _hint(actual, wanted, context))


def _match(got, expected):
    issues = []
    unused = {v.parts[0].symbol for v in got.unused}
    if len(got.events) > len(expected.events):
        for item in got.unused:
            value = item.parts[0]
            if value.kind == "ref" and value.value[0] == "predict":
                issues.append(_Issue(item.line, "这次预测没有用于后面的计算。检查是否重复调用了 predict。"))
    for a, b in zip(got.events, expected.events):
        if a.symbol != b.symbol:
            issues.append(_difference(a, b, unused))
            if a.kind != b.kind:
                break
    if issues:
        raise min(issues, key=lambda issue: issue.line)
    if len(got.events) > len(expected.events):
        raise _Issue(got.events[len(expected.events)].line, "这里多做了一步。检查是否重复训练、计算或打印。")
    if len(got.events) < len(expected.events):
        missing = expected.events[len(got.events)]
        hint = "最后还需要打印本步的结果。" if missing.kind == "print" else "还有一步没写完，请对照本步要求继续。"
        raise _Issue(got.last, hint)
    for a, b in zip(got.unused, expected.unused):
        if a.symbol != b.symbol:
            raise _difference(a, b, set())
    if len(got.unused) > len(expected.unused):
        raise _Issue(got.unused[len(expected.unused)].line, "这个变量没有参与后面的计算。检查是否多写了一行。")
    if len(got.unused) < len(expected.unused):
        raise _Issue(got.last, "还有一处计算没写，请再核对本步要求。")


def compare(code, example, flexible=False):
    """返回本步的结构检查结果。line 从 1 开始，成功时设为 1。"""
    try:
        symbols = {}
        expected = _Program(_parse(example), symbols, flexible is True)
        got = _Program(_parse(code), symbols, flexible is True)
        _match(got, expected)
        return dict(ok=True, line=1, message="这一步的写法正确。")
    except _Issue as issue:
        return dict(ok=False, line=issue.line, message=str(issue))
    except (ValueError, TypeError, OverflowError, UnicodeError, RecursionError, MemoryError):
        return dict(ok=False, line=1, message="这段代码暂时无法核对。请缩短表达式，检查括号和字符。")
