"""知行 ML 课堂与共水热液化研究实训共用一个 Streamlit 入口。"""
import streamlit as st
import storage

st.set_page_config(page_title="知行 ML · 编程课堂与科研实训", page_icon="🧪", layout="wide")


def switch_mode():
    if st.session_state.study_mode:
        st.query_params["view"] = st.session_state.study_mode
    else:
        st.session_state.study_mode = "research" if st.query_params.get("view") == "research" else "classroom"


def restart_research(work):
    # 只重置科研实训的控件，避免恢复作业时清掉刚导入的内容和课堂会话。
    for key in list(st.session_state):
        if key != "study_mode" and not key.startswith("zhixing_"):
            del st.session_state[key]
    st.session_state.work = work
    st.rerun()


if "study_mode" not in st.session_state:
    st.session_state.study_mode = "research" if st.query_params.get("view") == "research" else "classroom"
mode = st.segmented_control(
    "选择学习方式", ["classroom", "research"],
    format_func={"classroom": "编程课堂 · 21 课", "research": "科研实训 · 10 阶段"}.get,
    key="study_mode", on_change=switch_mode, label_visibility="collapsed",
)
if not mode:
    mode = "research" if st.query_params.get("view") == "research" else "classroom"

if mode == "classroom":
    from classroom.cloud import show

    st.markdown("""
    <style>
    [data-testid="stHeader"] {width:auto;left:auto;right:0;background:transparent}
    .stAppDeployButton {display:none}
    [data-testid="stMainBlockContainer"]{max-width:none;padding:14px 0 0}
    [data-testid="stMainBlockContainer"] [data-testid="stVerticalBlock"] {gap: 6px}
    [data-testid="stElementContainer"]:has(iframe[title*="zhixing"]) {line-height:0}
    [data-testid="stButtonGroup"] button[aria-checked="true"] {
        color:#07675c;background:#e3f5f0;border-color:#7dc3b5
    }
    @media(max-width:520px){
        [data-testid="stMainBlockContainer"] {padding-top:60px}
        [data-testid="stMainBlockContainer"] iframe[title*="zhixing"] {height:calc(100dvh - 122px) !important}
    }
    [data-testid="stMainBlockContainer"] > div > div {gap: .35rem}
    [data-testid="stButtonGroup"] {padding:0 1rem}
    iframe[title*="zhixing"] {width:100%;height:calc(100dvh - 66px) !important;min-height:420px}
    </style>
    """, unsafe_allow_html=True)
    show()
    st.stop()

from pathlib import Path
import inspect
import json
import re
import numpy as np
import pandas as pd
import altair as alt
import practice as p
import engine as e
import codegen
import knowledge_hub
import importlib
if not hasattr(e, 'diagnose_single_record'):
    importlib.reload(e)
import curriculum as _curriculum
importlib.reload(_curriculum)
STAGES = _curriculum.STAGES
MODEL_GUIDES = _curriculum.MODEL_GUIDES

ROOT = Path(__file__).resolve().parent

st.markdown("""
<style>
.block-container { padding-top: 3.8rem; padding-bottom: 2.5rem; max-width: 1560px; }
.stAppDeployButton { display: none !important; }
[data-testid="stMetricValue"] { font-size: 1.42rem !important; white-space: normal !important; overflow-wrap: anywhere; line-height: 1.25 !important; }
[data-testid="stMetricLabel"] p { white-space: normal !important; overflow-wrap: anywhere; }
[data-testid="stMetricDelta"] { font-size: 0.82rem !important; white-space: normal !important; }
.cohtl-hero {
    background: linear-gradient(135deg, #0f4c5c 0%, #1b6b7a 60%, #2a8594 100%);
    color: #ffffff; padding: 1.25rem 1.5rem; border-radius: 12px; margin-bottom: 1rem;
}
.cohtl-hero h2 { margin: 0 0 0.35rem 0; color: #ffffff; font-size: 1.45rem; }
.cohtl-hero p { margin: 0; opacity: 0.94; font-size: 0.95rem; line-height: 1.55; }
.cohtl-card {
    background: #f8fafb; border: 1px solid #d9e6ea; border-left: 4px solid #0f5c6e;
    border-radius: 8px; padding: 0.9rem 1.05rem; margin-bottom: 0.75rem; height: 100%;
}
.cohtl-card h4 { margin: 0 0 0.35rem 0; color: #0f4c5c; font-size: 1.0rem; }
.cohtl-card p { margin: 0; color: #243740; font-size: 0.92rem; line-height: 1.55; }
.cohtl-spotlight {
    background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #d97706;
    border-radius: 8px; padding: 0.85rem 1.05rem; margin: 0.5rem 0 0.9rem 0;
    color: #451a03; font-size: 0.92rem; line-height: 1.55;
}
.cohtl-badge-ok { background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; font-size:0.82rem; font-weight:600; }
.cohtl-badge-warn { background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:999px; font-size:0.82rem; font-weight:600; }
</style>
""", unsafe_allow_html=True)

if 'work' not in st.session_state:
    try:
        st.session_state.work = storage.load()
    except (ValueError, OSError, json.JSONDecodeError) as ex:
        st.error(f'原作业未覆盖，读取失败：{ex}。请检查“{storage.STATE_DIR.name}/继续学习.json”。')
        st.stop()
W = st.session_state.work

def sync_widget_answers():
    """每次重跑/切换步骤/快照前先同步当前页已提交控件值，杜绝切换选项时漏存最后一次输入。"""
    for k, v in list(st.session_state.items()):
        if isinstance(k, str) and k.startswith('w_'):
            W['answers'][k[2:]] = v
    if 'b_project_models' in st.session_state and isinstance(st.session_state['b_project_models'], list):
        W['answers']['s9_project_models'] = list(st.session_state['b_project_models'])

sync_widget_answers()

def put(key, value):
    W['answers'][key] = value
    return value

def text(label, key, placeholder='', height=95):
    raw = W['answers'].get(key, '')
    return put(key, st.text_area(label, value='' if raw is None else str(raw), key='w_' + key,
                                 placeholder=placeholder, height=height))

def line(label, key, placeholder=''):
    raw = W['answers'].get(key, '')
    return put(key, st.text_input(label, value='' if raw is None else str(raw), key='w_' + key, placeholder=placeholder))

def choose(label, key, options, labels=None, default=None):
    old = W['answers'].get(key)
    cur = old if old in options else (default if default in options else None)
    return put(key, st.selectbox(label, options, index=options.index(cur) if cur in options else None,
                                 placeholder='请先作判断', key='w_' + key,
                                 format_func=(lambda x: labels.get(x, x)) if labels else str))

def check(label, key):
    return put(key, st.checkbox(label, value=bool(W['answers'].get(key, False)), key='w_' + key))

def feedback(result):
    {'correct': st.success, 'incomplete': st.info}.get(result['status'], st.warning)(result['message'])

def csv_download(label, frame, name, key):
    st.download_button(label, frame.to_csv(index=False).encode('utf-8-sig'), name, 'text/csv', key=key)

COL_CN = {
    'record_id': '记录编号',
    'paper_id': '论文来源',
    'batch_id': '实验批次',
    'candidate_id': '候选编号',
    'system': '原料体系',
    'biomass': '生物质原料',
    'plastic': '塑料原料',
    'biomass_fraction': '生物质配比',
    'temperature_C': '反应温度(℃)',
    'temperature_raw': '原始温度',
    'temperature_unit': '温度单位',
    'time_min': '停留时间(min)',
    'time_raw': '原始时间',
    'time_unit': '时间单位',
    'solids_wt_pct': '含固率(wt%)',
    'ratio_raw': '原始配比',
    'catalyst_raw': '原始催化剂',
    'catalyst_status': '催化剂状态',
    'yield_wt_pct': '实测油产率(wt%)',
    'yield_raw': '原始产率',
    'yield_basis': '产率基准',
    'reaction_solvent': '反应介质',
    'separation_solvent': '分离溶剂',
    'mix_C_dry_pct': '混料碳(干基%)',
    'mix_H_dry_pct': '混料氢(干基%)',
    'mix_N_dry_pct': '混料氮(干基%)',
    'mix_ash_dry_pct': '混料灰分(干基%)',
    'prediction_wt_pct': '预测油产率(wt%)',
    'signed_error_pp': '有符号误差(百分点)',
    'absolute_error_pp': '绝对误差(百分点)',
    'prediction': '预测值/说明',
    'signed_error': '有符号误差',
    'abs_error': '绝对误差',
    'data_kind': '数据身份',
    'target_definition': '目标定义',
    'note': '备注',
    'action': '操作动作',
    'status': '状态',
    'reason': '理由',
    'decision_reason': '处置依据',
    'operations': '换算/处理操作',
    'raw_summary': '原值摘要',
    'converted_summary': '转换后摘要',
    'task': '检验目的',
    'H_C_atomic': '混料氢碳比(H/C)',
    'severity_logR0': '水热严苛度因子',
    'temp_ratio_inter': '温度×配比交互项',
    'time': '记录时间',
    'step': '步骤',
    'detail': '详情',
    'name': '模型',
    'params': '超参数设置',
    'mode': '验证分组',
    'imputer': '缺失填补',
    'scaler': '数值缩放',
    'train_mae': '训练集误差(百分点)',
    'cv_mae': '验证平均误差(百分点)',
    'cv_rmse': '验证均方根误差',
    'cv_r2': '验证拟合度(R²)',
    'cv_std': '各折误差波动',
    'CV_MAE': '验证平均误差(百分点)',
    'CV_MAE（百分点）': '验证平均误差(百分点)',
    'CV_RMSE': '验证均方根误差',
    'CV_RMSE（百分点）': '验证均方根误差(百分点)',
    'CV_R²': '验证拟合度(R²)',
    '训练MAE': '训练集误差',
    '训练MAE（百分点）': '训练集误差(百分点)',
    'CV标准差': '各折误差波动',
    '折间MAE标准差': '各折误差波动',
    '折间SD': '各折误差波动',
    '平均绝对误差_百分点': '平均绝对误差(百分点)',
    '平均有符号误差_百分点': '平均偏差(百分点)',
    '均值基准MAE（百分点）': '均值基准误差(百分点)',
    '均值基准MAE': '均值基准误差',
    'distance': '与候选工况距离',
}

MODEL_CN = {
    '均值基准': '均值基准（只猜平均数）',
    'LR': '岭回归（LR）',
    'Lasso': '套索回归（Lasso）',
    'DT': '决策树（DT）',
    'RF': '随机森林（RF）',
    'ET': '极端随机树（ET）',
    'SVR': '支持向量回归（SVR）',
    'GBDT': '梯度提升树（GBDT）',
    'XGBoost': '极端梯度提升（XGBoost）',
    'ANN': '神经网络（ANN）',
}
IMPUTER_CN = {
    'median': '中位数填补',
    'mean': '均值填补',
    'knn': '近邻填补（KNN）',
}
SCALER_CN = {
    'none': '不缩放（原始数值）',
    'standard': '标准缩放（Standard）',
    'robust': '稳健缩放（Robust）',
    'minmax': '归一化0~1（MinMax）',
}
MODE_CN_SHORT = {
    'row': '按行随机',
    'batch': '按实验批次',
    'paper': '按论文来源',
    'system': '按原料体系',
}
PARAM_CN = {
    'alpha': '正则化强度(alpha)',
    'max_depth': '最大树深(max_depth)',
    'n_estimators': '树数量/轮数(n_estimators)',
    'min_samples_leaf': '叶子最小样本(min_samples_leaf)',
    'learning_rate': '学习率(learning_rate)',
    'C': '惩罚系数(C)',
    'epsilon': '容差带(epsilon)',
    'gamma': '核宽度(gamma)',
    'reg_lambda': 'L2正则(reg_lambda)',
}
DIM_CN = {
    'paper_id': '论文来源',
    'batch_id': '实验批次',
    'system': '原料体系',
}

def fmt_params_cn(params):
    if not isinstance(params, dict) or not params:
        return '默认参数'
    return '，'.join(f'{PARAM_CN.get(k, k)}={v}' for k, v in params.items())

def show_df(data, **kwargs):
    if isinstance(data, pd.DataFrame) and len(data.columns):
        disp = data.copy()
        val_maps = {
            '模型': MODEL_CN, 'name': MODEL_CN,
            '插补': IMPUTER_CN, 'imputer': IMPUTER_CN,
            '缩放': SCALER_CN, 'scaler': SCALER_CN,
            '参数': PARAM_CN,
            'mode': MODE_CN_SHORT,
            '分组维度': DIM_CN,
        }
        for col, mp in val_maps.items():
            if col in disp.columns:
                disp[col] = disp[col].map(lambda v, _m=mp: _m.get(v, v) if isinstance(v, str) else v)
        cfg = dict(kwargs.pop('column_config', None) or {})
        for c in disp.columns:
            if c in COL_CN and c not in cfg:
                cfg[c] = st.column_config.Column(COL_CN[c], help=f'原始字段：{c}')
        if cfg:
            kwargs['column_config'] = cfg
        return st.dataframe(disp, **kwargs)
    return st.dataframe(data, **kwargs)

def record_result(key, value):
    W['results'][key] = value
    storage.save(W)

def df_json(frame):
    return json.loads(frame.to_json(orient='records', force_ascii=False))

@st.cache_resource(show_spinner=False)
def experiment(name, params_json, mode):
    return e.model_experiment(name, json.loads(params_json), mode)

@st.cache_resource(show_spinner=False)
def custom_experiment(name, params_json, mode, imputer='median', scaler='standard'):
    return e.custom_model_experiment(name, json.loads(params_json), mode=mode, imputer=imputer, scaler=scaler)

@st.cache_resource(show_spinner=False)
def independent_project(name, mode):
    return e.model_experiment(name, mode=mode, frame=e.dataset(True))

@st.cache_data(show_spinner=False)
def explain(feature, mode):
    return e.explanation_experiment(feature, mode)

def get_frozen():
    f = W.get('frozen')
    if not f:
        return None
    imp = f.get('imputer', 'median') or 'median'
    sc = f.get('scaler', 'standard') or 'standard'
    if imp == 'median' and sc == 'standard' and f['name'] in ['均值基准', *e.MODEL_SPECS]:
        return experiment(f['name'], json.dumps(f['params'], sort_keys=True), f['mode'])
    return custom_experiment(f['name'], json.dumps(f['params'], sort_keys=True), f['mode'], imp, sc)

def chart_parity_and_residual(frame, actual, predicted, title, color_col='system'):
    """论文级双联图：左 Parity（含 1:1 与 ±5 wt% 带），右 Residual 残差图。"""
    data = frame.copy()
    data['实测产率'] = pd.to_numeric(data[actual], errors='coerce')
    data['预测产率'] = pd.to_numeric(data[predicted], errors='coerce')
    data = data.dropna(subset=['实测产率', '预测产率'])
    if data.empty:
        st.info('当前没有可绘制的有效数值预测。')
        return
    data['有符号误差'] = data['预测产率'] - data['实测产率']
    data['绝对误差'] = data['有符号误差'].abs()
    low = float(min(data['实测产率'].min(), data['预测产率'].min())) - 1.5
    high = float(max(data['实测产率'].max(), data['预测产率'].max())) + 1.5
    ref = pd.DataFrame({'v': [low, high], 'hi': [low + 5, high + 5], 'lo': [low - 5, high - 5]})
    use_color = color_col in data.columns and data[color_col].nunique() > 1
    tips = []
    for c in ['record_id', 'paper_id', 'system', '实测产率', '预测产率', '有符号误差']:
        if c in data.columns:
            tips.append(alt.Tooltip(c, title=COL_CN.get(c, c)))

    enc_p = dict(
        x=alt.X('实测产率:Q', title='实测产率（wt%，干进料基）', scale=alt.Scale(domain=[low, high])),
        y=alt.Y('预测产率:Q', title='预测产率（wt%，干进料基）', scale=alt.Scale(domain=[low, high])),
        tooltip=tips,
    )
    if use_color:
        enc_p['color'] = alt.Color(f'{color_col}:N', title='原料体系')
    pts = alt.Chart(data).mark_circle(size=70, opacity=0.85).encode(**enc_p)
    diag = alt.Chart(ref).mark_line(color='#334155', strokeDash=[5, 4]).encode(x='v:Q', y='v:Q')
    band_hi = alt.Chart(ref).mark_line(color='#94a3b8', strokeDash=[2, 3], opacity=0.7).encode(x='v:Q', y='hi:Q')
    band_lo = alt.Chart(ref).mark_line(color='#94a3b8', strokeDash=[2, 3], opacity=0.7).encode(x='v:Q', y='lo:Q')

    enc_r = dict(
        x=alt.X('预测产率:Q', title='预测产率（wt%）'),
        y=alt.Y('有符号误差:Q', title='有符号残差 = 预测 − 实测（百分点）'),
        tooltip=tips,
    )
    if use_color:
        enc_r['color'] = alt.Color(f'{color_col}:N', title='原料体系')
    res_pts = alt.Chart(data).mark_circle(size=70, opacity=0.85).encode(**enc_r)
    zero_line = alt.Chart(pd.DataFrame({'y': [0.0]})).mark_rule(color='#334155', strokeDash=[5, 4]).encode(y='y:Q')

    c1, c2 = st.columns(2)
    with c1:
        st.altair_chart((pts + diag + band_hi + band_lo).properties(title=f'{title} · 预测与实测对照', height=300, padding={'top': 12}), width='stretch')
    with c2:
        st.altair_chart((res_pts + zero_line).properties(title=f'{title} · 残差分布（预测−实测）', height=300, padding={'top': 12}), width='stretch')
    max_err = float(data['绝对误差'].max())
    bias = float(data['有符号误差'].mean())
    st.caption(f'本次共 {len(data)} 条有效点：最大绝对误差 {max_err:.2f} 个百分点，平均有符号偏差 {bias:+.2f} 个百分点（正为整体偏高估、负为偏低估）。图仅反映本批模拟记录，不证明未见体系或真实实验有效。')

def render_stage_example(stage):
    ex = stage.get('scenario_example')
    if ex:
        st.info(f"💡 **现实科研里这一步拿来干什么？（举个例子）**  \n{ex}")

def render_stage_sop(stage, expanded=False, label=None):
    steps = stage.get('sop') or []
    if not steps:
        return
    title = label or f"🛠️ 具体动手怎么做？（第{stage['id']}节 4 步实操 SOP）"
    with st.expander(title, expanded=expanded):
        for s_line in steps:
            st.markdown(f"- {s_line}")

def render_stage_glossary(stage, expanded=False, label=None):
    items = stage.get('glossary') or []
    if not items:
        return
    title = label or f"📖 本节专业名词与公式白话速查（第{stage['id']}节 · 共 {len(items)} 条）"
    with st.expander(title, expanded=expanded):
        for term, full_or_formula, plain in items:
            st.markdown(f"- **{term}**（{full_or_formula}）：{plain}")

def render_concept_tab(stage):
    st.markdown(f"**本阶段核心目标：** {stage['goal']}")
    render_stage_example(stage)
    render_stage_sop(stage, expanded=True, label=f"🛠️ 具体动手怎么做？（第{stage['id']}节实操 SOP，不再只讲空道理）")
    cols = st.columns(2)
    for i, (title, body) in enumerate(stage['cards']):
        with cols[i % 2]:
            with st.container(border=True):
                st.markdown(f"#### 📌 {title}\n\n{body}")
    render_stage_glossary(stage, expanded=True, label=f"📖 本节专业名词与公式白话速查（共 {len(stage.get('glossary') or [])} 条）")
    spotlight_html = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', stage['domain_spotlight'])
    st.markdown(f'<div class="cohtl-spotlight"><strong>🧪 共水热液化（Co-HTL）专业提示：</strong>{spotlight_html}</div>', unsafe_allow_html=True)
    c1, c2 = st.columns(2)
    with c1:
        st.markdown('**本阶段你的实操路径：**')
        for idx, act in enumerate(stage['actions'], 1):
            st.markdown(f'{idx}. {act}')
    with c2:
        st.markdown('**A带做与B独立分工（A手把手带练，B自己独立核对）：**')
        a_txt = stage['a_task']
        b_txt = stage['b_task']
        st.markdown(f"- {a_txt}" if a_txt.startswith('A') else f"- **A带做：** {a_txt}")
        st.markdown(f"- {b_txt}" if b_txt.startswith('B') else f"- **B独立：** {b_txt}")

# ==============================================================================
# 10 STAGES WORKBENCH (TAB 2)
# ==============================================================================

def stage1_lab():
    with st.expander('先看主表前 3 行样本（一眼看懂“一行”是什么、哪些是输入、哪列是目标）', expanded=True):
        preview = e.dataset().head(3)[['record_id', 'yield_wt_pct', 'system', 'biomass_fraction', 'temperature_C', 'time_min', 'solids_wt_pct', 'separation_solvent', 'paper_id', 'batch_id', 'data_kind']]
        show_df(preview, hide_index=True, width='stretch')
        st.caption('每一行 = 某论文来源、某实验批次在一个具体配比和反应条件下的一次实验记录。表格里的「实测油产率(wt%)」是唯一预测目标；编号、论文来源和实验批次只用于追溯与分组，不作化学输入。')

    st.subheader('1. 研究问题卡')
    c1, c2 = st.columns(2)
    with c1:
        line('一句话：用什么事前信息，预测什么，给谁用？', 's1_problem', '例：已知共同进料与反应条件，预测尚未测量的干进料基回收油产率……')
        line('一行实验记录的定义', 's1_row', '例：某来源、某批次在一个配比/温度/时间下的单次或均值实验（均值另记n和SD）')
    with c2:
        line('产率分子、分母和单位', 's1_target', '例：去分离溶剂后回收油质量 ÷ 干进料总质量 ×100，单位wt%')
        st.info('教学口径核对：去除分离溶剂后的回收油质量 ÷ 投入反应器的干燥总进料质量 × 100%，记为 wt%。真实文献必须逐篇核查方法，不可统一套用。')

    st.subheader('2. 变量角色判断（按实验前/后时间线区分）')
    role_rows = []
    cols = st.columns(3)
    for i, (field, expected) in enumerate(p.ROLES.items()):
        with cols[i % 3]:
            value = choose(field, f's1_role_{i}', p.ROLE_OPTIONS[1:])
        role_rows.append({'变量': field, '我的角色': value, '核对角色': expected})
    c_chk, c_dl = st.columns([1, 1])
    with c_chk:
        if st.button('核对变量角色', key='roles_check', type='primary'):
            results = [p.choice(x['我的角色'], x['核对角色'], p.ROLE_REASONS.get(x['变量'], ''), reveal_on_wrong=False) for x in role_rows]
            ok_cnt = sum(r['ok'] for r in results)
            if ok_cnt == len(results):
                st.success(f'全部 {ok_cnt}/{len(results)} 个变量角色判断正确！')
            else:
                st.warning(f'当前正确 {ok_cnt}/{len(results)} 个；未通过项请看下方时间线提示：')
                for row, r in zip(role_rows, results):
                    if not r['ok']:
                        st.write(f"**{row['变量']}**")
                        feedback(r)
            record_result('s1_roles_ok', ok_cnt == len(results))
    with c_dl:
        csv_download('导出我的变量角色表 CSV', pd.DataFrame(role_rows)[['变量', '我的角色']], '变量角色表.csv', 'role_dl')
    W['results']['s1_roles_ok'] = all(x['我的角色'] == x['核对角色'] for x in role_rows)

    st.subheader('3. A带做与B独立：逐条工艺纳入清单')
    decisions = []
    all_ok = True
    for part, title in [('A', 'A题带做（共同进料 / 单料对照 / 介质 / 字段错置）'), ('B', 'B题独立（缺证据 / GC峰面积 / 催化剂 / 同大类双藻）')]:
        with st.expander(title, expanded=(part == 'A')):
            for r in [x for x in p.RECORDS if x['part'] == part]:
                st.markdown(f"**{r['id']}** · {r['record']}")
                ca, cb = st.columns([1, 2])
                with ca:
                    value = choose('我的处理', f"s1_include_{r['id']}", p.INCLUSION_OPTIONS[1:])
                with cb:
                    reason = line('我的依据（必填）', f"s1_reason_{r['id']}", '指出反应介质、目标口径或缺少的证据')
                decisions.append({'ID': r['id'], '情境': r['record'], '处理': value, '理由': reason})
                all_ok = all_ok and value == r['answer'] and bool(reason.strip())
            if st.button(f'核对{part}题清单', key='include_' + part):
                for r in [x for x in p.RECORDS if x['part'] == part]:
                    res = p.choice(W['answers'].get('s1_include_' + r['id']), r['answer'], r['reason'])
                    st.write(f"**{r['id']}**")
                    feedback(res)
                    if res['ok'] and not str(W['answers'].get('s1_reason_' + r['id'], '')).strip():
                        st.warning(f"{r['id']} 选项正确，但还需填写“我的依据”才算完成该条。")
    csv_download('导出我的纳入清单 CSV', pd.DataFrame(decisions), '数据纳入清单.csv', 'include_dl')
    W['results']['s1_inclusions_ok'] = bool(all_ok)

    st.subheader('4. 真实文献证据阅读（6张原文卡片，绝不混入模型拟合）')
    case_file = ROOT / 'data' / 'real_cases.json'
    cases = json.loads(case_file.read_text(encoding='utf-8')) if case_file.exists() else []
    for r in cases:
        is_done = W['answers'].get('real_' + r['id']) == r['answer']
        with st.expander(f"{r['id']} · {r['title']}（{r.get('kind', '')}）"):
            if is_done:
                st.success('✅ 本证据题当前已选对')
            st.caption(f"DOI: {r.get('doi', '')} ｜ 原文定位：{r.get('locator', '')}")
            st.markdown(f"[打开原始文献链接]({r['source_url']})")
            st.write(r.get('evidence', ''))
            answer = choose(r['question'], 'real_' + r['id'], r['options'])
            if st.button('核对此证据题', key='real_check_' + r['id']):
                feedback(p.choice(answer, r['answer'], r['reason']))
    W['results']['s1_real_ok'] = all(W['answers'].get('real_' + r['id']) == r['answer'] for r in cases) and len(cases) > 0

def stage2_lab():
    st.subheader('1. Co-HTL 高频单位/基准换算与缺失语义小表（含料水比 1:8 高频坑）')
    overview = pd.DataFrame([
        {'记录': r['key'], '分组': r['part'], '字段': r['field'], '原始值': r.get('display_raw', r['raw']), '原单位': r['raw_unit'], '目标单位': r['target_unit']}
        for r in p.STAGE2_MINI_ROWS
    ])
    show_df(overview, hide_index=True, width='stretch')

    actual = []
    checks = []
    for pair_start in range(0, len(p.STAGE2_MINI_ROWS), 2):
        cols = st.columns(2)
        for offset, r in enumerate(p.STAGE2_MINI_ROWS[pair_start:pair_start + 2]):
            key = r['key']
            with cols[offset]:
                with st.container(border=True):
                    raw_show = f"{r.get('display_raw', r['raw'])} {r['raw_unit']}".strip()
                    tgt_show = f" → `{r['target_unit']}`" if r['target_unit'] else " → 核对来源与独立性"
                    st.markdown(f"**{key} · {r['field']}**：`{raw_show}`{tgt_show}")
                    val = line('处理后数值（无依据时留空）', 's2_value_' + key)
                    status = choose('语义状态', 's2_status_' + key, ['可比有效值', '未报告', '不适用', '待证据/待核对'])
                    note = line('处理规则/待补查依据（必填）', 's2_note_' + key)
                    kind = 'solids' if key == 'A03' else None
                    if r['expected'] is not None:
                        num_res = p.numeric(val, r['expected'], atol=r['atol'], kind=kind, hint=r['hint'])
                        number_ok = num_res['ok']
                    else:
                        number_ok = val.strip() == ''
                    okay = number_ok and status == r['status'] and bool(note.strip())
                    checks.append(okay)
                    if st.button(f'核对 {key}', key='clean_' + key):
                        if r['expected'] is not None:
                            feedback(p.numeric(val, r['expected'], atol=r['atol'], kind=kind, hint=r['hint']))
                        elif val.strip():
                            st.warning('当前证据不足以填数，应留空数值并用状态明确标注。')
                        else:
                            st.success('数值留空符合证据状态；继续核对状态和依据。')
                        feedback(p.choice(status, r['status'], r['hint']))
                        if not note.strip():
                            st.warning('请填写“处理规则/待补查依据”，否则本行未完成。')
                    actual.append({
                        '记录': key, '字段': r['field'], '原始值': r.get('display_raw', r['raw']),
                        '原单位': r['raw_unit'], '处理值': val, '目标单位': r['target_unit'],
                        '状态': status, '处理依据': note,
                    })
    output = pd.DataFrame(actual)
    c1, c2 = st.columns(2)
    with c1:
        csv_download('导出清洗小表 CSV', output, '清洗后的教学小表.csv', 'clean_dl')
    with c2:
        log = output.copy()
        log['记录时间'] = storage.stamp()
        csv_download('导出小表处理日志 CSV', log, '小表数据处理日志.csv', 'log_dl')
    elementary_ok = all(checks)

    st.subheader('2. 整行实验记录留痕清洗（自动保留全部原始列与操作日志）')
    whole_ok = []
    for variant, desc in [('A', 'A带做：K/h换算、daf暂缓、70:40错误配比拒归一、负产率待核、同ID重复去重'),
                          ('B', 'B独立：℉→℃、s→min、湿基缺水分暂缓、乙醇非水反应排除/对照')]:
        raw = e.cleaning_records(variant)
        with st.expander(f'{variant}题整行清洗 · {desc}', expanded=(variant == 'A')):
            clue_cols = [c for c in ['record_id', 'reaction_solvent', 'yield_raw', 'yield_basis', 'ratio_raw', 'temperature_raw', 'temperature_unit', 'time_raw', 'time_unit', 'catalyst_raw', 'note', 'paper_id'] if c in raw.columns]
            show_df(raw[clue_cols + [c for c in raw.columns if c not in clue_cols]], hide_index=True, width='stretch')
            choices = {}
            for _, row in raw.iterrows():
                rid = str(row['record_id'])
                ca, cb = st.columns([1, 2])
                with ca:
                    action = choose(f'{rid} 处置', 's2_whole_action_' + rid, ['纳入', '暂缓', '排除', '对照'])
                with cb:
                    reason = line(f'{rid} 依据（必填）', 's2_whole_reason_' + rid)
                choices[rid] = {'action': action, 'reason': reason}
            if st.button(f'应用并核对{variant}题整行处理', key='apply_clean_' + variant, type='primary'):
                cleaned, logs = e.clean_records(raw, choices)
                record_result('s2_whole_' + variant, {'cleaned': df_json(cleaned), 'log': df_json(logs), 'decisions': choices})
            result = W['results'].get('s2_whole_' + variant)
            if result:
                if result['decisions'] != choices:
                    st.warning('处置决定已更改；请重新点击“应用并核对”，旧结果不会自动生效。')
                st.write('另存后的有效教学表（同时保留原始值与原单位列以便审计追溯）：')
                show_df(pd.DataFrame(result['cleaned']), hide_index=True, width='stretch')
                st.write('逐行处理日志（含原值摘要、转换值与依据）：')
                show_df(pd.DataFrame(result['log']), hide_index=True, width='stretch')
                d1, d2 = st.columns(2)
                with d1:
                    csv_download(f'导出{variant}题清洗表 CSV', pd.DataFrame(result['cleaned']), f'{variant}_清洗实验表.csv', 'whole_clean_' + variant)
                with d2:
                    csv_download(f'导出{variant}题处理日志 CSV', pd.DataFrame(result['log']), f'{variant}_处理日志.csv', 'whole_log_' + variant)
                ok_v = (
                    result['decisions'] == choices
                    and len(result['cleaned']) >= 2
                    and all(c.get('action') and c.get('reason', '').strip() for c in choices.values())
                    and not any('未完成' in str(x.get('status', '')) or '需修正' in str(x.get('status', '')) for x in result['log'])
                )
                whole_ok.append(ok_v)
            else:
                whole_ok.append(False)
    W['results']['s2_elementary_ok'] = elementary_ok
    W['results']['s2_whole_A_ok'] = whole_ok[0]
    W['results']['s2_whole_B_ok'] = whole_ok[1]
    W['results']['s2_clean_ok'] = elementary_ok and all(whole_ok)

def stage_eda_lab():
    df = e.dataset()
    eda = e.eda_summary(df)

    cn_col = {
        **e.LABELS,
        **e.DERIVED_LABELS,
        e.TARGET: '油产率（预测目标，干进料基 wt%）',
    }
    cn_col_short = {
        'biomass_fraction': '生物质配比',
        'temperature_C': '反应温度(℃)',
        'time_min': '停留时间(min)',
        'solids_wt_pct': '含固率(wt%)',
        'mix_C_dry_pct': '混料碳(%)',
        'mix_H_dry_pct': '混料氢(%)',
        'mix_N_dry_pct': '混料氮(%)',
        'mix_ash_dry_pct': '混料灰分(%)',
        'system': '原料体系',
        'separation_solvent': '分离溶剂',
        'yield_wt_pct': '油产率(wt%)',
        'H_C_atomic': '混料氢碳比(H/C)',
        'severity_logR0': '水热严苛度因子',
        'temp_ratio_inter': '温度×配比交互项',
    }
    cn_model = {
        '均值基准': '均值基准（只猜平均数）',
        'LR': '岭回归（线性模型）',
        'DT': '决策树',
        'RF': '随机森林（树模型）',
        'SVR': '支持向量回归（SVR）',
        'GBDT': '梯度提升树（GBDT）',
        'XGBoost': '极端梯度提升（XGBoost）',
        'ANN': '神经网络',
    }
    cn_imputer = {
        'median': '中位数填补',
        'mean': '均值填补',
        'knn': '近邻填补（KNN）',
    }
    cn_scaler = {
        'none': '不缩放（原始数值）',
        'standard': '标准缩放（Standard）',
        'robust': '稳健缩放（Robust）',
        'minmax': '归一化0~1（MinMax）',
    }
    cn_mode_short = {
        'batch': '按实验批次分组',
        'paper': '按论文来源分组',
    }

    st.subheader('1. 数据“体检表”与分布直方图（先看缺不缺数、数值有多大）')
    st.info('**这一步看什么？** 就像做实验前先清点试剂：看清每个指标有没有空缺（空缺条数）、大概在什么数值范围（最小值至最大值）。留意不同指标的量级差很大（例如温度约 280 至 360，而配比只有 0.25 至 0.75）。')
    stats_disp = eda['stats'][[
        '中文说明', '非空数', '缺失数', '缺失率%', '均值', '标准差', '最小值', '中位数', '最大值', '偏度', '字段'
    ]].rename(columns={
        '中文说明': '指标名称',
        '非空数': '有效条数',
        '缺失数': '空缺条数',
        '缺失率%': '空缺占比(%)',
        '均值': '平均值',
        '标准差': '离散程度(标准差)',
        '偏度': '偏度(0≈左右对称)',
        '字段': '英文列名(参考)',
    })
    show_df(stats_disp, hide_index=True, width='stretch')
    col_pick = st.selectbox(
        '选择要查看分布直方图的数值指标',
        eda['numeric_cols'],
        index=len(eda['numeric_cols']) - 1,
        format_func=lambda c: cn_col.get(c, c),
        key='eda_dist_col',
    )
    s = df[col_pick].dropna()
    col_label = cn_col.get(col_pick, col_pick)
    hist = alt.Chart(pd.DataFrame({col_pick: s})).mark_bar(color='#0f5c6e', opacity=0.85, cornerRadiusTopLeft=3, cornerRadiusTopRight=3).encode(
        x=alt.X(f'{col_pick}:Q', bin=alt.Bin(maxbins=18), title=col_label),
        y=alt.Y('count()', title='实验记录条数'),
        tooltip=[alt.Tooltip('count()', title='条数')],
    )
    mean_rule = alt.Chart(pd.DataFrame({'x': [float(s.mean())]})).mark_rule(color='#dc2626', strokeDash=[5, 4], strokeWidth=2).encode(x='x:Q')
    st.altair_chart((hist + mean_rule).properties(height=220, title=f"{cn_col_short.get(col_pick, col_label)} 分布直方图（红虚线=均值 {s.mean():.2f}，空缺 {int(df[col_pick].isna().sum())} 条）"), width='stretch')

    st.subheader('2. 指标关联热力图（看清哪些指标“绑定在一起变”）')
    st.info(
        '**格子里的数字（如 0.95、-0.95、0.00）是什么意思？** 它叫**相关系数**，范围在 **-1 到 +1** 之间：\n'
        '- **越接近 +1（深红色，如 0.95）**：强正相关——一个变大，另一个几乎同步变大；\n'
        '- **越接近 -1（深蓝色，如 -0.95）**：强负相关——一个变大，另一个几乎同步变小；\n'
        '- **越接近 0（白色）**：两者基本各走各的、没什么关联。\n'
        '如果两个输入指标之间绝对值 **> 0.8**（例如生物质配比和混料碳/氢/灰分），说明它们表达的是几乎同一件事（信息重叠），不是加得越多越好。'
    )
    c_cm1, c_cm2 = st.columns(2)
    with c_cm1:
        corr_method = st.radio('相关系数算法', ['皮尔逊相关（看直线关联）', '斯皮尔曼相关（看大小排序关联）'], horizontal=True, key='eda_corr_method')
    with c_cm2:
        corr_scope = st.radio('统计数据范围（防泄漏边界）', ['开发集（230行，排除外层测试集）', '全表概览（288行，仅看输入共线性）'], horizontal=True, key='eda_corr_scope')
    corr_df = df.iloc[e.split_plan('batch', df)['train']] if corr_scope.startswith('开发集') else df
    eda_corr = e.eda_summary(corr_df)
    cmat = eda_corr['corr_pearson'] if corr_method.startswith('皮尔逊') else eda_corr['corr_spearman']
    cmat_cn = cmat.rename(index=cn_col_short, columns=cn_col_short)
    order_cn = list(cmat_cn.columns)
    long_corr = cmat_cn.reset_index().melt(id_vars='index', var_name='指标B', value_name='相关系数').rename(columns={'index': '指标A'})
    long_corr['相关系数'] = long_corr['相关系数'].round(2)
    base_c = alt.Chart(long_corr).encode(
        x=alt.X('指标A:N', sort=order_cn, title='', axis=alt.Axis(labelAngle=-35, labelOverlap=False, labelLimit=200)),
        y=alt.Y('指标B:N', sort=order_cn, title='', axis=alt.Axis(labelOverlap=False, labelLimit=200)),
    )
    rects = base_c.mark_rect().encode(
        color=alt.Color('相关系数:Q', scale=alt.Scale(scheme='redblue', domain=[-1, 1], reverse=True), title='相关系数'),
        tooltip=['指标A', '指标B', '相关系数'],
    )
    txt = base_c.mark_text(fontSize=10).encode(
        text=alt.Text('相关系数:Q', format='.2f'),
        color=alt.condition('abs(datum.相关系数) > 0.55', alt.value('white'), alt.value('#0f172a')),
    )
    st.altair_chart((rects + txt).properties(height=370, title=f"{'皮尔逊' if corr_method.startswith('皮尔逊') else '斯皮尔曼'}关联矩阵 · {'开发集 230行' if corr_scope.startswith('开发集') else '全表 288行'}（深色=强关联）"), width='stretch')
    st.caption('防泄漏规范：凡涉及预测目标“油产率”的相关性筛选与特征评估，应在留出外层测试集后的**开发集**内进行。')

    st.subheader('3. 特征消融对照实验（加哪些特征才真有用？）')
    st.info('**什么是“消融实验”？** 就是做控制变量对照：看看模型**只靠 4 个反应条件**猜得准不准、**加上全部原料指标**准了多少、**再额外拼出化工衍生指标**（如氢碳比 H/C、水热严苛度）是帮了忙还是帮了倒忙。**重点盯「验证平均误差（百分点）」，数字越小越准！**')
    f1, f2 = st.columns(2)
    with f1:
        sel_num = st.multiselect(
            '选择原始数值特征',
            e.NUMERIC,
            default=W['answers'].get('s_eda_num', e.NUMERIC),
            format_func=lambda c: cn_col.get(c, c),
            key='w_s_eda_num',
        )
        sel_cat = st.multiselect(
            '选择原始类别特征',
            e.CATEGORICAL,
            default=W['answers'].get('s_eda_cat', e.CATEGORICAL),
            format_func=lambda c: cn_col.get(c, c),
            key='w_s_eda_cat',
        )
    with f2:
        add_hc = check('构造混料原子比 H/C（Van Krevelen 描述符）', 's_eda_hc')
        add_sev = check('构造水热严苛度因子 log10(R0)（温时耦合）', 's_eda_sev')
        add_int = check('构造温度 × 生物质配比交互项', 's_eda_int')
        fe_mode = choose('消融验证分组方式', 's_eda_mode', ['batch', 'paper'], e.MODE_LABELS, default='batch') or 'batch'
        fe_model = choose('用来测试的模型', 's_eda_model', ['LR', 'RF', 'SVR', 'GBDT', 'XGBoost'], {k: cn_model.get(k, k) for k in ['LR', 'RF', 'SVR', 'GBDT', 'XGBoost']}, default='RF') or 'RF'
    fe_cfg_cur = {'mode': fe_mode, 'model': fe_model, 'num_cols': list(sel_num), 'cat_cols': list(sel_cat), 'hc': bool(add_hc), 'sev': bool(add_sev), 'int': bool(add_int)}
    if st.button('运行特征工程消融对比（同划分 CV）', disabled=(not sel_num and not sel_cat), type='primary'):
        with st.spinner('在相同分组交叉验证下对比不同特征组合……'):
            fe_df = e.feature_ablation(sel_num, sel_cat, add_hc=add_hc, add_severity=add_sev, add_temp_ratio=add_int, model_name=fe_model, mode=fe_mode)
            record_result('s_eda_fe', {'rows': df_json(fe_df), **fe_cfg_cur})
    fe_res = W['results'].get('s_eda_fe')
    fe_current = bool(
        fe_res
        and (sel_num or sel_cat)
        and all(fe_res.get(k, v) == v for k, v in fe_cfg_cur.items())
    )
    if fe_res:
        if not fe_current:
            st.warning('上方特征或分组/模型选项已更改；下方仍是上次运行结果，请重新点击“运行特征工程消融对比”使新设置生效。')
        fe_tbl = pd.DataFrame(fe_res['rows'])
        fe_disp = fe_tbl[['特征方案', 'CV_MAE（百分点）', '训练MAE（百分点）', 'CV_R²', '特征数', '模型', '折间MAE标准差', '过拟合差值（百分点）']].copy()
        fe_disp.loc[fe_disp['模型'] == '均值基准', '特征数'] = 0
        fe_disp['模型'] = fe_disp['模型'].map(lambda m: cn_model.get(m, m))
        fe_disp = fe_disp.rename(columns={
            '特征方案': '特征组合方案',
            '模型': '所用模型',
            '特征数': '特征数',
            '训练MAE（百分点）': '训练集误差',
            'CV_MAE（百分点）': '验证平均误差(越低越准)',
            'CV_R²': '拟合度R²',
            '折间MAE标准差': '批次间波动',
            '过拟合差值（百分点）': '过拟合差值',
        })
        show_df(fe_disp, hide_index=True, width='stretch')
        fe_max = float(fe_disp['验证平均误差(越低越准)'].max()) if len(fe_disp) else 5.0
        fe_base = alt.Chart(fe_disp).encode(
            y=alt.Y('特征组合方案:N', sort='x', title='', axis=alt.Axis(labelOverlap=False, labelLimit=260)),
            x=alt.X(
                '验证平均误差(越低越准):Q',
                title='开发内部交叉验证误差（百分点，柱子越短越准）',
                scale=alt.Scale(domain=[0, round(fe_max * 1.15, 2)]),
                axis=alt.Axis(tickCount=6, grid=True),
            ),
        )
        fe_bars = fe_base.mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
            tooltip=['特征组合方案', '验证平均误差(越低越准)', '训练集误差', '拟合度R²', '特征数'],
        )
        fe_lbls = fe_base.mark_text(align='left', dx=6, fontSize=11, fontWeight='bold', color='#0f172a').encode(
            text=alt.Text('验证平均误差(越低越准):Q', format='.3f'),
        )
        fe_bar = (fe_bars + fe_lbls).properties(
            height=220,
            autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
            padding={'top': 10, 'left': 8, 'right': 28, 'bottom': 10},
            title=alt.TitleParams(
                f"特征组合误差对比（{cn_model.get(fe_res['model'], fe_res['model'])} · {cn_mode_short.get(fe_res['mode'], fe_res['mode'])}）",
                anchor='start',
                offset=10,
            ),
        )
        st.altair_chart(fe_bar, width='stretch')

    st.subheader('4. 预处理消融实验：填补空缺与数值缩放对不同模型的影响')
    st.info(
        '**什么是“插补”和“缩放”？**\n'
        '- **插补**：数据表里有空格（比如停留时间没记录）时，用中位数/平均值等方法自动补上（且只在训练集内部算，防泄漏）。\n'
        '- **缩放**：把不同单位的列拉到差不多大小（比如温度是 300 多，配比只有 0.5；如果不缩放，靠算“距离”的 **支持向量回归 SVR** 会被温度这种大数字主导、学不进小尺度特征，而 **随机森林** 按单列切分则几乎不在乎）。\n'
        '点击下方按钮亲自对比三类模型（岭回归 LR / 支持向量回归 SVR / 随机森林 RF）在四种缩放下的真实误差！'
    )
    p1, p2 = st.columns(2)
    with p1:
        imp_choice = choose('数值缺失插补方式（折内拟合）', 's_eda_imp', ['median', 'mean', 'knn'], {'median': '中位数填补（稳健默认）', 'mean': '均值填补', 'knn': '近邻填补（KNN，折内先标准化再找相近样本）'}, default='median') or 'median'
    with p2:
        prep_mode = choose('预处理对比分组方式', 's_eda_prep_mode', ['batch', 'paper'], e.MODE_LABELS, default='batch') or 'batch'
    if st.button('实跑对比：不缩放 vs Standard / Robust / MinMax（LR / SVR / RF）', type='primary'):
        with st.spinner('对比 3 类模型 × 4 种缩放策略……'):
            prep_df = e.preprocessing_ablation(mode=prep_mode, imputer=imp_choice)
            record_result('s_eda_prep', {'rows': df_json(prep_df), 'mode': prep_mode, 'imputer': imp_choice})
    prep_res = W['results'].get('s_eda_prep')
    prep_current = bool(prep_res and prep_res.get('mode') == prep_mode and prep_res.get('imputer') == imp_choice)
    if prep_res:
        if not prep_current:
            st.warning('上方插补或分组选项已更改；下方仍是上次预处理消融结果，请重新点击运行按钮更新。')
        cn_scaler_short = {'none': '不缩放', 'standard': '标准缩放', 'robust': '稳健缩放', 'minmax': '0至1归一化'}
        ptbl = pd.DataFrame(prep_res['rows'])
        ptbl_disp = ptbl[['模型', '缩放', 'CV_MAE（百分点）', '训练MAE（百分点）', 'CV_R²', '插补', '折间MAE标准差']].copy()
        ptbl_disp['模型'] = ptbl_disp['模型'].map(lambda m: cn_model.get(m, m))
        ptbl_disp['插补'] = ptbl_disp['插补'].map(lambda x: cn_imputer.get(x, x))
        ptbl_disp['缩放短名'] = ptbl_disp['缩放'].map(lambda x: cn_scaler_short.get(x, x))
        ptbl_disp['缩放'] = ptbl_disp['缩放'].map(lambda x: cn_scaler.get(x, x).replace('0~1', '0至1'))
        ptbl_disp = ptbl_disp.rename(columns={
            '模型': '模型类型',
            '插补': '填补方式',
            '缩放': '缩放方式',
            '训练MAE（百分点）': '训练集误差',
            'CV_MAE（百分点）': '验证平均误差(越低越准)',
            'CV_R²': '拟合度R²',
            '折间MAE标准差': '批次间波动',
        })
        show_df(ptbl_disp.drop(columns=['缩放短名']), hide_index=True, width='stretch')
        scaler_order = ['不缩放', '标准缩放', '稳健缩放', '0至1归一化']
        model_order = [cn_model.get(m, m) for m in ['LR', 'SVR', 'RF']]
        p_max = float(ptbl_disp['验证平均误差(越低越准)'].max()) if len(ptbl_disp) else 5.0
        y_top = max(5.0, float(np.ceil(p_max * 1.18 * 2) / 2))
        p_base = alt.Chart(ptbl_disp).encode(
            x=alt.X('缩放短名:N', sort=scaler_order, title='数值缩放方式', axis=alt.Axis(labelAngle=0, labelOverlap=False)),
            xOffset=alt.XOffset('模型类型:N', sort=model_order),
        )
        p_bars = p_base.mark_bar(cornerRadiusEnd=3).encode(
            y=alt.Y(
                '验证平均误差(越低越准):Q',
                title='验证 MAE（百分点）',
                scale=alt.Scale(domain=[0, y_top]),
                axis=alt.Axis(tickCount=6, grid=True),
            ),
            color=alt.Color(
                '模型类型:N',
                sort=model_order,
                title='模型类型',
                legend=alt.Legend(orient='top', titleOrient='left', direction='horizontal'),
            ),
            tooltip=['模型类型', '缩放方式', '验证平均误差(越低越准)', '训练集误差', '拟合度R²'],
        )
        p_lbls = p_base.mark_text(dy=-6, fontSize=11, fontWeight='bold', color='#0f172a').encode(
            y=alt.Y('验证平均误差(越低越准):Q'),
            text=alt.Text('验证平均误差(越低越准):Q', format='.2f'),
        )
        pchart = (p_bars + p_lbls).properties(
            height=300,
            autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
            padding={'top': 14, 'left': 8, 'right': 8, 'bottom': 10},
            title=alt.TitleParams(
                f"四种缩放对三类模型的影响（{cn_imputer.get(prep_res['imputer'], prep_res['imputer'])} · {cn_mode_short.get(prep_res['mode'], prep_res['mode'])}）",
                subtitle='柱子越短越准 · 柱顶数字为验证平均误差（百分点）',
                anchor='start',
                offset=12,
            ),
        )
        st.altair_chart(pchart, width='stretch')
        st.caption('怎么看上表与上图：① 观察 **随机森林（树模型）**，无论选哪种缩放，训练集误差和验证误差几乎纹丝不动；② 观察 **支持向量回归（SVR）**，不缩放时训练集误差高达约 3.9（被温度大数值压住、几乎没学到细粒度规律），改为标准/稳健缩放后训练集误差立刻降到约 1.6、验证误差也随缩放方式明显波动（说明距离/核模型对尺度敏感，必须选对折内缩放）。')

    eda_note = text('基于以上两项实跑结果，写一句你的特征工程与预处理结论（引用实际验证误差数字即可）', 's_eda_note', height=80)
    W['results']['s_eda_fe_current'] = fe_current
    W['results']['s_eda_prep_current'] = prep_current
    W['results']['s_eda_ready'] = bool(fe_current and prep_current and eda_note.strip() and (sel_num or sel_cat))

def stage3_lab():
    with st.expander('🔬 误差直觉实验室：拖动单条异常误差，实时看 MAE / RMSE / R² 如何变化', expanded=True):
        st.caption('这里内置了 **4 条演示实验**（实测产率固定为 25、32、38、45 wt%）。前 3 条预测只偏了 ±1 个百分点；你拖动的滑块是**人为把第 4 条的预测产率往上调高多少（高估误差）**，用来感受“只有 1 条猜偏很多”时 MAE、RMSE、R² 各自怎么反应。')
        err4 = st.slider('设定第 4 条实验的预测高估误差（百分点，即第 4 条预测值 = 45 + 滑块值）', 0.0, 15.0, 4.0, 0.5, key='err_lab_slider')
        y_demo = np.array([25.0, 32.0, 38.0, 45.0])
        errs_demo = np.array([1.0, -1.0, 1.0, err4])
        p_demo = y_demo + errs_demo
        m_demo = e.metrics(y_demo, p_demo)
        demo_tbl = pd.DataFrame({
            '演示实验': ['第1条（固定）', '第2条（固定）', '第3条（固定）', '第4条（随滑块变）'],
            '实测产率(wt%)': y_demo,
            '预测产率(wt%)': p_demo,
            '误差(预测−实测)': [f'{v:+.1f}' for v in errs_demo],
            '绝对误差 |e|': np.abs(errs_demo),
            '误差平方 e²': np.round(errs_demo ** 2, 2),
        })
        show_df(demo_tbl, hide_index=True, width='stretch')
        st.caption(
            f"当前实时算式：**MAE** = (1 + 1 + 1 + {err4:g}) ÷ 4 = **{m_demo['MAE（百分点）']:.2f}**；"
            f"**RMSE** = √[(1 + 1 + 1 + {err4**2:.2f}) ÷ 4] = **{m_demo['RMSE（百分点）']:.2f}**"
            f"（第 4 条平方项 {err4**2:.2f} 会剧烈拉高 RMSE）。"
        )
        k1, k2, k3, k4 = st.columns(4)
        k1.metric('MAE（百分点）', f"{m_demo['MAE（百分点）']:.2f}")
        k2.metric('RMSE（百分点）', f"{m_demo['RMSE（百分点）']:.2f}", delta=f"比MAE高 {m_demo['RMSE（百分点）'] - m_demo['MAE（百分点）']:.2f}")
        k3.metric('R²（无量纲）', f"{m_demo['R²']:.3f}")
        k4.metric('第4条单独误差', f"+{err4:.1f} 百分点")
        bar_df = pd.DataFrame([
            {'指标': 'MAE', '说明': '平均绝对误差', '数值（百分点）': round(m_demo['MAE（百分点）'], 3)},
            {'指标': 'RMSE', '说明': '均方根误差', '数值（百分点）': round(m_demo['RMSE（百分点）'], 3)},
        ])
        bar_base = alt.Chart(bar_df).encode(
            x=alt.X('数值（百分点）:Q', scale=alt.Scale(domain=[0, 9.5]), title='误差数值（百分点）'),
            y=alt.Y('指标:N', title='', sort=['MAE', 'RMSE']),
        )
        bar_marks = bar_base.mark_bar(cornerRadiusEnd=4, size=26).encode(
            color=alt.Color('指标:N', scale=alt.Scale(range=['#0f5c6e', '#d97706']), legend=None),
            tooltip=['指标', '说明', '数值（百分点）'],
        )
        bar_lbls = bar_base.mark_text(align='left', dx=6, fontSize=12, fontWeight='bold', color='#0f172a').encode(
            text=alt.Text('数值（百分点）:Q', format='.2f'),
        )
        bar = (bar_marks + bar_lbls).properties(
            height=150,
            autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
            padding={'top': 10, 'left': 8, 'right': 28, 'bottom': 10},
            title=alt.TitleParams('把滑块拖到 12 以上，看 RMSE（均方根误差）被单点大误差拉开、R² 跌破 0', anchor='start', offset=10),
        )
        st.altair_chart(bar, width='stretch')

    for part in ['A', 'B']:
        task = p.ERROR_TASKS[part]
        answers = p.error_answers(part)
        st.subheader(f"{part}题 · " + ('逐步带做（宽范围 20—50 wt%）' if part == 'A' else '独立核对（窄范围 30—33 wt%）'))
        st.write(task['context'])
        step = st.radio('本题当前学习步骤（建议 1 → 2 → 3）', ['1 逐条误差与MAE', '2 再学RMSE', '3 最后学R²与基准'], key='err_step_' + part, horizontal=True)
        prev_signed = [str(W['answers'].get(f's3_{part}_signed_{i}', '') or '').strip() for i in range(4)]
        prev_abs = [str(W['answers'].get(f's3_{part}_abs_{i}', '') or '').strip() for i in range(4)]
        prev_mae = str(W['answers'].get(f's3_{part}_mae', '') or '').strip()
        base_tbl = pd.DataFrame({'序号': [1, 2, 3, 4], '实测产率（wt%）': task['actual'], '预测产率（wt%）': task['predicted']})
        if not step.startswith('1'):
            base_tbl['我在第1步填的误差'] = [x if x else '未填' for x in prev_signed]
            base_tbl['我在第1步填的绝对误差'] = [x if x else '未填' for x in prev_abs]
        show_df(base_tbl, hide_index=True, width='stretch')
        if step.startswith('1'):
            st.write('先算每条 **有符号误差 = 预测 − 实测**，再取绝对值，最后 4 条求和 ÷ 4 得 **MAE**。')
            entries = []
            for i, (actual, pred) in enumerate(zip(task['actual'], task['predicted'])):
                c1, c2 = st.columns(2)
                with c1:
                    signed = line(f'第{i+1}条：{pred:g} − {actual:g} =', f's3_{part}_signed_{i}')
                with c2:
                    absolute = line(f'第{i+1}条绝对误差（百分点）', f's3_{part}_abs_{i}')
                entries.append((signed, absolute))
            cm1, cm2 = st.columns(2)
            with cm1:
                value = line('我算出的 MAE', f's3_{part}_mae')
            with cm2:
                unit = choose('MAE 单位', f's3_{part}_mae_unit', ['百分点', '百分比准确率', '无量纲'])
            if st.button(f'核对 {part}题误差与MAE', key='mae_check_' + part, type='primary'):
                ok = True
                for i, (signed, absolute) in enumerate(entries):
                    rs = p.numeric(signed, answers['residual'][i], kind='signed')
                    ra = p.numeric(absolute, answers['absolute'][i], kind='abs')
                    if not (rs['ok'] and ra['ok']):
                        st.write(f'**第{i+1}条**')
                        feedback(rs)
                        feedback(ra)
                    ok = ok and rs['ok'] and ra['ok']
                if ok:
                    st.success('4 条有符号误差与绝对误差全部正确！')
                rm = p.numeric(value, answers['mae'], unit, '百分点', kind='mae')
                feedback(rm)
                record_result(f's3_{part}_mae_ok', ok and rm['ok'])
        elif step.startswith('2'):
            st.info(f'上表已同步带出你在第 1 步填的 4 条误差（第 1 步 MAE = `{prev_mae or "未填"}`），直接把这 4 条误差分别平方即可算 RMSE。')
            st.write('**RMSE**：4 条误差分别平方 → 求平均（MSE）→ 开平方根。单位仍是百分点。')
            cr1, cr2 = st.columns(2)
            with cr1:
                value = line('我算出的 RMSE（保留两位小数即可）', f's3_{part}_rmse')
            with cr2:
                unit = choose('RMSE 单位', f's3_{part}_rmse_unit', ['百分点', '平方百分点', '无量纲'])
            if st.button(f'核对 {part}题RMSE', key='rmse_check_' + part, type='primary'):
                r = p.numeric(value, answers['rmse'], unit, '百分点', atol=.015, kind='rmse')
                feedback(r)
                record_result(f's3_{part}_rmse_ok', r['ok'])
        else:
            base_val = task['baseline'][0]
            st.info(f'上表已同步带出你在第 1 步填的 4 条误差（第 1 步 MAE = `{prev_mae or "未填"}`）；本题事先给定的**训练均值基准 = {base_val:g} wt%**。')
            st.write('**R²** = 1 − 误差平方和（SSE） ÷ 实测围绕自身均值的平方和（SST），无量纲。**训练均值基准 MAE** = 把这 4 条全猜成训练均值时的平均绝对误差。')
            c1, c2, c3 = st.columns(3)
            with c1:
                value = line('我算出的 R²（填小数）', f's3_{part}_r2')
            with c2:
                unit = choose('R² 单位', f's3_{part}_r2_unit', ['无量纲', '%准确率', '百分点'])
            with c3:
                baseline = line('训练均值基准 MAE（百分点）', f's3_{part}_baseline')
            if st.button(f'核对 {part}题R²与基准', key='r2_check_' + part, type='primary'):
                r = p.numeric(value, answers['r2'], unit, '无量纲', kind='r2')
                b = p.numeric(baseline, answers['baseline_mae'], kind='baseline')
                feedback(r)
                feedback(b)
                record_result(f's3_{part}_r2_ok', r['ok'] and b['ok'])

        # 实时同步当前各步核对状态，改错立即失效
        v = W['answers']
        pref = f's3_{part}_'
        W['results'][pref + 'mae_ok'] = (
            all(p.numeric(v.get(pref + f'signed_{i}'), answers['residual'][i])['ok'] and p.numeric(v.get(pref + f'abs_{i}'), answers['absolute'][i])['ok'] for i in range(4))
            and p.numeric(v.get(pref + 'mae'), answers['mae'], v.get(pref + 'mae_unit'), '百分点')['ok']
        )
        W['results'][pref + 'rmse_ok'] = p.numeric(v.get(pref + 'rmse'), answers['rmse'], v.get(pref + 'rmse_unit'), '百分点', atol=.015)['ok']
        W['results'][pref + 'r2_ok'] = p.numeric(v.get(pref + 'r2'), answers['r2'], v.get(pref + 'r2_unit'), '无量纲')['ok'] and p.numeric(v.get(pref + 'baseline'), answers['baseline_mae'])['ok']

        with st.expander(f'{part}题完整核对表与预测对照/残差图（建议先算完当前步骤再展开）'):
            frame = pd.DataFrame({'实测': task['actual'], '预测': task['predicted'], '带符号误差': answers['residual'], '绝对误差': answers['absolute']})
            show_df(frame, hide_index=True, width='stretch')
            chart_parity_and_residual(frame, '实测', '预测', f'{part}题模拟手算', color_col='__none__')
            st.write(f"MAE = {answers['mae']:.3f} 百分点；RMSE = {answers['rmse']:.3f} 百分点；R² = {answers['r2']:.3f}；训练均值基准 MAE = {answers['baseline_mae']:.3f} 百分点。")
        error_export = pd.DataFrame([
            {'项目': f'第{i+1}条', '实测wt%': task['actual'][i], '预测wt%': task['predicted'][i],
             '我的误差': v.get(pref + f'signed_{i}', ''), '我的绝对误差': v.get(pref + f'abs_{i}', ''), '我的汇总值': '', '单位': ''} for i in range(4)
        ] + [
            {'项目': 'MAE', '实测wt%': '', '预测wt%': '', '我的误差': '', '我的绝对误差': '', '我的汇总值': v.get(pref + 'mae', ''), '单位': v.get(pref + 'mae_unit', '') or ''},
            {'项目': 'RMSE', '实测wt%': '', '预测wt%': '', '我的误差': '', '我的绝对误差': '', '我的汇总值': v.get(pref + 'rmse', ''), '单位': v.get(pref + 'rmse_unit', '') or ''},
            {'项目': 'R²', '实测wt%': '', '预测wt%': '', '我的误差': '', '我的绝对误差': '', '我的汇总值': v.get(pref + 'r2', ''), '单位': v.get(pref + 'r2_unit', '') or ''},
            {'项目': '训练均值基准MAE', '实测wt%': '', '预测wt%': '', '我的误差': '', '我的绝对误差': '', '我的汇总值': v.get(pref + 'baseline', ''), '单位': '百分点'},
        ])
        csv_download(f'导出{part}题完整误差核对表 CSV', error_export, f'{part}_误差核对表.csv', 'err_dl_' + part)

def stage4_lab():
    with st.expander('💡 零基础场景例子：这 288 条数据能干什么？什么是“实验批次”？4 种切分对应什么用途？', expanded=True):
        st.markdown(
            '**这份数据能干什么？** 把 288 条历史“原料 + 温度/时间 → 实测油产率”交给模型，就能建一个“虚拟反应釜”：'
            '① **少做冤枉实验**（1 秒预估 30 组新条件的出油率，先挑出最有希望的 2–3 组进实验室真做）；'
            '② **找主导规律**（看清到底是升温、加塑料还是氢碳比在起作用）；'
            '③ **排查异常文献**（抓出因萃取溶剂或口径不同导致的产率偏移）。\n\n'
            '**什么是“一个实验批次（B1/B2/B3）”？** 不是同条件重复实验，而是**同一篇论文里同一锅混料（如配比 0.25）、同一台设备连续测出的 8 组不同温度/时间/固含率实验**。\n\n'
            '**4 种切分分别考什么真实场景（难度：同设备 < 换设备 < 换原料）：**\n'
            '- **按行随机（会出现大量红格）**：把同一批 8 条实验拆进训练和测试。只适合**“同批漏测 2 个点想同批内插补点”**；拿它代表新实验/新论文就是泄题虚高分。\n'
            '- **按实验批次留出（batch ≈ 同实验室/同设备，换新配料新工况）**：同一篇论文的 B1、B2 拿去训练，B3 拿去考试——检验**自己课题组同一套设备下周换批料再测**准不准。\n'
            '- **按模拟论文留出（paper ≈ 换别的实验室/新设备/新操作员）**：把整篇论文（整竖列 B1+B2+B3）全留作考题——检验拿到**别人实验室新发表的论文**能不能迁移。\n'
            '- **按原料体系留出（system ≈ 设备、实验室、连原料种类全换新）**：把整个未见原料体系（连续 4 列）全留作考题——检验**跨全新原料外推**有多大风险。'
        )
    mode_labels = {
        'row': '按行随机（观察同一批次/论文被撕裂混入）',
        'batch': '按实验批次留出（已见体系新工况）',
        'paper': '按模拟论文留出（新论文来源迁移）',
        'system': '按原料体系留出（未见原料组合迁移）',
    }
    dim_labels = {'paper_id': '模拟论文来源', 'batch_id': '实验批次', 'system': '原料体系'}
    c1, c2 = st.columns([1, 2])
    with c1:
        mode = choose('选择要检查的验证划分', 'split_mode', list(mode_labels), mode_labels)
    with c2:
        target_note = text(
            '写明你希望验证的应用问题（新工况 / 新论文 / 未见体系）及允许/禁止的重叠',
            's4_target',
            placeholder='写法示例：我想评估模型在“已见体系换新批次工况”下的预测误差；禁止同一实验批次跨训练与测试重叠，允许不同批次共享论文来源与原料体系。',
            height=90,
        )
    if st.button('生成划分、绘制来源矩阵并检查交集', disabled=mode is None, type='primary'):
        plan = e.split_plan(mode)
        f = e.dataset()
        tr = f.iloc[plan['train']]
        te = f.iloc[plan['test']]
        rows = [
            {'分组维度': col, '维度说明': dim_labels[col], '训练组数': int(tr[col].nunique()),
             '测试组数': int(te[col].nunique()), '交集组数': len(set(tr[col]) & set(te[col]))}
            for col in ['paper_id', 'batch_id', 'system']
        ]
        checked = dict(W['results'].get('s4_checked_modes', {}))
        checked[mode] = plan['summary']
        W['results']['s4_checked_modes'] = checked
        record_result('s4_split', {
            'mode': mode, 'overlap': rows, 'summary': plan['summary'],
            'train_ids': tr.record_id.tolist(), 'test_ids': te.record_id.tolist(),
        })
    result = W['results'].get('s4_split')
    checked = W['results'].get('s4_checked_modes', {})
    if result:
        if result['mode'] != mode:
            st.warning('上方选项已改；下方仍展示上次划分结果，点击按钮重新生成即可更新。')
        mat = e.split_matrix(result['mode']).copy()
        role_domain = ['跨训练/测试混入！', '外层最终测试（锁定）', '开发·第1折', '开发·第2折', '开发·第3折', '开发·第4折', '开发（多折混入）']
        role_colors = ['#dc2626', '#1e293b', '#16a34a', '#0284c7', '#db2777', '#7c3aed', '#f59e0b']
        role_short = {
            '跨训练/测试混入！': '混入!',
            '外层最终测试（锁定）': '测试',
            '开发·第1折': '1折',
            '开发·第2折': '2折',
            '开发·第3折': '3折',
            '开发·第4折': '4折',
            '开发（多折混入）': '多折',
        }
        mat['格内标签'] = mat['归属角色'].map(lambda r: role_short.get(r, r))
        heat_base = alt.Chart(mat).encode(
            x=alt.X('论文来源:N', title='12 篇模拟论文（按体系排列）', sort=sorted(mat['论文来源'].unique()), axis=alt.Axis(labelAngle=-45, labelOverlap=False)),
            y=alt.Y('批次:N', title='实验批次', sort=['B1', 'B2', 'B3']),
        )
        heat_rect = heat_base.mark_rect(stroke='#ffffff', strokeWidth=2, cornerRadius=4).encode(
            color=alt.Color('归属角色:N', scale=alt.Scale(domain=role_domain, range=role_colors), title='集合归属'),
            tooltip=['论文来源', '完整批次', '原料体系', '归属角色', '训练行数', '测试行数'],
        )
        heat_txt = heat_base.mark_text(fontSize=12, fontWeight='bold', color='#ffffff').encode(
            text='格内标签:N',
        )
        heat = (heat_rect + heat_txt).properties(
            height=260,
            autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
            padding={'top': 12, 'left': 8, 'right': 8, 'bottom': 10},
            title=alt.TitleParams(f"来源分组矩阵 · {MODE_CN_SHORT.get(result['mode'], result['mode'])}", anchor='start', offset=10),
        )
        st.altair_chart(heat, width='stretch')
        st.caption('一眼读图：红色格表示同一批次被撕裂进训练与测试（存在来源混入）；深蓝黑格是锁定的外层最终测试；其余色块是开发集内部各交叉验证折。')
        st.markdown('**来源交集核对表**（交集组数为 0 才说明该维度完全隔离）')
        show_df(pd.DataFrame(result['overlap']), hide_index=True, width='stretch')
        st.markdown('**样本与组数摘要**')
        summary_val = result['summary']
        show_df(pd.DataFrame([summary_val]) if isinstance(summary_val, dict) else pd.DataFrame([{'摘要': summary_val}]), hide_index=True, width='stretch')
        assignments = pd.DataFrame([{'记录': x, '集合': '开发训练'} for x in result['train_ids']] + [{'记录': x, '集合': '最终测试（仅分配，未读产率评价）'} for x in result['test_ids']])
        csv_download('导出划分清单 CSV', assignments, '划分清单.csv', 'split_dl')
    if checked:
        st.subheader('本轮已检查过的划分方案横向对比')
        show_df(pd.DataFrame(list(checked.values())), hide_index=True, width='stretch')
    missing_modes = {'batch', 'paper'} - set(checked)
    if missing_modes:
        st.info('建议先看“按行随机”，再至少生成并对比 **batch（按批次）** 与 **paper（按论文）** 两种分组方案（也欢迎查看 system 2折）。')
    W['results']['s4_ready'] = bool(result and result['mode'] == mode and target_note.strip() and not missing_modes)

def stage5_lab():
    c_m1, c_m2 = st.columns(2)
    with c_m1:
        mode = choose('1. 选定本轮统一的验证方案', 'model_mode', ['batch', 'paper', 'system'], e.MODE_LABELS)
    with c_m2:
        name = choose('2. 选择本次研究的模型（自动测低/中/高三档复杂度）', 'model_name',
                      ['LR', 'DT', 'RF', 'SVR', 'GBDT', 'XGBoost', 'ANN'],
                      {k: k + ' · ' + v['label'] for k, v in e.MODEL_SPECS.items()})
    if not name or not mode:
        st.info('请先在上方选择统一的验证方案和第一个模型（建议从 LR 岭回归线性参照开始）。')
        return
    guide = MODEL_GUIDES.get(name, {})
    with st.container(border=True):
        st.markdown(f"**{name} · {guide.get('name', '')}** — {guide.get('intuitive', '')}")
        st.markdown(f"- **本次改变参数：** {guide.get('parameter', '')}")
        st.markdown(f"- **观察重点：** {guide.get('task', '')} ｜ **避坑：** {guide.get('pitfall', '')}")
    spec = e.MODEL_SPECS[name]
    param = spec['parameter']
    values = list(spec['values'])
    prediction = text(f'运行前预测：{param} 从 {values[0]} → {values[1]} → {values[-1]} 变化时，训练与验证 MAE 预计如何变化？', 's5_predict_' + name, height=75)
    locked = bool(W.get('final') or W.get('test_exposure'))
    if locked:
        st.warning('本作业已看过最终测试；仍可在开发集内部继续做探索实验与探索冻结，但旧最终测试不再提供新一轮独立评价。')
    if st.button(f'运行 {name} 三档复杂度对比（{param} = {values}）', disabled=not prediction.strip(), type='primary'):
        with st.spinner('在开发集内部各折独立拟合与评估……'):
            frames = []
            configs = []
            fold_details = {}
            base_mae = float(experiment('均值基准', '{}', mode)['table'].iloc[0]['CV_MAE（百分点）'])
            for val in values:
                cfg = {param: val}
                ex = experiment(name, json.dumps(cfg, sort_keys=True), mode)
                trow = ex['table'].iloc[0]
                cv_mae = float(trow['CV_MAE（百分点）'])
                tr_mae = float(trow['训练MAE（百分点）'])
                gain = (base_mae - cv_mae) / base_mae * 100.0 if base_mae > 0 else 0.0
                row = {
                    '模型': name, '参数': param, '设置': str(val),
                    '训练MAE（百分点）': round(tr_mae, 3),
                    'CV_MAE': round(cv_mae, 3),
                    'CV_RMSE（百分点）': round(float(trow['CV_RMSE（百分点）']), 3),
                    'CV_R²': round(float(trow['CV_R²']), 3),
                    'CV标准差': round(float(trow['折间MAE标准差']), 3),
                    '过拟合差值': round(cv_mae - tr_mae, 3),
                    '较基准降幅%': round(gain, 1),
                    '折数': int(trow['折数']),
                    '记录时间': storage.stamp(),
                }
                if ex.get('warnings'):
                    st.warning('模型训练提示：' + '；'.join(ex['warnings']))
                frames.append(row)
                fold_details[str(val)] = df_json(ex['cv_scores'])
                configs.append({
                    'name': name, 'params': cfg, 'mode': mode,
                    'train_mae': tr_mae, 'cv_mae': cv_mae,
                    'cv_rmse': float(trow['CV_RMSE（百分点）']),
                    'cv_r2': float(trow['CV_R²']),
                    'cv_std': float(trow['折间MAE标准差']),
                    'prediction': prediction, 'time': row['记录时间'],
                })
            W['experiments'].extend(configs)
            record_result('s5_compare', {'mode': mode, 'name': name, 'rows': frames, 'fold_details': fold_details})

    result = W['results'].get('s5_compare')
    if result:
        if result['name'] != name or result['mode'] != mode:
            st.warning('选择已变更；下方仍是上次标明模型/方案的复杂度结果，点击运行可更新。')
        table = pd.DataFrame(result['rows'])
        show_df(table, hide_index=True, width='stretch')
        # 复杂度过拟合曲线（Train MAE vs CV MAE）
        order = table['设置'].tolist()
        curve_domain = ['训练误差（拟合程度）', '验证误差（泛化表现）']
        curve_df = pd.concat([
            pd.DataFrame({'参数设置': table['设置'], 'MAE（百分点）': table['训练MAE（百分点）'], '曲线': curve_domain[0]}),
            pd.DataFrame({'参数设置': table['设置'], 'MAE（百分点）': table['CV_MAE'], '曲线': curve_domain[1]}),
        ], ignore_index=True)
        base_table = experiment('均值基准', '{}', result['mode'])['table']
        base_cv = float(base_table.iloc[0]['CV_MAE（百分点）'])
        line_chart = alt.Chart(curve_df).mark_line(point=alt.OverlayMarkDef(size=75)).encode(
            x=alt.X('参数设置:N', sort=order, title=f"{PARAM_CN.get(table.iloc[0]['参数'], table.iloc[0]['参数'])}（低 → 高）"),
            y=alt.Y('MAE（百分点）:Q', title='平均绝对误差（百分点）'),
            color=alt.Color('曲线:N', scale=alt.Scale(domain=curve_domain, range=['#0284c7', '#d97706']), title='误差曲线'),
            strokeDash=alt.StrokeDash('曲线:N', scale=alt.Scale(domain=curve_domain, range=[[4, 4], [1, 0]]), title='误差曲线'),
            tooltip=['曲线', '参数设置', 'MAE（百分点）'],
        )
        base_rule = alt.Chart(pd.DataFrame({'y': [base_cv]})).mark_rule(color='#dc2626', strokeDash=[6, 4], strokeWidth=2).encode(y='y:Q')
        base_lbl = alt.Chart(pd.DataFrame({'y': [base_cv], 'txt': [f'均值基准 {base_cv:.2f}']})).mark_text(align='right', dy=-6, color='#dc2626', fontSize=11).encode(y='y:Q', text='txt:N')
        st.altair_chart((line_chart + base_rule + base_lbl).properties(height=270, title=f"{MODEL_CN.get(result['name'], result['name'])} 复杂度与过拟合曲线"), width='stretch')
        best = table.loc[table['CV_MAE'].idxmin()]
        st.caption(f"读图要点：**蓝虚线** = 训练误差（越低代表背得越熟），**橙实线** = 验证误差（越低代表泛化越准），**红虚线** = 只猜平均数的均值基准（{base_cv:.2f}）。若蓝虚线猛降而橙实线反升，说明开始过拟合。本次最低验证误差为 `{best['设置']}`（{best['CV_MAE']:.3f} 百分点，过拟合差值 {best['过拟合差值']:+.3f}）。")
        if result.get('fold_details'):
            with st.expander('查看各档参数每一折的验证误差明细与均值基准表'):
                st.write('相同划分的训练均值基准：')
                show_df(base_table, hide_index=True, width='stretch')
                for setting_label, fold_rows in result['fold_details'].items():
                    st.write(f"**{MODEL_CN.get(result['name'], result['name'])} · {PARAM_CN.get(table.iloc[0]['参数'], table.iloc[0]['参数'])} = {setting_label}**")
                    show_df(pd.DataFrame(fold_rows), hide_index=True, width='stretch')

    if W['experiments']:
        st.divider()
        same_mode = [x for x in W['experiments'] if x['mode'] == mode]
        if same_mode:
            st.subheader(f'同验证方案多模型横向对比（{e.MODE_LABELS[mode]}）')
            base_cur = float(experiment('均值基准', '{}', mode)['table'].iloc[0]['CV_MAE（百分点）'])
            best_by_model = {}
            for x in same_mode:
                k = x['name']
                if k not in best_by_model or x['cv_mae'] < best_by_model[k]['cv_mae']:
                    best_by_model[k] = x
            board = pd.DataFrame([
                {
                    '模型': f"{MODEL_CN.get(v['name'], v['name'])} ({list(v['params'].values())[0] if v['params'] else ''})",
                    '模型族': v['name'],
                    '验证平均误差': round(v['cv_mae'], 3),
                    'CV_lo': round(max(0.0, v['cv_mae'] - (v.get('cv_std') or 0.0)), 3),
                    'CV_hi': round(v['cv_mae'] + (v.get('cv_std') or 0.0), 3),
                    '训练集误差': round(v['train_mae'], 3) if v.get('train_mae') is not None else None,
                    '各折误差波动': round(v['cv_std'], 3) if v.get('cv_std') is not None else None,
                }
                for v in best_by_model.values()
            ]).sort_values('验证平均误差')
            bars = alt.Chart(board).mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
                y=alt.Y('模型:N', sort='x', title='', axis=alt.Axis(labelOverlap=False, labelLimit=240)),
                x=alt.X('验证平均误差:Q', title='开发内部验证平均误差（百分点，越低越准）'),
                tooltip=['模型', '验证平均误差', '各折误差波动', '训练集误差'],
            )
            ebars = alt.Chart(board).mark_errorbar(color='#1e293b').encode(
                y=alt.Y('模型:N', sort=board['模型'].tolist()),
                x=alt.X('CV_lo:Q', title='开发内部验证平均误差（百分点，越低越准）'),
                x2='CV_hi:Q',
            )
            brule = alt.Chart(pd.DataFrame({'x': [base_cur]})).mark_rule(color='#dc2626', strokeDash=[6, 4], strokeWidth=2).encode(x='x:Q')
            st.altair_chart((bars + ebars + brule).properties(height=max(180, 42 * len(board)), title=f'多模型验证误差对比（红虚线 = 均值基准 {base_cur:.2f}）'), width='stretch')

        with st.expander('查看并导出完整实验账本（所有已运行记录）', expanded=False):
            log_raw = pd.DataFrame([{**x, 'params': fmt_params_cn(x.get('params'))} for x in W['experiments']])
            log_lead = [c for c in ['name', 'params', 'cv_mae', 'train_mae', 'cv_r2', 'cv_std', 'mode', 'imputer', 'scaler', 'time', 'prediction'] if c in log_raw.columns]
            log = log_raw[log_lead + [c for c in log_raw.columns if c not in log_lead]]
            show_df(log, hide_index=True, width='stretch')
            csv_download('导出模型实验账本 CSV', log, '模型实验记录.csv', 'model_log_dl')

        st.subheader('3. 冻结唯一方案与一次性最终测试')
        reason = text('选择与冻结理由（引用验证误差、折间波动、均值基准与过拟合差值，勿只写第一名）', 's5_reason', height=80)
        options = [
            f"{i+1} · {MODE_CN_SHORT.get(x['mode'], x['mode'])} · {MODEL_CN.get(x['name'], x['name'])}（{fmt_params_cn(x.get('params'))}）"
            + (f" [{IMPUTER_CN.get(x.get('imputer','median'), x.get('imputer','median'))}/{SCALER_CN.get(x.get('scaler','standard'), x.get('scaler','standard'))}]" if (x.get('imputer', 'median') != 'median' or x.get('scaler', 'standard') != 'standard') else "")
            + f" · 验证误差 {x['cv_mae']:.3f}"
            for i, x in enumerate(W['experiments'])
        ]
        selection = choose('从已运行实验中选定冻结方案', 's5_selected', options)
        if st.button('冻结这一方案', disabled=not selection or not reason.strip(), type='primary'):
            idx = options.index(selection)
            f = W['experiments'][idx].copy()
            f['reason'] = reason
            f['frozen_at'] = storage.stamp()
            f['evaluation_status'] = '已暴露测试后的探索方案，不再独立测试' if locked else '最终测试前冻结方案'
            W['frozen'] = f
            storage.save(W)
            st.success('探索方案已冻结（本轮不再提供独立测试）。' if locked else '方案已冻结；下方勾选承诺后可执行一次性最终测试。')

    if W.get('frozen'):
        f_prep = f" ｜ 预处理：{IMPUTER_CN.get(W['frozen'].get('imputer', 'median'), W['frozen'].get('imputer', 'median'))} / {SCALER_CN.get(W['frozen'].get('scaler', 'standard'), W['frozen'].get('scaler', 'standard'))}" if (W['frozen'].get('imputer', 'median') != 'median' or W['frozen'].get('scaler', 'standard') != 'standard') else ''
        st.info(f"当前冻结方案：**{MODEL_CN.get(W['frozen']['name'], W['frozen']['name'])}**（{fmt_params_cn(W['frozen'].get('params'))}）｜ 验证方案：{MODE_CN_SHORT.get(W['frozen']['mode'], W['frozen']['mode'])}{f_prep} ｜ 状态：{W['frozen'].get('evaluation_status', '已冻结')}")
        acknowledge = check('我确认已完全基于开发内部结果作选择，不会根据下方最终测试分数回头调参', 's5_test_ack')
        if st.button('最终测试：只评价已冻结方案', disabled=not acknowledge or locked):
            with st.spinner('正在外层最终测试集上评价冻结方案……'):
                metrics, pred = e.final_evaluation(get_frozen())
                frozen_snap = W['frozen'].copy()
                W['final'] = {'metrics': metrics, 'predictions': df_json(pred), 'time': storage.stamp(), 'frozen': frozen_snap}
                W['test_exposure'] = {'time': storage.stamp(), 'attempt': W['attempt'], 'frozen': frozen_snap.copy()}
                storage.save(W)
                st.rerun()

    if W.get('final'):
        eval_frozen = W['final'].get('frozen', W.get('test_exposure', {}).get('frozen', {}))
        ef_desc = f"{MODEL_CN.get(eval_frozen.get('name'), eval_frozen.get('name'))}（{fmt_params_cn(eval_frozen.get('params'))}，划分：{MODE_CN_SHORT.get(eval_frozen.get('mode'), eval_frozen.get('mode'))}）"
        if W.get('frozen') and eval_frozen and W.get('frozen') != eval_frozen:
            st.warning(f"注意：下方最终测试成绩归属当时评价的冻结方案【{ef_desc}】，与你后来新冻结的探索方案不同；后续探索不会改写该测试结果。")
        else:
            st.caption(f"以下最终测试结果归属冻结方案：{ef_desc}，评价时间：{W['final'].get('time', '')}。")
        fm = W['final']['metrics']
        m1, m2, m3, m4 = st.columns(4)
        m1.metric('最终测试误差 MAE', f"{fm['MAE（百分点）']:.3f} 百分点")
        m2.metric('均方根误差 RMSE', f"{fm['RMSE（百分点）']:.3f} 百分点")
        m3.metric('最终测试拟合度 R²', f"{fm['R²']:.3f}" if fm.get('R²') is not None else 'N/A')
        m4.metric('均值基准 MAE', f"{fm['均值基准MAE（百分点）']:.3f} 百分点")
        final_frame = pd.DataFrame(W['final']['predictions'])
        chart_parity_and_residual(final_frame, 'yield_wt_pct', 'prediction_wt_pct', '最终测试（模拟）')
        with st.expander('展开查看最终测试逐条预测表'):
            show_df(final_frame, hide_index=True, width='stretch')

    required = {'LR', 'DT', 'RF', 'SVR', 'GBDT', 'XGBoost'}
    active_mode = W.get('frozen', {}).get('mode') if W.get('frozen') else mode
    tried = {x['name'] for x in W['experiments'] if x['mode'] == active_mode}
    missing = required - tried
    if missing:
        st.info('同验证方案下还待运行的必学模型：' + '、'.join(sorted(missing)) + '（每次一键自动测完低/中/高三档；ANN 为选学）。')
    W['results']['s5_missing_models'] = sorted(missing)
    W['results']['s5_ready'] = not missing and bool(W.get('frozen')) and bool(W['answers'].get('s5_reason', '').strip())

    st.divider()
    st.subheader('🔬 科研实战进阶工具（自由调参 · 2D网格搜索 · 样本量学习曲线）')
    with st.expander('🎛️ 自由多参数调参实验室（自己动手同时调节多个超参数与预处理）', expanded=False):
        ft1, ft2, ft3 = st.columns(3)
        with ft1:
            t_model = st.selectbox('调参模型', ['RF', 'XGBoost', 'SVR', 'GBDT', 'LR', 'Lasso', 'ET'], format_func=lambda m: MODEL_CN.get(m, m), key='tune_m')
        with ft2:
            t_imp = st.selectbox('缺失填补方式', ['median', 'mean', 'knn'], format_func=lambda x: IMPUTER_CN.get(x, x), key='tune_imp')
        with ft3:
            t_sc = st.selectbox('数值缩放方式', ['standard', 'robust', 'minmax', 'none'], format_func=lambda x: SCALER_CN.get(x, x), key='tune_sc')
        t_params = {}
        if t_model in ('RF', 'ET'):
            tc1, tc2, tc3 = st.columns(3)
            with tc1:
                t_params['n_estimators'] = st.slider('树数量 n_estimators', 20, 300, 100, 20, key='t_rf_n')
            with tc2:
                t_params['max_depth'] = st.slider('最大树深 max_depth', 2, 20, 7, 1, key='t_rf_d')
            with tc3:
                t_params['min_samples_leaf'] = st.slider('叶子最小样本 min_samples_leaf', 1, 10, 2, 1, key='t_rf_l')
        elif t_model == 'XGBoost':
            tc1, tc2, tc3, tc4 = st.columns(4)
            with tc1:
                t_params['n_estimators'] = st.slider('树数量 n_estimators', 20, 200, 80, 20, key='t_xgb_n')
            with tc2:
                t_params['max_depth'] = st.slider('最大树深 max_depth', 2, 10, 4, 1, key='t_xgb_d')
            with tc3:
                t_params['learning_rate'] = st.select_slider('学习率 learning_rate', [0.02, 0.05, 0.08, 0.12, 0.2], value=0.08, key='t_xgb_lr')
            with tc4:
                t_params['reg_lambda'] = st.select_slider('L2正则 reg_lambda', [0.1, 1.0, 5.0, 20.0], value=1.0, key='t_xgb_reg')
        elif t_model == 'GBDT':
            tc1, tc2, tc3 = st.columns(3)
            with tc1:
                t_params['n_estimators'] = st.slider('修正轮数 n_estimators', 20, 200, 80, 20, key='t_gb_n')
            with tc2:
                t_params['max_depth'] = st.slider('单树深度 max_depth', 1, 6, 2, 1, key='t_gb_d')
            with tc3:
                t_params['learning_rate'] = st.select_slider('学习率 learning_rate', [0.02, 0.05, 0.08, 0.15], value=0.08, key='t_gb_lr')
        elif t_model == 'SVR':
            tc1, tc2, tc3 = st.columns(3)
            with tc1:
                t_params['C'] = st.select_slider('惩罚系数 C', [0.1, 1.0, 5.0, 10.0, 50.0, 100.0], value=10.0, key='t_svr_c')
            with tc2:
                t_params['epsilon'] = st.select_slider('容差带 epsilon', [0.05, 0.2, 0.5, 1.0, 2.0], value=0.3 if 0.3 in [0.05, 0.2, 0.5, 1.0, 2.0] else 0.2, key='t_svr_e')
            with tc3:
                t_params['gamma'] = st.selectbox('核宽度 gamma', ['scale', 'auto'], key='t_svr_g')
        else:
            t_params['alpha'] = st.select_slider('正则化强度 alpha', [0.001, 0.01, 0.1, 1.0, 10.0, 100.0], value=1.0, key='t_lin_a')
        ct_run, ct_add = st.columns(2)
        with ct_run:
            if st.button('在开发集 CV 上测试这组自由参数', key='run_free_tune'):
                with st.spinner('开发集折内评估中……'):
                    ex = e.custom_model_experiment(t_model, params=t_params, mode=mode, imputer=t_imp, scaler=t_sc)
                    record_result('s5_free_tune', {'table': df_json(ex['table']), 'mode': mode, 'model': t_model, 'params': t_params, 'imputer': t_imp, 'scaler': t_sc})
        ft_res = W['results'].get('s5_free_tune')
        if ft_res:
            if ft_res.get('mode') != mode:
                st.warning('上方验证方案已切换；下方仍是上次划分下的自由调参结果，点击按钮可重新计算。')
            show_df(pd.DataFrame(ft_res['table']), hide_index=True, width='stretch')
            with ct_add:
                if st.button('将此自由调参结果记入上方实验账本', key='add_free_to_ledger'):
                    row0 = ft_res['table'][0]
                    W['experiments'].append({
                        'name': ft_res['model'], 'params': ft_res['params'], 'mode': ft_res['mode'],
                        'imputer': ft_res['imputer'], 'scaler': ft_res['scaler'],
                        'train_mae': row0['训练MAE（百分点）'], 'cv_mae': row0['CV_MAE（百分点）'],
                        'cv_rmse': row0['CV_RMSE（百分点）'], 'cv_r2': row0['CV_R²'],
                        'cv_std': row0['折间MAE标准差'], 'prediction': f"自由调参（插补={ft_res['imputer']}, 缩放={ft_res['scaler']}）",
                        'time': storage.stamp(),
                    })
                    storage.save(W)
                    st.rerun()

    with st.expander('🗺️ 折内 2D 超参数网格搜索 + 热力图（严格在开发集内，不碰最终测试）', expanded=False):
        grid_preset = st.selectbox('选择 2D 网格搜索组合', [
            'RF：max_depth × min_samples_leaf',
            'XGBoost：max_depth × learning_rate',
            'SVR：C × epsilon',
        ], key='grid2d_preset')
        if st.button('运行 2D 网格搜索并绘制热力图', key='run_grid2d'):
            with st.spinner('正在逐组运行开发内部 CV 网格搜索……'):
                if grid_preset.startswith('RF'):
                    gdf = e.grid_search_2d('RF', 'max_depth', [3, 6, 10, 14], 'min_samples_leaf', [1, 2, 4, 6], mode=mode)
                    p1_name, p2_name = 'max_depth', 'min_samples_leaf'
                elif grid_preset.startswith('XGBoost'):
                    gdf = e.grid_search_2d('XGBoost', 'max_depth', [2, 4, 6, 8], 'learning_rate', [0.03, 0.08, 0.15, 0.25], mode=mode)
                    p1_name, p2_name = 'max_depth', 'learning_rate'
                else:
                    gdf = e.grid_search_2d('SVR', 'C', [0.5, 5.0, 20.0, 100.0], 'epsilon', [0.1, 0.3, 0.8, 1.5], mode=mode)
                    p1_name, p2_name = 'C', 'epsilon'
                record_result('s5_grid2d', {'rows': df_json(gdf), 'p1': p1_name, 'p2': p2_name, 'preset': grid_preset, 'mode': mode})
        g_res = W['results'].get('s5_grid2d')
        if g_res:
            if g_res.get('mode') != mode or g_res.get('preset') != grid_preset:
                st.warning('上方验证方案或网格组合已变更；下方仍是上次网格搜索结果，点击按钮可更新。')
            gdf = pd.DataFrame(g_res['rows'])
            p1n, p2n = g_res['p1'], g_res['p2']
            p1_cn, p2_cn = PARAM_CN.get(p1n, p1n), PARAM_CN.get(p2n, p2n)
            base_g = alt.Chart(gdf).encode(
                x=alt.X('param1_str:N', sort=gdf['param1_str'].unique().tolist(), title=p1_cn),
                y=alt.Y('param2_str:N', sort=gdf['param2_str'].unique().tolist(), title=p2_cn),
            )
            g_rect = base_g.mark_rect(stroke='#ffffff', strokeWidth=2).encode(
                color=alt.Color('CV_MAE（百分点）:Q', scale=alt.Scale(scheme='tealblues', reverse=True), title='验证误差（越低越准）'),
                tooltip=[
                    alt.Tooltip(p1n, title=p1_cn), alt.Tooltip(p2n, title=p2_cn),
                    alt.Tooltip('训练MAE（百分点）', title='训练集误差(百分点)'),
                    alt.Tooltip('CV_MAE（百分点）', title='验证平均误差(百分点)'),
                    alt.Tooltip('折间SD', title='各折误差波动'),
                    alt.Tooltip('过拟合差值', title='过拟合差值'),
                ],
            )
            g_txt = base_g.mark_text(fontSize=12, fontWeight='bold').encode(
                text=alt.Text('CV_MAE（百分点）:Q', format='.2f'),
                color=alt.value('#0f172a'),
            )
            st.altair_chart((g_rect + g_txt).properties(height=250, title=f"{g_res['preset']} · 开发内部验证误差热力图（划分：{MODE_CN_SHORT.get(g_res['mode'], g_res['mode'])}）"), width='stretch')
            best_g = gdf.loc[gdf['CV_MAE（百分点）'].idxmin()]
            st.caption(f"最优网格点：{p1_cn}={best_g[p1n]}，{p2_cn}={best_g[p2n]} → 验证误差 = {best_g['CV_MAE（百分点）']:.3f} 百分点（训练误差 = {best_g['训练MAE（百分点）']:.3f}，各折波动 = {best_g['折间SD']:.3f}）。")

    with st.expander('📈 样本量学习曲线（诊断：当前该继续补实验数据，还是换模型/补特征？）', expanded=False):
        lc_model = st.selectbox('选择要绘制学习曲线的模型', ['LR', 'DT', 'RF', 'SVR', 'GBDT', 'XGBoost'], index=2, format_func=lambda m: MODEL_CN.get(m, m), key='lc_model')
        if st.button('生成开发集内部学习曲线', key='run_lc'):
            with st.spinner('按体系分层交错逐步增加训练样本比例并评估内部验证集……'):
                lc_df = e.learning_curve_experiment(name=lc_model, mode=mode)
                record_result('s5_lc', {'rows': df_json(lc_df), 'model': lc_model, 'mode': mode})
        lc_res = W['results'].get('s5_lc')
        if lc_res:
            if lc_res.get('mode') != mode or lc_res.get('model') != lc_model:
                st.warning('上方验证方案或模型已变更；下方仍是上次学习曲线，点击按钮可重新计算。')
            lc_df = pd.DataFrame(lc_res['rows'])
            show_df(lc_df, hide_index=True, width='stretch')
            lc_long = pd.concat([
                pd.DataFrame({'训练样本数': lc_df['训练样本数'], 'MAE（百分点）': lc_df['训练MAE（百分点）'], '曲线': '训练 MAE'}),
                pd.DataFrame({'训练样本数': lc_df['训练样本数'], 'MAE（百分点）': lc_df['验证MAE（百分点）'], '曲线': '开发内部验证 MAE'}),
            ], ignore_index=True)
            lc_chart = alt.Chart(lc_long).mark_line(point=alt.OverlayMarkDef(size=75)).encode(
                x=alt.X('训练样本数:Q', title='开发训练样本数（行）'),
                y=alt.Y('MAE（百分点）:Q', title='平均绝对误差（百分点）'),
                color=alt.Color('曲线:N', scale=alt.Scale(range=['#0284c7', '#d97706']), legend=alt.Legend(orient='top')),
                tooltip=['曲线', '训练样本数', 'MAE（百分点）'],
            ).properties(
                height=270,
                autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                padding={'top': 12, 'left': 8, 'right': 8, 'bottom': 10},
                title=alt.TitleParams(
                    f"{MODEL_CN.get(lc_res['model'], lc_res['model'])} 学习曲线（划分：{MODE_CN_SHORT.get(lc_res['mode'], lc_res['mode'])}）",
                    anchor='start',
                    offset=10,
                ),
            )
            st.altair_chart(lc_chart, width='stretch')
            drop = float(lc_df['验证MAE（百分点）'].iloc[0] - lc_df['验证MAE（百分点）'].iloc[-1])
            gap = float(lc_df['差距（百分点）'].iloc[-1])
            st.caption(f"读图诊断：随着训练样本增加，验证 MAE 累计变化 {-drop:+.3f} 百分点，当前训练-验证差距为 {gap:.3f} 百分点。若验证曲线仍在明显下降且差距较大，补充更多独立来源数据最有价值；若双线早已在高位贴合，应优先补强关键特征。")

def stage6_lab():
    c1, c2 = st.columns([1, 2])
    with c1:
        mode = choose('诊断来源层级（严格在开发集内部）', 'diag_mode', ['batch', 'paper', 'system'], e.MODE_LABELS)
    frozen = W.get('frozen')
    model_name = frozen['name'] if frozen else 'RF'
    model_params = frozen['params'] if frozen else None
    model_imp = (frozen.get('imputer', 'median') or 'median') if frozen else 'median'
    model_sc = (frozen.get('scaler', 'standard') or 'standard') if frozen else 'standard'
    with c2:
        st.info(f"诊断模型：**{MODEL_CN.get(model_name, model_name)}**（{fmt_params_cn(model_params)}，" + ('沿用阶段6冻结配置在开发集内部重拟合' if frozen else '未冻结时以默认随机森林作为教学参照') + "）；外层最终测试从未读取。")
    if st.button('生成开发集内部诊断误差表与残差图', disabled=not mode, type='primary'):
        with st.spinner('在开发集内部留出诊断并计算最近训练距离……'):
            r = e.diagnostic_experiment(mode=mode, name=model_name, params=model_params, imputer=model_imp, scaler=model_sc)
            record_result('s6_diagnostic', {
                'metrics': r['metrics'], 'predictions': df_json(r['predictions']),
                'source_errors': df_json(r['source_errors']), 'scope': r['scope'],
                'mode': mode, 'name': model_name, 'params': model_params, 'imputer': model_imp, 'scaler': model_sc,
            })
    r = W['results'].get('s6_diagnostic')
    action_ok = False
    if r:
        if mode != r['mode'] or r.get('name') != model_name or r.get('params') != model_params or r.get('imputer', 'median') != model_imp or r.get('scaler', 'standard') != model_sc:
            st.warning('诊断层级或冻结模型已变化；下方仍是上次诊断结果，点击上方按钮可更新。')
        dm = r['metrics']
        k1, k2, k3 = st.columns(3)
        k1.metric('内部诊断 MAE（百分点）', f"{dm['MAE（百分点）']:.3f}")
        k2.metric('内部诊断 RMSE（百分点）', f"{dm['RMSE（百分点）']:.3f}")
        k3.metric('内部诊断 R²', f"{dm['R²']:.3f}" if dm.get('R²') is not None else 'N/A')
        frame = pd.DataFrame(r['predictions'])
        chart_parity_and_residual(frame, 'yield_wt_pct', 'prediction_wt_pct', '开发集内部诊断')

        src_df = pd.DataFrame(r['source_errors'])
        s_base = alt.Chart(src_df).encode(
            y=alt.Y('paper_id:N', sort='-x', title='模拟论文来源', axis=alt.Axis(labelOverlap=False, labelLimit=220)),
            x=alt.X('平均绝对误差_百分点:Q', title='平均绝对误差（百分点）'),
        )
        s_marks = s_base.mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
            tooltip=[
                alt.Tooltip('paper_id', title='论文来源'),
                alt.Tooltip('样本数', title='样本数'),
                alt.Tooltip('平均绝对误差_百分点', title='平均绝对误差(百分点)'),
                alt.Tooltip('平均有符号误差_百分点', title='平均偏差(百分点)'),
            ],
        )
        s_lbls = s_base.mark_text(align='left', dx=5, fontSize=11, fontWeight='bold', color='#0f172a').encode(
            text=alt.Text('平均绝对误差_百分点:Q', format='.2f'),
        )
        sbar = (s_marks + s_lbls).properties(
            height=max(220, 38 * len(src_df)),
            autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
            padding={'top': 10, 'left': 8, 'right': 28, 'bottom': 10},
            title=alt.TitleParams('按模拟论文来源汇总平均误差', anchor='start', offset=10),
        )
        st.altair_chart(sbar, width='stretch')
        show_df(src_df, hide_index=True, width='stretch')

        st.markdown('**逐条误差排序表（按误差从大到小，含缺失标记与最近训练距离）**')
        if r.get('mode') == 'system':
            st.caption('提示：按原料体系留出时，内部验证集为未见原料体系，训练集中无同体系样本，`最近训练距离` 按跨体系反应工况（配比/温度/时间/固含率）计算。')
        lead = [c for c in ['record_id', 'yield_wt_pct', 'prediction_wt_pct', 'signed_error_pp', 'absolute_error_pp', '有输入缺失', '最近训练距离', 'paper_id', 'system', 'batch_id', '同体系训练支持'] if c in frame.columns]
        show_df(frame[lead + [c for c in frame.columns if c not in lead]], hide_index=True, width='stretch')
        csv_download('导出误差诊断表 CSV', frame, '误差诊断.csv', 'diag_dl')

        st.divider()
        st.subheader('🕵️ 大误差 4 步侦探排查实验室（手把手教你真正怎么查问题）')
        st.caption('从上方误差最大的前 12 条样本里任选 1 条，程序自动按“① 查论文/批次系统偏移 → ② 查缺失与插补 → ③ 对照最近 5 条训练实验 → ④ 跨模型对照”把 4 条证据全摊开给你看。')
        top_cands = frame.head(12).reset_index(drop=True)
        cand_ids = top_cands['record_id'].tolist()
        cand_fmt = {
            row_c['record_id']: f"{row_c['record_id']} ｜ 实测 {row_c['yield_wt_pct']:.1f} / 预测 {row_c['prediction_wt_pct']:.1f}（误差 {row_c['signed_error_pp']:+.2f}，{row_c['paper_id']}）"
            for _, row_c in top_cands.iterrows()
        }
        pick_rid = st.selectbox('选择要深度排查的大误差样本', cand_ids, format_func=lambda k: cand_fmt.get(k, k), key='s6_detective_rid')
        if pick_rid:
            det = e.diagnose_single_record(pick_rid, mode=r['mode'], name=r.get('name', model_name), params=r.get('params', model_params), imputer=r.get('imputer', model_imp), scaler=r.get('scaler', model_sc))
            rec = det['record']
            d1, d2, d3, d4 = st.columns(4)
            d1.metric('实测产率', f"{rec['actual']:.2f} wt%")
            d2.metric('当前模型预测', f"{rec['pred']:.2f} wt%")
            d3.metric('有符号误差', f"{rec['signed_err']:+.2f} 百分点")
            d4.metric('来源 / 体系', f"{rec['paper_id']} · {rec['system']}")

            with st.container(border=True):
                st.markdown(f"**🔍 线索 1（查是整篇论文偏移，还是孤立单个点）：**  \n{det['clue1']['verdict']}")
                st.caption(f"同论文统计：共 {det['clue1']['paper_n']} 条，平均偏差 {det['clue1']['paper_bias']:+.2f} 百分点（同向 {det['clue1']['paper_same_sign']} 条）；同批次平均偏差 {det['clue1']['batch_bias']:+.2f} 百分点。")
            with st.container(border=True):
                st.markdown(f"**🔍 线索 2（查输入列有没有缺失值被插补拉偏）：**  \n{det['clue2']['verdict']}")
                with st.expander('展开查看该条样本 10 列输入与训练折中位数/众数对比', expanded=bool(det['clue2']['missing_cols'])):
                    show_df(det['clue2']['table'], hide_index=True, width='stretch')
            with st.container(border=True):
                st.markdown(f"**🔍 线索 3（查训练集里最像的 5 条实验——区分稀疏外推 vs 隐藏变量/实验噪声）：**  \n{det['clue3']['verdict']}")
                show_df(det['clue3']['neighbors'], hide_index=True, width='stretch')
            with st.container(border=True):
                st.markdown(f"**🔍 线索 4（跨模型同折对照——换更强模型能解决，还是数据本身的问题？）：**  \n{det['clue4']['verdict']}")
                show_df(det['clue4']['table'], hide_index=True, width='stretch')

        text(
            '结合上方 4 步侦探排查证据，写下你对所选大误差记录的诊断结论（引用具体线索编号与下一步实操改进动作）',
            's6_find',
            placeholder='写法示例：排查 SIM-A-...（误差 +X.X 百分点）：线索1显示同论文整体偏正 +X.X，线索2无缺失，线索3最近5条训练距离仅 0.15 但平均产率低 X 个百分点，线索4显示线性与树模型均猜偏 → 推断主因为来源/萃取协议系统偏移，下一步应回查原文分离协议或补充协议特征。',
            height=100,
        )
        s6_opt_ok = '回查该论文原文的实验方法、分离溶剂与产率分母口径，排查来源/协议系统偏移'
        s6_act = choose(
            '实战排查判断：若 4 步证据显示某大误差记录【无输入缺失、最近训练距离仅 0.16、线性与树模型都猜偏，且同论文 8 条全部偏高约 +5 百分点】，下一步最合理的处理动作是？',
            's6_action',
            [
                '把模型换成更深的随机森林或神经网络，提升拟合能力以消除当前模型欠拟合',
                '把缺失值填补方式从均值/中位数改为 KNN 插补，消除该论文的整体高估偏差',
                s6_opt_ok,
                '在该温度与配比区间补做更多常规实验，填补该工况点附近稀疏的训练覆盖空白',
            ],
        )
        if s6_act:
            act_res = p.choice(
                s6_act,
                s6_opt_ok,
                '线索已逐一排除其余三项：无缺失→排除插补；最近距离 0.16→排除训练稀疏；线性与树模型都猜偏→排除单纯模型欠拟合；同论文 8 条一致偏高 +5 百分点是典型的来源/协议系统偏移信号，必须回查原文方法与口径。',
            )
            feedback(act_res)
            action_ok = act_res['ok']
    W['results']['s6_action_ok'] = action_ok
    W['results']['s6_ready'] = bool(r and r['mode'] == mode and r.get('name') == model_name and r.get('params') == model_params and r.get('imputer', 'median') == model_imp and r.get('scaler', 'standard') == model_sc and W['answers'].get('s6_find', '').strip() and action_ok)

    st.divider()
    with st.expander('📏 不确定性量化：Bootstrap 90% 预测区间与经验覆盖率（科研进阶）', expanded=False):
        st.write('单点预测“38.4 wt%”无法表达把握有多大。在开发内部训练集上做 25 次自助重采样（**Bootstrap 模型均值波动 + 开发集袋外 OOB 残差噪声**），可构造每条诊断样本的 **90% 预测区间（Prediction Interval）**，并严格区分于仅衡量回归均值抽样波动的均值置信带。')
        if st.button('计算开发内部 Bootstrap 90% 预测区间', disabled=not mode, key='run_uq'):
            with st.spinner('正在进行 25 次自助重采样与袋外残差校准（外层测试未读）……'):
                uq = e.uncertainty_experiment(mode=mode, name=model_name, params=model_params, n_boot=25, alpha=0.10, imputer=model_imp, scaler=model_sc)
                record_result('s6_uq', {
                    'frame': df_json(uq['frame']), 'target_coverage': uq['target_coverage'],
                    'empirical_coverage': uq['empirical_coverage'], 'mean_width': uq['mean_width'],
                    'mean_ci_width': uq.get('mean_ci_width'), 'scope': uq['scope'],
                    'mode': mode, 'name': model_name, 'params': model_params,
                })
        uq_res = W['results'].get('s6_uq')
        if uq_res:
            if uq_res.get('mode') != mode or uq_res.get('name') != model_name or uq_res.get('params') != model_params:
                st.warning('上方诊断层级或冻结模型已变化；下方仍是上次预测区间结果，点击按钮可更新。')
            u1, u2, u3, u4 = st.columns(4)
            u1.metric('目标覆盖率', f"{uq_res['target_coverage']:.0f}%")
            u2.metric('实际覆盖率', f"{uq_res['empirical_coverage']:.1f}%")
            u3.metric('90%预测区间宽(百分点)', f"{uq_res['mean_width']:.2f}")
            if uq_res.get('mean_ci_width') is not None:
                u4.metric('均值波动带宽(百分点)', f"{uq_res['mean_ci_width']:.2f}")
            uf = pd.DataFrame(uq_res['frame']).sort_values('预测均值').reset_index(drop=True)
            uf['样本序号'] = np.arange(1, len(uf) + 1)
            uq_tips = [
                alt.Tooltip('record_id', title='记录编号'),
                alt.Tooltip('system', title='原料体系'),
                alt.Tooltip('yield_wt_pct', title='实测油产率(wt%)'),
                alt.Tooltip('预测均值', title='预测均值(wt%)'),
                alt.Tooltip('区间下界', title='预测区间下界'),
                alt.Tooltip('区间上界', title='预测区间上界'),
                alt.Tooltip('是否覆盖实测', title='是否覆盖实测'),
            ]
            band = alt.Chart(uf).mark_rule(color='#94a3b8', strokeWidth=2).encode(
                x=alt.X('样本序号:Q', title='按预测均值排序的开发诊断样本'),
                y=alt.Y('区间下界:Q', title='油产率（wt%）'),
                y2='区间上界:Q',
                tooltip=uq_tips,
            )
            pts_u = alt.Chart(uf).mark_circle(size=55).encode(
                x='样本序号:Q',
                y='yield_wt_pct:Q',
                color=alt.Color('是否覆盖实测:N', scale=alt.Scale(domain=['是', '否'], range=['#16a34a', '#dc2626']), title='实测落入90%区间'),
                tooltip=uq_tips,
            )
            st.altair_chart((band + pts_u).properties(height=280, autosize=alt.AutoSizeParams(type='fit-x', contains='padding'), padding={'top': 10, 'left': 8, 'right': 8, 'bottom': 10}, title=alt.TitleParams('Bootstrap 90% 预测区间带（灰竖线=预测区间，绿点=覆盖实测，红点=未覆盖）', anchor='start', offset=10)), width='stretch')
            st.caption(uq_res['scope'] + '。若跨论文存在系统偏移，实际覆盖率往往低于名义 90%，提醒你不能把自助区间误当严格实验置信区间。')

    with st.expander('🎲 鲁棒性分析：多种子 + 行顺序打乱敏感性测试（对标组内文档 & ES&T 论文）', expanded=False):
        st.write('小样本下换一个随机种子或打乱数据排列顺序，模型分数可能明显波动。这里严格在**开发集内部**连续跑多个随机种子（每次按组重划 + 打乱训练行顺序），直观展示为什么**绝不能挑分数最高的那 1 个种子汇报**，而应报告均值 ± 波动。')
        n_seeds = st.select_slider('选择测试的随机种子数量', options=[10, 15, 20, 30], value=15, key='s6_n_seeds')
        if st.button('运行多种子鲁棒性分析（开发集内部）', disabled=not mode, key='run_seed_rob'):
            with st.spinner(f'正在开发集内部连续测试 {n_seeds} 个随机种子与行顺序扰动……'):
                sr = e.seed_robustness_experiment(mode=mode, name=model_name, params=model_params, n_seeds=n_seeds, imputer=model_imp, scaler=model_sc)
                record_result('s6_seed_rob', {
                    'rows': df_json(sr['table']), 'summary': sr['summary'],
                    'mode': mode, 'name': model_name, 'params': model_params, 'n_seeds': n_seeds,
                })
        sr_res = W['results'].get('s6_seed_rob')
        if sr_res:
            if sr_res.get('mode') != mode or sr_res.get('name') != model_name or sr_res.get('params') != model_params:
                st.warning('上方诊断层级或冻结模型已变化；下方仍是上次鲁棒性测试结果，点击按钮可更新。')
            sm = sr_res['summary']
            r1, r2, r3, r4 = st.columns(4)
            r1.metric('MAE 均值 ± 波动', f"{sm['mae_mean']:.2f} ± {sm['mae_std']:.2f}")
            r2.metric('最好 vs 最差 MAE', f"{sm['mae_min']:.2f} ~ {sm['mae_max']:.2f}", delta=f"极差 {sm['mae_span']:.2f}")
            r3.metric('R² 均值 ± 波动', f"{sm['r2_mean']:.3f} ± {sm['r2_std']:.3f}" if sm.get('r2_mean') is not None else 'N/A')
            r4.metric('测试种子数', f"{sm['n_seeds']} 次")
            sr_df = pd.DataFrame(sr_res['rows'])
            sr_bars = alt.Chart(sr_df).mark_bar(color='#0284c7', cornerRadiusEnd=3).encode(
                x=alt.X('随机种子:O', title='随机种子编号（每次同步打乱行顺序）', axis=alt.Axis(labelAngle=0)),
                y=alt.Y('验证MAE（百分点）:Q', title='开发验证 MAE（百分点）'),
                tooltip=['随机种子', '验证MAE（百分点）', '验证RMSE（百分点）', '验证R²'],
            )
            sr_mean_rule = alt.Chart(pd.DataFrame({'y': [sm['mae_mean']]})).mark_rule(color='#dc2626', strokeDash=[6, 4], strokeWidth=2).encode(y='y:Q')
            st.altair_chart(
                (sr_bars + sr_mean_rule).properties(
                    height=260,
                    autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                    padding={'top': 12, 'left': 8, 'right': 8, 'bottom': 10},
                    title=alt.TitleParams(
                        f"多种子验证误差分布（红虚线 = 均值 {sm['mae_mean']:.2f}，极差 {sm['mae_span']:.2f} 百分点）",
                        anchor='start',
                        offset=10,
                    ),
                ),
                width='stretch',
            )
            st.caption(sm['scope'] + '。极差越大，越说明单一随机种子存在偶然性；论文中应报告多种子/多折均值 ± 标准差。')
            csv_download('导出多种子鲁棒性明细 CSV（可供 Origin 画箱线图）', sr_df, '多种子鲁棒性分布.csv', 'seed_rob_dl')

def stage7_lab():
    c1, c2 = st.columns(2)
    with c1:
        mode = choose('解释使用的开发集验证方案（统一 RF 教学模型）', 'explain_mode', ['batch', 'paper', 'system'], e.MODE_LABELS)
    with c2:
        feature = choose('本次 PDP/ICE 扫描变量', 'explain_feature', ['temperature_C', 'time_min', 'biomass_fraction'], e.LABELS)
    if st.button('计算并绘制四种解释图表', disabled=not mode or not feature, type='primary'):
        with st.spinner('计算置换重要性、SHAP 红蓝分解与 16 条联动 PDP/ICE……'):
            explain(feature, mode)
        W['results']['s7_run'] = {'mode': mode, 'feature': feature}
        storage.save(W)
    cfg = W['results'].get('s7_run')
    if not cfg:
        W['results']['s7_ready'] = False
        st.info('点击上方按钮即可一次性生成置换重要性条形图、SHAP 红蓝推力图与 PDP/ICE 曲线。')
    else:
        if cfg != {'mode': mode, 'feature': feature}:
            st.warning('选项已改变；下方仍是上次标明变量的结果，重新点击按钮可更新。')
        r = explain(cfg['feature'], cfg['mode'])
        st.caption(r['scope'])

        st.subheader('1. 置换重要性（全局模型依赖）')
        imp = r['importance'].copy()
        imp['lo'] = imp['MAE增加（百分点）'] - imp['重复间标准差']
        imp['hi'] = imp['MAE增加（百分点）'] + imp['重复间标准差']
        imp_bar = alt.Chart(imp).mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
            y=alt.Y('变量:N', sort='-x', title='', axis=alt.Axis(labelOverlap=False, labelLimit=240)),
            x=alt.X('MAE增加（百分点）:Q', title='打乱该列后 MAE 增加（百分点，越大越依赖）'),
            tooltip=['变量', 'MAE增加（百分点）', '重复间标准差'],
        )
        imp_err = alt.Chart(imp).mark_errorbar(color='#1e293b').encode(
            y=alt.Y('变量:N', sort=imp['变量'].tolist()),
            x=alt.X('lo:Q', title='打乱该列后 MAE 增加（百分点，越大越依赖）'),
            x2='hi:Q',
        )
        st.altair_chart((imp_bar + imp_err).properties(height=310), width='stretch')
        extra_sys = '（按体系留出时内部验证集仅含单一未见体系，打乱“原料体系”列不变，故增幅为 0。）' if cfg['mode'] == 'system' else ''
        st.caption('怎么看这张图：数值越大说明模型越依赖该特征（不是化学机理贡献率）；若出现接近 0 或微负，说明在当前这批验证样本里该特征几乎没帮上忙。相关变量（配比与混料元素）会分摊重要性。' + extra_sys)

        st.subheader('2. SHAP 红蓝分解图（单条预测如何从基准推出）')
        sample = r['sample']
        sample_meta = r.get('sample_meta')
        sv = np.asarray(r['shap_values'])
        base = np.asarray(r['shap_base'])
        idx = int(st.number_input('选择诊断样本序号（0—15）', 0, len(sample) - 1, 0, key='shap_row'))
        if sample_meta is not None:
            m = sample_meta.iloc[idx]
            st.markdown(f"**当前样本：`{m['record_id']}`** ｜ 来源 `{m['paper_id']}` / 体系 `{m['system']}` ｜ 配比 `{m['biomass_fraction']:g}`，温度 `{m['temperature_C']:g}℃`，时间 `{m['time_min']:g} min`，固含率 `{m['solids_wt_pct']:g} wt%` ｜ 实测模拟产率 **`{m['yield_wt_pct']:.2f} wt%`**")
        readable = []
        for col in list(r['shap_values'].columns):
            field = col.removeprefix('num__').removeprefix('cat__')
            readable.append(e.LABELS.get(field, field.replace('system_', '体系=').replace('separation_solvent_', '分离协议=')))
        sh_df = pd.DataFrame({'变量': readable, 'SHAP贡献（百分点）': sv[idx]})
        sh_df['方向'] = np.where(sh_df['SHAP贡献（百分点）'] >= 0, '推高预测（+）', '拉低预测（−）')
        sh_df = sh_df.reindex(sh_df['SHAP贡献（百分点）'].abs().sort_values(ascending=False).index)
        base_val = float(base.reshape(-1)[0] if base.size == 1 else base.reshape(-1)[idx])
        pred = float(r['model'].predict(sample.iloc[[idx]])[0])
        summed = base_val + float(sv[idx].sum())
        s1, s2, s3 = st.columns(3)
        s1.metric('背景基准值', f'{base_val:.2f} wt%')
        s2.metric('SHAP 贡献合计', f'{sv[idx].sum():+.2f} 百分点')
        s3.metric('模型预测产率', f'{pred:.2f} wt%', delta=f'基准+贡献={summed:.2f}')
        st.caption('小白读图：背景基准值是“背景样本的平均预测油产率”；红条表示该条件把预测往上推，蓝条表示往下拉，所有条加到基准值上正好等于这条样本的最终预测。体系/分离溶剂被自动拆成“是否属于某类”的 0/1 开关列。')
        sh_chart = alt.Chart(sh_df).mark_bar(cornerRadiusEnd=3).encode(
            y=alt.Y('变量:N', sort=sh_df['变量'].tolist(), title='', axis=alt.Axis(labelOverlap=False, labelLimit=240)),
            x=alt.X('SHAP贡献（百分点）:Q', title='相对背景基准的预测推力（百分点）'),
            color=alt.Color('方向:N', scale=alt.Scale(domain=['推高预测（+）', '拉低预测（−）'], range=['#dc2626', '#2563eb'])),
            tooltip=['变量', 'SHAP贡献（百分点）', '方向'],
        )
        sh_zero = alt.Chart(pd.DataFrame({'x': [0.0]})).mark_rule(color='#334155').encode(x='x:Q')
        st.altair_chart((sh_chart + sh_zero).properties(height=max(340, 26 * len(sh_df))), width='stretch')

        st.subheader('3. PDP 平均响应与 4. ICE 个体曲线')
        grid = np.asarray(r['grid'])
        ice = np.asarray(r['ice'])
        pdp = np.asarray(r['pdp']).reshape(-1)
        if ice.ndim == 3:
            ice = ice[0]
        curves = pd.DataFrame([{'输入值': float(x), '预测产率': float(y), '曲线': f'个体{i+1}'} for i, row in enumerate(ice) for x, y in zip(grid, row)])
        mean = pd.DataFrame({'输入值': grid, '预测产率': pdp})
        individual = alt.Chart(curves).mark_line(opacity=0.28, color='#548eab').encode(
            x=alt.X('输入值:Q', title=e.LABELS[cfg['feature']]),
            y=alt.Y('预测产率:Q', title='模型响应产率（wt%）', scale=alt.Scale(zero=False)),
            detail='曲线:N', tooltip=['曲线', '输入值', '预测产率'],
        )
        avg = alt.Chart(mean).mark_line(color='#d86b22', strokeWidth=3.2).encode(x='输入值:Q', y=alt.Y('预测产率:Q', scale=alt.Scale(zero=False)), tooltip=['输入值', '预测产率'])
        st.altair_chart((individual + avg).properties(height=320, padding={'top': 12}), width='stretch')
        delta = float(pdp[-1] - pdp[0])
        imax = int(np.argmax(pdp))
        st.caption(f'横轴是 {e.LABELS[cfg["feature"]]}，纵轴是模型预测产率；浅蓝细线是全部 {len(ice)} 条诊断样本的 ICE，橙色粗线是这 {len(ice)} 条样本的平均 PDP。端点平均响应差为 {delta:+.3f} 百分点，网格最高平均响应位于 {grid[imax]:.3f}。配比扫描已联动原料 C/H/N/灰分，但不证明机理或真实最优。')
        read_note = text('读图提交：分别写 1 句置换依赖、1 句 SHAP（含样本ID与加和）、1 句 PDP 平均响应、1 句 ICE 个体差异', 's7_read', height=100)
        W['results']['s7_ready'] = bool(cfg == {'mode': mode, 'feature': feature} and read_note.strip())

    st.divider()
    with st.expander('🌐 科研进阶 1：全局 SHAP 汇总图（平均绝对贡献 + 蜂群分布图 Beeswarm）', expanded=False):
        st.write('上面第 2 部分只看了单条样本；写论文时通常还会把验证集全部样本的 SHAP 汇总起来看**全局重要度**和**正负影响方向**（红点 = 该特征取值高，蓝点 = 取值低；横轴越靠右说明越推高产率）。')
        if st.button('生成全局 SHAP 汇总与蜂群图', disabled=not mode, key='run_global_shap'):
            with st.spinner('计算开发内部全验证样本的全局 SHAP 值……'):
                gs = e.global_shap_experiment(mode=mode)
                record_result('s7_global_shap', {
                    'summary': df_json(gs['summary']),
                    'beeswarm': df_json(gs['beeswarm']),
                    'top_features': gs['top_features'],
                    'scope': gs['scope'],
                    'mode': mode,
                })
        gs_res = W['results'].get('s7_global_shap')
        if gs_res:
            if gs_res.get('mode') != mode:
                st.warning('上方验证方案已切换；下方仍是上次全局 SHAP 结果，点击按钮可更新。')
            gs_sum = pd.DataFrame(gs_res['summary'])
            gs_bee = pd.DataFrame(gs_res['beeswarm'])
            top_order = gs_res['top_features']
            g1, g2 = st.columns([1, 1.35])
            with g1:
                g_top = gs_sum.head(10).copy()
                g_base = alt.Chart(g_top).encode(
                    y=alt.Y('特征:N', sort=top_order, title='', axis=alt.Axis(labelOverlap=False, labelLimit=180)),
                    x=alt.X('平均绝对SHAP（百分点）:Q', title='平均 |SHAP|（百分点）'),
                )
                g_bar = g_base.mark_bar(color='#0f5c6e', cornerRadiusEnd=3).encode(tooltip=['特征', '平均绝对SHAP（百分点）', '正贡献比例%'])
                g_lbl = g_base.mark_text(align='left', dx=5, fontSize=11, fontWeight='bold', color='#0f172a').encode(
                    text=alt.Text('平均绝对SHAP（百分点）:Q', format='.2f')
                )
                st.altair_chart(
                    (g_bar + g_lbl).properties(
                        height=330,
                        autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                        padding={'top': 10, 'left': 6, 'right': 28, 'bottom': 10},
                        title=alt.TitleParams('全局特征重要度（Top-10 平均 |SHAP|）', anchor='start', offset=10),
                    ),
                    width='stretch',
                )
            with g2:
                bee_pts = alt.Chart(gs_bee).mark_circle(size=42, opacity=0.78).encode(
                    x=alt.X('SHAP值（百分点）:Q', title='SHAP 贡献（百分点：左拉低 / 右推高）'),
                    y=alt.Y('特征:N', sort=top_order, title='', axis=alt.Axis(labelOverlap=False, labelLimit=180)),
                    yOffset=alt.YOffset('抖动偏移:Q', scale=alt.Scale(domain=[-0.35, 0.35])),
                    color=alt.Color('特征值高低（0低→1高）:Q', scale=alt.Scale(scheme='redblue', reverse=True, domain=[0, 1]), title='特征值高低'),
                    tooltip=['样本ID', '特征', 'SHAP值（百分点）', '特征值高低（0低→1高）', '实测产率'],
                )
                bee_zero = alt.Chart(pd.DataFrame({'x': [0.0]})).mark_rule(color='#334155', strokeDash=[4, 3]).encode(x='x:Q')
                st.altair_chart(
                    (bee_pts + bee_zero).properties(
                        height=330,
                        autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                        padding={'top': 10, 'left': 6, 'right': 8, 'bottom': 10},
                        title=alt.TitleParams('全局 SHAP 蜂群分布图（蓝=低值，红=高值）', anchor='start', offset=10),
                    ),
                    width='stretch',
                )
            st.caption(gs_res['scope'] + '。读图方法：如果某行红点全集中在右边、蓝点在左边，说明该特征数值越高，模型越倾向于预测更高油产率。')
            csv_download('导出全局 SHAP 汇总表 CSV', gs_sum, '全局SHAP汇总.csv', 'gshap_dl')

    with st.expander('🗺️ 科研进阶 2：二维双变量部分依赖图（2D PDP 交互响应热力图）', expanded=False):
        st.write('同时观察**两个工艺变量**（例如温度 × 生物质配比）共同变化时，模型平均预测产率如何起伏（配比变化时已自动联动原料 C/H/N/灰分）。')
        p2d_opts = ['temperature_C', 'biomass_fraction', 'time_min', 'solids_wt_pct']
        px_col, py_col = st.columns(2)
        with px_col:
            fx_2d = st.selectbox('横轴变量 X', p2d_opts, index=0, format_func=lambda k: e.LABELS[k], key='pdp2d_x')
        with py_col:
            fy_2d = st.selectbox('纵轴变量 Y', p2d_opts, index=1, format_func=lambda k: e.LABELS[k], key='pdp2d_y')
        if fx_2d == fy_2d:
            st.warning('请选择两个不同的变量作为横轴和纵轴。')
        if st.button('计算并绘制 2D PDP 响应热力图', disabled=(not mode or fx_2d == fy_2d), key='run_pdp2d'):
            with st.spinner('正在扫描 11×11 二维工艺网格计算 2D PDP……'):
                p2 = e.pdp_2d_experiment(feat_x=fx_2d, feat_y=fy_2d, mode=mode, n_grid=11)
                record_result('s7_pdp2d', {
                    'rows': df_json(p2['grid_df']),
                    'feat_x': fx_2d, 'feat_y': fy_2d,
                    'label_x': p2['label_x'], 'label_y': p2['label_y'],
                    'best_row': p2['best_row'], 'scope': p2['scope'], 'mode': mode,
                })
        p2_res = W['results'].get('s7_pdp2d')
        if p2_res:
            if p2_res.get('mode') != mode or p2_res.get('feat_x') != fx_2d or p2_res.get('feat_y') != fy_2d:
                st.warning('上方变量或验证方案已变更；下方仍是上次 2D PDP 结果，点击按钮可更新。')
            p2_df = pd.DataFrame(p2_res['rows'])
            x_order = p2_df.sort_values('x值')['x标签'].unique().tolist()
            y_order = p2_df.sort_values('y值', ascending=False)['y标签'].unique().tolist()
            p2_base = alt.Chart(p2_df).encode(
                x=alt.X('x标签:O', sort=x_order, title=p2_res['label_x'], axis=alt.Axis(labelAngle=0)),
                y=alt.Y('y标签:O', sort=y_order, title=p2_res['label_y']),
            )
            p2_rect = p2_base.mark_rect(stroke='#ffffff', strokeWidth=1).encode(
                color=alt.Color('预测平均产率（wt%）:Q', scale=alt.Scale(scheme='viridis'), title='预测产率(wt%)'),
                tooltip=[
                    alt.Tooltip('x标签:O', title=p2_res['label_x']),
                    alt.Tooltip('y标签:O', title=p2_res['label_y']),
                    alt.Tooltip('预测平均产率（wt%）:Q', title='预测平均产率(wt%)'),
                ],
            )
            p2_txt = p2_base.mark_text(fontSize=10).encode(
                text=alt.Text('预测平均产率（wt%）:Q', format='.1f'),
                color=alt.condition(
                    f"datum['预测平均产率（wt%）'] > {float(p2_df['预测平均产率（wt%）'].median()):.2f}",
                    alt.value('#0f172a'),
                    alt.value('#ffffff'),
                ),
            )
            st.altair_chart(
                (p2_rect + p2_txt).properties(
                    height=360,
                    autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                    padding={'top': 12, 'left': 8, 'right': 8, 'bottom': 10},
                    title=alt.TitleParams(
                        f"2D PDP 交互响应热力图：{p2_res['label_x']} × {p2_res['label_y']} → 预测油产率（wt%）",
                        anchor='start',
                        offset=10,
                    ),
                ),
                width='stretch',
            )
            br = p2_res['best_row']
            st.caption(f"{p2_res['scope']}。当前网格最高平均预测产率为 **{br['预测平均产率（wt%）']:.2f} wt%**（{p2_res['label_x']}≈{br['x标签']}，{p2_res['label_y']}≈{br['y标签']}）；仅代表模型响应，不可脱离适用域外推。")
            csv_download('导出 2D PDP 网格数据 CSV（可供 Origin 画 2D/3D 等高线图）', p2_df, '2D_PDP网格数据.csv', 'pdp2d_dl')

    st.divider()
    with st.expander('🧪 Co-HTL 协同效应定量辨析器（依据 P03 §2.4 & P04 Eq.4 公式）', expanded=False):
        st.write('用同工况单原料对照检验：只有当混料实测值 **高于** 按质量分数加权的理论期望值 $Y_{\\text{calc}} = x_{\\text{bio}} Y_{\\text{bio}} + (1 - x_{\\text{bio}}) Y_{\\text{plastic}}$（且超出实验误差）时，才讨论正向协同。')
        sc1, sc2, sc3, sc4 = st.columns(4)
        with sc1:
            xb = st.slider('生物质质量分数 x_bio', 0.1, 0.9, 0.5, 0.05, key='syn_xb')
        with sc2:
            yb = st.number_input('纯生物质产率 Y_bio (wt%)', 0.0, 100.0, 28.0, 1.0, key='syn_yb')
        with sc3:
            yp = st.number_input('纯塑料产率 Y_plastic (wt%)', 0.0, 100.0, 60.0, 1.0, key='syn_yp')
        with sc4:
            ym = st.number_input('混料实测产率 Y_mix (wt%)', 0.0, 100.0, 38.0, 1.0, key='syn_ym')
        syn = p.synergy_check(xb, yb, yp, ym)
        k1, k2, k3 = st.columns(3)
        k1.metric('加权理论产率 Y_calc', f"{syn['y_calc']:.2f} wt%")
        k2.metric('协同差值 SE = Y_mix − Y_calc', f"{syn['se_pp']:+.2f} 百分点")
        k3.metric('相对协同率 %Synergy', f"{syn['synergy_pct']:+.1f}%" if syn['synergy_pct'] is not None else 'N/A')
        syn_df = pd.DataFrame([
            {'对照项': '纯生物质对照', '产率（wt%）': yb},
            {'对照项': '纯塑料对照', '产率（wt%）': yp},
            {'对照项': '加权理论值 Y_calc', '产率（wt%）': syn['y_calc']},
            {'对照项': '混料实测 Y_mix', '产率（wt%）': ym},
        ])
        st.altair_chart(alt.Chart(syn_df).mark_bar(cornerRadiusEnd=4).encode(
            x=alt.X('对照项:N', sort=['纯生物质对照', '纯塑料对照', '加权理论值 Y_calc', '混料实测 Y_mix'], title=''),
            y=alt.Y('产率（wt%）:Q'),
            color=alt.Color('对照项:N', legend=None, scale=alt.Scale(range=['#64748b', '#64748b', '#0284c7', '#d97706'])),
        ).properties(height=200), width='stretch')
        if syn['se_pp'] < 0 and ym > min(yb, yp):
            st.warning('注意看默认示例：混料 38 wt% 虽然高于纯生物质 28 wt%，却低于加权理论值 44 wt%（SE = −6 百分点），实际上是拮抗/负协同！绝不能只跟较低单料比就宣称协同。')

def stage8_lab():
    frame = e.dataset()
    c1, c2 = st.columns(2)
    with c1:
        system = choose('选择原料体系（选“未知：煤/PS”可练习拒绝外推）', 'candidate_system', list(frame.system.unique()) + ['未知：煤/PS'])
    with c2:
        solvent = st.selectbox('分离协议（萃取剂，比较候选时请保持一致）', list(frame.separation_solvent.unique()), index=0, key='cand_solvent')
    p1, p2, p3, p4 = st.columns(4)
    with p1:
        temp = st.number_input('温度（℃，水临界点 374℃）', 100., 600., 320., 10.)
    with p2:
        time = st.number_input('停留时间（min）', 1., 240., 30., 5.)
    with p3:
        ratio = st.number_input('生物质干质量分数', 0., 1., .5, .05)
    with p4:
        solids = st.number_input('进料固含率（wt%）', 1., 60., 10., 1.)
    if temp > e.WATER_CRITICAL_C:
        st.warning(f'当前设定温度 {temp:g} ℃ 已超过水的临界点（374 ℃），进入超临界水区间：相态与气化行为突变，须额外评估设备耐压与外推风险。')
    st.caption(f'塑料干质量分数自动联动为 `1 − 生物质分数 = {1 - ratio:.2f}`；原料 C/H/N/灰分由所选体系与配比自动联动，不凭空拼造元素。')
    reason = text('先写本条候选依据（邻近已有实验、工艺安全或想验证的问题）', 's8_reason', height=70)
    if st.button('加入有限候选表', disabled=not system or not reason.strip(), type='primary'):
        candidates = W['results'].get('s8_candidates', [])
        candidates.append({
            'candidate_id': f'C{len(candidates)+1}', 'system': system, 'temperature_C': temp,
            'time_min': time, 'biomass_fraction': ratio, 'solids_wt_pct': solids,
            'separation_solvent': solvent, 'reason': reason,
        })
        record_result('s8_candidates', candidates)

    candidates = W['results'].get('s8_candidates', [])
    valid_pred_count = 0
    if candidates:
        show_df(pd.DataFrame(candidates), hide_index=True, width='stretch')
        if not W.get('frozen'):
            st.info('请先在阶段6冻结一个模型方案，再回来检查候选支持与预测。')
        else:
            st.caption(f"当前使用阶段6冻结模型：**{MODEL_CN.get(W['frozen']['name'], W['frozen']['name'])}**（{fmt_params_cn(W['frozen'].get('params'))}，划分：{MODE_CN_SHORT.get(W['frozen']['mode'], W['frozen']['mode'])}）")
        if st.button('检查支持、绘制2D覆盖图并比较预测', disabled=not W.get('frozen'), type='primary'):
            with st.spinner('检查硬约束、训练覆盖与最近邻……'):
                res_df, near_df = e.predict_candidates(pd.DataFrame(candidates), get_frozen())
                record_result('s8_predictions', {'rows': df_json(res_df), 'nearest': df_json(near_df), 'candidate_count': len(candidates), 'frozen': W['frozen'].copy()})
        result = W['results'].get('s8_predictions')
        if result:
            if result['candidate_count'] != len(candidates) or result.get('frozen') != W.get('frozen'):
                st.warning('候选表或冻结模型已变化；请重新点击检查按钮更新。')
            pred_df = pd.DataFrame(result['rows'])
            pred_lead = [c for c in ['candidate_id', 'system', '状态', 'prediction_wt_pct', '最近距离', 'temperature_C', 'biomass_fraction', 'time_min', 'solids_wt_pct', 'separation_solvent', '说明'] if c in pred_df.columns]
            show_df(pred_df[pred_lead + [c for c in pred_df.columns if c not in pred_lead]], hide_index=True, width='stretch')
            st.warning('注意：表中最高预测值仅作为待独立实验验证的线索，绝非“真实最优工况”；取舍必须综合状态、374℃水临界线、训练覆盖与最近邻距离（距离不是置信区间）。')
            valid_pred_count = int(pred_df['prediction_wt_pct'].notna().sum()) if 'prediction_wt_pct' in pred_df else 0

            # 2D Operating-Space Coverage Map (Temperature x Biomass Fraction)
            exp_f = get_frozen()
            if exp_f is not None:
                tr_df = exp_f['frame'].iloc[exp_f['split']['train']][['record_id', 'system', 'temperature_C', 'biomass_fraction', 'yield_wt_pct']].copy()
                tr_df['类型'] = '训练实验点'
                cand_plot = pred_df[['candidate_id', 'system', 'temperature_C', 'biomass_fraction', '状态', 'prediction_wt_pct', '最近距离']].copy().reset_index(drop=True)
                cand_plot['标号'] = cand_plot['candidate_id'] + ' (' + cand_plot['system'].astype(str) + ')'
                cand_plot['y_lbl'] = (cand_plot['biomass_fraction'].astype(float) + np.where(cand_plot.index % 2 == 0, 0.045, -0.055)).clip(0.03, 0.97)
                base_pts = alt.Chart(tr_df).mark_circle(size=55, opacity=0.35, color='#64748b').encode(
                    x=alt.X('temperature_C:Q', title='反应温度（℃）', scale=alt.Scale(zero=False)),
                    y=alt.Y('biomass_fraction:Q', title='生物质干质量分数', scale=alt.Scale(domain=[0, 1])),
                    tooltip=[
                        alt.Tooltip('record_id', title='记录编号'),
                        alt.Tooltip('system', title='原料体系'),
                        alt.Tooltip('temperature_C', title='反应温度(℃)'),
                        alt.Tooltip('biomass_fraction', title='生物质配比'),
                        alt.Tooltip('yield_wt_pct', title='实测油产率(wt%)'),
                    ],
                )
                cand_pts = alt.Chart(cand_plot).mark_point(shape='diamond', size=240, filled=True, opacity=0.92).encode(
                    x='temperature_C:Q', y='biomass_fraction:Q',
                    color=alt.Color('状态:N', title='候选支持状态', scale=alt.Scale(
                        domain=['训练域内候选；仍需验证', '需谨慎/补充实验', '不允许比较'],
                        range=['#16a34a', '#f59e0b', '#dc2626'],
                    )),
                    tooltip=[
                        alt.Tooltip('candidate_id', title='候选编号'),
                        alt.Tooltip('system', title='原料体系'),
                        alt.Tooltip('temperature_C', title='反应温度(℃)'),
                        alt.Tooltip('biomass_fraction', title='生物质配比'),
                        alt.Tooltip('状态', title='支持状态'),
                        alt.Tooltip('prediction_wt_pct', title='预测油产率(wt%)'),
                        alt.Tooltip('最近距离', title='最近训练距离'),
                    ],
                )
                cand_txt = alt.Chart(cand_plot).mark_text(fontSize=11, fontWeight='bold', dx=10).encode(
                    x='temperature_C:Q', y='y_lbl:Q', text='标号:N',
                    color=alt.Color('状态:N', legend=None, scale=alt.Scale(
                        domain=['训练域内候选；仍需验证', '需谨慎/补充实验', '不允许比较'],
                        range=['#15803d', '#b45309', '#b91c1c'],
                    )),
                )
                crit = alt.Chart(pd.DataFrame({'x': [e.WATER_CRITICAL_C]})).mark_rule(color='#dc2626', strokeDash=[5, 4]).encode(x='x:Q')
                st.altair_chart((base_pts + cand_pts + cand_txt + crit).properties(height=310, title='2D 工况覆盖地图（灰点=训练，菱形=候选，红虚线=374℃）'), width='stretch')

            if result.get('nearest'):
                st.markdown('**相近开发训练实验（严格不含最终测试）**')
                near_df = pd.DataFrame(result['nearest'])
                show_df(near_df, hide_index=True, width='stretch')
                d1, d2 = st.columns(2)
                with d1:
                    csv_download('导出候选条件与支持表 CSV', pred_df, '候选条件表.csv', 'cand_dl')
                with d2:
                    csv_download('导出相近训练实验 CSV', near_df, '相近训练实验.csv', 'cand_near_dl')
            else:
                csv_download('导出候选条件与支持表 CSV', pred_df, '候选条件表.csv', 'cand_dl')

        plan_note = text('结合 2D 覆盖范围与最近邻，写下你的独立实验验证计划（选哪条、可比对照、平行重复、分离口径与成功标准）', 's8_plan', height=100)
        cb_del, cb_clr = st.columns(2)
        with cb_del:
            if st.button('删除最后一条候选', key='pop_last_cand'):
                candidates.pop()
                for idx_c, item_c in enumerate(candidates, 1):
                    item_c['candidate_id'] = f'C{idx_c}'
                record_result('s8_candidates', candidates)
                st.rerun()
        with cb_clr:
            if st.button('清空并重建候选表' if storage.IS_CLOUD else '保存快照并清空重建候选表'):
                storage.save(W, snapshot=True)
                for k in ['s8_candidates', 's8_predictions']:
                    W['results'].pop(k, None)
                storage.save(W)
                st.rerun()
    else:
        plan_note = W['answers'].get('s8_plan', '')

    preds_current = bool(candidates and W['results'].get('s8_predictions', {}).get('candidate_count') == len(candidates) and W['results'].get('s8_predictions', {}).get('frozen') == W.get('frozen'))
    W['results']['s8_valid_count'] = valid_pred_count
    W['results']['s8_ready'] = bool(preds_current and len(candidates) >= 2 and valid_pred_count >= 1 and str(plan_note).strip())

    st.divider()
    with st.expander('🎯 科研进阶 1：正向等步长网格寻优 + 反向优化求解（差分进化 DE · 严守 374℃ 与适用域）', expanded=False):
        st.write('对应组内研究的两种优化范式：① **正向寻优**：等步长扫描“温度 × 生物质配比”全场预测产率热力图；② **反向优化**：给定目标（追求最高产率，或反向反推达到指定产率如 42 wt% 所需工艺），用全局进化算法在亚临界与训练近邻适用域内自动求解工艺参数。')
        if not W.get('frozen'):
            st.info('请先在阶段 6 冻结一个模型方案，再运行正向/反向工艺寻优。')
        else:
            exp_opt = get_frozen()
            sup_systems = sorted(exp_opt['frame'].iloc[exp_opt['split']['train']]['system'].unique().tolist())
            o1, o2, o3, o4 = st.columns(4)
            with o1:
                opt_sys = st.selectbox('寻优原料体系（仅支持训练集已有体系）', sup_systems, key='opt_sys')
            with o2:
                opt_solv = st.selectbox('分离溶剂协议', list(frame.separation_solvent.unique()), key='opt_solv')
            with o3:
                opt_goal = st.selectbox('优化目标类型', ['最大化预测油产率', '反向定向：逼近指定目标产率'], key='opt_goal')
            with o4:
                target_y_val = st.number_input('目标产率（wt%，定向时生效）', 15.0, 70.0, 42.0, 1.0, key='opt_ty')
            o5, o6 = st.columns(2)
            with o5:
                fix_t = st.slider('正向2D扫描固定的停留时间（min）', 15.0, 60.0, 30.0, 5.0, key='opt_ft')
            with o6:
                fix_s = st.slider('正向2D扫描固定的固含率（wt%）', 10.0, 20.0, 15.0, 1.0, key='opt_fs')
            if st.button('运行正向网格扫描 + 反向优化求解', type='primary', key='run_opt'):
                with st.spinner('正在执行正向 13×13 工艺扫描与 4 维差分进化反向寻优……'):
                    ty_arg = None if opt_goal.startswith('最大化') else float(target_y_val)
                    opt_res = e.process_optimization_experiment(
                        exp_opt, system=opt_sys, separation_solvent=opt_solv,
                        target_yield=ty_arg, fixed_time=fix_t, fixed_solids=fix_s, n_grid=13,
                    )
                    record_result('s8_opt', {
                        'forward_grid': df_json(opt_res['forward_grid']),
                        'forward_top5': df_json(opt_res['forward_top5']),
                        'inverse_result': df_json(opt_res['inverse_result']),
                        'inverse_nearest': df_json(opt_res['inverse_nearest']),
                        'mode_label': opt_res['mode_label'],
                        'bounds_note': opt_res['bounds_note'],
                        'system': opt_sys, 'solvent': opt_solv,
                        'frozen': W['frozen'].copy(),
                    })
            ores = W['results'].get('s8_opt')
            if ores:
                if ores.get('frozen') != W.get('frozen'):
                    st.warning('阶段 6 冻结模型已变更；下方仍是上次模型的寻优结果，点击按钮可重新求解。')
                st.caption(f"优化模式：**{ores['mode_label']}** ｜ 体系：`{ores['system']}` ｜ 寻优边界：{ores['bounds_note']}")
                fg_df = pd.DataFrame(ores['forward_grid'])
                t_ord = fg_df.sort_values('温度(℃)')['温度标签'].unique().tolist()
                r_ord = fg_df.sort_values('生物质配比', ascending=False)['配比标签'].unique().tolist()
                fg_base = alt.Chart(fg_df).encode(
                    x=alt.X('温度标签:O', sort=t_ord, title='反应温度（℃，严守 ≤374℃）', axis=alt.Axis(labelAngle=0)),
                    y=alt.Y('配比标签:O', sort=r_ord, title='生物质干质量分数'),
                )
                fg_rect = fg_base.mark_rect(stroke='#ffffff', strokeWidth=1).encode(
                    color=alt.Color('预测产率(wt%):Q', scale=alt.Scale(scheme='plasma'), title='预测产率(wt%)'),
                    tooltip=['温度(℃)', '生物质配比', '预测产率(wt%)', '最近训练距离', '适用域状态'],
                )
                fg_txt = fg_base.mark_text(fontSize=9).encode(
                    text=alt.Text('预测产率(wt%):Q', format='.1f'),
                    color=alt.condition(
                        f"datum['预测产率(wt%)'] > {float(fg_df['预测产率(wt%)'].median()):.2f}",
                        alt.value('#0f172a'),
                        alt.value('#ffffff'),
                    ),
                )
                st.altair_chart(
                    (fg_rect + fg_txt).properties(
                        height=350,
                        autosize=alt.AutoSizeParams(type='fit-x', contains='padding'),
                        padding={'top': 12, 'left': 8, 'right': 8, 'bottom': 10},
                        title=alt.TitleParams(f"正向等步长网格寻优热力图（{ores['system']} · 预测油产率 wt%）", anchor='start', offset=10),
                    ),
                    width='stretch',
                )
                c_o1, c_o2 = st.columns(2)
                with c_o1:
                    st.markdown('**正向网格 Top-5 推荐工况（优先域内支持）**')
                    show_df(pd.DataFrame(ores['forward_top5']), hide_index=True, width='stretch')
                with c_o2:
                    st.markdown('**反向优化算法（DE）全局求解结果（4维连续寻优）**')
                    inv_df = pd.DataFrame(ores['inverse_result'])
                    show_df(inv_df[[c for c in ['candidate_id', 'temperature_C', 'time_min', 'biomass_fraction', 'solids_wt_pct', 'prediction_wt_pct', '最近距离', '状态'] if c in inv_df.columns]], hide_index=True, width='stretch')
                d_o1, d_o2 = st.columns(2)
                with d_o1:
                    csv_download('导出正向网格寻优数据 CSV（Origin 绘图）', fg_df, '正向网格寻优.csv', 'opt_fwd_dl')
                with d_o2:
                    csv_download('导出反向优化最优解 CSV', inv_df, '反向优化解.csv', 'opt_inv_dl')

    with st.expander('📥 科研进阶 2：批量导入待测工况 → 一键批量预测（含 90% 预测区间与适用域）→ 批量导出', expanded=False):
        st.write('解决在线软件“批量导入与批量输出”需求：先下载模板填好几十组待测工艺条件，上传后由阶段 6 冻结模型一次性算出**预测产率、Bootstrap 90% 预测区间、最近邻距离与适用域状态**，直接导出 CSV 供实验排期或 Origin 绘图。')
        tpl_df = pd.DataFrame([
            {'candidate_id': 'Batch_C1', 'system': '稻秆/PP', 'temperature_C': 310, 'time_min': 30, 'biomass_fraction': 0.50, 'solids_wt_pct': 15, 'separation_solvent': '二氯甲烷'},
            {'candidate_id': 'Batch_C2', 'system': '稻秆/PP', 'temperature_C': 340, 'time_min': 45, 'biomass_fraction': 0.25, 'solids_wt_pct': 15, 'separation_solvent': '二氯甲烷'},
            {'candidate_id': 'Batch_C3', 'system': '微藻/PE', 'temperature_C': 330, 'time_min': 30, 'biomass_fraction': 0.50, 'solids_wt_pct': 10, 'separation_solvent': '二氯甲烷'},
            {'candidate_id': 'Batch_C4', 'system': '稻秆/PP', 'temperature_C': 390, 'time_min': 30, 'biomass_fraction': 0.50, 'solids_wt_pct': 15, 'separation_solvent': '二氯甲烷'},
        ])
        csv_download('下载批量预测工况模板 CSV（含 4 条示例）', tpl_df, '批量待测工况模板.csv', 'batch_tpl_dl')
        batch_up = st.file_uploader('上传待测工况表（CSV 或 Excel）', type=['csv', 'xlsx', 'xls'], key='batch_pred_up')
        if not W.get('frozen'):
            st.info('请先在阶段 6 冻结一个模型方案，再运行批量预测。')
        elif batch_up is not None:
            try:
                up_df = pd.read_csv(batch_up) if batch_up.name.lower().endswith('.csv') else pd.read_excel(batch_up)
                st.caption(f'已读取 `{batch_up.name}`（共 {len(up_df)} 条待测工况）：')
                show_df(up_df.head(10), hide_index=True, width='stretch')
                if st.button('开始批量预测并计算 90% 预测区间', type='primary', key='run_batch_pred'):
                    with st.spinner(f'正在批量预测 {len(up_df)} 条工况并估计 90% 预测区间……'):
                        bres = e.batch_predict_candidates(up_df, get_frozen(), n_boot=15)
                        record_result('s8_batch_pred', {'rows': df_json(bres), 'filename': batch_up.name, 'frozen': W['frozen'].copy()})
            except Exception as ex:
                st.error(f'读取批量文件失败：{ex}')
        bp_res = W['results'].get('s8_batch_pred')
        if bp_res:
            bp_df = pd.DataFrame(bp_res['rows'])
            st.markdown(f"**批量预测结果（来源文件：`{bp_res['filename']}`，共 {len(bp_df)} 条）**")
            show_df(bp_df, hide_index=True, width='stretch')
            csv_download('一键导出批量预测结果 CSV（含预测区间与适用域）', bp_df, '批量预测结果.csv', 'batch_res_dl')

def stage9_lab():
    file_desc = {
        'sim_independent.csv': '独立B表（48条模拟记录：3篇新论文×2批次×8工况，含网格变化与+4百分点协议偏移）',
        'cleaning_B_raw.csv': '独立B清洗材料（4条：℉、s、湿基缺水分、乙醇非水反应）',
        'heldout_cases.csv': '独立候选四情境（域内、新体系、外推、非水）',
    }
    paths = list((ROOT / 'data').glob('*independent*')) + list((ROOT / 'data').glob('*B_*')) + list((ROOT / 'data').glob('*heldout*'))
    with st.expander('查阅并下载独立 B 任务三份模拟材料', expanded=False):
        for path in dict.fromkeys(paths):
            if path.suffix == '.csv':
                st.markdown(f"**{path.name}** — {file_desc.get(path.name, '')}")
                show_df(pd.read_csv(path), hide_index=True, width='stretch')
                st.download_button('下载 ' + path.name, path.read_bytes(), path.name, key='b_dl_' + path.stem)

    st.subheader('1. 独立新来源可比性核对（I1 / I2 / I3）')
    st.write('新模拟论文提供三条水体系记录：**I1** 油产率 0.34 g/g 干进料；**I2** 为 GC-MS 峰面积 34%；**I3** 为湿进料基 20% 且水分未报告。')
    ci1, ci2 = st.columns(2)
    with ci1:
        i1_ans = choose('I1 可比目标值（wt%，干进料基）', 's9_i1', ['0.34', '34', '无法判断'])
    with ci2:
        i23_ans = choose('I2 与 I3 的规范处理', 's9_i23', ['直接并入训练', '保留原值与状态，补定义/水分证据后再决定', '都改为0'])
    W['results']['s9_data_ok'] = bool(i1_ans == '34' and i23_ans == '保留原值与状态，补定义/水分证据后再决定')
    if st.button('核对独立材料处理'):
        a = p.choice(i1_ans, '34', '0.34 g/g × 100 = 34 wt%。')
        b = p.choice(i23_ans, '保留原值与状态，补定义/水分证据后再决定', 'GC峰面积不是回收油质量产率；湿基转干基缺少原料水分，证据不足。')
        feedback(a)
        feedback(b)
        record_result('s9_data_ok', a['ok'] and b['ok'])

    if W.get('independent_exposure') or W.get('b_project_exposure') or W.get('b_dev_exposure'):
        st.warning('B 数据已有分析或评价记录：之后在 B 上执行的任何建模、预测或再评价均属于探索/复核性操作，不能再声称为全新独立验证。')
    if W.get('b_exposure_log'):
        with st.expander('📋 查看本作业对 B 数据的操作先后顺序时间轴（不可靠重做抹除）', expanded=True):
            show_df(pd.DataFrame(W['b_exposure_log']), hide_index=True, width='stretch')

    st.subheader('2. 路径A：在 B 表 48 条内重新分组、比较模型与留出评价')
    text('先提交 B 独立小项目计划（输入理由、目标口径、来源层级、主指标与预期范围）', 's9_project_plan', height=80)
    cb1, cb2 = st.columns(2)
    with cb1:
        b_mode = choose('B 小项目分组方案', 's9_project_mode', ['batch', 'paper'], e.MODE_LABELS)
    with cb2:
        valid_b_models = ['LR', 'DT', 'RF', 'SVR', 'GBDT', 'XGBoost']
        saved_b = [m for m in (W['answers'].get('s9_project_models') or []) if m in valid_b_models]
        b_models = st.multiselect('选择至少两种模型（自动附带训练均值基准）', valid_b_models, default=saved_b, format_func=lambda m: MODEL_CN.get(m, m), placeholder='点击选择至少 2 种模型', key='b_project_models')
        put('s9_project_models', b_models)
    if b_mode:
        b_plan = e.split_plan(b_mode, e.dataset(True))
        show_df(pd.DataFrame([b_plan['summary']]), hide_index=True, width='stretch')
        if b_mode == 'paper':
            st.caption('⚠️ 专业提示：B 表 3 篇模拟论文与 3 个体系一一对应，因此按 `paper` 留出同时相当于留出 1 个未见体系，开发部分仅 2 组（2 折 CV），误差波动大属必然现象。')
    if st.button('运行我选择的 B 开发集内部模型对比', disabled=len(b_models) < 2 or not b_mode or not W['answers'].get('s9_project_plan', '').strip(), type='primary'):
        rows = []
        with st.spinner('只在 B 开发部分内部比较，不看 B 外层留出分数……'):
            for mname in ['均值基准', *b_models]:
                ex = independent_project(mname, b_mode)
                rows.extend(df_json(ex['table']))
        now_ts = storage.stamp()
        if not W.get('b_dev_exposure'):
            W['b_dev_exposure'] = {'time': now_ts, 'mode': b_mode, 'models': list(b_models)}
        W.setdefault('b_exposure_log', []).append({
            'time': now_ts, 'action': '路径A · B开发集内部验证', 'detail': f"{MODE_CN_SHORT.get(b_mode, b_mode)} / {'、'.join(MODEL_CN.get(m, m) for m in b_models)}",
            'status': '已接触B后的开发探索' if (W.get('independent_exposure') or W.get('b_project_exposure')) else 'B开发集内部建模（外层留出未看）',
        })
        record_result('s9_project_cv', {'mode': b_mode, 'models': b_models, 'rows': rows})
    b_cv = W['results'].get('s9_project_cv')
    if b_cv:
        changed = b_cv['mode'] != b_mode or b_cv['models'] != b_models
        if changed:
            st.warning('B 分组或模型组合已改；下方仍是上次结果，请重新运行后再冻结。')
        show_df(pd.DataFrame(b_cv['rows']), hide_index=True, width='stretch')
        cc1, cc2 = st.columns([1, 2])
        with cc1:
            chosen = choose('选定 B 小项目冻结模型', 's9_project_choice', b_cv['models'], MODEL_CN)
        with cc2:
            why = text('B 冻结理由（结合均值基准、组数与波动）', 's9_project_reason', height=75)
        already = bool(W['results'].get('s9_project_final'))
        if st.button('冻结并评价 B 小项目外层留出集', disabled=changed or not chosen or not why.strip() or already):
            ex = independent_project(chosen, b_cv['mode'])
            metrics, pred = e.final_evaluation(ex)
            now_ts = storage.stamp()
            status = '已接触B后的探索性复核' if (W.get('independent_exposure') or W.get('b_project_exposure')) else '按事先分组的一次B小项目留出评价'
            record_result('s9_project_final', {
                'name': chosen, 'mode': b_cv['mode'], 'reason': why,
                'metrics': metrics, 'predictions': df_json(pred), 'status': status, 'time': now_ts,
            })
            if not W.get('b_project_exposure'):
                W['b_project_exposure'] = {'time': now_ts, 'mode': b_cv['mode'], 'name': chosen}
            W.setdefault('b_exposure_log', []).append({'time': now_ts, 'action': '路径A · B小项目留出评价', 'detail': f"{MODEL_CN.get(chosen, chosen)} / {MODE_CN_SHORT.get(b_cv['mode'], b_cv['mode'])}", 'status': status})
            storage.save(W)
            st.rerun()
        final_b = W['results'].get('s9_project_final')
        if final_b:
            st.success(f"评价身份：**{final_b['status']}** ｜ 冻结方案：{MODEL_CN.get(final_b['name'], final_b['name'])} / {MODE_CN_SHORT.get(final_b['mode'], final_b['mode'])}（{final_b.get('time', '')}）")
            show_df(pd.DataFrame([final_b['metrics']]), hide_index=True, width='stretch')
            csv_download('导出 B 小项目留出预测 CSV', pd.DataFrame(final_b['predictions']), 'B小项目留出预测.csv', 'b_project_final_dl')

    st.subheader('3. 路径B：用阶段6主冻结模型直接外部预测 B（不在 B 重训）')
    text('运行前预期：主模型直接迁移到新来源 B 时，哪些范围/协议偏移可能带来误差？', 's9_before', height=75)
    if st.button('用阶段6主冻结模型直接预测独立 B 表', disabled=not W.get('frozen') or not W['answers'].get('s9_before', '').strip()):
        r = e.independent_evaluation(get_frozen())
        now_ts = storage.stamp()
        prior_b = bool(W.get('independent_exposure') or W.get('b_project_exposure') or W.get('b_dev_exposure'))
        app_status = '已接触B后的复核性应用（不能称全新独立验证）' if prior_b else '主冻结模型首次直接应用（未在B重训）'
        if prior_b:
            r['scope'] += '；B已被分析或评价，本次是复核性应用，不能称全新独立验证。'
        if W['frozen'].get('evaluation_status', '') == '已暴露测试后的探索方案，不再独立测试':
            r['scope'] += '；且当前所用主冻结模型为阶段6测试暴露后的探索方案。'
        frozen_snap = W['frozen'].copy()
        record_result('s9_application', {
            'metrics': r['metrics'], 'predictions': df_json(r['predictions']),
            'source_errors': df_json(r['source_errors']), 'scope': r['scope'],
            'status': app_status, 'time': now_ts, 'frozen': frozen_snap,
        })
        if not W.get('independent_exposure'):
            W['independent_exposure'] = {'time': now_ts, 'frozen': frozen_snap.copy()}
        W.setdefault('b_exposure_log', []).append({'time': now_ts, 'action': '路径B · 主冻结模型直接应用B', 'detail': f"{MODEL_CN.get(frozen_snap['name'], frozen_snap['name'])} / {MODE_CN_SHORT.get(frozen_snap['mode'], frozen_snap['mode'])}", 'status': app_status})
        storage.save(W)
        st.rerun()
    if not W.get('frozen'):
        st.info('若需运行路径B，请先在阶段6完成模型选择与冻结。')
    r = W['results'].get('s9_application')
    if r:
        if r.get('frozen') != W.get('frozen'):
            st.warning('阶段6冻结模型已变更；下方仍是上次直接应用结果，重新运行会按已接触 B 标为复核性应用。')
        st.info(f"应用身份：**{r.get('status', '')}** ｜ {r['scope']}")
        show_df(pd.DataFrame([r['metrics']]), hide_index=True, width='stretch')
        if r['metrics'].get('R²') is not None and r['metrics']['R²'] < 0:
            st.caption('💡 为什么 R² 会出现负数？这不代表算错了，而是说明跨论文存在系统偏移（如萃取协议差异），导致旧模型直接外推的误差比直接猜新来源平均值还大——这正是跨文献迁移需要诚实报告的风险。')
        show_df(pd.DataFrame(r['source_errors']), hide_index=True, width='stretch')
        predictions = pd.DataFrame(r['predictions'])
        chart_parity_and_residual(predictions, 'yield_wt_pct', 'prediction_wt_pct', '独立B表外部预测')
        csv_download('导出独立 B 预测结果 CSV', predictions, '独立B预测结果.csv', 'independent_pred_dl')

    st.subheader('4. 七部分独立研究报告与一键导出')
    for key, label, placeholder in [
        ('problem', '1. 研究问题与适用对象', '界定原料、水体系、去溶剂回收油干基定义及预测场景'),
        ('data', '2. 数据与处理', '写样本/组数、模拟身份、单位/基准换算、缺失语义与纳排依据'),
        ('method', '3. 方法与验证', '说明事前输入、分组层级、折内预处理、CV/基准及测试用途'),
        ('result', '4. 结果与误差', '引用实际 MAE/RMSE（百分点）、R²（无量纲），分开列路径A与路径B结果'),
        ('interpretation', '5. 解释与证据边界', '区分模型依赖/SHAP/PDP/ICE与化学机理/协同对照边界'),
        ('application', '6. 候选条件与适用范围', '列训练范围、374℃水临界线、最近邻、不支持体系与待验证候选'),
        ('next', '7. 下一步与验证计划', '独立实验对照、重复与测量口径，不删困难样本美化分数'),
    ]:
        text(label, 's9_report_' + key, placeholder, height=90)
    d1, d2 = st.columns(2)
    with d1:
        st.download_button('下载空白报告模板 (.md)', (ROOT / '报告模板.md').read_bytes(), '共水热液化实训报告模板.md')
    with d2:
        st.download_button('导出我已填写的完整报告 (.md)', storage.export_report(W).encode('utf-8'), '我的共水热液化实训报告.md', 'text/markdown', type='primary')
    W['results']['s9_ready'] = (
        all(W['answers'].get('s9_report_' + k, '').strip() for k in ['problem', 'data', 'method', 'result', 'interpretation', 'application', 'next'])
        and W['results']['s9_data_ok']
        and bool(W['results'].get('s9_project_final'))
        and bool(W['answers'].get('s9_project_plan', '').strip())
        and bool(W['answers'].get('s9_project_reason', '').strip())
    )

# ==============================================================================
# TAB 3: CORE JUDGMENT, HINTS, SELF-CHECK & SUBMISSION
# ==============================================================================

def render_submit_tab(stage):
    sid = stage['id']
    prefix = stage['code']
    st.subheader('1. 迁移 / 排错独立判断（无需重复抄写前文实操）')
    st.info(stage['transfer'])
    transfer_ans = text('写下你的排错或迁移判断（引用具体对象、公式或数据证据）', prefix + '_transfer', height=105)

    st.subheader('2. 本阶段关键概念核对题')
    q = stage['quiz']
    val = choose(q['prompt'], prefix + '_quiz', q['options'])
    W['results'][prefix + '_quiz_ok'] = (val == q['answer'])
    if st.button('核对关键判断题', key='quiz_' + prefix):
        r = p.choice(val, q['answer'], q['reason'])
        feedback(r)
        record_result(prefix + '_quiz_ok', r['ok'])

    c_h, c_r = st.columns(2)
    with c_h:
        with st.expander('按需帮助：三级提示（先自己思考再点）'):
            level = st.radio('提示层次', ['小提示', '步骤提示', '完整解释'], key='hint_' + prefix, horizontal=True)
            idx = ['小提示', '步骤提示', '完整解释'].index(level)
            st.write(stage['hints'][idx])
            if idx == 2:
                st.write(stage['reference'])
    with c_r:
        with st.expander('开放题人工核对标准与参考依据'):
            st.caption('开放题由你按证据逐条人工自查，不伪装语言模型自动打分。')
            for item in stage['rubric']:
                st.write('• ' + item)
            st.write(stage['reference'])

    selfchecked = check('我已按上述核对标准自查本阶段实操与迁移判断，并保留仍存疑的问题', prefix + '_selfcheck')

    def errors_current_ok(part):
        a = p.error_answers(part)
        v = W['answers']
        pref = f's3_{part}_'
        return (
            all(p.numeric(v.get(pref + f'signed_{i}'), a['residual'][i])['ok'] and p.numeric(v.get(pref + f'abs_{i}'), a['absolute'][i])['ok'] for i in range(4))
            and p.numeric(v.get(pref + 'mae'), a['mae'], v.get(pref + 'mae_unit'), '百分点')['ok']
            and p.numeric(v.get(pref + 'rmse'), a['rmse'], v.get(pref + 'rmse_unit'), '百分点', atol=.015)['ok']
            and p.numeric(v.get(pref + 'r2'), a['r2'], v.get(pref + 'r2_unit'), '无量纲')['ok']
            and p.numeric(v.get(pref + 'baseline'), a['baseline_mae'])['ok']
        )

    specific_missing = []
    if prefix == 's1':
        if not all(W['answers'].get('s1_' + k, '').strip() for k in ['problem', 'row', 'target']):
            specific_missing.append('研究问题卡三项')
        if not W['results'].get('s1_roles_ok', False):
            specific_missing.append('9个变量角色全部选对')
        if not W['results'].get('s1_inclusions_ok', False):
            specific_missing.append('A/B纳入清单全部选对并写依据')
        if not W['results'].get('s1_real_ok', False):
            specific_missing.append('6张真实文献证据卡全部选对')
    elif prefix == 's2':
        if not W['results'].get('s2_elementary_ok', False):
            specific_missing.append('清洗小表 A01—B04（含1:8固含率）数值/状态/依据')
        if not W['results'].get('s2_whole_A_ok', False):
            specific_missing.append('A题整行处理并全部有效')
        if not W['results'].get('s2_whole_B_ok', False):
            specific_missing.append('B题整行处理并全部有效')
    elif prefix == 's_eda':
        if not W['results'].get('s_eda_fe') or not W['results'].get('s_eda_fe_current', True):
            specific_missing.append('运行与当前设置一致的特征工程消融对比')
        if not W['results'].get('s_eda_prep') or not W['results'].get('s_eda_prep_current', True):
            specific_missing.append('运行与当前设置一致的插补×缩放预处理消融')
        if not W['answers'].get('s_eda_note', '').strip():
            specific_missing.append('写一句基于实测 CV MAE 的特征与预处理结论')
    elif prefix == 's3':
        for part in ['A', 'B']:
            if not W['results'].get(f's3_{part}_mae_ok', False):
                specific_missing.append(f'{part}题第1步逐条误差与MAE')
            if not W['results'].get(f's3_{part}_rmse_ok', False):
                specific_missing.append(f'{part}题第2步RMSE')
            if not W['results'].get(f's3_{part}_r2_ok', False):
                specific_missing.append(f'{part}题第3步R²与基准')
    elif prefix == 's4':
        if not W['answers'].get('s4_target', '').strip():
            specific_missing.append('适用场景与重叠说明')
        if not ({'batch', 'paper'} <= set(W['results'].get('s4_checked_modes', {}))):
            specific_missing.append('至少生成并对比 batch 与 paper 两种分组')
        if not (W['results'].get('s4_split') and W['results']['s4_split'].get('mode') == W['answers'].get('split_mode')):
            specific_missing.append('重新生成与当前选项一致的划分')
    elif prefix == 's5':
        if W['results'].get('s5_missing_models'):
            specific_missing.append('同方案跑完6类必学模型：' + '、'.join(W['results']['s5_missing_models']))
        if not W.get('frozen') or not W['answers'].get('s5_reason', '').strip():
            specific_missing.append('写明理由并冻结唯一方案')
    elif prefix == 's6':
        r6 = W['results'].get('s6_diagnostic')
        if not r6 or r6.get('mode') != W['answers'].get('diag_mode'):
            specific_missing.append('生成与当前设置一致的诊断误差表')
        if not W['answers'].get('s6_find', '').strip():
            specific_missing.append('大误差记录归因（至少两种原因）')
        if not W['results'].get('s6_action_ok', False):
            specific_missing.append('高误差来源的规范处置判断')
    elif prefix == 's7':
        cfg7 = W['results'].get('s7_run')
        if not cfg7 or cfg7 != {'mode': W['answers'].get('explain_mode'), 'feature': W['answers'].get('explain_feature')}:
            specific_missing.append('计算当前设置的四种解释结果')
        if not W['answers'].get('s7_read', '').strip():
            specific_missing.append('四句实算读图提交')
    elif prefix == 's8':
        cands = W['results'].get('s8_candidates', [])
        preds = W['results'].get('s8_predictions', {})
        if len(cands) < 2:
            specific_missing.append('至少加入 2 条候选条件进行比较')
        if not (preds and preds.get('candidate_count') == len(cands) and preds.get('frozen') == W.get('frozen')):
            specific_missing.append('使用当前冻结模型检查候选支持')
        if W['results'].get('s8_valid_count', 0) < 1:
            specific_missing.append('至少包含 1 条可预测的有效候选')
        if not W['answers'].get('s8_plan', '').strip():
            specific_missing.append('结合2D覆盖与近邻写出实验验证计划')
    elif prefix == 's9':
        if not W['results'].get('s9_data_ok', False):
            specific_missing.append('独立材料 I1/I2/I3 核对')
        if not W['answers'].get('s9_project_plan', '').strip():
            specific_missing.append('提交 B 独立小项目计划')
        if not W['results'].get('s9_project_final') or not W['answers'].get('s9_project_reason', '').strip():
            specific_missing.append('路径A（B小项目比较、写冻结理由与留出评价）')
        if not all(W['answers'].get('s9_report_' + k, '').strip() for k in ['problem', 'data', 'method', 'result', 'interpretation', 'application', 'next']):
            specific_missing.append('七部分独立研究报告')

    ready_specific = {
        's1': W['results'].get('s1_inclusions_ok', False) and W['results'].get('s1_roles_ok', False) and W['results'].get('s1_real_ok', False) and all(W['answers'].get('s1_' + k, '').strip() for k in ['problem', 'row', 'target']),
        's2': W['results'].get('s2_clean_ok', False),
        's_eda': W['results'].get('s_eda_ready', False),
        's3': all(errors_current_ok(part) for part in ['A', 'B']),
        's4': W['results'].get('s4_ready', False),
        's5': W['results'].get('s5_ready', False),
        's6': W['results'].get('s6_ready', False),
        's7': W['results'].get('s7_ready', False),
        's8': W['results'].get('s8_ready', False),
        's9': W['results'].get('s9_ready', False),
    }[prefix]
    ready = bool(ready_specific and transfer_ans.strip() and selfchecked and val == q['answer'])

    if sid in W['completed'] and not ready:
        W['completed'] = [x for x in W['completed'] if x != sid]
        storage.save(W)
        st.warning('本阶段答案或设置已修改且未通过当前核对，原阶段完成状态已自动失效；请修正后重新提交。')

    if not ready:
        missing = []
        if not ready_specific:
            missing.extend(specific_missing or ['第2标签页实操/数值核对'])
        if not transfer_ans.strip():
            missing.append('迁移/排错独立判断')
        if val != q['answer']:
            missing.append('本阶段关键判断题')
        if not selfchecked:
            missing.append('人工自查勾选')
        st.info('离本阶段完成还需：' + '；'.join(missing) + '。（可随时保存草稿或切去其它阶段，不锁关）')

    c_sub, c_next = st.columns([1.2, 1])
    with c_sub:
        if st.button('提交本阶段' if storage.IS_CLOUD else '提交本阶段并保存快照', key='finish_' + prefix, disabled=not ready, type='primary'):
            if sid not in W['completed']:
                W['completed'].append(sid)
            path = storage.save(W, snapshot=True)
            st.session_state['_flash_done'] = f'阶段{sid}已完成，请在离开前导出作业。' if storage.IS_CLOUD else f'阶段{sid}已记录完成并保存快照：{path.name}'
            st.rerun()
    with c_next:
        if sid < len(STAGES) and st.button(f'前往阶段 {sid+1} →', key='go_next_' + prefix):
            st.session_state['_jump_page'] = pages[sid + 1]
            st.rerun()
        elif sid == len(STAGES) and st.button('前往 🧰 独立建模工作台 & 脚本导出 →', key='go_byod_' + prefix):
            st.session_state['_jump_page'] = TOOL_BYOD
            st.rerun()

    if st.session_state.get('_flash_done') and sid in W['completed']:
        st.success(st.session_state.pop('_flash_done'))
    elif sid in W['completed']:
        st.success('本阶段当前作答已通过核对并记录完成；若后续修改答案，系统将自动重新校验。')

# ==============================================================================
# STANDALONE PRACTITIONER TOOLS: BYOD WORKBENCH + PYTHON CODE GENERATOR + KNOWLEDGE HUB
# ==============================================================================

def render_byod_and_codegen():
    st.header('🧰 独立建模工作台与 Python 脚本导出')
    st.caption('学完 10 个阶段后，在这里用你自己的已核验 CSV / Excel 数据独立走完完整防泄漏 ML 流程，并一键导出可脱离本网页直接运行的 Python 科研脚本。')
    tb1, tb2 = st.tabs(['1. 自带数据独立建模', '2. 导出独立 Python 脚本'])

    with tb1:
        st.info(('文件会发送至云端处理，请先脱敏并确认有权上传。' if storage.IS_CLOUD else '') + '支持上传你自己核验整理好的 `.csv` 或 `.xlsx` 数据表（本工具绝不自动读取或修改你磁盘上的任何外部未核验表）。也可以先点右侧按钮加载模拟示例表练手。')
        u1, u2 = st.columns([2, 1])
        with u1:
            up = st.file_uploader('上传你的 CSV 或 Excel (.xlsx) 数据表', type=['csv', 'xlsx'], key='byod_upload')
        with u2:
            use_demo = st.checkbox('先用模拟主表试跑独立工作台', value=(up is None), key='byod_use_demo')
        byod_df = None
        byod_name = 'data/sim_project.csv'
        if up is not None:
            try:
                byod_df = pd.read_excel(up) if up.name.lower().endswith('.xlsx') else pd.read_csv(up)
                byod_name = up.name
            except Exception as ex:
                st.error(f'读取上传文件失败：{ex}')
        elif use_demo:
            byod_df = e.dataset()
            byod_name = 'data/sim_project.csv'

        if byod_df is not None:
            byod_df, conv_cols, na_token_cnt = e.prepare_byod_dataframe(byod_df)
            na_msg = f"（已自动将 {na_token_cnt} 处 NR/NA/- 缺失标记转为标准缺失值 NaN：{', '.join(conv_cols)}）" if na_token_cnt else ""
            st.success(f'已加载 `{byod_name}`：{len(byod_df)} 行 × {len(byod_df.columns)} 列{na_msg}')
            with st.expander('预览前 5 行与完整 EDA 统计摘要', expanded=False):
                show_df(byod_df.head(5), hide_index=True, width='stretch')
                show_df(e.eda_summary(byod_df)['stats'], hide_index=True, width='stretch')

            all_cols = list(byod_df.columns)
            num_candidates = list(byod_df.select_dtypes(include=[np.number]).columns)
            cat_candidates = [c for c in all_cols if c not in num_candidates]
            if not num_candidates:
                st.error('未检测到可用的数值列，请检查上传表是否包含有效数值目标列。')
                return
            default_target_idx = num_candidates.index(e.TARGET) if e.TARGET in num_candidates else max(0, len(num_candidates) - 1)

            bc1, bc2, bc3 = st.columns(3)
            with bc1:
                target_col = st.selectbox('1. 选择唯一预测目标列（数值）', num_candidates, index=default_target_idx, format_func=lambda c: COL_CN.get(c, c), key='byod_target')
            with bc2:
                grp_opts = ['（无分组列：按行随机）'] + [c for c in all_cols if c != target_col]
                default_grp = grp_opts.index('paper_id') if 'paper_id' in grp_opts else 0
                group_col = st.selectbox('2. 选择防泄漏分组列（如论文来源/实验批次）', grp_opts, index=default_grp, format_func=lambda c: COL_CN.get(c, c), key='byod_group')
            with bc3:
                test_size = st.slider('3. 外层留出测试集比例', 0.15, 0.35, 0.20, 0.05, key='byod_ts')

            avail_num = [c for c in num_candidates if c != target_col]
            avail_cat = [c for c in cat_candidates if c != target_col and c != group_col]
            def_num = [c for c in e.NUMERIC if c in avail_num] or avail_num[:8]
            def_cat = [c for c in e.CATEGORICAL if c in avail_cat]
            bf1, bf2 = st.columns(2)
            with bf1:
                sel_num = st.multiselect('4. 选择预测前可用的数值特征', avail_num, default=def_num, format_func=lambda c: COL_CN.get(c, c), key='byod_num')
            with bf2:
                sel_cat = st.multiselect('5. 选择预测前可用的类别特征', avail_cat, default=def_cat, format_func=lambda c: COL_CN.get(c, c), key='byod_cat')

            bp1, bp2, bp3 = st.columns(3)
            with bp1:
                b_imp = st.selectbox('6. 折内缺失填补', ['median', 'mean', 'knn'], format_func=lambda x: IMPUTER_CN.get(x, x), key='byod_imp')
            with bp2:
                b_sc = st.selectbox('7. 折内数值缩放', ['standard', 'robust', 'minmax', 'none'], format_func=lambda x: SCALER_CN.get(x, x), key='byod_sc')
            with bp3:
                b_models = st.multiselect('8. 选择要横向对比的模型', ['LR', 'Lasso', 'DT', 'RF', 'ET', 'SVR', 'GBDT', 'XGBoost', 'ANN'],
                                          default=['LR', 'RF', 'SVR', 'GBDT', 'XGBoost'], format_func=lambda m: MODEL_CN.get(m, m), key='byod_models')

            if st.button('🚀 运行防泄漏端到端开发集 CV 对比', disabled=(not b_models or (not sel_num and not sel_cat)), type='primary', key='byod_run_btn'):
                try:
                    with st.spinner('正在按分组隔离与折内预处理执行多模型对比……'):
                        res = e.byod_run_pipeline(byod_df, target_col, sel_num, sel_cat, group_col=group_col,
                                                  model_names=b_models, imputer=b_imp, scaler=b_sc, test_size=test_size)
                        st.session_state['byod_result'] = res
                        top_m = next((m for m in res['board']['模型'].tolist() if m != '均值基准'), 'RF')
                        st.session_state['byod_cfg'] = dict(
                            data_file=byod_name, target_col=target_col, num_cols=sel_num, cat_cols=sel_cat,
                            group_col=group_col, model_name=top_m,
                            model_params=res.get('model_params', {}).get(top_m, {}),
                            imputer=b_imp, scaler=b_sc, test_size=test_size, max_folds=5,
                        )
                        st.session_state.pop('byod_final', None)
                        st.session_state['byod_test_locked'] = False
                except Exception as ex:
                    st.error(f'运行未完成：{ex}')

            res = st.session_state.get('byod_result')
            if res is not None:
                desc_cn = res['split_desc'].replace('paper_id', '论文来源').replace('batch_id', '实验批次').replace('GroupKFold', '分组交叉验证')
                st.success(desc_cn + (f"（已跳过 {res['dropped_na_y']} 条缺失目标行）" if res['dropped_na_y'] else ''))
                show_df(res['board'], hide_index=True, width='stretch')
                board_plot = res['board'].copy()
                board_plot['模型'] = board_plot['模型'].map(lambda m: MODEL_CN.get(m, m))
                bar_b = alt.Chart(board_plot).mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
                    y=alt.Y('模型:N', sort='x', title='', axis=alt.Axis(labelOverlap=False, labelLimit=240)),
                    x=alt.X('CV_MAE:Q', title='开发内部验证平均误差（越低越准）'),
                    tooltip=[
                        alt.Tooltip('模型', title='模型'),
                        alt.Tooltip('训练MAE', title='训练集误差'),
                        alt.Tooltip('CV_MAE', title='验证平均误差'),
                        alt.Tooltip('CV_RMSE', title='验证均方根误差'),
                        alt.Tooltip('CV_R²', title='验证拟合度R²'),
                        alt.Tooltip('折间MAE标准差', title='各折误差波动'),
                        alt.Tooltip('过拟合差值', title='过拟合差值'),
                    ],
                ).properties(height=max(220, 38 * len(board_plot)), title='自带数据多模型开发内部验证误差排行榜')
                st.altair_chart(bar_b, width='stretch')

                cand_models = [m for m in res['board']['模型'].tolist() if m != '均值基准']
                byod_locked = bool(st.session_state.get('byod_test_locked', False))
                pick_m = st.selectbox('根据上方验证证据选择 1 个模型冻结并做留出测试评价', cand_models, disabled=byod_locked, format_func=lambda m: MODEL_CN.get(m, m), key='byod_freeze_pick')
                if byod_locked:
                    st.caption('🔒 当前留出测试集已执行过一次性冻结评价（防止在测试集上反复换模型刷分）；若要开启新一轮实验，请修改上方配置后重新点击“运行防泄漏端到端开发集 CV 对比”。')
                if st.button('冻结所选模型并执行一次性留出测试评价', disabled=byod_locked, key='byod_eval_btn'):
                    model = res['fitted'][pick_m]
                    work = res['work']
                    te = res['test_idx']
                    tr = res['train_idx']
                    y_te = work.iloc[te][res['target_col']]
                    pred = model.predict(work.iloc[te][res['features']])
                    base_pred = np.repeat(float(work.iloc[tr][res['target_col']].mean()), len(te))
                    sc = e.metrics(y_te, pred)
                    sc['均值基准MAE'] = float(np.mean(np.abs(y_te - base_pred)))
                    out_df = work.iloc[te].copy()
                    out_df['prediction'] = np.round(pred, 4)
                    out_df['signed_error'] = np.round(pred - y_te, 4)
                    out_df['abs_error'] = np.abs(out_df['signed_error'])
                    imp_df = res.get('dev_importances', {}).get(pick_m)
                    if imp_df is None:
                        from sklearn.inspection import permutation_importance as perm_imp
                        last_tr, last_va = res['cv'][-1]
                        pi = perm_imp(model, work.iloc[tr[last_va]][res['features']], work.iloc[tr[last_va]][res['target_col']], scoring='neg_mean_absolute_error', n_repeats=4, random_state=e.SEED, n_jobs=1)
                        imp_df = pd.DataFrame({'特征': res['features'], 'MAE增加': pi.importances_mean, '标准差': pi.importances_std}).sort_values('MAE增加', ascending=False)
                    st.session_state['byod_final'] = {'model_name': pick_m, 'metrics': sc, 'pred_df': out_df, 'imp_df': imp_df}
                    st.session_state['byod_test_locked'] = True
                    if 'byod_cfg' in st.session_state:
                        st.session_state['byod_cfg']['model_name'] = pick_m
                        st.session_state['byod_cfg']['model_params'] = res.get('model_params', {}).get(pick_m, {})
                    st.rerun()

                bf = st.session_state.get('byod_final')
                if bf is not None:
                    st.subheader(f"留出测试一次性评价结果（冻结模型：{MODEL_CN.get(bf['model_name'], bf['model_name'])}）")
                    fm = bf['metrics']
                    c1, c2, c3, c4 = st.columns(4)
                    c1.metric('测试 MAE', f"{fm['MAE（百分点）']:.3f}")
                    c2.metric('测试 RMSE', f"{fm['RMSE（百分点）']:.3f}")
                    c3.metric('测试 R²', f"{fm['R²']:.3f}" if fm.get('R²') is not None else 'N/A')
                    c4.metric('训练均值基准 MAE', f"{fm['均值基准MAE']:.3f}")
                    chart_parity_and_residual(bf['pred_df'], res['target_col'], 'prediction', f"自带数据留出测试 ({MODEL_CN.get(bf['model_name'], bf['model_name'])})", color_col='system')
                    st.markdown('**开发集内部置换重要性（模型依赖诊断，未触碰留出测试集）**')
                    imp_disp = bf['imp_df'].copy()
                    imp_disp['特征'] = imp_disp['特征'].map(lambda c: COL_CN.get(c, c))
                    st.altair_chart(alt.Chart(imp_disp).mark_bar(color='#0f5c6e', cornerRadiusEnd=4).encode(
                        y=alt.Y('特征:N', sort='-x', title='', axis=alt.Axis(labelOverlap=False, labelLimit=240)),
                        x=alt.X('MAE增加:Q', title='开发验证折打乱后误差增加（越大越依赖）'),
                        tooltip=['特征', 'MAE增加', '标准差'],
                    ).properties(height=max(200, 32 * len(imp_disp))), width='stretch')
                    csv_download('导出留出测试逐条预测表 CSV', bf['pred_df'], '自带数据_留出测试预测.csv', 'byod_pred_dl')

    with tb2:
        st.write('下面这份脚本与你的配置实时同步，带完整中文分步注释，**下载后完全不依赖本网页**，只需在命令行运行 `python my_cohtl_ml_pipeline.py` 即可独立完成读表、防泄漏分组、折内预处理、CV 对比、冻结测试、`.joblib` 模型保存与开发集置换重要性分析。')
        cfg = dict(st.session_state.get('byod_cfg') or {})
        if not cfg:
            fr = W.get('frozen') or {}
            m_name = fr.get('name', 'RF')
            default_p = dict(e.MODEL_SPECS.get(m_name, {}).get('default', {'max_depth': 7, 'n_estimators': 70}))
            if fr.get('params'):
                default_p.update(fr['params'])
            cfg = dict(
                data_file='data/sim_project.csv',
                target_col=e.TARGET,
                num_cols=W['answers'].get('s_eda_num', e.NUMERIC),
                cat_cols=W['answers'].get('s_eda_cat', e.CATEGORICAL),
                group_col={'batch': 'batch_id', 'paper': 'paper_id', 'system': 'system'}.get(fr.get('mode', 'paper'), 'paper_id'),
                model_name=m_name,
                model_params=default_p,
                imputer=fr.get('imputer') or W['answers'].get('s_eda_imp', 'median') or 'median',
                scaler=fr.get('scaler') or 'standard',
                add_hc=bool(W['answers'].get('s_eda_hc', False)),
                add_severity=bool(W['answers'].get('s_eda_sev', False)),
                add_temp_ratio=bool(W['answers'].get('s_eda_int', False)),
                max_folds=4,
            )
        script_text = codegen.generate_standalone_script(**cfg)
        st.download_button('⬇️ 一键下载可独立运行的 Python 脚本 (my_cohtl_ml_pipeline.py)', script_text.encode('utf-8'),
                           'my_cohtl_ml_pipeline.py', 'text/x-python', type='primary', key='dl_py_script')
        st.code(script_text, language='python')

def render_knowledge_hub():
    st.header('📚 机器学习科研方法全书速查')
    st.caption('面向共水热液化与化工/材料表格数据的系统方法论手册：任务选型、特征工程、预处理、验证谱系、高频调参、审稿人 10 大避坑清单与实战代码模板。')
    short_tab_names = [
        '1.选型',
        '2.特征',
        '3.验证',
        '4.调参',
        '5.避坑',
        '6.代码',
    ]
    tabs = st.tabs(short_tab_names[:len(knowledge_hub.SECTIONS)])
    for tab, sec in zip(tabs, knowledge_hub.SECTIONS):
        with tab:
            st.subheader(sec['title'])
            st.write(sec['summary'])
            clean_rows = [[str(cell).replace('`', '') for cell in row] for row in sec['table_rows']]
            df_t = pd.DataFrame(clean_rows, columns=sec['table_headers'])
            show_df(df_t, hide_index=True, width='stretch')
            st.info(f"💡 **实战要点：** {sec['tips']}")
            for tpl_title, tpl_code in sec.get('code_templates', []):
                with st.expander(f"💻 {tpl_title}", expanded=False):
                    st.code(tpl_code, language='python')

# ==============================================================================
# MAIN NAVIGATION & SIDEBAR
# ==============================================================================

sync_widget_answers()
TOOL_BYOD = '独立实战工作台与Python脚本'
TOOL_BOOK = '机器学习科研全书速查'
pages = ['开始与路线图'] + [f"{x['id']} · {x['title']}" for x in STAGES] + [TOOL_BYOD, TOOL_BOOK]
if '_jump_page' in st.session_state:
    st.session_state['navigation'] = st.session_state.pop('_jump_page')

with st.sidebar:
    st.markdown('### 🧪 共水热液化 ML 实训')
    st.caption('全面实战版 · 10阶段 + 独立工作台 + 脚本生成')
    completed_set = {x for x in W['completed'] if isinstance(x, int) and 1 <= x <= len(STAGES)}
    st.progress(len(completed_set) / len(STAGES), text=f'已完成 {len(completed_set)} / {len(STAGES)} 阶段')

    def fmt_page(label):
        if label == pages[0]:
            return '🏠 ' + label
        if label == TOOL_BYOD:
            return '🧰 ' + label
        if label == TOOL_BOOK:
            return '📚 ' + label
        sid = int(label.split(' · ')[0])
        return ('✅ ' if sid in completed_set else '○ ') + label

    page = st.radio('学习与实战导航（不锁关）', pages, key='navigation', format_func=fmt_page)
    st.divider()
    if not storage.IS_CLOUD and st.button('保存作业快照', key='save_all', width='stretch'):
        path = storage.save(W, snapshot=True)
        st.success('已保存：' + path.name)
    st.download_button('导出全部作业 JSON', json.dumps(W, ensure_ascii=False, indent=2).encode('utf-8'),
                       '共水热液化实训作业.json', 'application/json', width='stretch')
    if storage.IS_CLOUD:
        st.caption('仅在本次会话中保留作业。刷新或离开前请导出 JSON，下次从下方恢复。')
    else:
        st.caption(f'自动保存目录：`{storage.STATE_DIR.name}`。离开前建议点一次“保存作业快照”。')

    with st.expander('恢复旧作业 JSON（兼容原版）'):
        upload = st.file_uploader('选择本实训或原版作业 JSON', type=['json'])
        if st.button('恢复此作业', disabled=upload is None):
            try:
                restored = storage.validate(json.loads(upload.getvalue().decode('utf-8-sig')))
                had_prior_b = bool(W.get('independent_exposure') or W.get('b_project_exposure') or W.get('b_dev_exposure'))
                for field in ['test_exposure', 'independent_exposure', 'b_project_exposure', 'b_dev_exposure']:
                    if W.get(field):
                        restored[field] = W[field]
                merged_log = []
                for item in list(W.get('b_exposure_log') or []) + list(restored.get('b_exposure_log') or []):
                    if item not in merged_log:
                        merged_log.append(item)
                merged_log.sort(key=lambda x: str(x.get('time', '')))
                restored['b_exposure_log'] = merged_log
                if had_prior_b and isinstance(restored.get('results'), dict):
                    for rk in ['s9_application', 's9_project_final']:
                        rv = restored['results'].get(rk)
                        if isinstance(rv, dict) and ('首次' in str(rv.get('status', '')) or '一次' in str(rv.get('status', ''))):
                            rv['status'] = str(rv['status']) + '（跨快照恢复：当前会话此前已有B接触记录，按探索复核对待）'
                storage.save(W, snapshot=True)
                storage.save(restored)
                restart_research(restored)
            except (ValueError, UnicodeError) as ex:
                st.error(str(ex))

    with st.expander('重做一轮（请先导出作业）' if storage.IS_CLOUD else '重做一轮（保留旧快照）'):
        st.write('请先导出 JSON。重做会保留最终测试和 B 数据接触记录。' if storage.IS_CLOUD else '自动保存旧作业快照并开启空白尝试；已看最终测试和 B 数据接触记录会诚实保留。')
        if st.button('开启新一轮' if storage.IS_CLOUD else '保存旧版并重做', key='reset_all'):
            restart_research(storage.reset(W))
    st.caption('云端计算 · 请勿上传敏感或未经授权的数据' if storage.IS_CLOUD else '仅本机回环运行')

# Header banner
st.markdown("""
<div class="cohtl-hero">
  <h2>共水热液化（Co-HTL）机器学习研究实训 · 全面实战版</h2>
  <p>从零基础到独立完成机器学习全流程：10 个递进科研阶段（含 EDA/特征工程/预处理消融/自由调参/2D网格搜索/学习曲线/预测区间/SHAP/适用域） + 自带数据独立工作台 + 一键生成可独立运行的 Python 脚本。</p>
</div>
""", unsafe_allow_html=True)
st.warning('数据身份声明：课程内置主表 288 条与独立 B 表 48 条均为显著标注的领域情境模拟数据，专用于方法实训；6 张真实文献卡片（P03/P08/P04）仅用于原文阅读，不参与模型拟合。日后在“独立实战工作台”可主动上传你自己已核验的真实研究数据表。')

if page == pages[0]:
    frame = e.dataset()
    k1, k2, k3, k4 = st.columns(4)
    k1.metric('实战课程', '10 个阶段', '数据清洗到独立实战')
    k2.metric('模拟数据', f'{len(frame)}+{len(e.dataset(True))} 条', '主表 + 独立B表 + 6文献卡')
    k3.metric('内置模型', '9 类算法', '线性/树模型/核方法/集成')
    k4.metric('独立复用', '自带表+脚本', '传自己表格并导出代码')

    c_start1, c_start2, c_start3 = st.columns([2, 1, 1])
    with c_start1:
        st.info('👉 **零基础建议路线：** 顺着左侧 **阶段 1 → 10** 一步步学完，最后到 **🧰 独立实战工作台** 上传你自己的表格或导出脚本独立做课题！')
    with c_start2:
        if st.button('🚀 从阶段 1 开始', type='primary', width='stretch'):
            st.session_state['_jump_page'] = pages[1]
            st.rerun()
    with c_start3:
        if st.button('🧰 独立工作台与代码', width='stretch'):
            st.session_state['_jump_page'] = TOOL_BYOD
            st.rerun()

    st.subheader('学完这套实训，你将能独立完成哪 4 件真事？')
    c1, c2, c3, c4 = st.columns(4)
    with c1:
        st.markdown('<div class="cohtl-card"><h4>① 数据清洗与体检</h4><p>学会单位与基准换算、数据分布/关联体检、构造氢碳比与严苛度特征，并实测填补与缩放的影响。</p></div>', unsafe_allow_html=True)
    with c2:
        st.markdown('<div class="cohtl-card"><h4>② 防泄漏分组与建模</h4><p>按论文/批次分组防数据泄漏，掌握多模型对比、调参、学习曲线，并遵守一次性最终测试底线。</p></div>', unsafe_allow_html=True)
    with c3:
        st.markdown('<div class="cohtl-card"><h4>③ 误差诊断与可解释</h4><p>会看预测对照图、残差图、预测区间、特征贡献分解（SHAP）、协同效应门槛与 374℃ 水临界线。</p></div>', unsafe_allow_html=True)
    with c4:
        st.markdown('<div class="cohtl-card"><h4>④ 脱离网页独立实战</h4><p>上传你自己的 Excel/CSV 实验表直接建模，或一键导出带中文注释的独立 Python 脚本用于复现。</p></div>', unsafe_allow_html=True)

    st.subheader('十阶段完整学习路线图')
    roadmap = pd.DataFrame([
        {
            '状态': '✅ 已完成' if x['id'] in completed_set else '待完成',
            '阶段': f"阶段{x['id']} · {x['title']}",
            '本阶段核心能力': x['goal'],
            '主要产出': '；'.join(x['deliverables']),
        }
        for x in STAGES
    ])
    show_df(roadmap, hide_index=True, width='stretch')

    with st.expander('查看主数据全表、变量字典、来源证据与生成规则'):
        show_df(frame, hide_index=True, width='stretch')
        csv_download('下载主项目模拟表 CSV', frame, '共水热液化_模拟教学数据.csv', 'main_data_dl')
        for path in [ROOT / '数据来源与证据.md', ROOT / 'data' / '变量字典.md']:
            if path.exists():
                st.markdown(path.read_text(encoding='utf-8'))
        with st.expander('查看模拟数据生成代码（可跳过）'):
            if (ROOT / 'build_data.py').exists():
                st.code((ROOT / 'build_data.py').read_text(encoding='utf-8'), language='python')
    d1, d2, d3 = st.columns(3)
    for col, name in zip([d1, d2, d3], ['README.md', '数据来源与证据.md', '报告模板.md']):
        path = ROOT / name
        if path.exists():
            col.download_button('下载 ' + name, path.read_bytes(), name, key='home_' + name, width='stretch')
elif page == TOOL_BYOD:
    render_byod_and_codegen()
elif page == TOOL_BOOK:
    render_knowledge_hub()
else:
    stage = STAGES[pages.index(page) - 1]
    sid = stage['id']
    st.header(f"阶段 {sid} · {stage['title']}")
    t1, t2, t3 = st.tabs([f'1. 概念直觉（第{sid}节）', f'2. 动手实操（第{sid}节）', f'3. 判断与提交（第{sid}节）'])
    with t1:
        render_concept_tab(stage)
    with t2:
        render_stage_example(stage)
        render_stage_sop(
            stage,
            expanded=(stage['code'] == 's6'),
            label=f"🛠️ 具体动手怎么做？（第{sid}节 4 步实操 SOP · 一步步教你排查/操作）",
        )
        render_stage_glossary(
            stage,
            expanded=(stage['code'] == 's3'),
            label=f"📖 本节专业名词与公式白话速查（第{sid}节 · 做实操/填表随时点开看）",
        )
        {
            's1': stage1_lab, 's2': stage2_lab, 's_eda': stage_eda_lab,
            's3': stage3_lab, 's4': stage4_lab, 's5': stage5_lab,
            's6': stage6_lab, 's7': stage7_lab, 's8': stage8_lab, 's9': stage9_lab,
        }[stage['code']]()
    with t3:
        render_submit_tab(stage)
    with st.expander('查看底层计算引擎代码（默认折叠，想学代码可到“独立实战工作台”导出精简脚本）'):
        st.code(inspect.getsource(e), language='python')

storage.save(W)
