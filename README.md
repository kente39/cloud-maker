# ☁️ 하늘 실험실 (Sky Atelier)

> 하늘이 컴퓨터 그래픽스로 **어떻게 만들어지는지** 직접 만지며 배우는 인터랙티브 학습 사이트.
> 절차적 노이즈(Perlin / FBM / Worley)와 레이마칭으로 실시간 구름을 생성하고,
> 문장을 적으면 **AI가 구름 유형을 분석해 재현 파라미터를 추천**한다.

**배포 URL:** https://cloud-maker-myzs.vercel.app
**저장소:** https://github.com/kente39/cloud-maker

---

## 📖 서비스 소개

- **목적:** 수학 공식을 몰라도 슬라이더로 절차적 구름 생성 원리(노이즈 → FBM → 레이마칭)를 체감하고, 확인 문제로 점검하는 학습·평가 사이트.
- **타겟 사용자:** 컴퓨터 그래픽스·하늘 현상에 관심 있는 일반인 및 학습자.
- **핵심 흐름:** 개념 설명 → 인터랙티브 데모 → AI 생성 → 확인 문제.

### 🌅 시간대 컨셉
네 페이지가 **하루의 흐름**으로 이어진다. 사이트를 훑는 여정이 곧 하루가 흘러가는 여정이 되도록 팔레트를 시간대별로 나눴다.

| 페이지 | 시간대 | 팔레트 |
|---|---|---|
| 홈 (허브) | 아침 | 밝은 하늘색 |
| 2D 노이즈 | 정오 | 채도 높은 파랑 |
| 3D 구름·AI | 노을 | 자두빛 + 코랄 |
| 확인 문제 | 밤 | 밤하늘 + 골드 |

## 🗂 페이지 구성 (4페이지 · 상단 네비게이션으로 이동)

| 파일 | 내용 |
|---|---|
| `index.html` | 홈 허브. "하루의 여정" 태양 궤도로 각 페이지 진입 |
| `cloud-noise-lab.html` | 2D 노이즈 랩 (Perlin → FBM → Worley → 합성, 슬라이더 체험) |
| `cloud-3d-lab.html` | 3D 볼류메트릭 랩 (레이마칭 + 도메인 워핑) + **AI 구름 생성** |
| `quiz.html` | 확인 문제 5문항 (보기 순서 무작위, 즉시 채점·해설) |

## 🤖 AI 기능 — 자연어 → 구름 파라미터 (입력 → 출력 → 실패 처리)

3D 페이지의 "AI로 구름 부르기"에 하늘 풍경을 문장으로 적으면:

- **입력:** 텍스트 (예: `노을 지는 저녁의 뭉게구름`)
- **처리:** `POST /api/analyze` → 서버리스 함수가 환경변수의 API 키로 Claude 호출
- **출력:** 구름 유형 + 슬라이더 값 세트(JSON) → 각 슬라이더에 매핑 → 실시간 3D 구름이 즉시 바뀜
- **실패 처리 4종:**
  1. 빈 입력 → 안내
  2. 타임아웃(12초, AbortController) → 안내
  3. 서버 상태코드별 안내 — <code>400</code>(빈 입력 등 사용자 오류) · <code>500</code>(서버/환경변수 문제) · <code>502</code>(AI 응답 형식·API 오류)
  4. 서버 연결 실패 → 안내

**출력 스키마(10개 필드):** `cloudType`, `coverage`, `density`, `softness`, `altitude`, `turbulence`, `sunAzimuth`, `sunAltitude`, `warmth`, `explanation`. 서버가 범위를 검증·보정(`sanitize`)해 프론트는 항상 안전한 값만 받는다.

| 필드 | 타입 | 범위 | 의미 |
|---|---|---|---|
| `cloudType` | string | clear·cirrus·stratus·altostratus·cumulus·nimbostratus·cumulonimbus | 구름 유형(표시 라벨) |
| `coverage` | number | 0.0 ~ 1.0 | 하늘을 덮는 정도 |
| `density` | number | 0.0 ~ 1.0 | 짙기(불투명도) |
| `softness` | number | 0.0 ~ 1.0 | 가장자리 부드러움 |
| `altitude` | number | 0.0 ~ 1.0 | 구름 높이(결의 굵기·늘어짐) |
| `turbulence` | number | 0.0 ~ 1.0 | 결의 뒤엉킴(도메인 워핑 세기) |
| `sunAzimuth` | number | 0 ~ 360 | 태양 방위각(도) |
| `sunAltitude` | number | 0.0 ~ 1.0 | 태양 높이 |
| `warmth` | number | 0.0 ~ 1.0 | 빛의 따뜻함 |
| `explanation` | string | — | 한국어 한 문장 설명 |

## 🛠 기술 스택

- **프론트엔드:** 순수 HTML / CSS / JavaScript (프레임워크 없음), WebGL, three.js r128 (CDN)
- **백엔드:** Vercel Serverless Functions (Python, `api/`)
- **AI:** Anthropic Claude API (`claude-haiku-4-5`)
- **배포:** GitHub + Vercel

## 📁 프로젝트 구조

```
/
├── index.html              # 홈 허브
├── cloud-noise-lab.html    # 2D 노이즈 랩
├── cloud-3d-lab.html       # 3D 구름 랩 + AI
├── quiz.html               # 확인 문제
├── js/
│   ├── core/
│   │   └── noise.js         # 노이즈 원시함수. 현재 3D/슬라이스 데모에서 공용 사용 (2D 랩은 교육용 독립 구현)
│   └── api.js               # AI 요청/응답 처리. 현재 3D 페이지의 전역 UI 갱신 함수에 의존
├── api/
│   └── analyze.py           # AI 중계 서버리스 함수 (Python)
├── requirements.txt         # anthropic
├── vercel.json              # 정적 + 파이썬 함수 라우팅
├── package.json
├── .python-version          # 3.12 (배포 파이썬 버전 고정)
├── .gitignore               # .env 등 제외
├── README.md
└── ARCHITECTURE.md          # JS 모듈화·최적화 설계 노트
```

## 🚀 로컬 실행

> 파이썬 함수를 로컬에서 돌리려면 **파이썬 3.12+** 와 **Node 20+** 가 필요하다.

```bash
npm i -g vercel        # Vercel CLI
vercel dev             # 프론트 + api/ 함께 실행
# → http://localhost:3000
```

로컬에서 AI 기능을 쓰려면 프로젝트 루트에 `.env` 를 만들고 키를 넣는다(아래 참고). `.env` 는 `.gitignore` 로 제외되어 커밋되지 않는다.

## 🔑 환경 변수

| 변수명 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 인증 키. 코드·저장소·스크린샷에 **절대 노출 금지** |

- **로컬:** 루트 `.env` 에 `ANTHROPIC_API_KEY=...` 한 줄
- **배포:** Vercel → Project → Settings → Environment Variables 에 등록 후 재배포
- 키는 프론트엔드에 두지 않고 **서버리스 함수에서만** 환경변수로 읽는다. 이것이 `api/analyze.py` 가 존재하는 이유다.
- 키 유출이 의심되면 즉시 콘솔에서 폐기·재발급한다.

## ☁️ 배포

- GitHub 저장소를 Vercel에 연동 → push 시 자동 배포.
- `vercel.json` 이 자동 감지를 끄고 **정적 파일 서빙 + `/api/analyze` 파이썬 함수**를 명시한다.
- `.python-version` 으로 배포 파이썬을 3.12로 고정한다.

## 📸 스크린샷

### 데스크톱
| 홈 | 2D 노이즈 | 3D 구름 |
|---|---|---|
| ![홈](screenshots/01_home.png) | ![2D](screenshots/02_2d.png) | ![3D](screenshots/03_3d.png) |

**AI 생성 (문장 → 구름)**
| 예시 1 | 예시 2 |
|---|---|
| ![AI 예시1](screenshots/04_ai_1.png) | ![AI 예시2](screenshots/04_ai_2.png) |

| 확인 문제 | 실패 처리 |
|---|---|
| ![퀴즈](screenshots/05_quiz.png) | ![실패 처리](screenshots/06_fail.png) |

### 모바일 (반응형)
| 홈 | 3D·AI | 확인 문제 |
|---|---|---|
| ![모바일 홈](screenshots/mobile_home.png) | ![모바일 3D](screenshots/mobile_3d.png) | ![모바일 퀴즈](screenshots/mobile_quiz.png) |

### 저장소 구조
![GitHub 폴더 구조](screenshots/github_structure.png)

## ⚡ 응답 지연 개선 전략 (성능·비용)

AI API 호출은 네트워크·모델 추론 시간 때문에 지연이 생길 수 있다. 이를 줄이기 위한 전략을 **이미 적용한 것**과 **추후 도입 가능한 것**으로 나눠 정리한다.

### 이미 적용됨
- **경량 모델 선택:** 이 작업은 "문장 → 파라미터"라는 단순 추출이라, 가장 빠르고 저렴한 등급인 `claude-haiku-4-5` 를 사용한다(상위 모델 대비 응답이 빠름).
- **출력 토큰 제한:** `max_tokens` 를 작게(=JSON 한 덩어리) 잡아 생성 시간을 줄인다.
- **입력 경량화:** 이미지 대신 텍스트 입력을 채택해 업로드·전처리 지연을 없앤다. 입력은 500자로 컷오프해 과도한 프롬프트를 방지한다.
- **프론트 타임아웃:** `AbortController` 로 12초 초과 시 사용자에게 즉시 안내(무한 대기 방지).

### 추후 도입 가능
- **프론트 캐시:** 동일 입력 문장 → 결과를 메모리(또는 localStorage)에 캐싱해 재요청 시 즉시 응답. 예시 칩처럼 반복되는 입력에 효과적.
- **서버 캐시:** 서버리스 함수 앞단에 입력 해시 기반 캐시(예: KV 스토어)를 두어 동일 요청의 모델 호출 자체를 생략.
- **모델 경량화 옵션:** 품질보다 속도가 중요할 때 더 작은 모델로 스위치하는 설정 노출.
- **응답 요약/스트리밍:** 필요한 필드만 반환하도록 스키마를 더 압축하거나, 스트리밍으로 첫 응답 체감 속도를 높임.
- **요청 잠금:** 요청 중 버튼 비활성화(중복 호출 방지)로 불필요한 지연·비용 제거.

## 🐞 Known Issues / 개선 예정

정직하게 현재 한계와 개선 방향을 남긴다.

- **3D 페이지 PC 최초 로딩 지연:** WebGL 레이마칭 특성상, 특히 PC의 큰 캔버스에서 최초 셰이더 초기화·첫 렌더 비용이 커질 수 있다. 정상 동작하지만, 추후 **DPR 상한·초기 저해상도 렌더링**으로 체감 로딩을 줄일 계획.
- **모바일 정보량:** 학습용 설명과 실습 요소를 함께 담아, 모바일에서 한 화면 정보량이 많다. **접기형(details) 요약 UI**와 설명/실습 영역 분리로 가독성을 개선할 계획.
- **구조:** 완전 모듈화가 아닌 **기능 우선 하이브리드**(공용 `noise.js`·`api.js`만 분리, 나머지는 인라인+전역). 추후 ES Modules로 점진 분리 예정. (자세히는 `ARCHITECTURE.md`)

## 🔭 추후 확장

- **하늘 사진 분석기(기능 A):** 사진 업로드 → 비전 모델이 유형·파라미터 추정. 텍스트 입력(기능 B)과 백엔드를 공유하도록 설계됨.
- **사실적 구름 패턴:** 층적운의 규칙적 이랑(파상운) 등은 방향성 주기 함수 + 노이즈 조합이 필요. 현재는 절차적 근사에 집중.
- **성능:** 화면 밖 캔버스 지연 초기화(IntersectionObserver)로 부하 감소 — `ARCHITECTURE.md` 참고.

## 📝 구현 노트

JS 모듈화·성능 최적화(순수 함수 분리, 상태-렌더 분리, render-on-demand 등) 상세는 [`ARCHITECTURE.md`](./ARCHITECTURE.md) 참고.
