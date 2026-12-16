"""模拟判断题、Co-HTL专业换算与协同定量辨析、确定性检查，与真实文献证据严格分离。"""
import math

ROLES = {
    '温度（℃）': '可用输入',
    '停留时间（min）': '可用输入',
    '干基生物质质量分数': '可用输入',
    '进料元素碳（干基%）': '可用输入',
    '回收油质量产率（干进料基wt%）': '预测目标',
    '油产物热值（MJ/kg）': '预测后测量',
    '论文编号': '来源与分组',
    '实验批次编号': '来源与分组',
    '萃取剂': '协议与可比性',
}
ROLE_REASONS = {
    '温度（℃）': '反应前即可设定的可控工艺条件。',
    '停留时间（min）': '反应前即可设定的可控工艺条件。',
    '干基生物质质量分数': '装料前按干进料质量即可确定的配比输入。',
    '进料元素碳（干基%）': '反应前对原料做元素分析即可取得（注意区别于反应后油产物碳）。',
    '回收油质量产率（干进料基wt%）': '希望事前预测、实验后回收去溶剂称重才得到的唯一预测目标。',
    '油产物热值（MJ/kg）': '反应生成并回收油之后才能测得；放进事前输入会造成严重信息泄漏。',
    '论文编号': '用于追溯文献来源和按论文分组验证，不能直接作化学特征输入。',
    '实验批次编号': '用于识别同一实验系列并按批次分组，不直接作化学输入。',
    '萃取剂': '界定回收油的操作定义与数据可比性；先核协议一致，不与反应介质混淆。',
}
ROLE_OPTIONS = ['待作答', '可用输入', '预测目标', '预测后测量', '来源与分组', '协议与可比性']

RECORDS = [
    dict(id='A1', part='A', record='模拟：稻秆与PP按干质量75:25共同进料，水为介质；去溶剂回收油/干进料质量。', answer='目标范围', reason='稻秆（有机物/生物质）与PP（塑料）属有机物/塑料/煤跨大类共同进料、水为主要反应介质，目标定义可比。'),
    dict(id='A2', part='A', record='模拟：同一论文中的纯稻秆水热液化，油产率定义相同。', answer='单原料对照', reason='论文含混料实验不代表每行都是混料；保留为对照，主训练混料表不混入。'),
    dict(id='A3', part='A', record='模拟：稻秆/塑料共同进料，以甲醇作反应介质；冷却用了水。', answer='范围外', reason='冷却用水不构成以水为主要反应介质。'),
    dict(id='A4', part='A', record='模拟：藻/塑料论文的Table 3原料碳含量，填进了油产率列。', answer='字段错置', reason='原料元素分析既不是油性质也不是产率；先追溯证据，不静默替换。'),
    dict(id='B1', part='B', record='模拟：褐煤/塑料共同进料，题名写liquefaction，正文方法和介质未取得。', answer='待证据', reason='题名不能替代反应方法；缺介质和产率定义，暂不纳入模型。'),
    dict(id='B2', part='B', record='模拟：藻与PP共同水热液化；产率仅写面积百分比（GC-MS），没有油质量。', answer='目标不兼容', reason='色谱峰面积比例不是回收油质量/干进料质量，不能直接换算。'),
    dict(id='B3', part='B', record='模拟：只有藻和催化剂加水，作者称共转化。', answer='单原料对照', reason='催化剂不作为第二种可转化原料；是否能作比较对照仍需协议核实。'),
    dict(id='B4', part='B', record='模拟：两种藻按干质量1:1共同水热液化，去溶剂油质量/干进料；未见该体系的训练记录。', answer='范围外', reason='本课题仅纳入有机物（生物质）、塑料、煤三类中跨大类选两种的共水热液化；两种藻同属有机物，不算目标范围。'),
]
INCLUSION_OPTIONS = ['待作答', '目标范围', '单原料对照', '范围外', '字段错置', '待证据', '目标不兼容']

# 阶段2小表：含 Co-HTL 科研高频坑“料水比 1:8 → 固含率 11.11 wt%（不是12.5%）”
STAGE2_MINI_ROWS = [
    dict(key='A01', part='A', field='温度', raw='573.15', raw_unit='K', expected=300.0, target_unit='℃', status='可比有效值', atol=0.01, hint='按 K − 273.15 换算为摄氏度。'),
    dict(key='A02', part='A', field='生物质比例', raw='75', raw_unit='%', expected=0.75, target_unit='质量分数(0-1)', status='可比有效值', atol=0.001, hint='确认干基质量百分数后 ÷ 100。'),
    dict(key='A03', part='A', field='料水质量比（Co-HTL高频坑）', raw='1:8', raw_unit='干进料:水', expected=11.11, target_unit='含固率wt%', status='可比有效值', atol=0.05, hint='质量固含率 = 干进料 ÷ (干进料 + 水) × 100 = 1 ÷ (1 + 8) × 100 ≈ 11.11 wt%，注意不是 1 ÷ 8 = 12.5%！'),
    dict(key='A04', part='A', field='原料N / S / 催化剂', raw='0 / NR / NA', raw_unit='干基%', expected=None, target_unit='保留语义', status='未报告', atol=0.001, hint='0=实测零值，NR=未报告，NA=不适用；此处针对 NR 应留空数值并标“未报告”，绝不能统一填 0。', display_raw='NR（原料S）', field_short='原料S（缺失语义）'),
    dict(key='B01', part='B', field='油产率', raw='0.32', raw_unit='g/g干进料', expected=32.0, target_unit='wt%', status='可比有效值', atol=0.01, hint='确认分子分母同为干进料基后 × 100。'),
    dict(key='B02', part='B', field='油产率', raw='35', raw_unit='%daf', expected=None, target_unit='wt%', status='待证据/待核对', atol=0.01, hint='干燥无灰基(%daf)分母扣除了灰分，缺原料灰分与口径核对前不能直接并入干进料基。'),
    dict(key='B03', part='B', field='温度', raw='3000', raw_unit='℃', expected=None, target_unit='℃', status='待证据/待核对', atol=0.01, hint='远超水热液化物理与设备范围，疑似多打了一个0；先查原文，保留待核，不得凭猜测改数。'),
    dict(key='B04', part='B', field='记录', raw='与A01同条件', raw_unit='', expected=None, target_unit='', status='待证据/待核对', atol=0.01, hint='条件相同不等于重复转录，可能是独立平行实验；必须先核对来源与实验批次/ID。'),
]

ERROR_TASKS = {
    'A': {
        'actual': [20., 30., 40., 50.],
        'predicted': [22., 27., 44., 49.],
        'baseline': [30., 30., 30., 30.],
        'context': '模拟混料工况；训练小样本产率 20、30、40 wt%，因此训练均值基准为 30 wt%（只用训练数据，不看这4条待评价实测值）。',
    },
    'B': {
        'actual': [30., 31., 32., 33.],
        'predicted': [31.5] * 4,
        'baseline': [31.5] * 4,
        'context': '模拟新批次，真实产率变动范围很窄（30—33 wt%）；31.5 wt% 来自事先给定的训练均值基准，不由待评价数据估计。',
    },
}

def numeric(answer, expected, unit=None, required_unit=None, atol=.01, kind=None, hint=None):
    if answer is None or str(answer).strip() == '':
        return {'status': 'incomplete', 'ok': False, 'message': '尚未填写：先写计算值，再核对。'}
    try:
        value = float(answer)
    except (ValueError, TypeError):
        return {'status': 'invalid', 'ok': False, 'message': '请输入纯数字（不要把单位写进数字格，单位在旁边选择）。'}
    if not math.isfinite(value):
        return {'status': 'invalid', 'ok': False, 'message': '需要有限数值，不能填 NaN 或无穷大。'}
    if required_unit is not None and unit != required_unit:
        if required_unit == '无量纲':
            unit_tip = 'R²是平方和的比值，无量纲，不是百分比准确率，也不是百分点。'
        else:
            unit_tip = f'这里应选“{required_unit}”：产率本身是wt%，两个产率相减后的误差记为百分点，不是相对百分比或准确率。'
        return {'status': 'unit', 'ok': False, 'message': f'单位未匹配：{unit_tip}'}
    if abs(value - expected) <= atol:
        return {'status': 'correct', 'ok': True, 'message': f'数值正确（允许四舍五入误差±{atol:g}）。'}
    if kind == 'signed' and expected != 0 and abs(value + expected) <= atol:
        return {'status': 'wrong', 'ok': False, 'message': '符号相反了：本课规定有符号误差 = 预测 − 实测（高估为正，低估为负）。'}
    if kind == 'abs' and value < 0:
        return {'status': 'wrong', 'ok': False, 'message': '绝对误差只看偏离大小，不能为负数；去掉有符号误差的正负号即可。'}
    if kind == 'mae':
        return {'status': 'wrong', 'ok': False, 'message': 'MAE 暂不一致：把4条绝对误差（全取非负）相加后再除以4，注意不要带正负号直接相加。'}
    if kind == 'rmse':
        if abs(value - expected * expected) <= max(atol, 0.05):
            return {'status': 'wrong', 'ok': False, 'message': '你算出的是均方误差（MSE，还未开平方）：请再开一次平方根得到 RMSE。'}
        return {'status': 'wrong', 'ok': False, 'message': 'RMSE 暂不一致：步骤是每条误差先平方 → 4条求和除以4 → 最后开平方。'}
    if kind == 'r2':
        if abs(value - expected * 100) <= 1.0 and abs(expected) <= 1.5:
            return {'status': 'wrong', 'ok': False, 'message': 'R² 请用小数表示（不要乘100写成百分数）：它无量纲，不是百分比准确率。'}
        return {'status': 'wrong', 'ok': False, 'message': 'R² 暂不一致：按 1 − 误差平方和 ÷ 实测围绕自身均值的平方和计算。'}
    if kind == 'baseline':
        return {'status': 'wrong', 'ok': False, 'message': '基准 MAE 暂不一致：这里不是填训练均值本身，而是把所有4条都预测为该训练均值后，求 |预测−实测| 的平均。'}
    if kind == 'solids' and abs(value - 12.5) <= 0.15:
        return {'status': 'wrong', 'ok': False, 'message': '踩中了 HTL 经典换算坑！1÷8=12.5% 是“料/水比”，但质量固含率的分母是总浆料质量(1+8=9)，应算 1÷9×100≈11.11 wt%。'}
    if hint:
        return {'status': 'wrong', 'ok': False, 'message': f'数值暂不一致。检查：{hint}'}
    return {'status': 'wrong', 'ok': False, 'message': '数值暂不一致。请检查原始数值、换算公式或小数位后重试。'}

def choice(answer, expected, reason, reveal_on_wrong=True):
    if answer in (None, '待作答'):
        return {'status': 'incomplete', 'ok': False, 'message': '还未作答。先选择，再核对。'}
    if answer == expected:
        return {'status': 'correct', 'ok': True, 'message': '判断正确。' + reason}
    if reveal_on_wrong:
        return {'status': 'wrong', 'ok': False, 'message': '需要重看判断依据。' + reason}
    return {'status': 'wrong', 'ok': False, 'message': '暂不准确，请重看判断依据：' + reason}

def error_answers(part):
    d = ERROR_TASKS[part]
    residual = [p - y for y, p in zip(d['actual'], d['predicted'])]
    abs_err = list(map(abs, residual))
    mse = sum(x * x for x in residual) / len(residual)
    mean = sum(d['actual']) / len(d['actual'])
    sst = sum((x - mean) ** 2 for x in d['actual'])
    return {
        'residual': residual,
        'absolute': abs_err,
        'mae': sum(abs_err) / len(abs_err),
        'rmse': math.sqrt(mse),
        'r2': 1 - sum(x * x for x in residual) / sst,
        'baseline_mae': sum(abs(y - p) for y, p in zip(d['actual'], d['baseline'])) / len(residual),
    }

def synergy_check(x_bio, y_bio, y_plastic, y_mix):
    """依据真实文献 P03 §2.4 / P04 Eq.(4) 计算加权理论产率与协同差值（教学辨析器）。"""
    y_calc = x_bio * y_bio + (1.0 - x_bio) * y_plastic
    se = y_mix - y_calc
    pct = (se / y_calc * 100.0) if y_calc > 0 else None
    return {'y_calc': y_calc, 'se_pp': se, 'synergy_pct': pct}
