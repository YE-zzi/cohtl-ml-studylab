"""课堂计算接口。在每个 Streamlit 会话中持有一份独立的 Classroom。"""
import base64
from collections import OrderedDict
from contextlib import contextmanager
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import secrets
import sys
from threading import Lock
import zipfile

import numpy
import pandas
import sklearn

from . import lab, tutor, tuning, writing_check

ROOT = Path(__file__).resolve().parent
_COMPUTE = Lock()
MAIN = lab.load_table()
HOLD = lab.load_table((ROOT.parent / "data/sim_independent.csv").read_bytes(), "test.csv")
PROJECT_ID = lab.describe(lab.load_table((ROOT / "static/project/develop.csv").read_bytes(), "develop.csv"))["id"]
PROJECT_HOLD = lab.contact_id(lab.load_table((ROOT / "static/project/test.csv").read_bytes(), "test.csv"))
MAIN_ID, HOLD_ID = [lab.describe(df)["id"] for df in (MAIN, HOLD)]
MAIN_CONTACT, HOLD_CONTACT = [lab.contact_id(df) for df in (MAIN, HOLD)]
TZ = dt.timezone(dt.timedelta(hours=8))

def stamp():
    return dt.datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S +08:00")

def experiment_seed(obj):
    value = obj.get("trial_seed")
    if value is None:
        return secrets.randbits(32)
    if type(value) is not int or not 0 <= value < 2**32:
        raise ValueError("本轮随机种子应为非负 32 位整数。")
    return value


@contextmanager
def trial(seed):
    # 计算锁隔离课堂请求。记录当轮全局随机流，保留构造器 random_state=None 的语义。
    prior = numpy.random.get_state()
    try:
        numpy.random.seed(seed)
        yield
    finally:
        numpy.random.set_state(prior)


def push(cache, val, maximum):
    key = secrets.token_urlsafe(18)
    cache[key] = val
    while len(cache) > maximum:
        cache.popitem(last=False)
    return key

def archive(files):
    data=io.BytesIO()
    with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as out:
        for name,content in files.items():
            out.writestr(name,content)
    return base64.b64encode(data.getvalue()).decode("ascii")


def upload(file):
    if not isinstance(file, dict) or not isinstance(file.get("name"), str):
        raise ValueError("请选择 CSV 或 XLSX 文件。")
    content = file.get("data")
    if not isinstance(content, str) or len(content) > 4 * ((lab.LIMIT + 2) // 3):
        raise ValueError("请选择 5 MiB 以内的文件。")
    return lab.load_table(base64.b64decode(content, validate=True), file["name"][:512])


class Classroom:
    def __init__(self):
        self.tables = OrderedDict()
        self.runs = OrderedDict()
        self.contacts = OrderedDict()

    def seen(self, key, kind, signature=""):
        prior = self.contacts.get(key)
        if prior is None:
            self.contacts[key] = (kind, stamp(), signature)
            if len(self.contacts) > 512:
                self.contacts.popitem(last=False)
        return prior

    def dispatch(self, action, obj):
        methods = {
            "parameters": self.check_parameters, "class": self.lesson,
            "cv": self.cv, "table": self.table, "importance": self.permutation,
            "test": self.final, "predict": self.predict, "export": self.export,
        }
        if not isinstance(action, str) or action not in methods or type(obj) != dict:
            raise ValueError("提交的操作或参数格式不正确。")
        if len(json.dumps({k: v for k, v in obj.items() if k != "file"}, ensure_ascii=False)) > 65536:
            raise ValueError("提交的设置或练习内容过长。")
        # 本地版用全局随机流复现 random_state=None。云端不同用户会并发提交。
        with _COMPUTE:
            return methods[action](obj)

    def check_parameters(self, obj):
        model = obj.get("model")
        if not isinstance(model, str) or model not in lab.MODELS:
            raise ValueError("请选择有效的回归模型。")
        params = tuning.normalize(model, obj.get("params"), wire=True)
        lab.MODELS[model](**params)
        return dict(valid=True, count=len(params))


    def lesson(self, obj):
        code = obj.get("code")
        if type(code) != str:
            raise ValueError("请在编辑框写入代码。")
        seed = experiment_seed(obj)
        with trial(seed):
            result = tutor.run(code)
        if "writing" in obj:
            w = obj["writing"]
            if (type(w) != dict or type(w.get("example")) != str
                    or len(w["example"]) > 10000 or type(w.get("flexible", False)) != bool):
                raise ValueError("请刷新页面后重试本步。")
            result["writing"] = writing_check.compare(code, w["example"], w.get("flexible", False))
        return dict(**result, trial_seed=seed)

    def dataset(self, key):
        if key == "sample":
            return MAIN, MAIN_ID
        if type(key) != str or key not in self.tables:
            raise ValueError("表格已从内存释放，请重新选择本地文件。")
        return self.tables[key]

    def table(self, obj):
        frame = upload(obj["file"]) if "file" in obj else MAIN
        desc = lab.describe(frame)
        key = desc["id"]
        contact = lab.contact_id(frame)
        if contact == PROJECT_HOLD:
            raise ValueError("这是项目的独立检验表。请从独立项目入口打开开发表，保留检验表到最后。")
        if contact == HOLD_CONTACT:
            raise ValueError("这是预留的模拟 B 表。请用 A 表开发，再从外部检验入口使用 B 表。")
        prior = self.seen(contact, "开发预览")
        token = "sample" if key == MAIN_ID and frame is MAIN else push(self.tables,(frame,key),4)
        for c in desc["columns"]:
            c["identifier"] = bool(lab.ID_COLUMN.search(c["name"]))
        return dict(**desc, token=token, prior=prior, project=(key==PROJECT_ID), simulated=contact==MAIN_CONTACT or ("数据性质" in frame and bool(frame["数据性质"].astype(str).str.contains("模拟").any())) or "data_kind" in frame and bool(frame["data_kind"].astype(str).str.contains("模拟").any()))

    def lookup(self, key):
        if not isinstance(key,str) or key not in self.runs:
            raise ValueError("服务已重启或记录已过期，请重新运行开发验证。")
        return self.runs[key]

    def cv(self, obj):
        df,digest = self.dataset(obj.get("token"))
        cfg = obj.get("cfg")
        seed = experiment_seed(obj)
        with trial(seed):
            res = lab.run(df,cfg)
        info = dict(trial_seed=seed, token=obj["token"], digest=digest, cfg=cfg, stamp=stamp(), result=res, test=None)
        return dict(**res, trial_seed=seed, stamp=info["stamp"], run=push(self.runs,info,14))

    def permutation(self, obj):
        df,_ = self.dataset(obj.get("token"))
        with trial(experiment_seed(obj)):
            return lab.importance(df,obj.get("cfg"),repeats=5)

    def final(self, obj):
        exp = self.lookup(obj.get("run"))
        df, digest = self.dataset(exp["token"])
        if exp["test"] is not None:
            raise ValueError("外部检验需要选用开发阶段的模型。")
        main_sample = lab.contact_id(df) == MAIN_CONTACT
        if "file" in obj:
            held = upload(obj["file"])
        elif main_sample:
            held = HOLD
        else:
            raise ValueError("请另选一张带有目标列、来源不重合的新表。")
        hid = lab.describe(held)["id"]
        contact = lab.contact_id(held)
        if contact == PROJECT_HOLD and digest != PROJECT_ID:
            raise ValueError("项目检验表仅用于与对应的模拟开发表配套检验。")
        if contact == HOLD_CONTACT and not main_sample:
            raise ValueError("教学 B 表只与内置 A 表配套。请使用自己的独立表。")
        with trial(exp["trial_seed"]):
            res = lab.run(df, exp["cfg"], held)
        sign = hashlib.sha256((digest+json.dumps(exp["cfg"], sort_keys=True)).encode()).hexdigest()
        prior = self.seen(contact, "外部检验", sign)
        mark = (f"探索复核 · 该表在 {prior[1]} 已用于{prior[0]}。本次结果不能作为首次独立检验。" if prior else
            "当前会话暂无记录，其他会话的使用情况未知。确认未参与选模后才可用于独立检验。")
        if contact == HOLD_CONTACT:
            mark = "模拟 B · 仅作迁移演练，可能已在旧版看过。" + (mark if prior else "")
        if contact == PROJECT_HOLD:
            mark = "独立项目 · 3 个新模拟来源，仅供练习。" + (mark if prior else "这是本次会话首次检验。")
        info = {**exp,"test":held,"external_id":hid,"stamp":stamp(),"result":res,"notice":mark,"cv_mae":exp["result"]["mae"],"cv_r2":exp["result"]["r2"]}
        return dict(**res, trial_seed=exp["trial_seed"], run=push(self.runs,info,4+10), stamp=info["stamp"], notice=mark, prior=bool(prior))

    def predict(self, obj):
        exp = self.lookup(obj.get("run"))
        df,_ = self.dataset(exp["token"])
        with trial(exp["trial_seed"]):
            return lab.predict(df,exp["cfg"],obj.get("values"))

    def export(self, obj):
        env=f"Python {sys.version.split()[0]}\nnumpy {numpy.__version__}\npandas {pandas.__version__}\nscikit-learn {sklearn.__version__}"
        if "code" in obj:
            code=obj["code"]
            if not isinstance(code,str):
                raise ValueError("请选择成功运行的代码。")
            seed = experiment_seed(obj)
            with trial(seed):
                res=tutor.run(code)
            # 练习原文单独保存，复现脚本重建导入与教学设置。
            source = tutor.export_source(code)
            if res["mode"]=="constant":
                source+="\nprint('验证 MAE', abs(valid_y - guess).mean())\n"
            files={"train.csv":(ROOT.parent/"data/sim_project.csv").read_bytes(), "练习原文.txt":code.encode("utf-8")}
            note="课堂按模拟来源末尾 -P4 固定分出验证集。仅用于教学，不是论文实证。"
        else:
            exp=self.lookup(obj.get("run"))
            df,digest=self.dataset(exp["token"])
            res=exp["result"]
            ext=exp["test"] is not None
            seed = exp["trial_seed"]
            source=lab.script(df,exp["cfg"],external=ext)
            files={"train.csv":df.to_csv(index=False).encode("utf-8-sig")}
            if ext:
                files["test.csv"]=exp["test"].to_csv(index=False).encode("utf-8-sig")
            note=("模拟数据，仅供教学。" if lab.contact_id(df)==MAIN_CONTACT else "自带表。请核实数据权限、工艺口径、来源和预测前可用性。")
            if exp.get("digest")==PROJECT_ID:
                note="独立项目 · 教学模拟，不能作科研证据。"
            note+=exp.get("notice","按来源三折验证。")
            meta={k:v for k,v in exp.items() if k not in ("token","test","result")}
            files["settings.json"]=json.dumps(meta,ensure_ascii=False,indent=2)
        files["reproduce.py"] = ("# 用运行时记录的随机数状态复现本轮结果。模型显式种子仍然优先。\n"
                                 f"import numpy as _trial_np\n_trial_np.random.seed({seed})\n" + source)
        res = {**res, "trial_seed": seed}
        files["results.json"]=json.dumps(res,ensure_ascii=False,indent=2,allow_nan=False)
        if res["points"]:
            files["web_predictions.csv"]=pandas.DataFrame(res["points"]).to_csv(index=False).encode("utf-8-sig")
        files["如何复现.txt"]=f"""导出时间 {stamp()}
    {note}
    本包包含实际用于运算的数据，请在本机妥善保管。先解压，打开 reproduce.py 核对代码，再在文件夹空白处右键打开终端，输入 python reproduce.py 运行。
    先核对网页结果 results.json，再复制一份脚本单改一个参数。实验室脚本会生成或更新 predictions.csv，可同 web_predictions.csv 按行比对。
    运行环境
    {env}
    """
        return archive(files)
