"""本地作业存储（改进版）：兼容 schema=1 旧作业JSON，保留全部测试与B接触记录。"""
from pathlib import Path
import datetime as dt
import json
import os
import uuid

ROOT = Path(__file__).resolve().parent
STATE_DIR = Path(os.environ.get('COHTL_WORK_DIR', str(ROOT / '我的作业')))
# 只有显式指定的本机启动器才启用个人作业目录。
IS_CLOUD = os.environ.get("COHTL_LOCAL_DESKTOP") != "1" or bool(
    os.environ.get("STREAMLIT_SHARING_MODE")
    or os.environ.get("COHTL_CLOUD_MODE")
    or Path("/mount/src").exists()
)

def stamp():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M:%S %z')[:-2] + ':00'

def fresh():
    return {
        'schema': 1,
        'edition': 'improved_20261123',
        'attempt': uuid.uuid4().hex[:10],
        'started': stamp(),
        'answers': {},
        'results': {},
        'completed': [],
        'experiments': [],
        'frozen': None,
        'final': None,
        'test_exposure': None,
        'independent_exposure': None,
        'b_project_exposure': None,
        'b_dev_exposure': None,
        'b_exposure_log': [],
    }

def validate(state):
    if not isinstance(state, dict) or state.get('schema') != 1:
        raise ValueError('这不是本实训支持的作业JSON（schema应为1）。')
    for field, kind in [('answers', dict), ('results', dict), ('completed', list), ('experiments', list)]:
        if not isinstance(state.get(field), kind):
            raise ValueError(f'作业字段 {field} 格式不正确。')
    state.setdefault('b_dev_exposure', None)
    state.setdefault('b_exposure_log', [])
    return state

def load():
    if IS_CLOUD:
        return fresh()
    path = STATE_DIR / '继续学习.json'
    if not path.exists():
        return fresh()
    return validate(json.loads(path.read_text(encoding='utf-8')))

def save(state, snapshot=False):
    validate(state)
    state['updated'] = stamp()
    if IS_CLOUD:
        return Path('云端独立会话（请用左侧“导出全部作业 JSON”保存个人进度）')
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    content = json.dumps(state, ensure_ascii=False, indent=2, allow_nan=False)
    temp = STATE_DIR / ('write_' + uuid.uuid4().hex + '.tmp')
    temp.write_text(content, encoding='utf-8')
    temp.replace(STATE_DIR / '继续学习.json')
    if snapshot:
        path = STATE_DIR / ('作业_' + dt.datetime.now().strftime('%Y%m%d_%H%M%S') + '_' + uuid.uuid4().hex[:5] + '.json')
        path.write_text(content, encoding='utf-8')
        return path
    return STATE_DIR / '继续学习.json'

def reset(state):
    """新尝试仍保留测试暴露与B接触记录；旧作业先存快照。"""
    save(state, snapshot=True)
    result = fresh()
    result['test_exposure'] = state.get('test_exposure')
    result['independent_exposure'] = state.get('independent_exposure')
    result['b_project_exposure'] = state.get('b_project_exposure')
    result['b_dev_exposure'] = state.get('b_dev_exposure')
    result['b_exposure_log'] = list(state.get('b_exposure_log') or [])
    result['previous_attempt'] = state['attempt']
    save(result)
    return result

def export_report(state):
    lines = [
        '# 我的共水热液化机器学习研究实训报告（改进版）',
        '',
        f'导出时间：{stamp()}',
        f"尝试编号：{state.get('attempt', '')}（已完成阶段：{sorted(state.get('completed', []))}）",
        '',
        '> **数据声明**：模型训练数据为领域情境模拟数据；6张真实文献案例仅用于原文证据阅读，不参与模型拟合。本文件保留本人作答，未自动评阅开放题。',
        '',
    ]
    report_sections = [
        ('s9_report_problem', '1. 研究问题与适用对象'),
        ('s9_report_data', '2. 数据与处理'),
        ('s9_report_method', '3. 方法与验证'),
        ('s9_report_result', '4. 结果与误差'),
        ('s9_report_interpretation', '5. 图表解释与证据边界'),
        ('s9_report_application', '6. 候选条件与适用范围'),
        ('s9_report_next', '7. 下一步与验证计划'),
    ]
    if any(isinstance(state['answers'].get(k), str) and state['answers'].get(k, '').strip() for k, _ in report_sections):
        lines += ['## 阶段10七部分研究报告', '']
        for k, title in report_sections:
            val = state['answers'].get(k, '')
            if val not in ('', None, False, []):
                lines += [f'### {title}', '', str(val), '']
    lines += [
        '## 评价与数据接触身份审计',
        '',
        f"- 最终测试暴露：{state.get('test_exposure') or '尚未查看最终测试'}",
        f"- 主冻结模型直接应用B：{state.get('independent_exposure') or '尚未运行'}",
        f"- B小项目开发集建模：{state.get('b_dev_exposure') or '尚未运行'}",
        f"- B小项目外层留出评价：{state.get('b_project_exposure') or '尚未运行'}",
        '',
    ]
    if state.get('b_exposure_log'):
        lines += ['### B数据操作先后顺序', '']
        for item in state['b_exposure_log']:
            lines.append(f"- `{item.get('time', '')}` · {item.get('action', '')}（{item.get('detail', '')}）→ **{item.get('status', '')}**")
        lines.append('')
    lines += ['## 各阶段核心作答记录', '']
    stage_names = {
        's1': '阶段1 · 任务、数据与真实证据', 'real': '阶段1 · 真实文献证据卡',
        's2': '阶段2 · 可比性与留痕清洗', 's_eda': '阶段3 · EDA、特征工程与预处理',
        's3': '阶段4 · 预测误差', 's4': '阶段5 · 分组验证设计', 'split': '阶段5 · 划分设置',
        's5': '阶段6 · 模型比较、调参与冻结', 'model': '阶段6 · 模型设置',
        's6': '阶段7 · 残差诊断与不确定性', 'diag': '阶段7 · 诊断设置',
        's7': '阶段8 · 可解释性与协同边界', 'explain': '阶段8 · 解释设置',
        's8': '阶段9 · 候选筛选与验证计划', 'candidate': '阶段9 · 候选设置',
        's9': '阶段10 · 独立综合任务',
    }
    grouped = {}
    for key, value in state['answers'].items():
        if value in ('', None, False, []) or key.startswith('s9_report_'):
            continue
        prefix = 's_eda' if key.startswith('s_eda_') else key.split('_')[0]
        group = stage_names.get(prefix, '其他作答')
        grouped.setdefault(group, []).append((key, value))
    for group, items in grouped.items():
        lines += [f'### {group}', '']
        for key, value in items:
            lines.append(f'- **{key}**：{value}')
        lines.append('')
    compact_results = {}
    for k, v in (state.get('results') or {}).items():
        if isinstance(v, dict) and 'predictions' in v and isinstance(v['predictions'], list):
            compact_results[k] = {rk: (f'[{len(rv)}条记录，见导出CSV]' if rk in ('predictions', 'nearest') else rv) for rk, rv in v.items()}
        else:
            compact_results[k] = v
    compact_final = None
    if state.get('final'):
        compact_final = {k: (f'[{len(v)}条预测，见阶段6表]' if k == 'predictions' and isinstance(v, list) else v) for k, v in state['final'].items()}
    lines += [
        '## 计算与操作记录',
        '',
        '```json',
        json.dumps({
            'results': compact_results,
            'experiments': state.get('experiments'),
            'frozen': state.get('frozen'),
            'final': compact_final,
            'test_exposure': state.get('test_exposure'),
            'independent_exposure': state.get('independent_exposure'),
            'b_dev_exposure': state.get('b_dev_exposure'),
            'b_project_exposure': state.get('b_project_exposure'),
            'b_exposure_log': state.get('b_exposure_log'),
        }, ensure_ascii=False, indent=2),
        '```',
        '',
        '## 提交前自查',
        '',
        '- 来源、目标定义、分母与单位明确。',
        '- 预处理与调参严格在训练内部完成，测试用途诚实标注。',
        '- 图表描述引用实际数值与样本范围。',
        '- 模型响应不等于因果机理；协同需可比单原料对照；候选待独立实验验证。',
    ]
    return '\n'.join(lines)
