import os
import re

files_to_check = []
for root, dirs, files in os.walk('src'):
    for f in files:
        if f.endswith(('.jsx', '.js')) and '__tests__' not in root:
            files_to_check.append(os.path.join(root, f))

patterns = [
    r'vs Last Year',
    r'vs Last Month',
    r'vs last quarter',
    r'Chinmaya',
    r'Sunita',
    r'Aarav',
    r'Anita',
    r'Atreya',
    r'12\.4%',
    r'32\.4%',
    r'18\.5%',
    r'holdings in loss',
    r'holdings currently in loss'
]

for filepath in files_to_check:
    with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    for pat in patterns:
        for m in re.finditer(pat, content, re.IGNORECASE):
            start = max(0, m.start() - 30)
            end = min(len(content), m.end() + 50)
            print(f'[{filepath}] Found pattern "{pat}": ...{content[start:end].replace(chr(10), " ")}...')
