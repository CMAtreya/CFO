# -*- coding: utf-8 -*-
"""
MyCFO V10.0 — Master Manual PDF Compiler
Executes modular compilation of all 14 chapters into:
c:/Users/CHINMAYA M/Downloads/MyCFO/MyCFO_Comprehensive_Application_Manual.pdf
"""

import os
import sys
import time

# Ensure workspace root is in python path
WORKSPACE_ROOT = os.path.dirname(os.path.abspath(__file__))
if WORKSPACE_ROOT not in sys.path:
    sys.path.insert(0, WORKSPACE_ROOT)

from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate
from manual_builder.styles import NumberedCanvas

from manual_builder.cover import build_cover
from manual_builder.chapter1_overview import build_chapter1
from manual_builder.chapter2_what_have_i_done import build_chapter2
from manual_builder.chapter3_architecture import build_chapter3
from manual_builder.chapter4_security import build_chapter4
from manual_builder.chapter5_family_office import build_chapter5
from manual_builder.chapter6_liquid_assets import build_chapter6
from manual_builder.chapter7_real_estate import build_chapter7
from manual_builder.chapter8_liabilities import build_chapter8
from manual_builder.chapter9_insurance import build_chapter9
from manual_builder.chapter10_retirement import build_chapter10
from manual_builder.chapter11_finscore import build_chapter11
from manual_builder.chapter12_education import build_chapter12
from manual_builder.chapter13_taxation import build_chapter13
from manual_builder.chapter14_governance_schemas import build_chapter14

def compile_master_manual():
    output_filename = os.path.join(WORKSPACE_ROOT, "MyCFO_Comprehensive_Application_Manual.pdf")
    print(f"[Compiler] Initiating compilation for: {output_filename}")
    start_time = time.time()

    # Printable width: letter is 612 x 792 pt. Margins: left=40, right=40 -> width = 532 pt.
    # Margins: top=48, bottom=48 pt.
    doc = SimpleDocTemplate(
        output_filename,
        pagesize=letter,
        leftMargin=40,
        rightMargin=40,
        topMargin=48,
        bottomMargin=48
    )

    story = []

    print("[Compiler] Building Cover Page & Table of Contents...")
    story.extend(build_cover(WORKSPACE_ROOT))

    print("[Compiler] Building Chapter 1: Executive Summary & Platform Overview...")
    story.extend(build_chapter1())

    print("[Compiler] Building Chapter 2: Development Chronology & Developer Contributions...")
    story.extend(build_chapter2())

    print("[Compiler] Building Chapter 3: System Architecture & Technology Stack...")
    story.extend(build_chapter3())

    print("[Compiler] Building Chapter 4: Security, Authentication & Multi-User Isolation...")
    story.extend(build_chapter4())

    print("[Compiler] Building Chapter 5: Family Office & Multi-Member Profiles...")
    story.extend(build_chapter5())

    print("[Compiler] Building Chapter 6: Liquid Assets Subsystems Deep Dive...")
    story.extend(build_chapter6())

    print("[Compiler] Building Chapter 7: Non-Liquid Assets: Real Estate Subsystem...")
    story.extend(build_chapter7())

    print("[Compiler] Building Chapter 8: Liabilities, Loans & Debt Management...")
    story.extend(build_chapter8())

    print("[Compiler] Building Chapter 9: Protection & Insurance Subsystem...")
    story.extend(build_chapter9())

    print("[Compiler] Building Chapter 10: Actuarial Retirement Intelligence Engine v2.0...")
    story.extend(build_chapter10())

    print("[Compiler] Building Chapter 11: Comprehensive Financial Health Score (FinScore)...")
    story.extend(build_chapter11())

    print("[Compiler] Building Chapter 12: Child Higher Education Financial Forecasting...")
    story.extend(build_chapter12())

    print("[Compiler] Building Chapter 13: Master Tax Aggregation & Statutory Compliance...")
    story.extend(build_chapter13())

    print("[Compiler] Building Chapter 14: Data Governance, Cloud Sync, Backup & Schemas...")
    story.extend(build_chapter14())

    print(f"[Compiler] Total flowable elements in story: {len(story)}")
    print("[Compiler] Rendering PDF via NumberedCanvas...")

    doc.build(story, canvasmaker=NumberedCanvas)

    elapsed = time.time() - start_time
    file_size_kb = os.path.getsize(output_filename) / 1024
    print(f"[Compiler] SUCCESS! Master manual compiled in {elapsed:.2f} seconds.")
    print(f"[Compiler] Output file: {output_filename} ({file_size_kb:.1f} KB)")
    return output_filename

if __name__ == "__main__":
    compile_master_manual()
