import json

log_path = r"C:\Users\CHINMAYA M\.gemini\antigravity-ide\brain\9205ccfb-3145-4513-8f18-16e25e354e40\.system_generated\logs\transcript.jsonl"

with open(log_path, 'r', encoding='utf-8') as f:
    for line in f:
        try:
            data = json.loads(line)
            source = data.get("source")
            # We want to check if it's user input
            if source == "USER_EXPLICIT" or data.get("type") == "USER_INPUT":
                print(f"Step {data.get('step_index')} [{data.get('type')}]:")
                print(data.get("content"))
                print("-" * 50)
        except Exception as e:
            pass
