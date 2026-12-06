#!/usr/bin/env python3
"""Extract a thumbnail (ideally Figure 1) for each paper in a .bib.

Run by `make thumbnails`, part of `make pre-build`.

Per entry: find a PDF (static/ local copy -> arXiv -> bib `pdf` URL ->
Semantic Scholar arXiv id / open-access PDF), then pick an image
(Figure 1 crop -> largest embedded image -> top of page 1 -> SVG
placeholder card). Writes <bibkey>.webp|svg, manifest.json and an
index.html contact sheet directly into --out (no subfolders).

Entries that already have a thumbnail in --out (<bibkey>.webp, or the
<bibkey>.svg placeholder card) are skipped and no PDF is fetched. To
regenerate one, delete its file; only entries without a file are processed.

Each PDF is downloaded (or, if local, copied) into --out under a fresh,
visible temporary name (<bibkey>.XXXX.thumbtmp.pdf), used for extraction,
then deleted. If a run is killed hard, such a file can be left behind; the
next run lists any leftovers but does not delete them. Only those temporary
copies are ever deleted; PDFs already on disk are never touched. Nothing is
cached, so every run fetches all PDFs again.

Usage (outside the repo, e.g. a temp dir):
  python3 -P -E scripts/pre-build/extract_thumbs.py \\
    --bib src/bibliography/publications.bib --static static --out /tmp/thumbs-run

Needs: bibtexparser, PyMuPDF (fitz), Pillow.
"""
import argparse, html, io, json, os, re, shutil, sys, tempfile, time, urllib.parse, urllib.request, urllib.error
import bibtexparser
import fitz  # PyMuPDF
from PIL import Image, ImageChops

UA = "Mozilla/5.0 (X11; Linux x86_64) thumbnail-fetch/0.1"
WIDTH = 480
CAPTION_RE = re.compile(r"^\s*(Figure|Fig\.?)\s*1\s*[:.|\-–—]", re.I)
last_arxiv = [0.0]


def clean(s):
    return re.sub(r"[{}\\]", "", s or "").replace("\n", " ").strip()


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/pdf,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


ARXIV_RE = re.compile(r"(?:arxiv[./:]|arxiv\.org/(?:abs|pdf)/)(\d{4}\.\d{4,5})", re.I)
last_s2 = [0.0]


def s2(url):
    for attempt in range(3):
        wait = 1.5 - (time.time() - last_s2[0])
        if wait > 0:
            time.sleep(wait)
        last_s2[0] = time.time()
        try:
            return json.loads(fetch(url))
        except urllib.error.HTTPError as ex:
            if ex.code == 429 and attempt < 2:
                time.sleep(6)
                continue
            raise


TMP_SUFFIX = ".thumbtmp.pdf"


def temp_pdf(out_dir, key, write):
    """Create a new, uniquely named PDF file in out_dir, fill it via write(f)
    and return its path. The file is always one we just created, so deleting
    it later can never remove a PDF that was already on disk."""
    fd, path = tempfile.mkstemp(prefix=f"{key}.", suffix=TMP_SUFFIX, dir=out_dir)
    try:
        with os.fdopen(fd, "wb") as f:
            write(f)
    except BaseException:
        os.remove(path)
        raise
    return path


def get_pdf(e, static_dir, out_dir):
    """Return (temp_path, source) or (None, reasons). The caller must delete
    temp_path when done; it is always a fresh copy inside out_dir."""
    key = re.sub(r"[^A-Za-z0-9._-]", "_", e["ID"])
    tries = []
    eprint = clean(e.get("eprint"))
    if not eprint:
        for f in ("doi", "url", "preprint", "pdf", "note"):
            m = ARXIV_RE.search(clean(e.get(f)))
            if m:
                eprint = m.group(1); break
        else:
            m = ARXIV_RE.search(e["ID"])
            eprint = m.group(1) if m else ""
    doi = clean(e.get("doi"))
    pdf_url = clean(e.get("pdf")).split("#")[0]
    # 1. local: static/papers/<arxiv>.pdf, or a jonaso.de URL mapped into static/
    cands = []
    if eprint:
        cands.append(os.path.join(static_dir, "papers", eprint + ".pdf"))
    m = re.match(r"https?://(?:www\.)?jonaso\.de/(.+\.pdf)$", pdf_url, re.I)
    if m:
        cands.append(os.path.join(static_dir, m.group(1)))
    for p in cands:
        if os.path.exists(p):
            with open(p, "rb") as src_f:
                tmp = temp_pdf(out_dir, key, lambda f: shutil.copyfileobj(src_f, f))
            return tmp, "local:" + os.path.relpath(p, static_dir)
    # 2. arxiv, 3. bib pdf url, 4. semantic scholar (arXiv id or open-access pdf)
    steps = []
    if eprint:
        steps.append(("arxiv", eprint))
    if pdf_url and "arxiv.org" not in pdf_url:
        steps.append(("bib-pdf", pdf_url))
    if not eprint:
        steps.append(("s2", None))
    while steps:
        src, val = steps.pop(0)
        url = val
        try:
            if src == "s2":
                fields = "fields=openAccessPdf,externalIds,title"
                if doi and not doi.lower().startswith("10.48550"):
                    meta = s2(f"https://api.semanticscholar.org/graph/v1/paper/DOI:{urllib.parse.quote(doi)}?{fields}")
                else:
                    q = urllib.parse.quote(clean(e.get("title")))
                    meta = s2(f"https://api.semanticscholar.org/graph/v1/paper/search/match?query={q}&{fields}")
                    meta = (meta.get("data") or [{}])[0]
                ax = (meta.get("externalIds") or {}).get("ArXiv")
                oa = (meta.get("openAccessPdf") or {}).get("url")
                if ax:
                    steps.insert(0, ("s2-arxiv", ax))
                if oa and "doi.org" not in oa:
                    steps.append(("s2-oa", oa))
                if not ax and not oa:
                    tries.append("s2: nothing open")
                continue
            if src in ("arxiv", "s2-arxiv"):
                url = f"https://arxiv.org/pdf/{val}"
                wait = 3 - (time.time() - last_arxiv[0])
                if wait > 0:
                    time.sleep(wait)
                last_arxiv[0] = time.time()
            data = fetch(url)
            if not data.startswith(b"%PDF"):
                tries.append(f"{src}: not a pdf ({url})")
                continue
            return temp_pdf(out_dir, key, lambda f: f.write(data)), f"{src}:{url}"
        except Exception as ex:  # noqa
            tries.append(f"{src}: {type(ex).__name__} {getattr(ex, 'code', '')} ({url})")
    return None, tries


def render(page, rect, dpi=200):
    pix = page.get_pixmap(clip=rect, dpi=dpi)
    return Image.open(io.BytesIO(pix.tobytes("png")))


def column_clip(page, region, blocks, x_hint):
    """If body text sits in the other column beside region, clip region to x_hint's column."""
    mid = page.rect.width / 2
    left = x_hint < mid
    for b in blocks:
        br = fitz.Rect(b[:4])
        if b[6] != 0 or len(b[4]) < 120 or br.y1 < region.y0 + 10 or br.y0 > region.y1 - 10:
            continue
        if (left and br.x0 > mid - 5) or (not left and br.x1 < mid + 5):
            if left:
                region.x1 = min(region.x1, mid)
            else:
                region.x0 = max(region.x0, mid)
            break
    return region


def find_figure1(doc):
    for pno in range(min(20, len(doc))):
        page = doc[pno]
        pr = page.rect
        blocks = page.get_text("blocks")
        caps = [b for b in blocks if b[6] == 0 and CAPTION_RE.match(b[4])]
        if not caps:
            continue
        cap = fitz.Rect(caps[0][:4])
        # graphics: images + clustered vector drawings
        gfx = [fitz.Rect(i["bbox"]) for i in page.get_image_info()]
        try:
            gfx += [r for r in page.cluster_drawings()]
        except Exception:
            gfx += [fitz.Rect(d["rect"]) for d in page.get_drawings()]
        # keep graphics above the caption, horizontally overlapping it, not header/footer junk
        cand = [g for g in gfx
                if g.y0 < cap.y0 - 5 and g.y1 <= cap.y1 + 2 and g.x1 > cap.x0 - 20 and g.x0 < cap.x1 + 20
                and g.y0 > pr.height * 0.04 and (g.width > 20 or g.height > 20)]
        if not cand:
            continue
        # grow upward from the caption, chaining boxes with small vertical gaps
        cand.sort(key=lambda g: -g.y1)
        region = None
        top = cap.y0
        for g in cand:
            if g.y1 >= top - 40:
                region = g if region is None else region | g
                top = min(top, g.y0)
            elif region is not None:
                break
        if region is None:
            continue
        # include text blocks (figure labels) fully inside the region's band
        for b in blocks:
            br = fitz.Rect(b[:4])
            if br.y0 >= region.y0 - 2 and br.y1 <= cap.y0 and br.x0 >= region.x0 - 30 and br.x1 <= region.x1 + 30 \
                    and br.height < 60:
                region |= br
        # clip to the caption's column (two-column layouts) and to the caption top
        region = column_clip(page, region, blocks, (cap.x0 + cap.x1) / 2)
        region.y1 = min(region.y1, cap.y0)
        region = (region + (-4, -4, 4, 2)) & pr
        if region.width < pr.width * 0.15 or region.height < 30:
            continue
        return render(page, region), pno + 1
    return None, None


def image_pixels(doc, xref):
    pix = fitz.Pixmap(doc, xref)
    if pix.alpha:
        pix = fitz.Pixmap(pix, 0)
    if pix.n - pix.alpha >= 4 or pix.colorspace is None or pix.colorspace.n != 3:
        pix = fitz.Pixmap(fitz.csRGB, pix)
    return Image.open(io.BytesIO(pix.tobytes("png")))


def autocrop(img, pad=8):
    rgb = img.convert("RGB")
    diff = ImageChops.difference(rgb, Image.new("RGB", rgb.size, (255, 255, 255))).convert("L")
    box = diff.point(lambda v: 255 if v > 18 else 0).getbbox()
    if not box:
        return img
    x0, y0, x1, y1 = box
    return rgb.crop((max(0, x0 - pad), max(0, y0 - pad), min(rgb.width, x1 + pad), min(rgb.height, y1 + pad)))


def largest_image(doc):
    best = None
    for pno in range(min(3, len(doc))):
        page = doc[pno]
        for i in page.get_image_info(xrefs=True):
            r = fitz.Rect(i["bbox"]) & page.rect
            if i["width"] < 150 or i["height"] < 150 or r.is_empty:
                continue
            ratio = r.width / max(r.height, 1)
            if ratio > 4 or ratio < 0.25 or r.width < 100 or r.get_area() > 0.45 * page.rect.get_area():
                continue
            if best is None or r.get_area() > best[0]:
                best = (r.get_area(), pno, r, i.get("xref", 0))
    if not best:
        return None, None
    if best[3]:
        try:
            return image_pixels(doc, best[3]), best[1] + 1
        except Exception:
            pass
    page = doc[best[1]]
    r = column_clip(page, best[2], page.get_text("blocks"), (best[2].x0 + best[2].x1) / 2)
    return render(page, r), best[1] + 1


def page1_top(doc):
    page = doc[0]
    r = page.rect
    return render(page, fitz.Rect(r.x0, r.y0, r.x1, r.y0 + r.height * 0.45), dpi=150), 1


def placeholder_svg(path, title, venue, year):
    words, lines, cur = title.split(), [], ""
    for w in words:
        if len(cur) + len(w) > 26:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    lines.append(cur)
    tl = "".join(f'<tspan x="24" dy="{0 if i == 0 else 30}">{html.escape(l)}</tspan>' for i, l in enumerate(lines[:5]))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">
<rect width="480" height="300" fill="#f3f1ec"/><rect x="0" y="0" width="6" height="300" fill="#8a6d3b"/>
<text x="24" y="60" font-family="Georgia,serif" font-size="24" fill="#222">{tl}</text>
<text x="24" y="275" font-family="sans-serif" font-size="14" fill="#666">{html.escape(venue[:55])} · {html.escape(year)}</text></svg>'''
    open(path, "w").write(svg)


def save(img, path):
    img = autocrop(img)
    if img.width > WIDTH:
        img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.LANCZOS)
    img.convert("RGB").save(path, "WEBP", quality=80)
    return img.size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bib", required=True)
    ap.add_argument("--static", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    leftovers = sorted(f for f in os.listdir(a.out) if f.endswith(TMP_SUFFIX))
    if leftovers:
        print(f"WARNING: {len(leftovers)} temporary PDF(s) left in {a.out} by an earlier "
              "interrupted run (not deleted, remove them yourself if unwanted):", file=sys.stderr)
        for f in leftovers:
            print("  " + f, file=sys.stderr)
    with open(a.bib) as f:
        entries = bibtexparser.load(f).entries
    prev = {}
    try:
        with open(os.path.join(a.out, "manifest.json")) as f:
            prev = {r["id"]: r for r in json.load(f)}
    except (OSError, ValueError, KeyError, TypeError):
        pass
    manifest, skipped = [], 0
    for e in entries:
        key = re.sub(r"[^A-Za-z0-9._-]", "_", e["ID"])
        title, year = clean(e.get("title")), clean(e.get("year"))
        existing = next((f for f in (key + ".webp", key + ".svg")
                         if os.path.exists(os.path.join(a.out, f))), None)
        if existing:
            rec = prev.get(e["ID"])
            if not rec or rec.get("file") != existing:
                if existing.endswith(".svg"):
                    rec = {"method": "placeholder", "file": existing}
                else:
                    with Image.open(os.path.join(a.out, existing)) as im:
                        rec = {"method": "existing", "file": existing, "size": list(im.size)}
            rec.update(id=e["ID"], title=title, year=year)
            print(f"{'skip':14} {e['ID'][:40]:40} {existing} exists", flush=True)
            manifest.append(rec)
            skipped += 1
            continue
        venue = clean(e.get("booktitle") or e.get("journal") or e.get("publisher") or e.get("howpublished"))
        rec = {"id": e["ID"], "title": title, "year": year}
        path, src = get_pdf(e, a.static, a.out)
        img = page = None
        if path:
            rec["pdf"] = src
            doc = None
            try:
                doc = fitz.open(path)
                for name, fn in (("figure1", find_figure1), ("largest-image", largest_image), ("page1-top", page1_top)):
                    try:
                        img, page = fn(doc)
                    except Exception as ex:
                        rec.setdefault("errors", []).append(f"{name}: {ex}")
                        img = None
                    if img is not None:
                        rec["method"], rec["page"] = name, page
                        break
            except Exception as ex:
                rec.setdefault("errors", []).append(f"open: {ex}")
            finally:
                if doc is not None:
                    doc.close()
                os.remove(path)  # our temp copy only
        else:
            rec["pdf_failures"] = src
        if img is not None:
            rec["file"] = f"{key}.webp"
            rec["size"] = save(img, os.path.join(a.out, rec["file"]))
        else:
            rec["method"] = "placeholder"
            rec["file"] = f"{key}.svg"
            placeholder_svg(os.path.join(a.out, rec["file"]), title, venue, year)
        print(f"{rec['method']:14} {e['ID'][:40]:40} {rec.get('pdf', '')[:60]}", flush=True)
        manifest.append(rec)
    json.dump(manifest, open(os.path.join(a.out, "manifest.json"), "w"), indent=1)
    cards = "".join(
        f'<figure class="{r["method"]}"><img loading="lazy" src="{html.escape(r["file"])}"><figcaption>'
        f'<b>{html.escape(r["method"])}</b>{" p." + str(r["page"]) if r.get("page") else ""} · '
        f'<code>{html.escape(r["id"])}</code><br>{html.escape(r["title"])}</figcaption></figure>' for r in manifest)
    counts = {}
    for r in manifest:
        counts[r["method"]] = counts.get(r["method"], 0) + 1
    open(os.path.join(a.out, "index.html"), "w").write(f'''<!DOCTYPE html><meta charset="utf-8"><title>Thumbnail trial</title>
<style>body{{font:14px system-ui;margin:24px;background:#fafafa}}main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}}
figure{{margin:0;background:#fff;border:1px solid #ddd;padding:8px}}img{{width:100%;aspect-ratio:16/10;object-fit:contain;background:#eee}}
figcaption{{font-size:12px;margin-top:6px}}.figure1 b{{color:#1a7f37}}.largest-image b{{color:#9a6700}}.page1-top b{{color:#0969da}}.placeholder b{{color:#cf222e}}</style>
<h1>Thumbnail trial — {len(manifest)} papers</h1><p>{html.escape(json.dumps(counts))}</p><main>{cards}</main>''')
    print("\nSUMMARY", counts, f"(skipped {skipped} existing)")


if __name__ == "__main__":
    main()
