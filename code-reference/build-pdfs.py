"""Render the measured reference model as a handbook and five bookmarked source volumes."""

import argparse
from functools import lru_cache
import json
import os
from pathlib import Path
import re
import sys

from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

REFERENCE = Path(__file__).resolve().parent
BUILD = REFERENCE / ".build"
OUTPUT = REFERENCE / "output" / "pdf"
LOCAL_DEPENDENCIES = BUILD / "pdf-python"
if LOCAL_DEPENDENCIES.exists():
    sys.path.insert(0, str(LOCAL_DEPENDENCIES))

from arabic_reshaper import ArabicReshaper
from bidi import get_display

INK = HexColor("#162d34")
MUTED = HexColor("#47636b")
ACCENT = HexColor("#005e62")
LINE = HexColor("#d7e3e4")
PAPER = HexColor("#f3f7f7")
POSITIVE = HexColor("#006044")
ZERO = HexColor("#a32f21")
WARN = HexColor("#7c4c00")
DARK = HexColor("#102f36")
RTL = re.compile(r"[\u0590-\u08ff]")
INVISIBLE = dict.fromkeys(map(ord, "\ufeff\u200b\u200c\u200d\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"))
SHAPER = ArabicReshaper(configuration={"delete_harakat": False, "support_ligatures": False})
FONTS = ("ReferenceSans", "ReferenceBold", "ReferenceMono", "ReferenceArabic", "ReferenceSymbol")
FONT_MAPS = {}


def register_fonts():
    windows = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    unix = Path("/usr/share/fonts/truetype/dejavu")
    candidates = {
        "ReferenceSans": [windows / "segoeui.ttf", unix / "DejaVuSans.ttf"],
        "ReferenceBold": [windows / "segoeuib.ttf", unix / "DejaVuSans-Bold.ttf"],
        "ReferenceMono": [windows / "consola.ttf", unix / "DejaVuSansMono.ttf"],
        "ReferenceArabic": [windows / "tahoma.ttf", unix / "DejaVuSans.ttf"],
        "ReferenceSymbol": [windows / "seguisym.ttf", unix / "DejaVuSans.ttf"],
    }
    for name, paths in candidates.items():
        font_path = next((target for target in paths if target.exists()), None)
        if font_path is None:
            raise RuntimeError(f"No supported TrueType font for {name}")
        font = TTFont(name, str(font_path))
        pdfmetrics.registerFont(font)
        FONT_MAPS[name] = font.face.charToGlyph


@lru_cache(maxsize=12000)
def font_runs(text, primary):
    visual = get_display(SHAPER.reshape(text), base_dir="L") if RTL.search(text) else text
    visual = visual.translate(INVISIBLE)
    groups = []
    for character in visual:
        point = ord(character)
        font = None
        if point <= 0xFFFF:
            font = next(
                (name for name in (primary, "ReferenceArabic", "ReferenceSymbol", "ReferenceSans")
                 if FONT_MAPS[name].get(point, 0)),
                None,
            )
        if font is None:
            character = f"\\u{{{point:X}}}"
            font = primary
        if groups and groups[-1][0] == font:
            groups[-1][1] += character
        else:
            groups.append([font, character])
    return groups


@lru_cache(maxsize=20000)
def width(text, font, size):
    return sum(pdfmetrics.stringWidth(part, name, size) for name, part in font_runs(text, font))


def wrap(text, limit, font, size, preserve=False):
    """Wrap one logical row without clipping long URLs, identifiers, or CSS."""
    text = str(text).expandtabs(2)
    tokens = re.findall(r" +|[^ ]+", text if preserve else " ".join(text.split()))
    if not tokens:
        return [""]
    result = []
    current = ""
    for token in tokens:
        if width(current + token, font, size) <= limit:
            current += token
            continue
        if current.strip():
            result.append(current.rstrip())
            current = ""
        if token.isspace():
            continue
        for character in token:
            if current and width(current + character, font, size) > limit:
                result.append(current)
                current = ""
            current += character
    if current or not result:
        result.append(current.rstrip())
    return result


def coverage_label(info):
    if info is None or info["total"] == 0:
        return "N/A"
    return f"{info['covered']:,}/{info['total']:,} ({info['pct']:.2f}%)"


def counts(covered, total):
    return f"{covered}/{total}" if total else "N/A"


class Book:
    margin = 34
    bottom = 35

    def __init__(self, destination, title):
        self.canvas = Canvas(str(destination), pagesize=landscape(A4), pageCompression=1)
        self.canvas.setTitle(f"Rentino | {title}")
        self.canvas.setAuthor("Rentino project reference")
        self.width, self.height = landscape(A4)
        self.title = title
        self.context = ""
        self.page = 0
        self.y = 0
        self.usable = self.width - 2 * self.margin

    def draw(self, text, x, y, font="ReferenceSans", size=9, color=INK):
        self.canvas.setFillColor(color)
        for name, part in font_runs(str(text), font):
            self.canvas.setFont(name, size)
            self.canvas.drawString(x, y, part)
            x += pdfmetrics.stringWidth(part, name, size)

    def new_page(self, context=None):
        if self.page:
            self.canvas.showPage()
        if context is not None:
            self.context = context
        self.page += 1
        c = self.canvas
        c.setFillColor(DARK)
        c.rect(0, self.height - 27, self.width, 27, fill=1, stroke=0)
        self.draw("RENTINO  /  " + self.title.upper(), self.margin, self.height - 18, "ReferenceBold", 8.5, white)
        self.draw(self.context, self.margin, self.height - 44, "ReferenceMono", 8, MUTED)
        c.setStrokeColor(LINE)
        c.line(self.margin, 29, self.width - self.margin, 29)
        self.draw("Code and test reference", self.margin, 17, "ReferenceSans", 8, MUTED)
        page = str(self.page)
        self.draw(page, self.width - self.margin - width(page, "ReferenceMono", 8), 17, "ReferenceMono", 8, MUTED)
        self.y = self.height - 56

    def space(self, height):
        if height > self.height - 56 - self.bottom:
            raise ValueError(f"Content too tall for a single row in {self.context}: {height:.1f}pt")
        if self.y - height < self.bottom:
            self.new_page()
        self.y -= height
        return self.y + height

    def keep(self, height):
        if self.y - height < self.bottom:
            self.new_page()

    def paragraph_height(self, text, size, font, after):
        return len(wrap(text, self.usable, font, size)) * size * 1.43 + after

    def heading(self, text, size=17):
        lines = wrap(text, self.usable, "ReferenceBold", size)
        leading = size * 1.22
        top = self.space(len(lines) * leading + 7)
        for index, line in enumerate(lines):
            self.draw(line, self.margin, top - size - leading * index, "ReferenceBold", size, INK)

    def paragraph(self, text, size=10, color=INK, font="ReferenceSans", after=7):
        lines = wrap(text, self.usable, font, size)
        leading = size * 1.43
        for index, line in enumerate(lines):
            top = self.space(leading + (after if index == len(lines) - 1 else 0))
            self.draw(line, self.margin, top - size, font, size, color)

    def bookmark(self, name, label, level=0):
        self.canvas.bookmarkPage(name)
        self.canvas.addOutlineEntry(label, name, level, closed=True)

    def contents(self, entries):
        for chapter in entries:
            top = self.space(17)
            self.draw(chapter["file"], self.margin + 4, top - 11, "ReferenceMono", 8.4)
            self.draw(str(len(chapter["lines"])) + " lines", self.width - self.margin - 71, top - 11, "ReferenceSans", 8, MUTED)
            self.canvas.linkRect("", chapter["id"], (self.margin, top - 15, self.width - self.margin, top), relative=0, thickness=0)

    def metrics(self, totals):
        names = ["lines", "statements", "functions", "branches"]
        top = self.space(50)
        col = self.usable / 4
        for index, metric in enumerate(names):
            x = self.margin + index * col
            self.canvas.setFillColor(PAPER)
            self.canvas.rect(x, top - 44, col - 7, 44, fill=1, stroke=0)
            self.draw(("BRANCH ARMS" if metric == "branches" else metric.upper()), x + 9, top - 14, "ReferenceBold", 8, ACCENT)
            self.draw(coverage_label(totals.get(metric) if totals else None), x + 9, top - 32, "ReferenceBold", 13)

    def table_header(self):
        top = self.space(20)
        self.canvas.setFillColor(DARK)
        self.canvas.rect(self.margin, top - 18, self.usable, 18, fill=1, stroke=0)
        for offset, label in [(5, "LINE"), (33, "HITS"), (68, "CODE"), (self.usable * 0.56, "EXPLANATION")]:
            self.draw(label, self.margin + offset, top - 12, "ReferenceBold", 7.7, white)

    def source_rows(self, lines, line_hits=None):
        line_hits = line_hits or {}
        self.table_header()
        code_x = self.margin + 68
        why_x = self.margin + self.usable * 0.56
        code_width = why_x - code_x - 12
        why_width = self.width - self.margin - why_x - 7
        for row in lines:
            line = row["line"]
            code = wrap(row["text"], code_width, "ReferenceMono", 7.7, preserve=True)
            explanation = wrap(row["explanation"], why_width, "ReferenceSans", 8.0)
            is_blank = not row["text"].strip()
            height = 9 if is_blank else 4 + 10.7 * max(len(code), len(explanation))
            if self.y - height < self.bottom:
                self.new_page()
                self.table_header()
            top = self.space(height)
            if line % 2 and not is_blank:
                self.canvas.setFillColor(PAPER)
                self.canvas.rect(self.margin, top - height, self.usable, height, fill=1, stroke=0)
            if is_blank:
                self.draw(line, self.margin + 5, top - 6, "ReferenceMono", 6.4, MUTED)
                continue
            hit = line_hits.get(str(line))
            self.draw(line, self.margin + 5, top - 10, "ReferenceMono", 7.4, MUTED)
            self.draw(hit if hit is not None else "-", self.margin + 34, top - 10, "ReferenceMono", 7.4,
                      POSITIVE if hit else ZERO if hit == 0 else MUTED)
            for index, value in enumerate(code):
                self.draw(value, code_x, top - 10 - index * 10.7, "ReferenceMono", 7.7)
            for index, value in enumerate(explanation):
                self.draw(value, why_x, top - 10 - index * 10.7, "ReferenceSans", 8.0, MUTED)

    def save(self):
        self.canvas.save()
        return self.page


def source_summary(book, chapter, lookup):
    book.metrics(chapter["totals"])
    if chapter["totals"] is None:
        book.paragraph("Runtime coverage is N/A for this file. Structural tests are listed when present.", 9, MUTED)
    units = chapter["functions"]
    if units:
        book.heading("Functions and methods", 13)
        for unit in units:
            coverage = unit["coverage"] or {"covered": 0, "total": 0, "branchCovered": 0, "branches": 0}
            observed = len(unit["observed"])
            book.paragraph(
                f"{unit['name']}  |  lines {unit['start']}-{unit['end']}  |  executable lines "
                f"{counts(coverage['covered'], coverage['total'])}  |  branch arms "
                f"{counts(coverage['branchCovered'], coverage['branches'])}  |  {observed} cases reached this range",
                8.5, MUTED, "ReferenceMono", after=2,
            )
    if chapter["direct"]:
        book.heading("Direct tests", 13)
        for evidence in chapter["direct"]:
            suite = lookup[evidence["suite"]]
            case = suite["cases"][evidence["index"]]
            hit = counts(len(evidence["lines"]), chapter["totals"]["lines"]["total"]) if chapter["totals"] else "N/A"
            book.paragraph(f"{case['name']}  ({hit} module lines)", 9, INK, "ReferenceBold", after=1)
            book.paragraph(f"{suite['file']}  |  test lines {case['declaration']}-{case['end']}", 7.8, MUTED, "ReferenceMono", after=4)
    else:
        book.paragraph("Direct assertions in this inventory: none. "
                       f"Cases with observed execution: {len(chapter['executedBy'])}.", 9, MUTED)


def case_summary(book, chapter):
    book.keep(75)
    book.heading(f"{len(chapter['cases'])} test cases", 13)
    for case in chapter["cases"]:
        status = "  |  expected failure" if case["expectedFailure"] else ""
        direct_sources = ", ".join(case["checked"])
        unit_coverage = [
            f"{entry['file']} {counts(len(entry['lines']), entry['total'])}"
            for entry in case["touched"] if entry["file"] in case["checked"]
        ]
        file_word = "file" if len(case["touched"]) == 1 else "files"
        measure = (
            f"Test code {case['declaration']}-{case['end']}  |  {case['touchedLines']} source lines across "
            f"{len(case['touched'])} {file_word}  |  Direct module line reach: "
            + (", ".join(unit_coverage) or "no recorded case-time hits")
        )
        lines = [
            (case["fullName"] + status, 9.3, WARN if status else INK, "ReferenceBold", 1),
            (case["intent"], 8.7, INK, "ReferenceSans", 2),
            (measure, 8.2, MUTED, "ReferenceSans", 2),
            (f"Direct checks on {direct_sources}.", 8.2, MUTED, "ReferenceSans", 5),
        ]
        book.keep(sum(book.paragraph_height(text, size, font, after) for text, size, _, font, after in lines))
        for text, size, color, font, after in lines:
            book.paragraph(text, size, color, font, after)


def render_volume(identifier, title, chapters, lookup):
    book = Book(OUTPUT / (identifier + ".pdf"), title)
    book.new_page("Contents")
    book.heading(title, 28)
    if identifier == "tests":
        narrative = "Test chapters include the actual test code, an explanation of each scenario, and measured execution during each case. Source and test line numbers agree with the project snapshot."
    else:
        narrative = "Open a module from the contents or the PDF bookmarks. Each chapter describes the file and records coverage, related tests, and the source line by line."
    book.paragraph(narrative, 11, MUTED)
    book.contents(chapters)
    for chapter in chapters:
        book.new_page(chapter["file"])
        book.bookmark(chapter["id"], chapter["file"])
        book.heading(chapter["file"], 17)
        book.paragraph(chapter["purpose"], 10)
        if chapter["type"] == "source":
            source_summary(book, chapter, lookup)
        if chapter["type"] == "test":
            case_summary(book, chapter)
        book.keep(72)
        book.heading("Line-by-line walkthrough", 13)
        book.source_rows(chapter["lines"], chapter.get("lineHits"))
    return book.save()


def render_handbook(model, lookup):
    metadata = model["metadata"]
    book = Book(OUTPUT / "rentino-handbook.pdf", "Engineering handbook")
    book.new_page("Start here")
    book.bookmark("start", "Start here")
    book.space(17)
    book.draw("RENTINO  /  ENGINEERING HANDBOOK", book.margin, book.y, "ReferenceBold", 10, ACCENT)
    book.space(9)
    book.heading("Code and test reference", 37)
    book.paragraph("Source walkthroughs, matching assertions, and measured Jest coverage.", 15, MUTED)
    book.space(7)
    book.metrics(metadata["totals"])
    book.paragraph(
        f"{metadata['sourceCount']} source modules  |  {metadata['sourceLines']:,} physical source lines  |  "
        f"{metadata['suiteCount']} unit suites  |  {metadata['caseCount']} cases",
        11, INK, "ReferenceBold",
    )
    book.heading("Reading order", 15)
    book.paragraph(
        "Start with the workflows below, then open the source or tests volume for the corresponding module. "
        "Each source chapter includes the original lines, an explanation column, function ranges, and relevant case names. "
        "The companion index.html links individual source files to the matching test code and recorded line hits.",
        10,
    )
    for key, title in model["volumes"]:
        book.paragraph(f"{title}   /   {key}.pdf", 9.4, ACCENT, "ReferenceBold", after=3)
    book.heading("Run all unit tests", 15)
    book.paragraph("node comment-unit-tests/code-reference/run-tests.cjs", 9.2, ACCENT, "ReferenceMono", after=3)
    book.paragraph("Add --coverage to refresh total and per-case data. The combined runner includes both the standalone suites and existing Nest backend unit specs.", 10)

    book.new_page("Coverage and evidence")
    book.bookmark("coverage", "Coverage and evidence")
    book.heading("What the coverage measures", 22)
    book.paragraph(
        "Jest and Istanbul instrument the project’s executable TypeScript. The line percentage divides lines with at least one recorded statement hit by all mapped executable lines. "
        "The statement, function, and branch-arm denominators are different. A file without a runtime map is labeled N/A.",
        11,
    )
    book.paragraph(
        "Whole-run totals include coverage recorded during module import and setup. Per-case results use the difference between Istanbul counters at test start and test completion, "
        "including hooks. A specific case can validate metadata or a source file structure without executing a mapped line at that time. "
        "A case that reaches a line may still assert a different behavior.",
        11,
    )
    book.paragraph(
        "The Direct tests section links cases whose assertions target the file. Observed execution can include helper calls and rendering. "
        "On source pages, a positive count marks a reached line, 0 marks an instrumented line with no hit, and a dash marks a line with no mapped statement count.",
        11,
    )
    book.paragraph(
        "The walkthrough combines curated workflow descriptions and source notes with syntax-based line annotations. Some lines contain compound expressions or continuations. "
        "Read the adjacent lines as one expression. The exact logical order and text of the source are available in the HTML chapters.",
        10,
    )
    book.heading("Current limitations", 15)
    book.paragraph(
        "One expected failure records the new-post publishing bug. The application uses a top-level ID when the API puts the ID under data. "
        "The PDF and test chapter identify the desired assertion and the current result.",
        10, WARN,
    )
    book.paragraph(
        "The coverage run uses fake Prisma, fetched responses, and jsdom where needed. Database migrations, real browser layout, live payment integrations, and provider sandboxes are outside these unit tests. "
        "Use the per-file CSV and uncovered branch details to see gaps in what executed.",
        10,
    )

    for index, flow in enumerate(model["workflows"], 1):
        source = lookup[flow["source"]]
        test = lookup[flow["suite"]]
        unit = next(item for item in source["functions"] if item["name"] == flow["unit"])
        cases = [case for case in test["cases"] if case["declaration"] == flow["test"]]
        book.new_page(flow["source"])
        book.bookmark(f"flow-{index}", flow["title"])
        book.heading(flow["title"], 25)
        book.paragraph(flow["summary"], 11, MUTED)
        book.paragraph(flow["guide"], 11)
        hit = unit["coverage"]
        book.paragraph(
            f"{unit['name']}  |  source lines {unit['start']}-{unit['end']}  |  "
            f"covered lines {counts(hit['covered'], hit['total'])}  |  covered branch arms {counts(hit['branchCovered'], hit['branches'])}",
            10, ACCENT, "ReferenceBold",
        )
        book.heading("Application code", 15)
        book.source_rows(source["lines"][unit["start"] - 1:unit["end"]], source["lineHits"])
        book.new_page(test["file"])
        book.heading("Matching unit test", 17)
        for case in cases:
            count = sum(unit["start"] <= line <= unit["end"] for line in case["measured"].get(source["file"], []))
            tail = "  |  expected failure" if case["expectedFailure"] else ""
            book.paragraph(f"{case['name']}  |  {counts(count, hit['total'])} lines reached in {unit['name']}{tail}", 9.2, WARN if tail else ACCENT, "ReferenceBold")
        book.paragraph(cases[0]["intent"], 10)
        first = cases[0]["declaration"] - 1
        last = cases[0]["end"]
        book.source_rows(test["lines"][first:last])

    book.new_page("Rebuild and resume")
    book.bookmark("resume", "Rebuild and resume")
    book.heading("Rebuild and resume", 22)
    book.paragraph(
        "The editable annotation inputs, reporting code, and checkpoint instructions are inside comment-unit-tests/code-reference. "
        "Start with PROGRESS.md and README.md. The generator checks source fingerprints against the captured coverage, so an old run cannot silently explain newer code.",
        11,
    )
    for command in (
        "node comment-unit-tests/code-reference/run-tests.cjs --coverage",
        "node comment-unit-tests/code-reference/build-reference.cjs",
        "python comment-unit-tests/code-reference/build-pdfs.py",
    ):
        book.paragraph(command, 10, ACCENT, "ReferenceMono", after=4)
    book.paragraph(
        "Run one module’s direct tests with run-module.cjs and a repository-relative source path. "
        "Output folders mirror application and test paths so each chapter can be read independently.",
        10,
    )
    return book.save()


def render_behavior():
    with (BUILD / "behavior-guide.json").open(encoding="utf-8") as stream:
        guide = json.load(stream)
    metadata = guide["metrics"]
    suites = {suite["file"]: suite for suite in guide["suites"]}
    modules = {module["file"]: module for module in guide["modules"]}
    book = Book(OUTPUT / "rentino-behavior-guide.pdf", "Behavior and test coverage")
    book.new_page("Start here")
    book.bookmark("start", "Start here")
    book.space(18)
    book.heading("Rentino behavior and test coverage", 35)
    book.paragraph(
        f"{metadata['sourceCount']} source files  |  {metadata['suiteCount']} suites  |  {metadata['caseCount']} cases",
        14, MUTED,
    )
    book.metrics(metadata["totals"])
    book.paragraph(
        "Follow the worked examples to see the input, the decision it exercises, and the assertions that confirm the result. "
        "Use the module catalog to find a file's purpose, function coverage, and associated suites.",
        11,
    )
    book.paragraph(
        "Open behavior/index.html next to the pdf folder for the full case inventory and every measured branch arm. "
        "Its case links open the original fixture, mock, and assertion code.",
        11, MUTED,
    )
    book.heading("Worked examples", 15)
    for left, right in zip(guide["examples"][::2], guide["examples"][1::2] + [None]):
        top = book.space(17)
        for offset, item in ((0, left), (book.usable / 2, right)):
            if item is None:
                continue
            x = book.margin + offset
            book.draw(item["title"], x, top - 11, "ReferenceBold", 9.7, ACCENT)
            book.canvas.linkRect("", item["id"], (x, top - 16, x + book.usable / 2 - 8, top), thickness=0)

    book.new_page("Tools and measurement")
    book.bookmark("methods", "Tools and measurement")
    book.heading("How the tests work", 25)
    for title, description in guide["methods"]:
        book.keep(49)
        book.heading(title, 11)
        book.paragraph(description, 10, after=4)
    book.heading("Reading the coverage", 14)
    uncovered = metadata["totals"]["branches"]["total"] - metadata["totals"]["branches"]["covered"]
    book.paragraph(
        f"{guide['reached']:,} branch arms have an observed case. {guide['aggregateOnly']:,} have aggregate-only hits. "
        f"{uncovered:,} were uncovered. Per-case counters include test hooks. Counts can include execution in a helper that the case does not assert directly.",
        10,
    )
    book.paragraph(
        "A function row reports the executable lines and branch arms inside its source range. Nested ranges can overlap. "
        "An N/A entry has no applicable denominator. Some exception paths execute catch blocks without a separate branch counter.",
        10, MUTED,
    )
    book.paragraph("One expected failure records the blog form's create-and-publish regression.", 10, WARN)

    for example in guide["examples"]:
        book.new_page("Worked examples")
        book.bookmark(example["id"], example["title"])
        book.heading(example["title"], 25)
        book.paragraph(example["description"], 11)
        book.paragraph(example["source"], 8.7, ACCENT, "ReferenceMono")
        for scenario in example["scenarios"]:
            suite = suites[scenario["suite"]]
            module = modules[scenario["source"]]
            case_ids = set(scenario["cases"])
            decisions = [entry for entry in module["decisions"] if entry["id"] in scenario["decisions"]]
            cases = [suite["cases"][index] for index in scenario["cases"]]
            names = "  |  ".join(
                case["title"] + (" [expected failure]" if case["expectedFailure"] else "")
                for case in cases
            )
            observed = "The cases reached no mapped branch arm."
            if decisions:
                sample = next((item for item in decisions if item["type"] == "if"), decisions[0])
                taken = [
                    str(index + 1) for index, arm in enumerate(sample["arms"])
                    if any(ref["suite"] == suite["file"] and ref["index"] in case_ids for ref in arm["cases"])
                ]
                module_label = f" in {module['file']}" if scenario["source"] != example["source"] else ""
                observed = (
                    f"{len(decisions)} instrumented decisions observed{module_label}. "
                    f"At L{sample['loc']['start']['line']}, path {', '.join(taken)} "
                    f"of {len(sample['arms'])} mapped paths ran. {sample['expression']}"
                )
            paragraphs = [
                (scenario["how"], 9.7, INK, "ReferenceSans", 2),
                (" / ".join(suite["tools"]) + "  |  " + suite["file"], 8.2, ACCENT, "ReferenceSans", 2),
                (names, 8.5, WARN if any(case["expectedFailure"] for case in cases) else INK, "ReferenceSans", 2),
                (observed, 8.2, MUTED, "ReferenceSans", 8),
            ]
            book.keep(23 + sum(book.paragraph_height(text, size, font, after) for text, size, _, font, after in paragraphs))
            book.heading(scenario["path"], 12)
            for text, size, color, font, after in paragraphs:
                book.paragraph(text, size, color, font, after)

    for section in guide["sections"]:
        book.new_page("Module catalog")
        book.bookmark(section["id"], section["title"])
        book.heading(section["title"], 25)
        for module in (item for item in guide["modules"] if item["section"] == section["id"]):
            module_height = (
                77 + book.paragraph_height(module["purpose"], 9.4, "ReferenceSans", 3)
                + 13 * (len(module["functions"]) + len(module["directSuites"]))
            )
            book.keep(min(module_height, 340))
            anchor = "module-" + module["id"]
            book.canvas.bookmarkHorizontalAbsolute(anchor, book.y + 7)
            book.canvas.addOutlineEntry(module["file"], anchor, level=1, closed=True)
            book.heading(module["file"], 12)
            book.paragraph(module["purpose"], 9.4, after=3)
            totals = module["totals"] or {}
            book.paragraph(
                f"Lines {coverage_label(totals.get('lines'))}  |  Branch arms {coverage_label(totals.get('branches'))}  |  "
                f"Direct cases {module['directCount']}  |  Cases with observed execution {module['observedCount']}",
                8.7, ACCENT, "ReferenceBold", after=3,
            )
            if module["functions"]:
                book.paragraph("Function ranges  |  lines reached  |  branch arms reached", 8, MUTED, after=1)
                for unit in module["functions"]:
                    info = unit["coverage"] or {"covered": 0, "total": 0, "branchCovered": 0, "branches": 0}
                    book.paragraph(
                        f"{unit['name']}  |  {counts(info['covered'], info['total'])}  |  "
                        f"{counts(info['branchCovered'], info['branches'])}",
                        8.3, MUTED, "ReferenceMono", after=1,
                    )
            if module["directSuites"]:
                for file, cases in module["directSuites"].items():
                    suite = suites[file]
                    book.paragraph(
                        f"{file}  |  {len(cases)} direct cases  |  {' / '.join(suite['tools'])}",
                        8.3, INK, after=2,
                    )
            book.space(7)
    return book.save()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--volume", choices=["handbook", "frontend-shared", "frontend-public", "frontend-dashboards", "backend", "tests", "behavior"])
    options = parser.parse_args()
    register_fonts()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if options.volume == "behavior":
        print(f"rentino-behavior-guide.pdf: {render_behavior()} pages", flush=True)
        return
    with (BUILD / "reference-model.json").open(encoding="utf-8") as stream:
        model = json.load(stream)
    lookup = {chapter["file"]: chapter for chapter in model["chapters"]}
    if options.volume in (None, "handbook"):
        print(f"rentino-handbook.pdf: {render_handbook(model, lookup)} pages", flush=True)
    for key, title in model["volumes"]:
        if options.volume is None or key == options.volume:
            chapters = [chapter for chapter in model["chapters"] if chapter["volume"] == key]
            print(f"{key}.pdf: {render_volume(key, title, chapters, lookup)} pages", flush=True)


if __name__ == "__main__":
    main()
