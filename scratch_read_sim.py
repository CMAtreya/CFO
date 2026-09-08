import sqlite3
import os
import json
import math

app_data = os.environ.get('APPDATA', '')
users_dir = os.path.join(app_data, 'MyCFO', 'users')
reg_path = os.path.join(app_data, 'MyCFO', 'registry.db')

u_id = 'user_8c000553024c4d54ac549be7'
db_file = os.path.join(users_dir, u_id, 'mycfo.db')

conn = sqlite3.connect(db_file)
c = conn.cursor()

c.execute("SELECT key, value FROM app_settings WHERE key = 'retirement_simulation_results'")
row = c.fetchone()
if row:
    data = json.loads(row[1])
    print("SAVED SIMULATION RESULTS FOR JOHN:")
    print(json.dumps(data, indent=2))
else:
    print("No saved simulation results in DB.")
