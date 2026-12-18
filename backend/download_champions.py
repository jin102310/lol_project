import json
import os
import ssl
import urllib.request
import certifi

# 현재 위치가 ...\lol_project\backend 이므로 상위 폴더의 frontend/public/champions로 지정
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SAVE_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "frontend", "public", "champions"))
os.makedirs(SAVE_DIR, exist_ok=True)

SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=15) as res:
        return json.loads(res.read().decode("utf-8"))


def download_file(url: str, dest_path: str):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=15) as res:
        with open(dest_path, "wb") as f:
            f.write(res.read())


versions = fetch_json("https://ddragon.leagueoflegends.com/api/versions.json")
latest_version = versions[0]
print(f"최신 버전 확인: {latest_version}")
print(f"저장 경로: {SAVE_DIR}")

champ_json_url = f"https://ddragon.leagueoflegends.com/cdn/{latest_version}/data/ko_KR/champion.json"
champ_data = fetch_json(champ_json_url)["data"]

print(f"총 {len(champ_data)}명 챔피언 초상화 다운로드 시작...")

for champ_key, info in champ_data.items():
    img_url = f"https://ddragon.leagueoflegends.com/cdn/{latest_version}/img/champion/{champ_key}.png"
    save_path = os.path.join(SAVE_DIR, f"{champ_key}.png")

    if os.path.exists(save_path):
        continue

    try:
        download_file(img_url, save_path)
        print(f"[완료] {info['name']} -> {champ_key}.png")
    except Exception as e:
        print(f"[실패] {champ_key}: {e}")

print("전체 다운로드 완료!")