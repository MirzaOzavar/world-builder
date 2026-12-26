"""Makes src/creatures.json from two independent copies of the SRD 5.2.1.

    python3 build.py 5e-SRD-Monsters.json Creature.json CreatureAction.json CreatureTrait.json ../src/creatures.json

The first file is `src/2024/en/5e-SRD-Monsters.json` of github.com/5e-bits/5e-database, the
others are in `data/v2/wizards-of-the-coast/srd-2024` of github.com/open5e/open5e-api.
The text is that of the first. Where the two do not agree, the script stops, unless
the difference was looked at and is settled below. See README.md for the license.
"""

import json
import re
import sys

ABILITIES = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]
PARTS = {
    "special_abilities": ("Traits", "TRAIT"),
    "actions": ("Actions", "ACTION"),
    "bonus_actions": ("Bonus Actions", "BONUS_ACTION"),
    "reactions": ("Reactions", "REACTION"),
    "legendary_actions": ("Legendary Actions", "LEGENDARY_ACTION"),
}
# Mixed with each other in the first copy, or missing there.
FROM_SECOND = {"Mule": "Medium", "Octopus": "Small", "Giant Fly": "Large"}
# One stat block in the SRD, but several forms in the first copy.
FORMS = {
    "Vampire": ["Vampire"],
    "Werebear": ["Human", "Hybrid", "Bear"],
    "Wereboar": ["Human", "Hybrid", "Boar"],
    "Wererat": ["Human", "Hybrid", "Rat"],
    "Weretiger": ["Human", "Hybrid", "Tiger"],
    "Werewolf": ["Human", "Hybrid", "Wolf"],
}
# (creature, part, what is wrong, what it is). Checked against dndbeyond.com or the arithmetic.
WRONG = [
    ("Awakened Tree", "actions", "14 (3d6 + 4)", "13 (2d8 + 4)"),
    ("Axe Beak", "actions", "6 (1d8 + 2)", "5 (1d6 + 2)"),
    ("Ancient Copper Dragon", "legendary_actions", "level 4 version", "level 5 version"),
]
WRONG_SAVES = {("Mastiff", "wisdom"), ("Swarm of Rats", "dexterity"), ("Young White Dragon", "intelligence")}
MISSING = {"Pirate Captain": "Captain's Charm", "Unicorn": "Unicorn's Blessing"}
BROKEN = {("Ancient Copper Dragon", "Spike (level 5 version)")}
# The same said in other words, or cut into other pieces.
SETTLED = {
    ("Bandit Captain", "Parry"),
    ("Succubus", "Shape-Shift"),
    ("Incubus", "Succubus Form"),
    ("Sphinx of Valor", "Roar"),
    ("Imp", "Shape-Shift"),
    ("Adult Black Dragon", "Pounce"),
    ("Basilisk", "Petrifying Gaze"),
    ("Owl", "Flyby"),
    ("Rat", "Agile"),
}
WEAKNESSES = {"forbiddance", "running water", "stake to the heart", "sunlight"}
ALONE = {
    "Sphinx of Valor": {"first roar", "second roar", "third roar"},
    "Vampire": WEAKNESSES,
    "Vampire Spawn": WEAKNESSES,
    "Black Pudding": {"split", "parry"},  # The second copy calls it "Parry" by mistake.
}
# What is said with a condition is not in the first copy.
IMMUNE_NOTES = {
    ("Archmage", "Charmed"): "Charmed (with Mind Blank)",
    ("Vampire Familiar", "Charmed"): "Charmed (except from its vampire master)",
}


def signed(n):
    return f"+{n}" if n >= 0 else f"−{-n}"


def modifier(score):
    return (score - 10) // 2


def title(text):
    return " ".join(w if w in ("of", "or") else w[:1].upper() + w[1:] for w in text.split())


def clean(text):
    text = text.replace("’", "'").replace("_Trigger:_", "Trigger:").replace("_Response:_", "Response:")
    text = re.sub(r"-footwide", "-foot-wide", text)
    text = re.sub(r"(\d)foot\b", r"\1-foot", text)
    text = text.replace("ShapeShift", "Shape-Shift")
    text = re.sub(r"\n\s*\n+", "\n", text)
    return re.sub(r"[ \t]+", " ", text).strip()


def usage(entry):
    use = entry.get("usage")
    if not use:
        return ""
    if use["type"] == "per day":
        lair = f", or {use['times_in_lair']}/Day in Lair" if "times_in_lair" in use else ""
        return f" ({use['times']}/Day{lair})"
    if use["type"] == "recharge on roll":
        least = use["min_value"]
        return f" (Recharge {least}–6)" if least < 6 else " (Recharge 6)"
    assert use["type"] == "recharge after rest", use
    return " (Recharge after a Short or Long Rest)"


def spells(entry):
    """A line for each number of uses."""
    casting = entry.get("spellcasting")
    lines = {}
    for spell in casting["spells"] if casting else []:
        use = spell.get("usage")
        if not use:
            continue
        key = "At Will" if use["type"] == "at will" else f"{use['times']}/Day Each"
        note = f" ({spell['notes']})" if spell.get("notes") else ""
        lines.setdefault(key, []).append(spell["name"] + note)
    order = sorted(lines, key=lambda k: "" if k == "At Will" else str(9 - int(k[0])))
    return "".join(f"\n- {key}: {', '.join(sorted(lines[key]))}" for key in order)


def entry(name, text):
    """Two remarks in brackets become one, as in the SRD: "Nightmare Haunting (1/Day; Requires Soul Bag)"."""
    return re.sub(r"\((Requires [^)]*)\) \(([^)]*)\)$", r"(\2; \1)", name) + f". {text}"


def second_entries(second, name, part):
    """[(name, text, use)] of the other copy."""
    found = []
    for f in second["parts"].get(second["ids"].get(name), []):
        if f.get("action_type", "TRAIT") != PARTS[part][1]:
            continue
        text = clean(re.sub(r"(range [\d/]+ ft\.|reach \d+ ft\.) (?=\d+ )", r"\1 Hit: ", f["desc"]))
        use = f" ({f['uses_param']}/Day)" if f.get("uses_type") == "PER_DAY" else ""
        found.append((f.get("order_in_statblock") or 0, f["name"], text, use))
    return [e[1:] for e in sorted(found, key=lambda e: e[0])]


def plain(text):
    """What has to be the same in both copies."""
    text = clean(text).split("\n- At Will")[0].split("\n- **")[0].replace("DM", "GM")
    # Marks that a program left in the second copy.
    text = re.sub(r"(\w+ \[Area of Effect\]|Cover|Short Rest)\|XPHB\|", "", text).replace("Hitazard ", "")
    text = re.sub(r"\bHit:|\bto hit\b", "", text.replace("Hitom", "Hit or Miss: ")).replace("D20 Tests", "D20 Test")
    return re.sub(r"[^a-z0-9]", "", text.lower())


def read(paths):
    first = {}
    for creature in json.load(open(paths[0], encoding="utf-8")):
        creature["name"] = clean(creature["name"])
        first[creature["name"]] = creature
    second = {"ids": {}, "fields": {}, "parts": {}}
    for row in json.load(open(paths[1], encoding="utf-8")):
        name = clean(row["fields"]["name"])
        second["ids"][name] = row["pk"]
        second["fields"][name] = row["fields"]
    for path in paths[2:4]:
        for row in json.load(open(path, encoding="utf-8")):
            second["parts"].setdefault(row["fields"]["parent"], []).append(row["fields"])
    return first, second


def join_forms(first):
    """Puts the forms of one creature together again, as in the SRD."""
    for name, forms in FORMS.items():
        blocks = {form: first.pop(f"{name}, {form} Form") for form in forms}
        for other in [n for n in first if n.startswith(f"{name}, ")]:
            del first[other]  # A bat or mist, which the vampire's Shape-Shift tells.
        whole = dict(blocks["Hybrid" if "Hybrid" in blocks else name], name=name, size="Medium or Small")
        if len(forms) > 1:
            human = blocks["Human"]["speed"]
            ways = {}
            for form in forms:
                for how, far in blocks[form]["speed"].items():
                    if human.get(how) != far:
                        ways.setdefault((how, far), []).append(form.lower())
            whole["speed"] = human
            whole["more_speed"] = [
                f"{'' if how == 'walk' else title(how) + ' '}{far} ({' or '.join(of)} form only)"
                for (how, far), of in ways.items()
            ]
            for part in PARTS:
                joined = {}
                for form in forms:
                    for e in blocks[form].get(part) or []:
                        joined.setdefault(e["name"], (e, []))[1].append("Humanoid" if form == "Human" else form)
                whole[part] = []
                for e, of in joined.values():
                    only = "" if len(of) == 3 else f" ({' or '.join(sorted(of))} Form Only)"
                    whole[part].append(dict(e, name=e["name"] + only))
                whole[part].sort(key=lambda e: e["name"] != "Multiattack")
        first[name] = whole


def numbers_agree(name, block, other):
    """Both copies, and the arithmetic of the rules."""
    problems = []
    dice, bonus = re.fullmatch(r"(\d+d\d+)(?: ([+-] \d+))?", block["hit_points_roll"]).groups()
    count, sides = map(int, dice.split("d"))
    mean = max(1, int(count * (sides + 1) / 2 + int((bonus or "0").replace(" ", ""))))
    if mean != block["hit_points"]:
        problems.append(f"hit points {block['hit_points']} of {block['hit_points_roll']}")
    pairs = [("armor", block["armor_class"][0]["value"], other["armor_class"]), ("hp", block["hit_points"], other["hit_points"])]
    pairs.append(("challenge", float(block["challenge_rating"]), float(other["challenge_rating"])))
    pairs += [(a, block[a], other[f"ability_score_{a}"]) for a in ABILITIES]
    pairs.append(("passive", block["senses"]["passive_perception"], other["passive_perception"]))
    problems += [f"{what}: {a} or {b}" for what, a, b in pairs if a != b]
    return problems


def words_agree(name, block, second):
    problems = []
    base = lambda n: re.sub(r"\s*\(.*", "", clean(n)).lower()
    for part in PARTS:
        mine = {base(e["name"]): e for e in block.get(part) or []}
        theirs = {base(n): (n, t) for n, t, _ in second_entries(second, name, part)}
        for key in mine.keys() & theirs.keys():
            settled = (name, clean(mine[key]["name"])) in SETTLED
            if not settled and plain(mine[key]["desc"]) != plain(theirs[key][1]):
                problems.append(f"{key}:\n    {mine[key]['desc']}\n    {theirs[key][1]}")
        problems += [f"only one copy has {part} {key}" for key in (mine.keys() ^ theirs.keys()) - ALONE.get(name, set())]
    return problems


def stat_block(name, block, initiative):
    ability = {a: block[a] for a in ABILITIES}
    skills, saves = [], {a: modifier(v) for a, v in ability.items()}
    for p in block["proficiencies"]:
        kind, which = p["proficiency"]["index"].split("-", 2)[0], p["proficiency"]["name"].split(": ")[1]
        if kind == "skill":
            skills.append(f"{which} {signed(p['value'])}")
        else:
            of = next(a for a in ABILITIES if a.startswith(which.lower()))
            if (name, of) not in WRONG_SAVES:
                assert p["value"] == saves[of] + block["proficiency_bonus"], (name, of, p["value"])
                saves[of] = p["value"]
    speed = []
    for how, far in block["speed"].items():
        if how == "hover":
            speed[-1] += " (hover)"
        elif far != "0 ft." or how == "walk":
            speed.append(far if how == "walk" else f"{title(how)} {far}")
    speed += block.get("more_speed", [])
    lines = [f"Hit Dice {block['hit_points_roll'].replace('-', '−')}", f"Speed {', '.join(speed)}"]
    lines += [f"{a[:3].upper()} {v} {signed(modifier(v))} {signed(saves[a])}" for a, v in ability.items()]
    if skills:
        lines.append(f"Skills {', '.join(sorted(skills))}")
    immune = [title(i) for i in block["damage_immunities"]], [
        IMMUNE_NOTES.get((name, c["name"]), c["name"]) for c in block["condition_immunities"]
    ]
    for word, values in [
        ("Vulnerabilities", ", ".join(map(title, block["damage_vulnerabilities"]))),
        ("Resistances", ", ".join(map(title, block["damage_resistances"]))),
        ("Immunities", "; ".join(", ".join(i) for i in immune if i)),
        ("Gear", block.get("gear") or ""),
    ]:
        if values:
            lines.append(f"{word} {values}")
    senses = [f"{title(k)} {v}" for k, v in block["senses"].items() if k != "passive_perception"]
    lines.append(f"Senses {'; '.join(filter(None, [', '.join(senses), 'Passive Perception ' + str(block['senses']['passive_perception'])]))}")
    lines.append(f"Languages {clean(block['languages'])}")
    lair = f", or {block['xp_in_lair']:,} in lair" if block.get("xp_in_lair") else ""
    lines.append(f"XP {block['xp']:,}{lair}; Proficiency Bonus {signed(block['proficiency_bonus'])}")
    for part, (head, _) in PARTS.items():
        if not block.get(part):
            continue
        lines.append(f"\n{head}")
        if part == "legendary_actions":
            uses = "3 (4 in Lair)" if lair else "3"
            lines.append(
                f"Legendary Action Uses: {uses}. Immediately after another creature's turn, one use can be "
                "expended to take one of these actions. All expended uses are regained at the start of the "
                "creature's own turn."
            )
        lines += [entry(clean(e["name"]) + usage(e), clean(e["desc"]) + spells(e)) for e in block[part]]
    challenge = {0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}.get(block["challenge_rating"])
    return {
        "id": "srd:" + re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-"),
        "name": name,
        "about": f"{title(block['size'])} {title(block['type'])}, {title(block['alignment'])}",
        "armor": block["armor_class"][0]["value"],
        "hp": block["hit_points"],
        "initiative": initiative,
        "challenge": challenge or str(int(block["challenge_rating"])),
        "text": "\n".join(lines),
    }


def from_second(name, size, second):
    """The few that the first copy does not have, in its shape."""
    f = second["fields"][name]
    bonus = f["proficiency_bonus"] or 2
    proficiencies = []
    for a in ABILITIES:
        save = f[f"saving_throw_{a}"]
        if save is not None and save != modifier(f[f"ability_score_{a}"]):
            proficiencies.append({"value": save, "proficiency": {"index": f"saving-throw-{a[:3]}", "name": f"Save: {a[:3]}"}})
    for key, value in f.items():
        if key.startswith("skill_bonus_") and value is not None:
            skill = title(key[12:].replace("_", " "))
            proficiencies.append({"value": value, "proficiency": {"index": f"skill-{skill}", "name": f"Skill: {skill}"}})
    speed = {how: f"{f[how]} ft." for how in ("walk", "climb", "fly", "swim", "burrow") if f[how]}
    senses = {"darkvision": f"{f['darkvision_range']} ft."} if f["darkvision_range"] else {}
    block = {
        "name": name, "size": size, "type": f["type"], "alignment": f["alignment"],
        "armor_class": [{"value": f["armor_class"]}], "hit_points": f["hit_points"], "hit_points_roll": f["hit_dice"],
        "speed": speed, "senses": {**senses, "passive_perception": f["passive_perception"]}, "languages": "None",
        "challenge_rating": float(f["challenge_rating"]), "proficiency_bonus": bonus, "proficiencies": proficiencies,
        "xp": {"0": 0 if name == "Giant Fly" else 10, "0.125": 25}[f"{float(f['challenge_rating']):g}"],
        "damage_immunities": [], "damage_resistances": [], "damage_vulnerabilities": [], "condition_immunities": [],
        **{a: f[f"ability_score_{a}"] for a in ABILITIES},
    }
    for part in PARTS:
        block[part] = [{"name": n + use, "desc": text} for n, text, use in second_entries(second, name, part)]
    return block


def main():
    *paths, target = sys.argv[1:]
    first, second = read(paths)
    join_forms(first)
    for name, part, wrong, right in WRONG:
        for e in first[name][part]:
            e["desc"] = e["desc"].replace(wrong, right)
    for name, missing in MISSING.items():
        found = [e for e in second_entries(second, name, "bonus_actions") if e[0] == missing]
        first[name].setdefault("bonus_actions", []).extend({"name": n + ("" if name != "Unicorn" else " (3/Day)"), "desc": t} for n, t, _ in found)
    for name, broken in BROKEN:
        for part in PARTS:
            first[name][part] = [e for e in first[name].get(part) or [] if e["name"] != broken]
    for name, size in FROM_SECOND.items():
        first[name] = from_second(name, size, second)
    problems = [f"only one copy has {n}" for n in first.keys() ^ second["fields"].keys()]
    made = []
    for name in sorted(first):
        other = second["fields"][name]
        found = numbers_agree(name, first[name], other)
        if name not in FROM_SECOND:
            found += words_agree(name, first[name], second)
        problems += [f"{name}: {p}" for p in found]
        initiative = other["initiative_bonus"]
        made.append(stat_block(name, first[name], modifier(first[name]["dexterity"]) if initiative is None else initiative))
    if problems:
        sys.exit("\n".join(problems))
    with open(target, "w", encoding="utf-8", newline="\n") as file:
        file.write("[\n" + ",\n".join(json.dumps(c, ensure_ascii=False) for c in made) + "\n]\n")
    print(len(made), "creatures")


main()
