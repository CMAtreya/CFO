# -*- coding: utf-8 -*-
"""
MyCFO Master Manual — Core Styling, Canvas & Helper Utilities
"""

import os
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Paragraph, Spacer, Table, TableStyle
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# ═══════════════════════════════════════════════════════════════════════════════
# REGISTER SEGOE UI FONT FAMILY (Full Unicode & Indian Rupee ₹ Support)
# ═══════════════════════════════════════════════════════════════════════════════
FONT_NAME = 'Helvetica'
FONT_BOLD = 'Helvetica-Bold'
FONT_ITALIC = 'Helvetica-Oblique'
FONT_BOLD_ITALIC = 'Helvetica-BoldOblique'

try:
    segoe_path = 'C:/Windows/Fonts/segoeui.ttf'
    segoe_b_path = 'C:/Windows/Fonts/segoeuib.ttf'
    segoe_i_path = 'C:/Windows/Fonts/segoeuii.ttf'
    segoe_bi_path = 'C:/Windows/Fonts/segoeuiz.ttf'
    if os.path.exists(segoe_path) and os.path.exists(segoe_b_path):
        pdfmetrics.registerFont(TTFont('SegoeUI', segoe_path))
        pdfmetrics.registerFont(TTFont('SegoeUI-Bold', segoe_b_path))
        if os.path.exists(segoe_i_path):
            pdfmetrics.registerFont(TTFont('SegoeUI-Italic', segoe_i_path))
        if os.path.exists(segoe_bi_path):
            pdfmetrics.registerFont(TTFont('SegoeUI-BoldItalic', segoe_bi_path))
        pdfmetrics.registerFontFamily(
            'SegoeUI',
            normal='SegoeUI',
            bold='SegoeUI-Bold',
            italic='SegoeUI-Italic' if os.path.exists(segoe_i_path) else 'SegoeUI',
            boldItalic='SegoeUI-BoldItalic' if os.path.exists(segoe_bi_path) else 'SegoeUI-Bold'
        )
        FONT_NAME = 'SegoeUI'
        FONT_BOLD = 'SegoeUI-Bold'
        FONT_ITALIC = 'SegoeUI-Italic' if os.path.exists(segoe_i_path) else 'SegoeUI'
        FONT_BOLD_ITALIC = 'SegoeUI-BoldItalic' if os.path.exists(segoe_bi_path) else 'SegoeUI-Bold'
        print("[Styles] Registered SegoeUI TrueType font family with native Rupee symbol support.")
except Exception as e:
    print("[Styles] Font registration warning:", e)

# ═══════════════════════════════════════════════════════════════════════════════
# NUMBERED CANVAS (Running Headers & Footers with "Page X of Y")
# ═══════════════════════════════════════════════════════════════════════════════
class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_decorations(self, page_count):
        if self._pageNumber == 1:
            # Suppress header and footer on cover page
            return

        self.saveState()
        self.setFont(FONT_BOLD, 8)
        self.setFillColor(colors.HexColor("#004532"))
        
        # Header banner
        self.drawString(40, 756, "MYCFO V10.0")
        self.setFont(FONT_NAME, 8)
        self.setFillColor(colors.HexColor("#5F6B7A"))
        self.drawString(102, 756, "— PRIVATE FAMILY FINANCIAL OFFICE & ARCHITECTURE MANUAL")
        
        # Top rule
        self.setStrokeColor(colors.HexColor("#D1D5DB"))
        self.setLineWidth(0.6)
        self.line(40, 748, 572, 748)

        # Bottom rule
        self.line(40, 44, 572, 44)
        
        # Footer text
        self.setFont(FONT_BOLD, 7.5)
        self.setFillColor(colors.HexColor("#004532"))
        self.drawString(40, 32, "CONFIDENTIAL & PROPRIETARY")
        self.setFont(FONT_NAME, 7.5)
        self.setFillColor(colors.HexColor("#64748B"))
        self.drawString(172, 32, "— Comprehensive System Architecture, Actuarial & Technical Blueprint")
        
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(572, 32, page_str)
        self.restoreState()

# ═══════════════════════════════════════════════════════════════════════════════
# COLOR PALETTE
# ═══════════════════════════════════════════════════════════════════════════════
C_PRIMARY_DARK  = colors.HexColor("#004532")  # Deep Emerald
C_PRIMARY_MID   = colors.HexColor("#00674E")  # Mid Emerald
C_ACCENT_MINT   = colors.HexColor("#10B981")  # Mint Accent
C_TEXT_DARK     = colors.HexColor("#1B2430")  # Rich Charcoal Text
C_TEXT_MUTED    = colors.HexColor("#475569")  # Secondary Slate Text
C_BG_LIGHT      = colors.HexColor("#F4F9F6")  # Soft Emerald Background Tint
C_BG_ROW_ALT    = colors.HexColor("#F8FAF9")  # Alternating Row Tint
C_BORDER        = colors.HexColor("#E2E8F0")  # Subtle Gray Border
C_BORDER_DARK   = colors.HexColor("#CBD5E1")  # Medium Gray Border
C_AMBER         = colors.HexColor("#D97706")  # Warning / Metric Amber
C_RED           = colors.HexColor("#DC2626")  # Alert Red

# ═══════════════════════════════════════════════════════════════════════════════
# TYPOGRAPHY
# ═══════════════════════════════════════════════════════════════════════════════
styles = getSampleStyleSheet()

styles['Normal'].textColor = C_TEXT_DARK
styles['Normal'].fontName = FONT_NAME
styles['Normal'].fontSize = 9
styles['Normal'].leading = 13.5

title_style = ParagraphStyle(
    'CoverTitle',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=26,
    leading=32,
    textColor=C_PRIMARY_DARK,
    alignment=1
)

subtitle_style = ParagraphStyle(
    'CoverSubtitle',
    parent=styles['Normal'],
    fontName=FONT_NAME,
    fontSize=12,
    leading=17,
    textColor=C_TEXT_MUTED,
    alignment=1
)

h1_style = ParagraphStyle(
    'Heading1_Custom',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=15,
    leading=19,
    textColor=C_PRIMARY_DARK,
    spaceBefore=14,
    spaceAfter=6,
    keepWithNext=True
)

h2_style = ParagraphStyle(
    'Heading2_Custom',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=11.5,
    leading=15,
    textColor=C_PRIMARY_MID,
    spaceBefore=10,
    spaceAfter=4,
    keepWithNext=True
)

h3_style = ParagraphStyle(
    'Heading3_Custom',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=9.8,
    leading=13.5,
    textColor=C_TEXT_DARK,
    spaceBefore=7,
    spaceAfter=3,
    keepWithNext=True
)

body_style = ParagraphStyle(
    'Body_Custom',
    parent=styles['Normal'],
    fontName=FONT_NAME,
    fontSize=8.8,
    leading=13,
    textColor=C_TEXT_DARK,
    spaceBefore=3,
    spaceAfter=4
)

bullet_style = ParagraphStyle(
    'Bullet_Custom',
    parent=styles['Normal'],
    fontName=FONT_NAME,
    fontSize=8.5,
    leading=12.5,
    textColor=C_TEXT_DARK,
    leftIndent=15,
    firstLineIndent=-10,
    spaceBefore=2,
    spaceAfter=2
)

table_header_style = ParagraphStyle(
    'TableHeader',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=7.8,
    leading=10,
    textColor=colors.white,
    alignment=0
)

table_cell_style = ParagraphStyle(
    'TableCell',
    parent=styles['Normal'],
    fontName=FONT_NAME,
    fontSize=7.5,
    leading=10,
    textColor=C_TEXT_DARK,
    alignment=0
)

table_cell_bold = ParagraphStyle(
    'TableCellBold',
    parent=styles['Normal'],
    fontName=FONT_BOLD,
    fontSize=7.5,
    leading=10,
    textColor=C_PRIMARY_DARK,
    alignment=0
)

callout_style = ParagraphStyle(
    'CalloutText',
    parent=styles['Normal'],
    fontName=FONT_NAME,
    fontSize=8.2,
    leading=12,
    textColor=C_TEXT_DARK
)

code_style = ParagraphStyle(
    'CodeSnippet',
    parent=styles['Normal'],
    fontName='Courier',
    fontSize=7.2,
    leading=9.5,
    textColor=colors.HexColor("#0F172A")
)

# ═══════════════════════════════════════════════════════════════════════════════
# HELPER FLOWABLE BUILDERS
# ═══════════════════════════════════════════════════════════════════════════════
def make_callout(title, text, alert_type="emerald"):
    bg_color = C_BG_LIGHT
    border_color = C_PRIMARY_MID
    title_color = C_PRIMARY_DARK

    if alert_type == "amber":
        bg_color = colors.HexColor("#FFFBEB")
        border_color = colors.HexColor("#F59E0B")
        title_color = colors.HexColor("#B45309")
    elif alert_type == "blue":
        bg_color = colors.HexColor("#EFF6FF")
        border_color = colors.HexColor("#3B82F6")
        title_color = colors.HexColor("#1D4ED8")

    content = [
        Paragraph(f"<b><font color='{title_color.hexval()}'>{title}</font></b>", h3_style),
        Spacer(1, 2),
        Paragraph(text, callout_style)
    ]
    
    t = Table([[content]], colWidths=[532])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), bg_color),
        ('LEFTPADDING', (0,0), (-1,-1), 12),
        ('RIGHTPADDING', (0,0), (-1,-1), 12),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LINELEFT', (0,0), (0,0), 3.5, border_color),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
    ]))
    return t

def make_table(headers, rows, col_widths=None):
    if col_widths is None:
        total_width = 532
        col_widths = [total_width / len(headers)] * len(headers)

    data = []
    h_row = [Paragraph(f"<b>{h}</b>", table_header_style) for h in headers]
    data.append(h_row)

    for row in rows:
        r_data = []
        for cell in row:
            if isinstance(cell, Paragraph):
                r_data.append(cell)
            elif isinstance(cell, str) and (cell.startswith("<b>") or cell.startswith("<strong>")):
                r_data.append(Paragraph(cell, table_cell_bold))
            else:
                r_data.append(Paragraph(str(cell), table_cell_style))
        data.append(r_data)

    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), C_PRIMARY_DARK),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('TOPPADDING', (0, 0), (-1, -1), 3.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 5),
        ('RIGHTPADDING', (0, 0), (-1, -1), 5),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, C_BG_ROW_ALT]),
        ('GRID', (0, 0), (-1, -1), 0.4, C_BORDER),
    ]))
    return t

def make_code_box(code_str):
    p = Paragraph(code_str.replace("\n", "<br/>").replace(" ", "&nbsp;"), code_style)
    t = Table([[p]], colWidths=[532])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#F1F5F9")),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
    ]))
    return t
