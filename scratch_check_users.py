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
        print(f"\n==========================================")
        print(f"User: {uname} ({u_id})")
        print(f"==========================================")
        for t in tables:
            if t == 'sqlite_sequence': continue
            c.execute(f"SELECT COUNT(*) FROM [{t}]")
            cnt = c.fetchone()[0]
            if cnt > 0:
                print(f"  Table [{t}]: {cnt} rows")
                c.execute(f"SELECT * FROM [{t}] LIMIT 2")
                rows = c.fetchall()
                print(f"    Sample: {rows}")
