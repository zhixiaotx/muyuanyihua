#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
清洗、去重、合并 /data 目录下的所有《伤寒论》与《金匮要略》经典方剂 JSON 数据，
输出为结构化的统一总 JSON 文件，供“经典方剂参考库”全量加载。
"""

import json
import os
import re
from collections import OrderedDict

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
OUT_DATA_JSON = os.path.join(DATA_DIR, "伤寒论与金匮要略经典方剂合集.json")
OUT_SRC_JSON = os.path.join(os.path.dirname(DATA_DIR), "src", "data", "classicFormulas.json")

# 繁简/异体/别名统一规范化映射（确保同方异名彻底去重合并）
NAME_ALIASES = {
    "栝蒌桂枝汤": "瓜蒌桂枝汤",
    "栝楼桂枝汤": "瓜蒌桂枝汤",
    "栝楼牡蛎散": "瓜蒌牡蛎散",
    "栝蒌牡蛎散": "瓜蒌牡蛎散",
    "栝楼瞿麦丸": "瓜蒌瞿麦丸",
    "栝蒌瞿麦丸": "瓜蒌瞿麦丸",
    "栝楼薤白白酒汤": "瓜蒌薤白白酒汤",
    "栝蒌薤白白酒汤": "瓜蒌薤白白酒汤",
    "栝楼薤白半夏汤": "瓜蒌薤白半夏汤",
    "栝蒌薤白半夏汤": "瓜蒌薤白半夏汤",
    "甘草小麦大枣汤": "甘麦大枣汤",
    "去桂加白术汤": "白术附子汤",
    "白术附子汤": "白术附子汤",
    "桂枝新加汤": "桂枝加芍药生姜各一两人参三两新加汤",
    "桂枝加芍药生姜各一两人参三两新加汤": "桂枝加芍药生姜各一两人参三两新加汤",
    "葛根芩连汤": "葛根黄芩黄连汤",
    "葛根黄芩黄连汤": "葛根黄芩黄连汤",
    "旋复代赭汤": "旋覆代赭汤",
    "干姜黄连黄芩人参汤": "干姜黄芩黄连人参汤",
    "理中汤": "理中丸",
    "人参汤": "理中丸",
    "理中丸": "理中丸",
    "麻杏石甘汤": "麻黄杏仁甘草石膏汤",
    "麻杏甘石汤": "麻黄杏仁甘草石膏汤",
    "麻黄杏仁甘草石膏汤": "麻黄杏仁甘草石膏汤",
    "大黄牡丹皮汤": "大黄牡丹汤",
    "大黄牡丹汤": "大黄牡丹汤",
    "抵挡汤": "抵当汤",
    "抵挡丸": "抵当丸",
    "肾气丸": "金匮肾气丸",
    "八味肾气丸": "金匮肾气丸",
    "崔氏八味丸": "金匮肾气丸",
    "金匮肾气丸": "金匮肾气丸",
    "肾着汤": "甘草干姜茯苓白术汤",
    "甘姜苓术汤": "甘草干姜茯苓白术汤",
    "甘草干姜茯苓白术汤": "甘草干姜茯苓白术汤",
    "大黄黄连泻心汤": "大黄黄连泻心汤",
    "泻心汤": "大黄黄连泻心汤",
    "大黄黄连黄芩泻心汤": "大黄黄连泻心汤",
    "胶艾汤": "芎归胶艾汤",
    "芎归胶艾汤": "芎归胶艾汤",
    "桂枝救逆汤": "桂枝去芍药加蜀漆牡蛎龙骨救逆汤",
    "桂枝去芍药加蜀漆牡蛎龙骨救逆汤": "桂枝去芍药加蜀漆牡蛎龙骨救逆汤",
    "阳旦汤": "阳旦汤",
    "白头翁加甘草阿胶汤": "白头翁加甘草阿胶汤",
    "赤小豆当归散": "赤小豆当归散",
    "薏苡附子败酱散": "薏苡附子败酱散",
    "甘草粉蜜汤": "甘草粉蜜汤",
    "蜘蛛散": "蜘蛛散",
    "鸡屎醴散": "鸡屎醴散",
    "十枣汤方": "十枣汤",
    "抵当丸方": "抵当丸",
    "白散方": "三物白散",
    "白散": "三物白散",
    "桔梗白散": "三物白散",
    "麻黄连翘赤小豆汤": "麻黄连轺赤小豆汤",
    "栀子蘖皮汤": "栀子柏皮汤",
    "麻黄细辛附子汤": "麻黄附子细辛汤",
    "麻黄附子汤": "麻黄附子甘草汤",
    "茯苓桂枝白术甘草汤": "苓桂术甘汤",
    "百合鸡子汤": "百合鸡子黄汤",
    "升麻鳖甲汤去雄黄蜀椒汤": "升麻鳖甲去雄黄蜀椒汤",
    "加减升麻鳖甲汤": "升麻鳖甲去雄黄蜀椒汤",
    "大乌头煎": "乌头煎",
    "黄芪芍药桂苦酒汤": "黄芪芍药桂枝苦酒汤",
    "茯苓桂枝五味甘草汤": "桂苓五味甘草汤",
    "苓甘五味加姜辛半夏杏仁汤": "苓甘五味姜辛半夏杏仁汤",
    "苓甘五味加姜辛杏大黄汤": "苓甘五味姜辛半杏大黄汤",
    "术附汤": "白术附子汤",
}


def clean_text(s: str) -> str:
    if not s:
        return ""
    s = s.replace("\xa0", " ").replace("\u3000", " ").replace("**", "").replace("__", "")
    s = re.sub(r"\\([*_`])", r"\1", s)
    s = re.sub(r"\s+", " ", s)
    s = s.replace(" ，", "，").replace(" ：", "：").replace(" 咀", "㕮咀")
    return s.strip()


def normalize_name(raw_name: str) -> str:
    name = clean_text(raw_name)
    # Remove leading numbers, circled numbers, bullets
    name = re.sub(r"^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿•\-—\s]+", "", name)
    name = re.sub(r"^\d+[\.、．\s]+", "", name)
    # Remove parenthetical notes / annotations so duplicates merge cleanly
    name = re.sub(r"[（(][^()（）]*[)）]", "", name).strip()
    name = re.sub(r"[：:]$", "", name).strip()
    if name in NAME_ALIASES:
        name = NAME_ALIASES[name]
    return name


def is_valid_formula_name(name: str) -> bool:
    if not name or len(name) < 2 or len(name) > 26:
        return False
    bad_keywords = [
        "原篇", "附注", "补注", "无方", "免责声明", "温馨提示", "相关文章",
        "点击", "度量说明", "版权", "合集", "目录", "方歌", "原文条文",
        "以上内容", "整理", "总结", "第一", "第二", "第三", "第四", "第五",
        "第六", "篇", "概述", "前言", "写在最后", "注：", "备注", "无额外"
    ]
    for kw in bad_keywords:
        if kw in name and not any(suffix in name for suffix in ["汤", "散", "丸", "饮", "膏", "丹", "酒", "方", "煎", "露"]):
            return False
    if any(x in name for x in ["补注", "无额外", "全篇", "条文"]):
        return False
    return True


def split_outside_parens(text: str):
    """按逗号、顿号、分号或加号分割，但忽略中文或英文括号内部的分隔符"""
    parts = []
    buf = []
    depth = 0
    for ch in text:
        if ch in ("(", "（"):
            depth += 1
            buf.append(ch)
        elif ch in (")", "）"):
            if depth > 0:
                depth -= 1
            buf.append(ch)
        elif depth == 0 and ch in ("、", "，", ",", ";", "；", "+", "＋"):
            token = "".join(buf).strip()
            if token:
                parts.append(token)
            buf = []
        else:
            buf.append(ch)
    last = "".join(buf).strip()
    if last:
        parts.append(last)
    return parts


def parse_herbs_list(text: str):
    """将方剂组成字符串解析为结构化 [{ name, dosage, note }] 数组"""
    if not text:
        return []
    t = clean_text(text)
    t = re.sub(r"[。；;]+$", "", t)
    parts = split_outside_parens(t)
    herbs = []

    dosage_pattern = re.compile(
        r"^(.+?)\s*("
        r"(?:各|约)?\s*(?:\d+(?:\.\d+)?|[一二三四五六七八九十百千万半几]+)\s*(?:[-~至到]\s*(?:\d+(?:\.\d+)?|[一二三四五六七八九十半]+))?\s*"
        r"(?:g|G|克|两半|两|钱半|钱|分|枚|升|合|斤|片|把|条|个|只|具|节|块|株|丸|尺|斗|握|盏|碗|颗|朵|枝|根|叶|头|对|鸡子大|如弹丸大|如弹子大|手指大|钱匕|方寸匕|分之[一二三四五]).*"
        r"|各等分|等分|如弹丸大.*|如弹子大.*|手指大.*|鸡子大.*)$"
    )
    for part in parts:
        p = part.strip()
        if not p or len(p) > 55:
            continue
        if any(p.startswith(x) for x in ["上", "右", "以水", "煮取", "每服", "煎服", "用法", "若", "注："]):
            continue

        notes = []
        def _collect_note(m):
            notes.append(m.group(1).strip())
            return ""

        p_no_note = re.sub(r"[（(]([^()（）]{1,28})[)）]", _collect_note, p).strip()
        note = "，".join(n for n in notes if n)

        m_gram = re.match(
            r"^([\u4e00-\u9fa5]+)\s*([各]?\s*\d+(?:\.\d+)?(?:\s*[-~至]\s*\d+(?:\.\d+)?)?\s*(?:g|G|克|枚|片|根|条|升|合|两|钱|分|斤|个|丸).*)$",
            p_no_note,
        )
        if m_gram:
            h_name = m_gram.group(1).strip()
            h_dose = m_gram.group(2).strip()
        else:
            m_classic = dosage_pattern.match(p_no_note)
            if m_classic and len(m_classic.group(1).strip()) >= 1 and len(m_classic.group(2).strip()) >= 1:
                h_name = m_classic.group(1).strip()
                h_dose = m_classic.group(2).strip()
            else:
                sp = p_no_note.split()
                if len(sp) == 2:
                    h_name, h_dose = sp[0], sp[1]
                else:
                    h_name = p_no_note
                    h_dose = "遵原方"

        h_name = re.sub(r"^(?:加|减|各)\s*", "", h_name).strip()
        if not h_name or len(h_name) > 18 or any(c in h_name for c in ["：", ":", "。", "！"]):
            continue
        item = {"name": h_name, "dosage": h_dose}
        if note:
            item["note"] = note
        herbs.append(item)
    return herbs


def classify_formula(name: str, existing_cat: str, indication: str) -> str:
    """统一将分类归纳为直观的中医临床方剂分类"""
    combined = f"{name} {existing_cat} {indication}"
    if any(k in name for k in ["蜜煎导", "猪胆汁导", "三物白散", "瓜蒂散"]):
        return "泻下攻逐剂" if "导" in name else "经方杂病"
    if any(k in name for k in ["桂枝", "麻黄", "葛根", "青龙", "越婢", "葱豉"]):
        if not any(k in name for k in ["茯苓丸", "附子", "芍药", "去桂", "仁汤", "甘草", "苦酒", "知母"]):
            return "解表剂"
    if any(k in combined for k in ["小柴胡", "大柴胡", "柴胡", "四逆散", "半夏泻心", "生姜泻心", "甘草泻心", "黄芩汤", "奔豚"]):
        return "和解剂"
    if any(k in combined for k in ["承气", "大黄", "芒硝", "麻子仁", "十枣", "抵当", "桃核", "陷胸", "甘遂", "葶苈", "己椒苈黄", "大戟"]):
        return "泻下攻逐剂"
    if any(k in combined for k in ["白虎", "栀子", "黄连", "黄芩", "三黄", "泻心", "白头翁", "竹叶石膏", "升麻", "清热", "茵陈"]):
        return "清热剂"
    if any(k in combined for k in ["四逆", "理中", "干姜", "附子", "乌头", "吴茱萸", "当归四逆", "建中", "真武", "白通", "通脉", "赤丸"]):
        return "温里回阳剂"
    if any(k in combined for k in ["五苓", "猪苓", "防己", "苓桂", "泽泻", "葵子", "蒲灰", "滑石", "小半夏", "生姜半夏", "茯苓", "木防己", "越婢加术", "肾着", "甘草干姜茯苓白术"]):
        return "祛湿利水剂"
    if any(k in combined for k in ["射干", "厚朴麻黄", "泽漆", "麦门冬", "桔梗", "皂荚", "苇茎", "紫菀", "咳逆", "肺痿", "肺痈"]):
        return "化痰止咳平喘剂"
    if any(k in combined for k in ["瓜蒌薤白", "枳实薤白", "橘皮", "旋覆", "厚朴", "半夏厚朴", "理气", "奔豚"]):
        return "理气散结剂"
    if any(k in combined for k in ["炙甘草汤", "肾气丸", "薯蓣丸", "酸枣仁", "百合", "当归生姜羊肉", "黄芪", "黄土汤", "柏叶汤", "胶艾", "补益", "虚劳"]):
        return "补益安神剂"
    if any(k in combined for k in ["妇人", "温经汤", "桂枝茯苓丸", "当归芍药散", "红蓝花", "胶艾", "甘麦大枣", "矾石丸", "蛇床子", "产后"]):
        return "妇科经产剂"
    if any(k in combined for k in ["乌梅丸", "赤石脂", "桃花汤", "禹余粮", "排脓", "薏苡附子败酱", "大黄牡丹", "王不留行", "苦参"]):
        return "固涩驱虫与痈疡剂"
    if any(k in combined for k in ["太阳", "解表", "发汗", "恶寒"]):
        return "解表剂"
    if any(k in combined for k in ["痰饮", "水气", "湿", "黄疸"]):
        return "祛湿利水剂"
    return "经方杂病"


def infer_contraindication(name: str, existing_contra: str, herbs_text: str, usage: str) -> str:
    """补充完善方剂使用禁忌"""
    if existing_contra and len(existing_contra.strip()) > 3:
        return clean_text(existing_contra)
    notes = []
    text = f"{name} {herbs_text} {usage}"
    if "附子" in text or "乌头" in text or "天雄" in text:
        notes.append("含附子/乌头类温阳峻药，必须先煎久煎（30–60分钟以上）以减毒；孕妇及阴虚阳亢、真热假寒者禁用。")
    if "大黄" in text or "芒硝" in text or "甘遂" in text or "大戟" in text or "芫花" in text or "巴豆" in text:
        notes.append("含攻下峻逐之品，孕妇、产后、经期及脾胃极虚者慎用或禁用；中病即止，不可过服伤正。")
    if "麻黄" in text:
        notes.append("含麻黄，高血压、严重心脏病、心动过速、失眠及表虚自汗、阴虚盗汗者慎用。")
    if "水蛭" in text or "虻虫" in text or "䗪虫" in text or "桃仁" in text or "红花" in text:
        notes.append("含活血破瘀之品，孕妇禁用，有出血倾向或月经过多者慎用。")
    if "桂枝" in text and "温" in text and not notes:
        notes.append("辛温发散之剂，温热病表热实证、阴虚火旺及内热出血者忌用，服药期间忌生冷油腻。")
    if "半夏" in text and ("乌头" in text or "附子" in text):
        notes.append("注意“半蒌贝蔹及攻乌”配伍禁忌，临证同方需严格遵仲景原方炮制法与医师指导。")
    if not notes:
        notes.append("汉代原方剂量需结合现代临床折算（常用1两≈3g~15g不等）；孕妇、老弱及特殊体质请在专业中医师辨证指导下使用。")
    return " ".join(notes)


def read_md(filename):
    path = os.path.join(DATA_DIR, filename)
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data.get("content_markdown") or data.get("content_text") or ""


def parse_all_files():
    db = OrderedDict()

    def ensure_entry(raw_name, source_book):
        name = normalize_name(raw_name)
        if not is_valid_formula_name(name):
            return None
        if name not in db:
            db[name] = {
                "name": name,
                "sources": set(),
                "categories": [],
                "modernComposition": "",
                "rawComposition": "",
                "indication": "",
                "function": "",
                "clinicalApp": "",
                "usage": "",
                "contraindication": "",
                "song": "",
                "originalText": "",
            }
        if source_book:
            for sb in source_book.split("《"):
                sb = sb.strip()
                if sb:
                    db[name]["sources"].add("《" + sb)
        return db[name]

    def set_best(entry, field, value):
        v = clean_text(value)
        v = re.sub(r"^[：:]\s*", "", v).strip()
        if not v:
            return
        if not entry[field] or len(v) > len(entry[field]):
            entry[field] = v

    # 1. 《伤寒论》113方最新整理（2025）.json
    txt = read_md("《伤寒论》113方最新整理（2025）.json")
    cur = None
    for raw in txt.splitlines():
        l = raw.strip().replace("\xa0", " ")
        if not l:
            continue
        m = re.match(r"^\*{0,4}(\d+)\.\*{0,4}\s*\*{0,4}([^【\n]+?)\*{0,4}$", l)
        if m and not l.startswith("【") and len(clean_text(m.group(2))) <= 26:
            cur = ensure_entry(m.group(2), "《伤寒论》")
            continue
        if cur:
            for tag in ["原文", "组成", "用量", "功用", "主治", "煎法", "用法", "禁忌", "方歌", "临床应用"]:
                if l.startswith(f"【{tag}】") or l.startswith(f"{tag}：") or l.startswith(f"{tag}:"):
                    val = re.sub(rf"^(【{tag}】|{tag}[：:])\s*", "", l)
                    if tag == "原文":
                        set_best(cur, "originalText", val)
                    elif tag == "组成":
                        set_best(cur, "rawComposition", val)
                    elif tag == "用量":
                        set_best(cur, "modernComposition", val)
                    elif tag == "功用":
                        set_best(cur, "function", val)
                    elif tag == "主治":
                        set_best(cur, "indication", val)
                    elif tag in ("煎法", "用法"):
                        set_best(cur, "usage", val)
                    elif tag == "禁忌":
                        set_best(cur, "contraindication", val)
                    elif tag == "方歌":
                        set_best(cur, "song", val)
                    elif tag == "临床应用":
                        set_best(cur, "clinicalApp", val)
                    break

    # 2. 伤寒论113方全解.json
    txt = read_md("伤寒论113方全解.json")
    cur = None
    mode = None
    cat = ""
    for raw in txt.splitlines():
        l = raw.strip().replace("\xa0", " ")
        if not l:
            continue
        if re.match(r"^[一二三四五六七八九十]+、", l):
            cat = clean_text(l)
            continue
        m = re.match(r"^(\d+)\.\s*(.+)$", l)
        if m and not l.startswith("【") and len(clean_text(m.group(2))) <= 26:
            cur = ensure_entry(m.group(2), "《伤寒论》")
            if cur and cat:
                cur["categories"].append(cat)
            mode = "song"
            continue
        if cur:
            if l.startswith("【"):
                tm = re.match(r"^【([^】]+)】(.*)$", l)
                if tm:
                    mode = tm.group(1)
                    rest = clean_text(tm.group(2))
                    if mode == "组成" and rest:
                        set_best(cur, "rawComposition", rest)
                    elif mode == "主治" and rest:
                        set_best(cur, "indication", rest)
                    elif mode == "临床应用" and rest:
                        set_best(cur, "clinicalApp", rest)
            elif mode == "song":
                cur["song"] = clean_text((cur["song"] + " " + l))
            elif mode == "组成":
                if not cur["rawComposition"]:
                    cur["rawComposition"] = clean_text(l)
                if not cur["modernComposition"]:
                    cur["modernComposition"] = clean_text(l)
            elif mode == "主治":
                set_best(cur, "indication", l)
            elif mode == "临床应用":
                set_best(cur, "clinicalApp", l)

    # 3. 珍藏版｜《伤寒论》113首全方+原创精简方歌.json
    txt = read_md("珍藏版｜《伤寒论》113首全方+原创精简方歌（逐条完整、无缺失、可直接背诵）.json")
    cat = ""
    for raw in txt.splitlines():
        l = raw.strip()
        if not l:
            continue
        if re.match(r"^[一二三四五六七八九十]+、", l):
            cat = clean_text(l)
            continue
        m = re.match(r"^-\s*([^：:]+)[：:]\s*(.+)$", l)
        if m:
            cur = ensure_entry(m.group(1), "《伤寒论》")
            if cur:
                if cat:
                    cur["categories"].append(cat)
                if not cur["song"]:
                    cur["song"] = clean_text(m.group(2))

    # 4. 《伤寒论+金匮要略》全集248方【完整版方歌+仲景原剂量】.json
    txt = read_md("《伤寒论+金匮要略》全集248方【完整版方歌+仲景原剂量】.json")
    cur = None
    cat = ""
    seen_jin_kui_heading = False
    for raw in txt.splitlines():
        l = raw.strip()
        if not l:
            continue
        if "金匮" in l and re.match(r"^[一二三四五六七八九十]+、", l):
            seen_jin_kui_heading = True
        if re.match(r"^[一二三四五六七八九十]+、", l):
            cat = clean_text(l)
            continue
        m = re.match(r"^(\d+)\.\s*(.+)$", l)
        if m and not l.startswith("【"):
            num = int(m.group(1))
            src = "《金匮要略》" if (num > 113 or seen_jin_kui_heading or "金匮" in l) else "《伤寒论》"
            if "同伤寒" in l or "伤寒同金匮" in l:
                src = "《伤寒论》《金匮要略》"
            cur = ensure_entry(m.group(2), src)
            if cur and cat:
                cur["categories"].append(cat)
            continue
        if cur:
            if l.startswith("【剂量】"):
                val = l.replace("【剂量】", "").strip()
                set_best(cur, "rawComposition", val)
            elif not l.startswith("【") and not l.startswith("度量") and not l.startswith("#"):
                if not cur["song"]:
                    cur["song"] = clean_text(l)

    # 5. 《金匮要略》205首方剂整理.json
    txt = read_md("《金匮要略》205首方剂整理.json")
    cur = None
    cat = ""
    for raw in txt.splitlines():
        l = raw.strip().replace("\xa0", " ")
        if not l:
            continue
        if re.match(r"^[一二三四五六七八九十]+、", l):
            cat = clean_text(l)
            continue
        m = re.match(r"^(\d+)\.\s*(.+)$", l)
        if m:
            cur = ensure_entry(m.group(2), "《金匮要略》")
            if cur and cat:
                cur["categories"].append(cat)
            continue
        if cur:
            if l.startswith("组成：") or l.startswith("组成:"):
                val = l.split("：", 1)[-1].split(":", 1)[-1].strip()
                if not cur["rawComposition"]:
                    cur["rawComposition"] = clean_text(val)
            elif l.startswith("主治：") or l.startswith("主治:"):
                val = l.split("：", 1)[-1].split(":", 1)[-1].strip()
                set_best(cur, "indication", val)

    # 6. 《金匮要略》205首神方，一次给全（含剂量），建议收藏（完整版）.json
    txt = read_md("《金匮要略》205首神方，一次给全（含剂量），建议收藏（完整版）.json")
    cur = None
    cat = ""
    for raw in txt.splitlines():
        l = raw.strip().replace("\xa0", " ")
        if not l:
            continue
        if re.match(r"^[一二三四五六七八九十]+、", l):
            cat = clean_text(l)
            continue
        m = re.match(r"^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿]\s*(.+)$", l)
        if m:
            cur = ensure_entry(m.group(1), "《金匮要略》")
            if cur and cat:
                cur["categories"].append(cat)
            continue
        if cur:
            l_clean = re.sub(r"^\\?\*\s*", "", l).strip()
            if l_clean.startswith("组成：") or l_clean.startswith("组成:"):
                val = re.sub(r"^组成[：:]\s*", "", l_clean)
                set_best(cur, "rawComposition", val)
            elif l_clean.startswith("主治：") or l_clean.startswith("主治:"):
                val = re.sub(r"^主治[：:]\s*", "", l_clean)
                set_best(cur, "indication", val)

    # 7. 《金匮要略》全篇带方条文汇总（原文+原方用量）.json
    txt = read_md("《金匮要略》全篇带方条文汇总（原文+原方用量）.json")
    cur = None
    cat = ""
    last_original = ""
    for raw in txt.splitlines():
        l = raw.strip().replace("\xa0", " ")
        if not l:
            continue
        if l.startswith("## "):
            cat = clean_text(l.lstrip("# "))
            continue
        if l.startswith("**【原文条文"):
            last_original = clean_text(re.sub(r"^\*\*【原文条文\d+】\*\*\s*", "", l))
            continue
        m = re.match(r"^\*\*([^*]+?)\*\*\s*[：:]\s*(.+)$", l)
        if m:
            cur = ensure_entry(m.group(1), "《金匮要略》")
            if cur:
                if cat:
                    cur["categories"].append(cat)
                set_best(cur, "rawComposition", m.group(2))
                if last_original:
                    set_best(cur, "originalText", last_original)
            continue
        if cur and (l.startswith("煎服法：") or l.startswith("用法：")):
            val = re.sub(r"^(?:煎服法|用法)[：:]\s*", "", l)
            set_best(cur, "usage", val)

    # 8. 《金匮要略》方剂归纳总结（表格版）.json
    txt = read_md("《金匮要略》方剂归纳总结（表格版）.json")
    cat = ""
    for raw in txt.splitlines():
        l = raw.strip()
        if not l:
            continue
        if l.startswith("第") and "章" in l:
            cat = clean_text(l)
            continue
        if l.startswith("|") and l.endswith("|"):
            cols = [clean_text(c) for c in l.strip("|").split("|")]
            if len(cols) >= 3:
                col0 = cols[0]
                if col0 in ["方剂名称", "---", ""] or col0.startswith("[") or "订正" in col0 or "非本篇原方" in "".join(cols):
                    continue
                sub_names = [x.strip() for x in col0.split("/") if x.strip()]
                for sn in sub_names:
                    cur = ensure_entry(sn, "《金匮要略》")
                    if cur:
                        if cat:
                            cur["categories"].append(cat)
                        if len(cols) >= 2 and not cur["rawComposition"]:
                            cur["rawComposition"] = cols[1]
                        if len(cols) >= 3:
                            set_best(cur, "indication", cols[2])
                        if len(cols) >= 4:
                            set_best(cur, "function", cols[3])

    # 清洗、归一化与构建最终结构化数组
    merged_list = []
    idx = 1
    for name, item in db.items():
        comp_str = item["modernComposition"] or item["rawComposition"]
        if not comp_str and not item["indication"]:
            continue

        parsed_herbs = parse_herbs_list(item["modernComposition"])
        if not parsed_herbs:
            parsed_herbs = parse_herbs_list(item["rawComposition"])
        if not parsed_herbs and comp_str:
            parsed_herbs = [{"name": comp_str, "dosage": "遵原方"}]
        if not parsed_herbs:
            continue

        sources_sorted = sorted(item["sources"])
        if "《伤寒论》" in sources_sorted and "《金匮要略》" in sources_sorted:
            source_str = "《伤寒论》《金匮要略》"
        elif sources_sorted:
            source_str = "".join(sources_sorted)
        else:
            source_str = "《伤寒杂病论》"

        existing_cat = item["categories"][0] if item["categories"] else ""
        category = classify_formula(name, existing_cat, item["indication"])

        ind_parts = []
        if item["function"]:
            ind_parts.append(f"【功用】{item['function']}")
        if item["indication"]:
            ind_parts.append(f"【主治】{item['indication']}")
        if item["clinicalApp"]:
            ind_parts.append(f"【临床适应症】{item['clinicalApp']}")
        if item["song"] and len(item["song"]) > 5:
            ind_parts.append(f"【方歌】{item['song']}")
        full_indication = " ".join(ind_parts).strip() or "详见仲景原方条文。"

        usage_str = item["usage"] or "水煎温服，分次服（或按原方丸散调服）。"
        contra_str = infer_contraindication(name, item["contraindication"], comp_str, usage_str)

        entry = {
            "id": f"classic-{idx:03d}",
            "name": name,
            "category": category,
            "source": source_str,
            "composition": parsed_herbs,
            "rawDosage": item["rawComposition"] or item["modernComposition"],
            "modernDosage": item["modernComposition"],
            "indication": full_indication,
            "usage": usage_str,
            "contraindication": contra_str,
        }
        if item["originalText"]:
            entry["originalText"] = item["originalText"]
        merged_list.append(entry)
        idx += 1

    os.makedirs(os.path.dirname(OUT_SRC_JSON), exist_ok=True)
    with open(OUT_DATA_JSON, "w", encoding="utf-8") as f:
        json.dump(merged_list, f, ensure_ascii=False, indent=2)
    with open(OUT_SRC_JSON, "w", encoding="utf-8") as f:
        json.dump(merged_list, f, ensure_ascii=False, indent=2)

    print(f"✅ 成功清洗去重并合并：共 {len(merged_list)} 首《伤寒论》与《金匮要略》经典方剂！")
    print(f"   输出总数据 1: {OUT_DATA_JSON}")
    print(f"   输出前端库 2: {OUT_SRC_JSON}")


if __name__ == "__main__":
    parse_all_files()
