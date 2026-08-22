# api/analyze.py
# ─────────────────────────────────────────────────────────────
# 하늘 묘사(자연어)  →  절차적 구름 파라미터(JSON) 변환 함수
#
# 프론트가 POST /api/analyze 로 {"text": "노을 지는 뭉게구름"} 을 보내면
# AI가 슬라이더 값 세트(JSON)를 돌려준다. 프론트는 그 값을 3D 랩 슬라이더에 꽂는다.
#
# 이 파일이 존재하는 이유: API 키를 브라우저에 노출하지 않기 위해서.
# 키는 오직 이 서버 쪽 환경변수에서만 읽는다.
# ─────────────────────────────────────────────────────────────

from http.server import BaseHTTPRequestHandler
import json
import os
import sys

import anthropic


# ── 출력 스키마 정의 ──────────────────────────────────────────
# cloudType 은 반드시 이 목록 안의 값이어야 한다.
ALLOWED_TYPES = [
    "clear", "cirrus", "stratus", "altostratus",
    "cumulus", "nimbostratus", "cumulonimbus",
]

# 키가 빠지거나 범위를 벗어났을 때 채워 넣을 안전한 기본값.
# (AI 출력은 항상 못 믿는다는 전제 — 없는 값은 여기서 메운다.)
DEFAULTS = {
    "cloudType":  "cumulus",
    "coverage":   0.5,
    "density":    0.6,
    "softness":   0.4,
    "altitude":   0.3,
    "turbulence": 0.4,   # → 3D 랩의 uWarp(워핑 세기)로 매핑
    "sunAzimuth": 225,
    "sunAltitude": 0.6,
    "warmth":     0.6,
    "explanation": "",
}

# 0.0~1.0 범위로 강제할 키들
UNIT_KEYS = [
    "coverage", "density", "softness",
    "altitude", "turbulence", "sunAltitude", "warmth",
]

# AI에게 주는 지시문. "이 키만, 이 범위로, JSON 하나만" 이 핵심.
SYSTEM_PROMPT = """너는 하늘 묘사를 절차적 구름 렌더링 파라미터로 바꾸는 변환기다.
사용자의 하늘 묘사를 읽고 아래 키만 가진 JSON 객체 하나만 출력해라.
설명 문장·마크다운·코드펜스 금지. 오직 JSON 하나만.

키와 범위:
- cloudType: clear|cirrus|stratus|altostratus|cumulus|nimbostratus|cumulonimbus 중 하나
- coverage: 0.0~1.0 (하늘을 덮는 정도. 맑으면 0에 가깝게)
- density: 0.0~1.0 (짙기/불투명. 옅은 구름은 낮게)
- softness: 0.0~1.0 (가장자리 부드러움. 뭉게구름 낮게, 안개층 높게)
- altitude: 0.0~1.0 (구름 높이. 권운 높게, 층운 낮게)
- turbulence: 0.0~1.0 (결의 뒤엉킴/비정형. 폭풍운 높게)
- sunAzimuth: 0~360 사이 정수 (태양 방위각)
- sunAltitude: 0.0~1.0 (태양 높이. 저녁·노을은 낮게)
- warmth: 0.0~1.0 (빛의 따뜻함. 노을 높게, 한낮·흐림 낮게)
- explanation: 한국어 한 문장 (왜 이렇게 정했는지 짧게)

cloudType 과 숫자들이 서로 모순되지 않게 하라.
예) clear면 coverage는 0.05 근처, nimbostratus면 density 높고 warmth 낮게."""


# ── 검증·보정 도우미 ─────────────────────────────────────────
def clamp(value, low, high, fallback):
    """숫자로 바꾼 뒤 [low, high]로 자른다. 변환 실패하면 fallback."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return fallback
    return max(low, min(high, v))


def sanitize(raw):
    """AI가 준 dict를 스키마에 맞게 검증·보정한 '깨끗한' dict로 만든다.
    없는 키는 기본값으로, 범위 밖 숫자는 잘라서 — 프론트가 늘 안전한 값만 받게."""
    out = dict(DEFAULTS)  # 기본값에서 시작

    # cloudType: 허용 목록 안에 있을 때만 받아들임
    t = raw.get("cloudType")
    if isinstance(t, str) and t in ALLOWED_TYPES:
        out["cloudType"] = t

    # 0~1 값들: 범위로 자름
    for k in UNIT_KEYS:
        out[k] = round(clamp(raw.get(k), 0.0, 1.0, DEFAULTS[k]), 3)

    # 방위각: 0~360 정수
    out["sunAzimuth"] = int(clamp(raw.get("sunAzimuth"), 0, 360, DEFAULTS["sunAzimuth"]))

    # 설명: 문자열일 때만
    exp = raw.get("explanation")
    out["explanation"] = exp.strip() if isinstance(exp, str) else ""

    return out


# ── 요청 처리 ────────────────────────────────────────────────
class handler(BaseHTTPRequestHandler):

    def _send(self, status, payload):
        """상태코드 + JSON 본문을 한 번에 내보내는 공통 함수."""
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            # 1) 요청 본문 읽기 (바이트 스트림 → dict)
            length = int(self.headers.get("content-length", 0))
            raw_body = self.rfile.read(length) if length else b"{}"
            data = json.loads(raw_body)
            user_text = (data.get("text") or "").strip()

            # 2) 입력 검증 — 빈 입력이면 AI를 부르지 않고 400
            if not user_text:
                self._send(400, {"error": "empty_input"})
                return
            # 과금·악용 방지: 지나치게 긴 입력은 잘라냄
            if len(user_text) > 500:
                user_text = user_text[:500]

            # 3) API 키 — 코드가 아니라 환경변수에서만 (없으면 원인이 분명한 500)
            if not os.environ.get("ANTHROPIC_API_KEY"):
                self._send(500, {"error": "missing_api_key"})
                return
            client = anthropic.Anthropic()  # ANTHROPIC_API_KEY 를 환경변수에서 자동 로드

            # 4) AI 호출 — 단순 추출이라 빠르고 저렴한 Haiku
            #    (품질을 높이려면 model 을 "claude-sonnet-4-5" 로 교체)
            message = client.messages.create(
                model="claude-haiku-4-5",
                max_tokens=400,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user_text}],
            )
            reply = message.content[0].text

            # 5) 응답 파싱 — 혹시 모를 코드펜스 제거 후 JSON 파싱
            cleaned = reply.replace("```json", "").replace("```", "").strip()
            try:
                parsed = json.loads(cleaned)
            except json.JSONDecodeError:
                # AI가 JSON이 아닌 걸 뱉은 경우
                self._send(502, {"error": "bad_ai_format"})
                return

            # 6) 검증·보정 후 성공 응답
            self._send(200, sanitize(parsed))

        except anthropic.APIError as e:
            # Anthropic이 돌려준 실제 오류를 로그(Vercel Functions 로그)와 응답에 남긴다.
            # 예: 크레딧 부족, 모델 접근 불가 등 — 진짜 원인을 바로 알 수 있게.
            detail = getattr(e, "message", None) or str(e)
            print(f"[anthropic error] {detail}", file=sys.stderr)
            self._send(502, {"error": "ai_api_error", "detail": str(detail)[:300]})
            return
        except Exception as e:
            # 그 외 예외도 원인을 로그에 남기고 500 반환
            print(f"[server error] {repr(e)}", file=sys.stderr)
            self._send(500, {"error": "server_error"})
