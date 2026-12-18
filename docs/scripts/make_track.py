"""
產生書寫軌跡檔 shared/stroke-track.js（docs/scripts/make_track.py，2026-12-18 加，寫字第 3 版線上書寫的計分用）

什麼是軌跡：教育部每一筆除了「外形」（stroke-parts.js 的 s，用來畫字），還有「書寫軌跡」（寫這一筆時筆尖走過的幾個點）。
  程式判斷學生寫得對不對，是拿學生寫的每一筆和這些軌跡比（shared/handwriting.js；設計見 docs/plans/writing-v3.md）。
來源：和 stroke-parts.js 同一份，教育部《國字標準字體筆順學習網》經 g0v zh-stroke-data 轉成座標（每個字一個 json，每一筆有 outline、track）。
  教育部回信：維持原筆畫形狀與筆順的「軌跡比對」不算改作（docs/materials/stroke-data.md）。這裡只換座標格式，點的位置和順序不改。
做法：
  1. 字＝shared/stroke-parts.js 有的字（課本生字），筆畫檔從 g0v 下載到筆畫資料夾（和 make_ruler.py 共用同一個資料夾；已經有的不再下載）。
  2. 重複的筆畫照 make_ruler.py 的 load_strokes 拿掉（外框位置一樣的只留第一個；改那邊要一起改）。
  3. **檢查和 stroke-parts.js 一筆對一筆**：每一筆的外形照 make_ruler.py 的 stroke_path 轉成路徑，要和 stroke-parts.js 的 s 完全一樣，
     筆數、順序才保證一致（第幾筆、哪個部件的筆畫範圍 r1、r2 都靠這個）。對不上的字（g0v 改過資料）不收，印出來，要先重跑 make_ruler.py。
  4. 座標和 stroke-parts.js 一樣換成 0～512（除以 4、四捨五入），y 向下。
輸出格式：const STROKE_TRACK = {"字": "x y x y;x y x y x y;…"}，一筆一段、用 ; 分開，每一段是這一筆依序經過的點。
  網頁只透過 shared/strokes-api.js 的 Strokes.track(字) 讀（用到才下載，Strokes.loadTrack）。

需要：Python 3、curl
執行（在 repo 最上層）：python3 docs/scripts/make_track.py 筆畫資料夾
重新產生的時機：make_ruler.py 重新產生 stroke-parts.js 之後（例如新增課本）；執行完跑 node docs/scripts/bump.js（更新軌跡檔的版本號 TRACK_V）。
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

SP = 'shared/stroke-parts.js'
OUT = 'shared/stroke-track.js'
QU = 4   # 和 make_ruler.py 一樣：g0v 的 0～2048 換成 0～512

if len(sys.argv) < 2:
    sys.exit('用法：python3 docs/scripts/make_track.py 筆畫資料夾')
STROKE_DIR = sys.argv[1]


def fetch(chars):
    """把需要的筆畫檔下載到 STROKE_DIR（和 make_ruler.py 的 fetch_strokes 一樣；g0v 沒有的字留一個 .none 記號）"""
    os.makedirs(STROKE_DIR, exist_ok=True)
    def one(ch):
        p = os.path.join(STROKE_DIR, f'{ord(ch):x}.json')
        if os.path.exists(p) or os.path.exists(p + '.none'): return
        r = subprocess.run(['curl', '-sS', '-f', '-m', '60', '-o', p, f'https://raw.githubusercontent.com/g0v/zh-stroke-data/master/json/{ord(ch):x}.json'], capture_output=True)
        if r.returncode != 0:
            if os.path.exists(p): os.remove(p)
            if r.returncode == 22: open(p + '.none', 'w').close()
    with ThreadPoolExecutor(8) as ex: list(ex.map(one, chars))


def load(ch):
    """讀一個字的筆畫，拿掉重複的筆畫（和 make_ruler.py 的 load_strokes 一樣）"""
    p = os.path.join(STROKE_DIR, f'{ord(ch):x}.json')
    if not os.path.exists(p): return None
    seen, out = set(), []
    for s in json.load(open(p, encoding='utf-8')):
        xs = [q.get('x', q.get('end', {}).get('x')) for q in s['outline']]; ys = [q.get('y', q.get('end', {}).get('y')) for q in s['outline']]
        k = tuple(int(v // 8) for v in (min(xs), max(xs), min(ys), max(ys)))
        if k not in seen: seen.add(k); out.append(s)
    return out


def stroke_path(s_):
    """一筆的外形轉成路徑（和 make_ruler.py 的 stroke_path 一樣），用來和 stroke-parts.js 對照"""
    d, cx, cy = [], 0, 0
    q = lambda v: round(v / QU)
    for cmd in s_['outline']:
        if cmd['type'] == 'M':
            cx, cy = q(cmd['x']), q(cmd['y']); d.append(f"M{cx} {cy}")
        elif cmd['type'] == 'L':
            x, y = q(cmd['x']), q(cmd['y']); d.append(f"l{x - cx} {y - cy}"); cx, cy = x, y
        else:
            bx, by, ex, ey = q(cmd['begin']['x']), q(cmd['begin']['y']), q(cmd['end']['x']), q(cmd['end']['y'])
            d.append(f"q{bx - cx} {by - cy} {ex - cx} {ey - cy}"); cx, cy = ex, ey
    d.append('z')
    return ''.join(d).replace(' -', '-')


src = open(SP, encoding='utf-8').read()
data = json.loads(src[src.index('const STROKE_DATA = ') + len('const STROKE_DATA = '):].rstrip().rstrip(';'))
chars = sorted(data)
fetch(chars)

out, missing, bad = {}, [], []
for c in chars:
    st = load(c)
    if not st: missing.append(c); continue
    if len(st) != len(data[c]['s']) or any(stroke_path(s_) != d for s_, d in zip(st, data[c]['s'])): bad.append(c); continue
    if any(not s_.get('track') for s_ in st): bad.append(c); continue
    out[c] = ';'.join(' '.join(f"{round(p['x'] / QU)} {round(p['y'] / QU)}" for p in s_['track']) for s_ in st)

head = """/* =========================================================
   教育部書寫軌跡（自動產生，不要手改；重新產生：python3 docs/scripts/make_track.py 筆畫資料夾；網頁只透過 shared/strokes-api.js 的 Strokes.track 讀）
   每個字：每一筆寫的時候筆尖依序經過的點，座標 0～512、y 向下（和 stroke-parts.js 一樣），一筆一段用 ; 分開，點是「x y」。
   筆數、順序和 stroke-parts.js 的 s 一筆對一筆（產生時檢查過）。寫字第 3 版線上書寫計分用（shared/handwriting.js）。
   來源：教育部《國字標準字體筆順學習網》的筆畫，經 g0v zh-stroke-data 轉成座標；只換座標格式，點的位置和順序不改
   （授權與出處見 docs/materials/stroke-data.md）。
   ========================================================= */
"""
with open(OUT, 'w', encoding='utf-8') as f:
    f.write(head + 'const STROKE_TRACK = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(f'{OUT}：{len(out)} 個字（{os.path.getsize(OUT) / 1024:.0f} KB）')
if missing: print(f'g0v 沒有筆畫檔、不收（{len(missing)} 字）：{"".join(missing)}')
if bad: print(f'和 stroke-parts.js 對不上、不收（{len(bad)} 字，要先重跑 make_ruler.py）：{"".join(bad)}')
