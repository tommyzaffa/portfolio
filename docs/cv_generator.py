"""
CV Generator — Thomas Zaffalon
==============================

Generates the Italian and English versions of the CV as PDFs, matching the
existing house style: cream sidebar (left), right column with sections,
orange accents, Helvetica throughout.

USAGE
-----
    python3 cv_generator.py

Outputs CV_Thomas_Zaffalon_IT.pdf and CV_Thomas_Zaffalon_EN.pdf next to this
script. The photo `foto_cv.jpg` must sit in the same folder.

To edit content (add a job, project, etc.), find the DATA_IT / DATA_EN dicts
near the bottom of the file. Layout is controlled by the constants at the
top.
"""

from pathlib import Path

from reportlab.lib.colors import Color
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import getAscent, stringWidth
from reportlab.pdfgen import canvas

# =========================================================================
# STYLE CONSTANTS (extracted from the original PDF)
# =========================================================================

PAGE_W, PAGE_H = A4  # 595.276 x 841.89 pt

# Palette
SIDEBAR_BG = Color(0.964706, 0.92549, 0.870588)   # warm cream
ACCENT     = Color(0.658824, 0.396078, 0.117647)  # dark orange (headers, links)
LINE_CLR   = Color(0.85098,  0.564706, 0.25098)   # light orange (dividers)
DARK       = Color(0.113725, 0.109804, 0.101961)  # near black (body)
MUTED      = Color(0.419608, 0.403922, 0.372549)  # gray (dates, urls)

# Layout
SIDEBAR_W      = 187.1
SIDEBAR_PAD_L  = 15.6
SIDEBAR_PAD_R  = 15.6
SIDEBAR_TXT_W  = SIDEBAR_W - SIDEBAR_PAD_L - SIDEBAR_PAD_R   # ~155.9

RIGHT_X        = 204.1
RIGHT_X_END    = 578.3
RIGHT_W        = RIGHT_X_END - RIGHT_X                       # ~374.2

# Vertical margins (y_top means visible top from the top of the page;
# draw_text uses font ascent to convert this to a baseline correctly)
TOP_Y          = 34      # name title (matches original)
PAGE_NUM_Y     = 819

# Photo (circular). y_top here = center of circle, measured from page top.
PHOTO_CX       = 93.5
PHOTO_CY_TOP   = 94
PHOTO_R        = 62

# Fonts
F_REG  = "Helvetica"
F_BOLD = "Helvetica-Bold"
F_ITAL = "Helvetica-Oblique"

# Sizes
SZ_NAME_BIG     = 22.0
SZ_SUBTITLE     = 10.0
SZ_SECTION      = 10.5
SZ_ITEM_TITLE   = 9.5
SZ_LABEL        = 7.0
SZ_URL          = 8.2
SZ_DATE         = 8.2
SZ_BODY         = 8.7
SZ_BODY_INTRO   = 9.3
SZ_DEGREE       = 9.0

# Sidebar sizes
SZ_SB_NAME      = 13.0
SZ_SB_SUBTITLE  = 8.2
SZ_SB_HEADER    = 8.5
SZ_SB_INFO      = 8.0    # INFO + LANGUAGES
SZ_SB_SMALL     = 7.8    # CONTACT + SKILLS

# Spacing (right column)
LINE_H_BODY         = 12      # body line height
LINE_H_INTRO        = 13      # profile body / music intro line height
GAP_NAME_SUBTITLE   = 23
GAP_SUBTITLE_HEADER = 23
GAP_HEADER_DIVIDER  = 15      # vertical distance from y_top of header to divider
GAP_DIVIDER_BODY    = 8       # divider y_top to body y_top
GAP_TITLE_DATE      = 12
GAP_DATE_BODY       = 12
GAP_BETWEEN_ITEMS   = 5       # added after the line-height "phantom" line of last body line
GAP_AFTER_SECTION   = 6       # added after the section's last item

# Spacing (sidebar)
LINE_H_SB_INFO      = 10      # for INFO/LANG (8pt)
LINE_H_SB_SMALL     = 10      # for CONTACT/SKILLS (7.8pt)
GAP_SB_AFTER_VALUE  = 5       # extra gap between INFO items
GAP_SB_AFTER_SMALL  = 2       # for CONTACT (tighter)
GAP_SB_AFTER_HEADER = 18      # header to first item (incl divider)
GAP_SB_AFTER_LIST   = 10      # last item to next section header

# =========================================================================
# DRAWING UTILITIES
# =========================================================================

def y_pdf(y_top: float) -> float:
    return PAGE_H - y_top


def text_width(text, font, size):
    return stringWidth(text, font, size)


def wrap_text(text, font, size, max_w):
    """Greedy word wrap. Returns list of lines."""
    words = text.split(' ')
    lines, cur = [], ''
    for w in words:
        cand = (cur + ' ' + w) if cur else w
        if text_width(cand, font, size) <= max_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_text(c, text, x, y_top, font, size, color):
    """Draw text so that the top of the glyphs sits at y_top (measured from
    the top of the page). Compensates for font ascent so visual positions
    match the source-of-truth coordinates used elsewhere."""
    c.setFont(font, size)
    c.setFillColor(color)
    asc = getAscent(font, size)
    c.drawString(x, y_pdf(y_top) - asc, text)


def draw_text_right(c, text, x_right, y_top, font, size, color):
    c.setFont(font, size)
    c.setFillColor(color)
    asc = getAscent(font, size)
    c.drawRightString(x_right, y_pdf(y_top) - asc, text)


def draw_wrapped(c, text, x, y_top, font, size, color, max_w, line_h):
    lines = wrap_text(text, font, size, max_w)
    for i, line in enumerate(lines):
        draw_text(c, line, x, y_top + i * line_h, font, size, color)
    return y_top + len(lines) * line_h


def draw_line(c, x0, x1, y_top, color, width=0.5):
    c.setStrokeColor(color)
    c.setLineWidth(width)
    yp = y_pdf(y_top)
    c.line(x0, yp, x1, yp)


def draw_sidebar_bg(c):
    c.setFillColor(SIDEBAR_BG)
    c.rect(0, 0, SIDEBAR_W, PAGE_H, stroke=0, fill=1)


def draw_circular_photo(c, img_path, cx, cy_top, r):
    cy = y_pdf(cy_top)
    c.saveState()
    p = c.beginPath()
    p.circle(cx, cy, r)
    c.clipPath(p, stroke=0, fill=0)
    c.drawImage(
        str(img_path),
        cx - r, cy - r, 2 * r, 2 * r,
        preserveAspectRatio=True, mask='auto',
    )
    c.restoreState()


def draw_page_num(c, n, total):
    draw_text_right(
        c, f"{n} / {total}", RIGHT_X_END, PAGE_NUM_Y,
        F_REG, 7.0, MUTED,
    )


# =========================================================================
# SIDEBAR RENDERING
# =========================================================================

def render_sidebar(c, data):
    # Photo
    draw_circular_photo(c, data['photo'], PHOTO_CX, PHOTO_CY_TOP, PHOTO_R)

    # Name (centered around the sidebar midpoint)
    name = data['name']
    nw = text_width(name, F_BOLD, SZ_SB_NAME)
    draw_text(c, name, PHOTO_CX - nw / 2, 170, F_BOLD, SZ_SB_NAME, DARK)

    # Subtitle (orange italic, centered)
    sub = data['subtitle_sidebar']
    sw = text_width(sub, F_ITAL, SZ_SB_SUBTITLE)
    draw_text(c, sub, PHOTO_CX - sw / 2, 185,
              F_ITAL, SZ_SB_SUBTITLE, ACCENT)

    # Sections
    y = 204
    for section in data['sidebar']:
        y = render_sidebar_section(c, section, y)


def render_sidebar_section(c, section, y_top):
    title = section['title']
    items = section['items']
    section_kind = section.get('layout', 'info')  # info | small | lang

    # Pick sizes based on section type
    if section_kind == 'info' or section_kind == 'lang':
        sz = SZ_SB_INFO
        line_h = LINE_H_SB_INFO
        gap_after_value = GAP_SB_AFTER_VALUE
    else:  # 'small' (CONTACT, SKILLS)
        sz = SZ_SB_SMALL
        line_h = LINE_H_SB_SMALL
        gap_after_value = GAP_SB_AFTER_SMALL

    # Section header (orange bold) + divider
    draw_text(c, title, SIDEBAR_PAD_L, y_top, F_BOLD, SZ_SB_HEADER, ACCENT)
    div_y = y_top + 11
    draw_line(c, SIDEBAR_PAD_L, SIDEBAR_W - SIDEBAR_PAD_R, div_y, LINE_CLR)
    y = div_y + 7   # first label sits ~7pt below divider

    for item in items:
        kind = item.get('kind', 'kv')

        if kind == 'kv':
            label = item['label']
            value = item['value']
            link  = item.get('link', False)
            draw_text(c, label, SIDEBAR_PAD_L, y, F_BOLD, sz, DARK)
            y += line_h
            color = ACCENT if link else DARK
            for line in wrap_text(value, F_REG, sz, SIDEBAR_TXT_W):
                draw_text(c, line, SIDEBAR_PAD_L, y, F_REG, sz, color)
                y += line_h
            y += gap_after_value

        elif kind == 'lang':
            lang = item['lang']
            level = item['level']
            x = SIDEBAR_PAD_L
            draw_text(c, lang, x, y, F_BOLD, sz, DARK)
            x += text_width(lang, F_BOLD, sz)
            draw_text(c, f" — {level}", x, y, F_REG, sz, MUTED)
            y += line_h + 4

        elif kind == 'skill':
            label = item['label']
            value = item['value']
            draw_text(c, label, SIDEBAR_PAD_L, y, F_BOLD, sz, ACCENT)
            y += line_h
            for line in wrap_text(value, F_REG, sz, SIDEBAR_TXT_W):
                draw_text(c, line, SIDEBAR_PAD_L, y, F_REG, sz, DARK)
                y += line_h
            y += gap_after_value

    return y + GAP_SB_AFTER_LIST


# =========================================================================
# RIGHT COLUMN RENDERING
# =========================================================================

def draw_section_header(c, title, y_top):
    draw_text(c, title, RIGHT_X, y_top, F_BOLD, SZ_SECTION, ACCENT)
    div_y = y_top + GAP_HEADER_DIVIDER
    draw_line(c, RIGHT_X, RIGHT_X_END, div_y, LINE_CLR)
    return div_y + GAP_DIVIDER_BODY  # return y_top of first body row


def _draw_title_with_inline_label(c, title, label, y_top):
    """Draws e.g. 'Ondus Tattoo · WEBSITE' where · LABEL is a small 7pt bold
    orange suffix. The smaller label is baseline-aligned with the title."""
    draw_text(c, title, RIGHT_X, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    if label:
        x = RIGHT_X + text_width(title, F_BOLD, SZ_ITEM_TITLE)
        # baseline-align: shift label downward by the ascent difference
        offset = getAscent(F_BOLD, SZ_ITEM_TITLE) - getAscent(F_BOLD, SZ_LABEL)
        draw_text(c, "  ·  " + label, x, y_top + offset,
                  F_BOLD, SZ_LABEL, ACCENT)


def draw_experience_item(c, item, y_top):
    role = item['role']
    org  = item.get('org', '')
    date = item['date']
    desc = item['desc']

    # Title line: "Role  ·  ORG" both in 9.5 bold, with · in orange
    draw_text(c, role, RIGHT_X, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    if org:
        x = RIGHT_X + text_width(role, F_BOLD, SZ_ITEM_TITLE)
        sep = "  ·  "
        draw_text(c, sep, x, y_top, F_BOLD, SZ_ITEM_TITLE, ACCENT)
        x += text_width(sep, F_BOLD, SZ_ITEM_TITLE)
        draw_text(c, org, x, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    y = y_top + GAP_TITLE_DATE

    draw_text(c, date, RIGHT_X, y, F_ITAL, SZ_DATE, MUTED)
    y += GAP_DATE_BODY

    y = draw_wrapped(c, desc, RIGHT_X, y, F_REG, SZ_BODY, DARK,
                     RIGHT_W, LINE_H_BODY)
    return y + GAP_BETWEEN_ITEMS


def draw_education_item(c, item, y_top):
    school = item['school']
    degree = item['degree']
    date   = item['date']
    desc   = item.get('desc', '')

    draw_text(c, school, RIGHT_X, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    y = y_top + GAP_TITLE_DATE
    draw_text(c, degree, RIGHT_X, y, F_REG, SZ_DEGREE, DARK)
    y += LINE_H_BODY - 1
    draw_text(c, date, RIGHT_X, y, F_ITAL, SZ_DATE, MUTED)
    y += GAP_DATE_BODY

    if desc:
        y = draw_wrapped(c, desc, RIGHT_X, y, F_REG, SZ_BODY, DARK,
                         RIGHT_W, LINE_H_BODY)
    return y + GAP_BETWEEN_ITEMS


def draw_project_item(c, item, y_top):
    name = item['name']
    label = item['label']
    url = item['url']
    desc = item['desc']

    _draw_title_with_inline_label(c, name, label, y_top)
    y = y_top + GAP_TITLE_DATE

    draw_text(c, url, RIGHT_X, y, F_ITAL, SZ_URL, MUTED)
    y += GAP_DATE_BODY

    y = draw_wrapped(c, desc, RIGHT_X, y, F_REG, SZ_BODY, DARK,
                     RIGHT_W, LINE_H_BODY)
    return y + GAP_BETWEEN_ITEMS


def draw_music_item(c, item, y_top):
    name = item['name']
    subtitle = item['subtitle']
    desc = item['desc']

    draw_text(c, name, RIGHT_X, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    x = RIGHT_X + text_width(name, F_BOLD, SZ_ITEM_TITLE)
    draw_text(c, "  —  " + subtitle, x, y_top, F_BOLD, SZ_ITEM_TITLE, ACCENT)
    y = y_top + GAP_TITLE_DATE

    y = draw_wrapped(c, desc, RIGHT_X, y, F_REG, SZ_BODY, DARK,
                     RIGHT_W, LINE_H_BODY)
    return y + GAP_BETWEEN_ITEMS


def draw_short_item(c, item, y_top):
    title = item['title']
    desc  = item['desc']
    draw_text(c, title, RIGHT_X, y_top, F_BOLD, SZ_ITEM_TITLE, DARK)
    y = y_top + GAP_TITLE_DATE
    y = draw_wrapped(c, desc, RIGHT_X, y, F_REG, SZ_BODY, DARK,
                     RIGHT_W, LINE_H_BODY)
    return y + GAP_BETWEEN_ITEMS


# =========================================================================
# PAGE BUILDER
# =========================================================================

# Content flows across as many pages as needed. A block never gets split;
# page breaks only happen between blocks. Section headers use keep=True so
# they never end up orphaned at the bottom of a page without their first item.
CONTENT_BOTTOM = 805                                    # keep clear of the page number (819)
PAGE1_TOP = TOP_Y + GAP_NAME_SUBTITLE + GAP_SUBTITLE_HEADER  # ~72 (below name/subtitle)
PAGEN_TOP = 46                                          # top margin of content on later pages
JUSTIFY_MAX_GAP = 34   # cap on extra space added into a single gap when justifying


def _lines(text, font, size, max_w):
    return len(wrap_text(text, font, size, max_w))


def _build_blocks(data):
    """Build the ordered list of layout blocks. Each block is a dict with its
    measured height, a draw(c, y_top) callable, and optional keep/spacer flags."""
    L = data['labels']
    blocks = []

    def add(h, draw, keep=False, spacer=False):
        blocks.append({'h': h, 'draw': draw, 'keep': keep, 'spacer': spacer})

    def header(label):
        return lambda c, y: draw_section_header(c, label, y)

    def spacer():
        add(GAP_AFTER_SECTION, lambda c, y: None, spacer=True)

    # PROFILE (header + body as one block)
    n = _lines(data['profile'], F_REG, SZ_BODY_INTRO, RIGHT_W)

    def draw_profile(c, y):
        yy = draw_section_header(c, L['profile'], y)
        draw_wrapped(c, data['profile'], RIGHT_X, yy,
                     F_REG, SZ_BODY_INTRO, DARK, RIGHT_W, LINE_H_INTRO)

    add(23 + n * LINE_H_INTRO + GAP_AFTER_SECTION + 4, draw_profile)

    # EXPERIENCE
    add(23, header(L['experience']), keep=True)
    for it in data['experience']:
        nn = _lines(it['desc'], F_REG, SZ_BODY, RIGHT_W)
        add(29 + 12 * nn, (lambda it: lambda c, y: draw_experience_item(c, it, y))(it))
    spacer()

    # EDUCATION
    add(23, header(L['education']), keep=True)
    for it in data['education']:
        desc = it.get('desc', '')
        nn = _lines(desc, F_REG, SZ_BODY, RIGHT_W) if desc else 0
        add(40 + 12 * nn, (lambda it: lambda c, y: draw_education_item(c, it, y))(it))
    spacer()

    # PROJECTS
    add(23, header(L['projects']), keep=True)
    for it in data['projects']:
        nn = _lines(it['desc'], F_REG, SZ_BODY, RIGHT_W)
        add(29 + 12 * nn, (lambda it: lambda c, y: draw_project_item(c, it, y))(it))
    spacer()

    # SHORT FILMS
    add(23, header(L['shorts']), keep=True)
    for it in data['shorts']:
        nn = _lines(it['desc'], F_REG, SZ_BODY, RIGHT_W)
        add(17 + 12 * nn, (lambda it: lambda c, y: draw_short_item(c, it, y))(it))
    spacer()

    # MUSIC (header + intro paragraph as one block, then items)
    n2 = _lines(data['music_intro'], F_REG, SZ_BODY_INTRO, RIGHT_W)

    def draw_music_intro(c, y):
        yy = draw_section_header(c, L['music'], y)
        draw_wrapped(c, data['music_intro'], RIGHT_X, yy,
                     F_REG, SZ_BODY_INTRO, DARK, RIGHT_W, LINE_H_INTRO)

    add(23 + n2 * LINE_H_INTRO + GAP_AFTER_SECTION, draw_music_intro, keep=True)
    for it in data['music_items']:
        nn = _lines(it['desc'], F_REG, SZ_BODY, RIGHT_W)
        add(17 + 12 * nn, (lambda it: lambda c, y: draw_music_item(c, it, y))(it))

    return blocks


def _flow(blocks, soft_bottom):
    """Lay blocks into pages, breaking when the running height would pass
    soft_bottom. A "keep" block reserves room for the next block too, so a
    section header never sits alone at the bottom. Returns [(rows, end_y), ...]
    where rows is a list of [y_top, block]."""
    pages, cur, y, i = [], [], PAGE1_TOP, 0
    n = len(blocks)
    while i < n:
        blk = blocks[i]
        if blk['spacer'] and not cur:      # drop a spacer that would lead a page
            i += 1
            continue
        need = blk['h']
        if blk['keep'] and i + 1 < n:
            need += blocks[i + 1]['h']
        if cur and y + need > soft_bottom:
            pages.append((cur, y))
            cur, y = [], PAGEN_TOP
            continue                        # re-evaluate this block on the fresh page
        cur.append([y, blk])
        y += blk['h']
        i += 1
    if cur:
        pages.append((cur, y))
    return pages


def _paginate(blocks):
    pages = _flow(blocks, CONTENT_BOTTOM)
    n_pages = len(pages)

    # Balance: keep the same number of pages, but find the tightest break point
    # so content is spread evenly instead of packing the first pages full and
    # leaving a near-empty last page. Smallest soft_bottom that still fits in
    # n_pages minimises the fullest page, giving an even distribution.
    if n_pages > 1:
        lo, hi = PAGE1_TOP, CONTENT_BOTTOM
        while lo < hi:
            mid = (lo + hi) // 2
            if len(_flow(blocks, mid)) <= n_pages:
                hi = mid
            else:
                lo = mid + 1
        pages = _flow(blocks, hi)

    # Uniform vertical spacing: one extra-per-gap value, derived from the
    # fullest page, applied identically on EVERY page (last one included) so the
    # rhythm between items is the same throughout the CV rather than stretched
    # on some pages and tight on others. Gaps right after a "keep" header are
    # skipped so section headers stay glued to their first item.
    page_gaps = []
    extra = JUSTIFY_MAX_GAP
    for page, end_y in pages:
        gaps = [j for j in range(len(page) - 1) if not page[j][1]['keep']]
        page_gaps.append(gaps)
        if gaps:
            free = CONTENT_BOTTOM - end_y
            extra = min(extra, max(free, 0) / len(gaps))

    result = []
    for (page, _), gaps in zip(pages, page_gaps):
        gaps = set(gaps)
        shift = 0.0
        for j in range(len(page)):
            page[j][0] += shift
            if j in gaps:
                shift += extra
        result.append(page)
    return result


def build_pdf(data, out_path):
    c = canvas.Canvas(str(out_path), pagesize=A4)
    c.setTitle('CV — Thomas Zaffalon')
    c.setAuthor('Thomas Zaffalon')

    pages = _paginate(_build_blocks(data))
    total = len(pages)

    for pnum, page in enumerate(pages, 1):
        draw_sidebar_bg(c)
        if pnum == 1:
            render_sidebar(c, data)
            draw_text(c, data['name'], RIGHT_X, TOP_Y,
                      F_BOLD, SZ_NAME_BIG, DARK)
            draw_text(c, data['subtitle_main'], RIGHT_X, TOP_Y + GAP_NAME_SUBTITLE,
                      F_REG, SZ_SUBTITLE, ACCENT)
        for y, blk in page:
            blk['draw'](c, y)
        draw_page_num(c, pnum, total)
        c.showPage()

    c.save()


# =========================================================================
# CONTENT — ITALIAN
# =========================================================================

DATA_IT = {
    'name': 'Thomas Zaffalon',
    'subtitle_main': 'Sviluppatore web · CTO · Filmmaker',
    'subtitle_sidebar': 'Sviluppo web · Audiovisivo',
    'photo': '',  # filled in main()

    'labels': {
        'profile': 'PROFILO',
        'experience': 'ESPERIENZA',
        'education': 'FORMAZIONE',
        'projects': 'PROGETTI WEB & APP',
        'music': 'MUSICA',
        'shorts': 'CORTOMETRAGGI',
    },

    'sidebar': [
        {
            'title': 'INFO', 'layout': 'info',
            'items': [
                {'kind': 'kv', 'label': 'Data di nascita', 'value': '19 gennaio 2003'},
                {'kind': 'kv', 'label': 'Cittadinanza',    'value': 'Svizzera e Italiana'},
                {'kind': 'kv', 'label': 'Indirizzo',       'value': 'Via Gerso 12, 6900 Lugano (CH)'},
                {'kind': 'kv', 'label': 'Patente',         'value': 'B (auto, auto a disposizione)'},
            ],
        },
        {
            'title': 'CONTATTI', 'layout': 'small',
            'items': [
                {'kind': 'kv', 'label': 'Email',     'value': 'thomas@tommyzaffa.com', 'link': True},
                {'kind': 'kv', 'label': 'Telefono',  'value': '+41 76 251 91 71'},
                {'kind': 'kv', 'label': 'Sito',      'value': 'www.tommyzaffa.com',    'link': True},
                {'kind': 'kv', 'label': 'Telegram',  'value': '@tommyzaffa'},
                {'kind': 'kv', 'label': 'Instagram', 'value': '@tommy.zaffa'},
            ],
        },
        {
            'title': 'LINGUE', 'layout': 'lang',
            'items': [
                {'kind': 'lang', 'lang': 'Italiano', 'level': 'madrelingua'},
                {'kind': 'lang', 'lang': 'Inglese',  'level': 'B2 — fluente'},
            ],
        },
        {
            'title': 'COMPETENZE', 'layout': 'small',
            'items': [
                {'kind': 'skill', 'label': 'Sviluppo web',
                 'value': 'HTML, CSS, JavaScript, TypeScript · React, Next.js, Node.js, Python · Supabase (PostgreSQL, Auth, RLS, Edge Functions) · Stripe, Resend · PWA, GitHub Pages, Vercel · Sviluppo da zero (no template)'},
                {'kind': 'skill', 'label': 'Audiovisivo',
                 'value': 'Ripresa video · Montaggio · Fonica diretta · Adobe Premiere, DaVinci Resolve, After Effects'},
                {'kind': 'skill', 'label': 'Soft skills',
                 'value': 'Lavoro in team · Gestione progetto · Problem solving · Adattamento rapido a contesti diversi'},
            ],
        },
    ],

    'profile': (
        "Studente di Informatica all'USI. Sviluppatore web presso Digitam Sagl, dove seguo anche "
        "la comunicazione con i clienti dalla firma del contratto al lancio del sito. CTO di PoPaCi "
        "e del Merge Film Festival: progetto e realizzo piattaforme, siti e sistemi per eventi. "
        "Ho una formazione in cinema e visual design al CISA."
    ),

    'experience': [
        {'role': 'Sviluppatore web e referente clienti', 'org': 'Digitam Sagl',
         'date': 'novembre 2026 — oggi',
         'desc': "Sviluppo siti web e software per aziende. Gestisco la comunicazione con i clienti dalla firma del contratto alla pubblicazione del sito, coordinando richieste, aggiornamenti e consegna (digitam.ch)."},
        {'role': 'Sviluppatore traduzione live (contratto)', 'org': 'IBSA Foundation for scientific research',
         'date': 'novembre 2026',
         'desc': "Sistema di sottotitoli tradotti in tempo reale per il Forum «Artificial Intelligence in Biomedicine» (6 novembre 2026, Campus Est USI-SUPSI, Lugano), organizzato con IDSIA USI-SUPSI nell'ambito delle Swiss AI Weeks: una giornata di interventi in inglese, seguiti dal pubblico in italiano sul telefono tramite QR code. Regia per l'audio del mixer, glossario sulle traduzioni ufficiali dell'evento, Soniox e Supabase Edge Functions (tommyzaffa.github.io/ibsa-live-2026)."},
        {'role': 'CTO (Chief Technology Officer)', 'org': 'PoPaCi',
         'date': '28 gennaio 2026 — oggi',
         'desc': "Gestione dell'infrastruttura IT e della presenza digitale dell'azienda. Sviluppo del sito istituzionale e di PoPaCi Studio, la piattaforma gestionale interna full-stack (React/Next.js, TypeScript, Supabase)."},
        {'role': 'CTO e Creative Technologist', 'org': 'Merge Film Festival',
         'date': '28 gennaio 2026 — oggi',
         'desc': "Ho progettato, sviluppato e gestito tutta la tecnologia della prima edizione (1-4 ottobre 2026, Cinema Lux, Massagno): sito in quattro lingue, accrediti e biglietteria con pagamenti Stripe (carte e TWINT), email automatiche con Resend, badge digitali con Google Wallet, scanner QR agli ingressi delle sale, cassa, voto del pubblico in sala e sottotitoli dei talk tradotti in tempo reale. Ho curato anche gli strumenti interni per comitato di selezione e giurie. In numeri: 180 accrediti, 867 voti del pubblico, circa 1500 presenze."},
        {'role': 'Sviluppatore Web Freelance', 'org': 'Lugano · in tutto il mondo',
         'date': '2024 — oggi',
         'desc': "Realizzazione di siti web custom (no template, no page builder) per piccole imprese, boutique, ristoranti e professionisti indipendenti. Focus su design mobile-first, performance e SEO. Clienti: Idros (Milano Marittima), Sara Aliscioni (Roma), Pasta Lovers (Australia), La Brace, Ondus, Pronto Pizza da Fabio, Samuel Rhawi, PoPaCi, Merge Film Festival."},
        {'role': 'Video editor, cameraman, fonico', 'org': 'Locarno Film Festival',
         'date': 'agosto 2023 e agosto 2024',
         'desc': "Produzione di contenuti per interviste durante le edizioni 2023 e 2024 del festival, destinati a Instagram e YouTube. Editing tarato per i formati social."},
        {'role': 'Fonico in presa diretta', 'org': 'Spring Academy — cortometraggio «Luca & Elle»',
         'date': 'marzo 2024',
         'desc': "Registrazione audio sul set del cortometraggio diretto da Asma Laajimi e supervisionato dalla regista Alice Diop. Collaborazione stretta con regia e troupe."},
        {'role': 'Driver / Delivery', 'org': 'Ristorante Etnic, Lugano',
         'date': 'maggio 2023 — ottobre 2025',
         'desc': "Gestione del servizio di consegne a domicilio del ristorante con veicoli aziendali. Affidabilità, puntualità e gestione autonoma dei turni."},
        {'role': 'Video editor, cameraman, fonico', 'org': 'JazzAscona',
         'date': 'fine giugno — inizio luglio 2023',
         'desc': "Produzione di contenuti per interviste e concerti live, destinati a Instagram e YouTube, con scelte di montaggio ottimizzate per i social."},
        {'role': 'Stagista di produzione TV', 'org': '«Mini Cuchi, Dini Cuchi» — SRF, episodio Ticino',
         'date': 'aprile 2022',
         'desc': "Supporto a vari reparti sul set: logistica della troupe, organizzazione dei pasti e coordinamento dei trasporti."},
    ],

    'education': [
        {'school': 'USI — Università della Svizzera Italiana',
         'degree': 'Bachelor in Informatica (in corso)',
         'date': '2024 — 2027',
         'desc': "Percorso che unisce matematica, creatività e arte, la mia direzione dopo il cinema."},
        {'school': 'Sapienza Università di Roma',
         'degree': 'Semestre di mobilità SEMP EU (in corso)',
         'date': 'settembre 2026 — febbraio 2027 (esami gen 2027)',
         'desc': "Corsi di Algoritmi II e Organization & Management for Business Start-ups."},
        {'school': 'CISA — Conservatorio Internazionale Scienze Audiovisive',
         'degree': 'Designer in Visual Design (Film) — diploma',
         'date': '2022 — 2024',
         'desc': "Scuola biennale di cinema e televisione, con approccio «learning by doing»."},
        {'school': 'Liceo Lugano 1 (LiLu1)',
         'degree': 'Maturità liceale, indirizzo scientifico',
         'date': '2018 — 2022'},
    ],

    'projects': [
        {'name': 'Cinemerge', 'label': 'SITO WEB', 'url': 'cinemerge.mergefestival.ch',
         'desc': "Sito per le proiezioni del lunedì che il Merge Film Festival organizza al Cine…ma di Gordola, a entrata libera e con aperitivo dopo ogni film. Scorrendo, il titolo d'apertura finisce proiettato sullo schermo vero della sala. Il programma del mese sta in un solo file e il sito sceglie da solo il prossimo film in base alla data."},
        {'name': 'Sara Aliscioni', 'label': 'SITO WEB', 'url': 'saraaliscioni.com',
         'desc': "Portfolio di una fotografa di Roma che lavora con reportage e street photography in bianco e nero. Progetti, pubblicazioni, mostre e news stanno in file JSON che Sara modifica da sola con un pannello Pages CMS, senza toccare il codice. Nessun cookie e nessun servizio esterno."},
        {'name': 'Idros Milano Marittima', 'label': 'SITO WEB + PRENOTAZIONI', 'url': 'idrosmilanomarittima.it',
         'desc': "Ristorante a Milano Marittima con sistema di prenotazione integrato. L'ho realizzato con un collega che faceva siti con i template e voleva imparare a lavorare col codice: ho portato il progetto su GitHub, ognuno col proprio account, e ci siamo divisi il lavoro. Lui ha curato l'estetica, io la parte tecnica: SEO, messa online (Vercel, dominio, chiavi API) e il sistema di prenotazione su Supabase e Resend, con un pannello dove il ristorante accetta o rifiuta le richieste."},
        {'name': 'Pasta Lovers', 'label': 'SITO WEB', 'url': 'pastalovers.com.au',
         'desc': "Ristorante di pasta fresca in Australia, primo cliente fuori dall'Europa. Sito custom rifatto da zero al posto del precedente Wix, integrato con la pagina ordini Wix già esistente per non interrompere il servizio."},
        {'name': 'La Brace', 'label': 'SITO WEB', 'url': 'labrace.ch',
         'desc': "Braceria e pizzeria a Manno (Lugano), specializzata in carne dry aged. Sito vetrina bilingue con hero video a scorrimento, animazioni GSAP, galleria orizzontale e menù aggiornabili dal ristorante."},
        {'name': 'PoPaCi Studio', 'label': 'GESTIONALE / WEB APP', 'url': 'studio.popaci.com',
         'desc': "Piattaforma full-stack costruita da zero per PoPaCi e il Merge Film Festival: il mio primo grande progetto. Editor di sceneggiature con export PDF, board, calendario, to-do, chat con videochiamate e modulo festival (selezione dei film, voti delle giurie, accrediti, risultati del voto del pubblico). React/Next.js, TypeScript, Supabase (PostgreSQL, Auth, RLS)."},
        {'name': 'Ondus Tattoo', 'label': 'SITO WEB', 'url': 'ondustattoo.ink',
         'desc': "Studio di tatuaggi a Lugano. Primo sito per un'attività indipendente: traduzione dell'identità del brand in un sito fluido e dinamico."},
        {'name': 'Samuel Rhawi By Nursel', 'label': 'SITO WEB', 'url': 'samuelrhawibynursel.com',
         'desc': "Boutique di pelletteria e abbigliamento di lusso a Lugano, vetrina svizzera del brand internazionale Samuel Rhawi (Istanbul)."},
        {'name': 'Pronto Pizza da Fabio', 'label': 'SITO WEB', 'url': 'ristoranteppdafabio.it',
         'desc': "Primo sito pubblicato per un'attività reale: ristorante e pizzeria storico, fino ad allora senza presenza online."},
        {'name': 'PoPaCi', 'label': 'SITO WEB', 'url': 'popaci.com',
         'desc': "Sito istituzionale per la società dei miei ex colleghi del CISA, all'interno del mio ruolo di CTO."},
        {'name': 'Merge Film Festival', 'label': 'SITO WEB + PIATTAFORMA', 'url': 'mergefestival.ch',
         'desc': "Primo festival svizzero dedicato al cinema creato con l'intelligenza artificiale. Oltre al sito in quattro lingue: accrediti, biglietti e pagamenti (Stripe, TWINT), email transazionali (Resend), badge digitali, check-in con scanner QR, voto del pubblico e sottotitoli live tradotti in tempo reale (Soniox). Front-end statico, backend su Supabase (PostgreSQL, Edge Functions)."},
        {'name': 'WeathAff', 'label': 'APP (PWA)', 'url': 'tommyzaffa.github.io/weathaff',
         'desc': "Applicazione meteo come Progressive Web App: usabile dal browser e installabile sullo smartphone come app nativa. Primo progetto di sviluppo applicativo."},
        {'name': 'EchoMaze', 'label': 'VIDEOGAME / SITO WEB', 'url': 'echomaze.quest',
         'desc': "Primo videogame personale: metroidvania single player per PC, sviluppato come sito web frontend e giocabile direttamente dal browser."},
    ],

    'music_intro': "Suono da quando ho 10 anni, autodidatta su basso, batteria, testi e mixing. Pubblico regolarmente su Spotify, Apple Music e YouTube.",

    'music_items': [
        {'name': 'The Fallen Hot-Dogs', 'subtitle': 'band, dal 2023',
         'desc': "Band fondata col batterista Nicolò Valle; primo album nel 2024 con Martina Agueci alla voce."},
        {'name': 'Spiked Flower', 'subtitle': 'duo strumentale',
         'desc': "Duo strumentale con Arthur Morgan (ex The McJoes), progetto a lungo termine fatto di EP."},
        {'name': 'Thomas Zaffalon', 'subtitle': 'progetto solista',
         'desc': "Album strumentali e sperimentazioni personali, spesso in collaborazione con amici."},
        {'name': 'The McJoes', 'subtitle': 'prima band',
         'desc': "Prima esperienza in band: chitarra elettrica, brani originali, album autoprodotto."},
    ],

    'shorts': [
        {'title': '«The Art of Letting Go» — cortometraggio indipendente',
         'desc': "Primo cortometraggio professionale indipendente realizzato interamente con l'intelligenza artificiale. Regia e produzione in autonomia. Official Selection al 25° ISFVF 2026, l'International Student Film and Video Festival della Beijing Film Academy, e all'OMNI × Ningbo Youth AI Film Festival 2026 (OMNI International AI Film Festival, Sydney), dove sono stati scelti 90 film su oltre 1000 iscritti (vimeo.com/1218441949)."},
        {'title': '«You Know What They Say...» — cortometraggio in AI',
         'desc': "Primo cortometraggio in AI che simula ambienti e persone reali, realizzato con Seedance 2.5, il software più moderno del momento (2026). L'idea viene da una mia sceneggiatura già girata per «Io Lui e l'Altro». Official Selection al TICFF 2026, Trikala International Comedy Film Festival (56 film selezionati su 388 ricevuti), e Official Nominee all'OMNI × Ningbo Youth AI Film Festival 2026 (OMNI International AI Film Festival, Sydney), tra 90 film scelti su oltre 1000 iscritti (vimeo.com/1218670339)."},
        {'title': '«In the Depths of the Sea» — videoclip musicale',
         'desc': "Primo lavoro con generazione di immagini e video in AI: videoclip in stile impressionista per il mio brano dall'album «To the Castle!» (2023). Menzione d'onore come Best AI Music Video al RAIF — Rome AI Festival 2026."},
        {'title': 'CISA — cortometraggi per concorsi',
         'desc': "Diversi cortometraggi realizzati durante il percorso CISA: regia, fonica e montaggio."},
        {'title': '«Io Lui e l\'Altro» — produzione personale',
         'desc': "Produzione del liceo: corti su YouTube (@ioluielaltro1926), regia e riprese in autonomia."},
    ],
}


# =========================================================================
# CONTENT — ENGLISH
# =========================================================================

DATA_EN = {
    'name': 'Thomas Zaffalon',
    'subtitle_main': 'Web developer · CTO · Filmmaker',
    'subtitle_sidebar': 'Web development · Audiovisual',
    'photo': '',

    'labels': {
        'profile': 'PROFILE',
        'experience': 'EXPERIENCE',
        'education': 'EDUCATION',
        'projects': 'WEB & APP PROJECTS',
        'music': 'MUSIC',
        'shorts': 'SHORT FILMS',
    },

    'sidebar': [
        {
            'title': 'INFO', 'layout': 'info',
            'items': [
                {'kind': 'kv', 'label': 'Date of birth',   'value': '19 January 2003'},
                {'kind': 'kv', 'label': 'Citizenship',     'value': 'Swiss and Italian'},
                {'kind': 'kv', 'label': 'Address',         'value': 'Via Gerso 12, 6900 Lugano (CH)'},
                {'kind': 'kv', 'label': 'Driving licence', 'value': 'B (car, car available)'},
            ],
        },
        {
            'title': 'CONTACT', 'layout': 'small',
            'items': [
                {'kind': 'kv', 'label': 'Email',     'value': 'thomas@tommyzaffa.com', 'link': True},
                {'kind': 'kv', 'label': 'Phone',     'value': '+41 76 251 91 71'},
                {'kind': 'kv', 'label': 'Website',   'value': 'www.tommyzaffa.com',    'link': True},
                {'kind': 'kv', 'label': 'Telegram',  'value': '@tommyzaffa'},
                {'kind': 'kv', 'label': 'Instagram', 'value': '@tommy.zaffa'},
            ],
        },
        {
            'title': 'LANGUAGES', 'layout': 'lang',
            'items': [
                {'kind': 'lang', 'lang': 'Italian', 'level': 'native'},
                {'kind': 'lang', 'lang': 'English', 'level': 'B2 — fluent'},
            ],
        },
        {
            'title': 'SKILLS', 'layout': 'small',
            'items': [
                {'kind': 'skill', 'label': 'Web development',
                 'value': 'HTML, CSS, JavaScript, TypeScript · React, Next.js, Node.js, Python · Supabase (PostgreSQL, Auth, RLS, Edge Functions) · Stripe, Resend · PWA, GitHub Pages, Vercel · Hand-coded sites (no templates)'},
                {'kind': 'skill', 'label': 'Audiovisual',
                 'value': 'Cinematography · Editing · Direct sound recording · Adobe Premiere, DaVinci Resolve, After Effects'},
                {'kind': 'skill', 'label': 'Soft skills',
                 'value': 'Teamwork · Project management · Problem solving · Quick adaptation across very different contexts'},
            ],
        },
    ],

    'profile': (
        "Informatics student at USI. Web developer at Digitam Sagl, where I also manage client "
        "communication from contract signing through website launch. CTO of PoPaCi and the Merge "
        "Film Festival, designing and building platforms, websites and event systems. Trained in "
        "film and visual design at CISA."
    ),

    'experience': [
        {'role': 'Web developer and client liaison', 'org': 'Digitam Sagl',
         'date': 'November 2026 — present',
         'desc': "Develop websites and software for businesses. Manage client communication from contract signing through website launch, coordinating requests, updates and delivery (digitam.ch)."},
        {'role': 'Live translation developer (contract)', 'org': 'IBSA Foundation for scientific research',
         'date': 'November 2026',
         'desc': "Commissioned to design and build a real-time translated captioning system for the Forum «Artificial Intelligence in Biomedicine» (6 November 2026, Campus Est USI-SUPSI, Lugano), organised with IDSIA USI-SUPSI as part of Swiss AI Weeks. A full day of talks in English, followed by the audience in Italian on their phones via a QR code. A dedicated control room for the mixer audio, a glossary built on the event's official translations, speech recognition and translation by Soniox, Supabase Edge Functions back end (tommyzaffa.github.io/ibsa-live-2026)."},
        {'role': 'CTO (Chief Technology Officer)', 'org': 'PoPaCi',
         'date': '28 January 2026 — present',
         'desc': "Managing the company's IT infrastructure and digital presence. I develop the corporate website and built PoPaCi Studio, the internal full-stack platform (React/Next.js, TypeScript, Supabase)."},
        {'role': 'CTO & Creative Technologist', 'org': 'Merge Film Festival',
         'date': '28 January 2026 — present',
         'desc': "I designed, built and ran all of the technology for the first edition (1-4 October 2026, Cinema Lux, Massagno): the site in four languages, accreditations and ticketing with Stripe payments (cards and TWINT), automated emails via Resend, digital badges with Google Wallet, QR scanners at the screening room doors, the box office, the in-room audience vote and live captions for the talks, translated in real time. I also built the internal tools for the selection committee and the juries. In numbers: 180 accreditations, 867 audience votes, about 1,500 attendances."},
        {'role': 'Freelance Web Developer', 'org': 'Lugano · worldwide',
         'date': '2024 — present',
         'desc': "Hand-coded custom websites (no templates, no page builders) for small businesses, boutiques, restaurants and independent professionals. Focus on mobile-first design, performance and SEO. Clients: Idros (Milano Marittima), Sara Aliscioni (Rome), Pasta Lovers (Australia), La Brace, Ondus, Pronto Pizza da Fabio, Samuel Rhawi, PoPaCi, Merge Film Festival."},
        {'role': 'Video editor, cameraman, sound recordist', 'org': 'Locarno Film Festival',
         'date': 'August 2023 and August 2024',
         'desc': "Content production for interviews during the 2023 and 2024 festival editions, designed for Instagram and YouTube. Editing tailored for social formats."},
        {'role': 'Direct sound recordist', 'org': 'Spring Academy — short film «Luca & Elle»',
         'date': 'March 2024',
         'desc': "On-set sound recording for the short film directed by Asma Laajimi and supervised by filmmaker Alice Diop. Close collaboration with the director and crew."},
        {'role': 'Driver / Delivery', 'org': 'Ristorante Etnic, Lugano',
         'date': 'May 2023 — October 2025',
         'desc': "Running the restaurant's home delivery service with company vehicles. Reliability, punctuality and autonomous shift management."},
        {'role': 'Video editor, cameraman, sound recordist', 'org': 'JazzAscona',
         'date': 'late June — early July 2023',
         'desc': "Content production for interviews and live concerts, designed for Instagram and YouTube, with editing choices optimised for social media."},
        {'role': 'TV production intern', 'org': '«Mini Cuchi, Dini Cuchi» — SRF, Ticino episode',
         'date': 'April 2022',
         'desc': "On-set support across departments: crew logistics, meal organisation and transportation coordination."},
    ],

    'education': [
        {'school': 'USI — Università della Svizzera Italiana',
         'degree': 'Bachelor in Informatics (ongoing)',
         'date': '2024 — 2027',
         'desc': "A path combining mathematics, creativity and art — my natural direction after film school."},
        {'school': 'Sapienza University of Rome',
         'degree': 'SEMP EU exchange semester (ongoing)',
         'date': 'September 2026 — February 2027 (exams Jan 2027)',
         'desc': "Courses in Algorithms II and Organization & Management for Business Start-ups."},
        {'school': 'CISA — Conservatorio Internazionale Scienze Audiovisive',
         'degree': 'Designer in Visual Design (Film) — diploma',
         'date': '2022 — 2024',
         'desc': "Two-year professional school in cinema and television, fully built around a «learning by doing» approach."},
        {'school': 'Liceo Lugano 1 (LiLu1)',
         'degree': 'High school diploma — science track',
         'date': '2018 — 2022'},
    ],

    'projects': [
        {'name': 'Cinemerge', 'label': 'WEBSITE', 'url': 'cinemerge.mergefestival.ch',
         'desc': "Site for the Monday screenings Merge Film Festival runs at the Cine…ma in Gordola, with free entry and an aperitivo after every film. On scroll, the opening title lands on the real screen in a photo of the room. The monthly programme lives in one data file and the site picks the next film by date."},
        {'name': 'Sara Aliscioni', 'label': 'WEBSITE', 'url': 'saraaliscioni.com',
         'desc': "Portfolio for a photographer in Rome working in black-and-white reportage and street photography. Projects, publications, exhibitions and news live in JSON files she edits herself through a Pages CMS panel, without touching the code. No cookies, no third-party services."},
        {'name': 'Idros Milano Marittima', 'label': 'WEBSITE + BOOKINGS', 'url': 'idrosmilanomarittima.it',
         'desc': "Restaurant in Milano Marittima with a built-in table booking system. I made it with a colleague who used to build sites from templates and wanted to learn to work with code: I moved the project to GitHub, each of us on our own account, and we split the work. He took care of the look, I handled the technical side: SEO, going live (Vercel, domain, API keys) and the booking system on Supabase and Resend, with a panel where the restaurant accepts or declines requests."},
        {'name': 'Pasta Lovers', 'label': 'WEBSITE', 'url': 'pastalovers.com.au',
         'desc': "Fresh pasta restaurant in Australia, my first client outside Europe. Custom site rebuilt from scratch to replace their Wix one, wired into the existing Wix ordering page so the service kept running seamlessly."},
        {'name': 'La Brace', 'label': 'WEBSITE', 'url': 'labrace.ch',
         'desc': "Steakhouse and pizzeria in Manno (Lugano), specialised in dry aged meat. Bilingual showcase site with a scroll-driven video hero, GSAP animations, horizontal gallery and menus the restaurant can update on its own."},
        {'name': 'PoPaCi Studio', 'label': 'MANAGEMENT PLATFORM / WEB APP', 'url': 'studio.popaci.com',
         'desc': "Internal full-stack platform I built from scratch for PoPaCi and the Merge Film Festival, my first large-scale project. Screenplay editor with PDF export, boards, calendar, to-dos, chat with video calls and a festival module (film selection, jury scoring, accreditations, audience vote results). React/Next.js, TypeScript, Supabase (PostgreSQL, Auth, RLS)."},
        {'name': 'Ondus Tattoo', 'label': 'WEBSITE', 'url': 'ondustattoo.ink',
         'desc': "Tattoo studio in Lugano. First site for an independent business: translating the brand's identity into a fluid, dynamic website."},
        {'name': 'Samuel Rhawi By Nursel', 'label': 'WEBSITE', 'url': 'samuelrhawibynursel.com',
         'desc': "Leather goods and luxury clothing boutique in Lugano, the Swiss home of the international Samuel Rhawi maison (Istanbul)."},
        {'name': 'Pronto Pizza da Fabio', 'label': 'WEBSITE', 'url': 'ristoranteppdafabio.it',
         'desc': "First published website for a real business: a long-running restaurant and pizzeria with no online presence yet."},
        {'name': 'PoPaCi', 'label': 'WEBSITE', 'url': 'popaci.com',
         'desc': "Corporate site for the company founded by my former CISA colleagues, as part of my CTO role."},
        {'name': 'Merge Film Festival', 'label': 'WEBSITE + PLATFORM', 'url': 'mergefestival.ch',
         'desc': "Switzerland's first film festival dedicated to artificial intelligence. Beyond the site in four languages: accreditations, tickets and payments (Stripe, TWINT), transactional emails (Resend), digital badges, QR check-in, the audience vote and live captions translated in real time (Soniox). Static front end, Supabase back end (PostgreSQL, Edge Functions)."},
        {'name': 'WeathAff', 'label': 'APP (PWA)', 'url': 'tommyzaffa.github.io/weathaff',
         'desc': "Weather app built as a Progressive Web App: usable from the browser and installable like a native app. My first dive into app development."},
        {'name': 'EchoMaze', 'label': 'VIDEOGAME / WEBSITE', 'url': 'echomaze.quest',
         'desc': "My first videogame: a single-player metroidvania for PC, built as a frontend website and playable directly from the browser."},
    ],

    'music_intro': "Playing since I was 10, self-taught on bass, drums, lyrics and mixing. I regularly release on Spotify, Apple Music and YouTube.",

    'music_items': [
        {'name': 'The Fallen Hot-Dogs', 'subtitle': 'band, since 2023',
         'desc': "Band founded with drummer Nicolò Valle; debut album in 2024 with vocalist Martina Agueci."},
        {'name': 'Spiked Flower', 'subtitle': 'instrumental duo',
         'desc': "Instrumental duo with Arthur Morgan (ex The McJoes), a long-term project of EP releases."},
        {'name': 'Thomas Zaffalon', 'subtitle': 'solo project',
         'desc': "Instrumental albums and personal experiments, often in collaboration with friends."},
        {'name': 'The McJoes', 'subtitle': 'first band',
         'desc': "First band experience: electric guitar, original tracks, self-recorded album."},
    ],

    'shorts': [
        {'title': '«The Art of Letting Go» — independent short film',
         'desc': "My first professional independent short film made entirely with artificial intelligence. Self-directed and self-produced. Official Selection at the 25th ISFVF 2026, the Beijing Film Academy's International Student Film and Video Festival, and at the OMNI × Ningbo Youth AI Film Festival 2026 (OMNI International AI Film Festival, Sydney), where 90 films were picked from more than 1,000 entries (vimeo.com/1218441949)."},
        {'title': '«You Know What They Say...» — AI short film',
         'desc': "My first AI short film simulating real places and real people, made with Seedance 2.5, the most advanced software available at the time (2026). Adapted from a script of mine previously shot for «Io Lui e l'Altro». Official Selection at TICFF 2026, Trikala International Comedy Film Festival (56 films selected out of 388 received), and Official Nominee at the OMNI × Ningbo Youth AI Film Festival 2026 (OMNI International AI Film Festival, Sydney), one of 90 films picked from more than 1,000 entries (vimeo.com/1218670339)."},
        {'title': '«In the Depths of the Sea» — music video',
         'desc': "First work with AI image and video generation: an impressionist-style music video for my track from the album «To the Castle!» (2023). Honourable Mention for Best AI Music Video at RAIF — Rome AI Festival 2026."},
        {'title': 'CISA — short films for contests',
         'desc': "Several short films directed during the CISA program: directing, sound and editing."},
        {'title': '«Io Lui e l\'Altro» — personal production',
         'desc': "High-school production: many short films on YouTube (@ioluielaltro1926), self-directed."},
    ],
}


# =========================================================================
# MAIN
# =========================================================================

def main():
    here = Path(__file__).resolve().parent
    photo = here / 'foto_cv.jpg'
    if not photo.exists():
        raise FileNotFoundError(f"Photo not found: {photo}")

    DATA_IT['photo'] = photo
    DATA_EN['photo'] = photo

    out_it = here / 'CV_Thomas_Zaffalon_IT.pdf'
    out_en = here / 'CV_Thomas_Zaffalon_EN.pdf'

    build_pdf(DATA_IT, out_it)
    build_pdf(DATA_EN, out_en)

    print(f"Generated: {out_it}")
    print(f"Generated: {out_en}")


if __name__ == '__main__':
    main()
