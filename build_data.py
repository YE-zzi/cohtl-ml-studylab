"""生成有明确标记的领域情境模拟教材，不是文献实验或真实机理模型。"""
from pathlib import Path
import json
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
TARGET_DEFINITION = "溶剂去除后回收油质量/共同加入干原料总质量×100；wt%；教学统一口径"
PROFILES = {
    "稻秆/PP": {"biomass":"稻秆", "plastic":"PP", "bio":[43.0,5.8,0.8,13.0], "poly":[85.7,14.3,0.0,0.0]},
    "微藻/PE": {"biomass":"微藻", "plastic":"PE", "bio":[48.0,6.8,7.0,8.0], "poly":[85.7,14.3,0.0,0.0]},
    "木屑/PS": {"biomass":"木屑", "plastic":"PS", "bio":[49.0,6.0,0.3,1.0], "poly":[92.3,7.7,0.0,0.0]},
}
COMPOSITION = ["mix_C_dry_pct", "mix_H_dry_pct", "mix_N_dry_pct", "mix_ash_dry_pct"]

def profile(system, fraction):
    p = PROFILES[system]
    v = fraction*np.array(p["bio"]) + (1-fraction)*np.array(p["poly"])
    return {**dict(zip(COMPOSITION, v)), "biomass":p["biomass"], "plastic":p["plastic"]}

def make_rows(seed=20261116, independent=False):
    rng = np.random.default_rng(seed)
    rows=[]
    # 不从论文拟合。来源偏移、非线性、噪声仅用于验证、偏差诊断等方法练习。
    for si, system in enumerate(PROFILES):
        for pi in range(4 if not independent else 1):
            paper = f"SIM-{'B' if independent else 'A'}-S{si+1}-P{pi+1}"
            source_offset = rng.normal(0,3.0)
            solvent = ["二氯甲烷", "乙酸乙酯", "丙酮", "二氯甲烷"][pi]
            for bi in range(3 if not independent else 2):
                batch = f"{paper}-B{bi+1}"
                batch_offset = rng.normal(0,0.9)
                ratio = ([0.35,0.65] if independent else [0.25,0.5,0.75])[bi]
                for ri in range(8):
                    temp = ([290,310,330,350,370,310,330,350] if independent else [280,300,320,340,360,300,320,340])[ri]
                    minutes = ([20,35,50,65,35,65,20,50] if independent else [15,30,45,60,30,60,15,45])[ri]
                    solids = ([12,18,22,12,18,22,18,12] if independent else [10,15,20,10,15,20,15,10])[(ri+pi)%8]
                    # 程序设定的响应，无实证、机理或协同解释资格。
                    value = (39 + [0,4,-3][si] + 6*(ratio-0.5)
                             + 0.055*(temp-310) - 0.0018*(temp-325)**2
                             + 0.025*(minutes-30) - 0.10*(solids-12)
                             + 3*np.sin((temp-280)/35)*ratio
                             + source_offset + batch_offset + (4.0 if independent else 0) + rng.normal(0,1.3))
                    row = {"record_id":f"{paper}-B{bi+1}-E{ri+1}", "paper_id":paper,
                           "batch_id":batch,"system":system,"biomass_fraction":ratio,
                           "temperature_C":temp,"time_min":minutes,"solids_wt_pct":solids,
                           **profile(system,ratio),"reaction_solvent":"水",
                           "separation_solvent":solvent,"yield_wt_pct":round(value,3),
                           "data_kind":"模拟教学数据；非真实实验", "target_definition":TARGET_DEFINITION}
                    rows.append(row)
    df=pd.DataFrame(rows)
    if not independent:
        df.loc[[13,44,88,111,160,211,252],"time_min"]=np.nan
    return df

def build():
    DATA.mkdir(exist_ok=True)
    make_rows().to_csv(DATA/"sim_project.csv",index=False,encoding="utf-8-sig")
    b=make_rows(20261117,True)
    b.to_csv(DATA/"sim_independent.csv",index=False,encoding="utf-8-sig")
    pd.DataFrame([
        {"candidate_id":"B-域内","system":"稻秆/PP","biomass_fraction":.5,"temperature_C":330,"time_min":45,"solids_wt_pct":15,"reaction_solvent":"水","separation_solvent":"二氯甲烷","task":"比较与训练相近的条件，仍不等于真实最优"},
        {"candidate_id":"B-新体系","system":"微藻/PS","biomass_fraction":.5,"temperature_C":330,"time_min":45,"solids_wt_pct":15,"reaction_solvent":"水","separation_solvent":"二氯甲烷","task":"温度范围内仍无此原料组合支持"},
        {"candidate_id":"B-外推","system":"木屑/PS","biomass_fraction":.85,"temperature_C":375,"time_min":80,"solids_wt_pct":23,"reaction_solvent":"水","separation_solvent":"二氯甲烷","task":"各项在设备许可内，但超出训练范围/联合支持稀疏"},
        {"candidate_id":"B-非水","system":"微藻/PE","biomass_fraction":.5,"temperature_C":330,"time_min":45,"solids_wt_pct":15,"reaction_solvent":"乙醇","separation_solvent":"二氯甲烷","task":"非水反应介质不纳入目标"},
    ]).to_csv(DATA/"heldout_cases.csv",index=False,encoding="utf-8-sig")
    # 极少量用于练习逐项处理，保留原文描述，不能让自动清洗代替判断。
    a = pd.DataFrame([
        ["C01", "SIM-C1", "320", "℃", "30", "min", "75:25", "0", "真实0", "35", "干进料基", "水", "二氯甲烷", "混料"],
        ["C02", "SIM-C1", "593.15", "K", "0.5", "h", "75:25", "NR", "未报告", "36", "干进料基", "水", "二氯甲烷", "混料"],
        ["C03", "SIM-C2", "340", "℃", "45", "min", "0.5:0.5", "NA", "不适用", "37", "干燥无灰基", "水", "乙酸乙酯", "混料"],
        ["C04", "SIM-C2", "340", "℃", "45", "min", "70:40", "2", "已测", "38", "干进料基", "水", "乙酸乙酯", "混料"],
        ["C05", "SIM-C3", "330", "℃", "30", "min", "50:50", "NR", "未报告", "-3", "干进料基", "水", "丙酮", "混料"],
        ["C01-copy", "SIM-C1", "320", "℃", "30", "min", "75:25", "0", "真实0", "35", "干进料基", "水", "二氯甲烷", "同C01实验ID的重复转录"],
    ], columns=["record_id","paper_id","temperature_raw","temperature_unit","time_raw","time_unit","ratio_raw","catalyst_raw","catalyst_status","yield_raw","yield_basis","reaction_solvent","separation_solvent","note"])
    a.to_csv(DATA/"cleaning_A_raw.csv",index=False,encoding="utf-8-sig")
    c=a.iloc[[0,1,2,4]].copy(); c["record_id"]=["B01","B02","B03","B04"]
    c.loc[c.index[0],["temperature_raw","temperature_unit"]]=["662","℉"]
    c.loc[c.index[1],["time_raw","time_unit"]]=["1800","s"]
    c.loc[c.index[2],"yield_basis"]="湿进料基；原料水分缺失"
    c.loc[c.index[3],["yield_raw","reaction_solvent","note"]]=["42","乙醇","混料非水反应"]
    c.to_csv(DATA/"cleaning_B_raw.csv",index=False,encoding="utf-8-sig")
    manifest={"kind":"纯模拟教学数据", "real_experiments":0,"papers":"SIM标识均为虚构分组，不是论文DOI", "seed_A":20261116,"seed_B":20261117,
              "main_rows":288,"independent_rows":48,"target":TARGET_DEFINITION,
              "purpose":"方法学习，不能用于论文实证结论或机理证明", "license":"本实训生成教材，允许个人学习、修改和复现，引用时保留模拟标记", "profiles":PROFILES,
              "generation_note":"原料属性、响应函数与噪声由编者设定；build_data.py公开全部生成规则，均非文献采集；氧/硫等未建模，不把当前四列之和当元素全分析100%。B有全新模拟论文，配比、温度网格、时间/固含范围改变及+4百分点协议偏移；并有heldout_cases.csv的未见体系、范围外、非水专题，并非仅更换随机种子。"}
    (DATA/"simulation_manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")

if __name__=="__main__": build()
