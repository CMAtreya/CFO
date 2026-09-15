import os

print("=== SEARCHING FOR STATIC / SAMPLE STOCKS AND ASSET ARRAYS IN SRC & ELECTRON ===")

keywords = [
    'sample', 'mock', 'dummy', 'initial_stocks', 'initialstocks',
    'defaultstocks', 'samplestocks', 'stocks_data', 'stocksdata',
    'stocks = [', 'stocks:[', '"stocks": [', "'stocks': [",
    'default_family_members', 'restoreallfamilymembers',
    'tcs', 'reliance', 'infy', 'hdfcbank'
]

for root, dirs, files in os.walk('.'):
    if any(x in root for x in ['node_modules', '.git', '.gemini', 'release', 'dist', 'scratch']):
        continue
    for file in files:
        if file.endswith(('.js', '.jsx', '.ts', '.tsx', '.json', '.html')):
            path = os.path.join(root, file)
            try:
                with open(path, 'r', encoding='utf-8', errors='ignore') as f:
                    content = f.read()
                
                for kw in keywords:
                    idx = 0
                    while True:
                        pos = content.lower().find(kw, idx)
                        if pos == -1:
                            break
                        snippet = content[max(0, pos - 40):min(len(content), pos + 120)].replace('\n', ' ')
                        print(f"[{path}] Keyword '{kw}': ...{snippet}...")
                        idx = pos + len(kw) + 1
            except Exception as e:
                pass
