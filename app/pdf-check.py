"""Looks at the PDFs that the self-test wrote beside its report: each system makes them in its own way.

python pdf-check.py <folder>     needs PyMuPDF
What it measured is shown as a notice of the workflow's run.
"""

import pathlib
import sys

import fitz

PLACE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
# Points: the sheet, and what `paper.rs` and `print.css` keep free around the text.
WIDE, HIGH, SIDE, TOP, BELOW = 595, 842, 48, 51, 57
WANTED = {
    "Amber Mill": ["Amber Mill", "What all know", "under the stone"],
    "Amber Mill 2": ["Amber Mill", "What all know", "under the stone"],
    "Towns": ["Amber Mill", "Brine", "Cold Ford", "Secretly sunken"],
    "World on paper": ["Amber Mill", "Cold Ford"],
    "The mill at night": ["I. Over the bridge", "Mill rat 2", "They lost the lamp"],
}
SECRET = ["under the stone", "sunken", "Towns"]
wrong, seen = [], {}


def check(is_so, what):
    if not is_so:
        wrong.append(what)


for name, words in WANTED.items():
    file = PLACE / f"{name}.pdf"
    if not file.exists():
        wrong.append(f"{name}: there is no such file")
        continue
    pdf = fitz.open(file)
    facts, texts, main_sizes = [], "", {}
    for page in pdf:
        number = f"{name}, sheet {page.number + 1}"
        check(abs(page.rect.width - WIDE) < 2 and abs(page.rect.height - HIGH) < 2, f"{number}: {page.rect} is not A4")
        boxes, foot = [], ""
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                text = "".join(s["text"] for s in line["spans"]).strip()
                if not text:
                    continue
                # Below the text there is only the number of the page, where the system can write it.
                if line["bbox"][1] > HIGH - BELOW:
                    foot += text
                    continue
                boxes.append(line["bbox"])
                for span in line["spans"]:
                    size = round(span["size"], 1)
                    main_sizes[size] = main_sizes.get(size, 0) + len(span["text"])
            if block["type"] == 1:
                boxes.append(block["bbox"])
        texts += " ".join(page.get_text().split()) + " "
        check(boxes, f"{number}: it is empty")
        if not boxes:
            continue
        left, top = min(b[0] for b in boxes), min(b[1] for b in boxes)
        right, bottom = max(b[2] for b in boxes), max(b[3] for b in boxes)
        check(abs(left - SIDE) < 3, f"{number}: the text begins at {left:.0f}")
        check(right < WIDE - SIDE + 3, f"{number}: the text reaches to {right:.0f}")
        check(TOP - 3 < top < TOP + 30, f"{number}: the text begins {top:.0f} below the edge")
        check(foot in ("", str(page.number + 1)), f"{number}: {foot!r} at the foot")
        facts.append(f"{left:.0f}-{right:.0f} x {top:.0f}-{bottom:.0f}{f' no. {foot}' if foot else ''}")
    for word in words:
        check(word in texts, f"{name}: {word!r} is missing")
    size = max(main_sizes, key=main_sizes.get, default=0)
    check(9.5 < size < 11.5, f"{name}: the text is {size} points high")
    seen[name] = (len(pdf), size)
    if name == "World on paper":
        for word in SECRET:
            check(word not in texts, f"{name}: {word!r} is for the owner only")
    print(f"::notice title={name}::{len(pdf)} sheets, text {size} pt: {' | '.join(facts)}")

check(seen.get("Amber Mill") == seen.get("Amber Mill 2"), f"the size of the window changes the paper: {seen}")
for what in wrong:
    print(f"::error title=PDF::{what}")
sys.exit(bool(wrong))
