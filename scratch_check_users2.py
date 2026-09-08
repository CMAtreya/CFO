import sqlite3
import os
import json

app_data = os.environ.get('APPDATA', '')
users_dir = os.path.join(app_data, 'MyCFO', 'users')
reg_path = os.path.join(app_data, 'MyCFO', 'registry.db')

reg_conn = sqlite3.connect(reg_path)
reg_cur = reg_conn.cursor()
reg_cur.execute("SELECT id, username FROM users")
user_map = dict(reg_cur.fetchall())

for u_id in os.listdir(users_dir):
    uname = user_map.get(u_id, u_id)
    db_file = os.path.join(users_dir, u_id, 'mycfo.db')
    if os.path.exists(db_file):
        conn = sqlite3.connect(db_file)
        c = conn.cursor()
        c.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = [t[0] for t in c.fetchall()]
        owners = []
        if 'owners' in tables:
            c.execute("SELECT * FROM owners")
            owners = c.fetchall()
        print(f"Username: {uname} | Folder: {u_id} | Owners: {owners}")
        if 'app_settings' in tables:
            c.execute("SELECT key, value FROM app_settings WHERE key LIKE '%retire%' OR key LIKE '%assump%' OR key LIKE '%income%' OR key LIKE '%expense%' OR key LIKE '%event%'")
            for k, v in c.fetchall():
                print(f"   [{k}]: {v}")
