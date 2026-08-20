# ☁️ Cumulus Atelier

> 하늘 현상을 컴퓨터 그래픽스로 **직접 만지며 배우는** 인터랙티브 학습 사이트.
> 절차적 노이즈(Perlin / FBM / Worley)와 레이마칭으로 실시간 구름을 생성하고,
> AI가 사진·문장을 분석해 **재현 파라미터**를 추천한다.

<!-- 명칭은 여기 한 줄만 바꾸면 됨: Cumulus / Cirrus / Stratus / Nimbus + Atelier -->

---

## 📖 서비스 소개
<!-- 완성 시 채움 -->
- **목적**: (예) 수학을 몰라도 슬라이더로 절차적 구름 생성 원리를 체감하는 학습·평가 사이트
- **타겟 사용자**: 컴퓨터 그래픽스·하늘 현상에 관심 있는 일반인 및 학습자
- **핵심 가치**: 설명 → 인터랙티브 데모 → 확인 문제 → AI 재현, 한 흐름으로 학습

## 🗂 페이지 구성 (3섹션 이상 · 네비게이션 이동)
| 페이지 | 내용 | 상태 |
|---|---|---|
| `index.html` (홈) | 소개 + 전체 네비게이션 | ⬜ |
| `cloud-2d.html` | 2D 노이즈 랩 (Perlin → FBM → Worley → 합성) | ✅ 원본 존재 |
| `cloud-3d.html` | 3D 볼류메트릭 랩 (레이마칭 + 빛 투과) | ✅ 원본 존재 |
| `quiz.html` | 확인 문제 (학습·평가 정체성) | ⬜ |
| `ai.html` | AI 분석기 (사진 / 문장 → 재현 파라미터) | ⬜ |

## 🤖 AI 기능 (입력 → 출력 → 실패 처리)
### A. 하늘 사진 분석기
- **입력**: 하늘 사진 (이미지 업로드)
- **출력**: 구름 유형 + 추천 슬라이더 값(JSON) → 3D 랩이 그 값으로 재현
- **실패 처리**: 빈 입력 / 하늘이 아닌 사진 / API 오류(4xx·5xx) / 타임아웃 안내

### B. 자연어 → 파라미터
- **입력**: 텍스트 (예: "노을 지는 저녁의 뭉게구름")
- **출력**: 슬라이더 값 세트(JSON) → 즉시 렌더
- **실패 처리**: A와 동일 파이프라인 공유

> A와 B는 **입력 형태만 다르고 출력(구조화 JSON)이 같아** 백엔드 함수를 공유한다.

## 🛠 기술 스택
- **프론트엔드**: 순수 HTML / CSS / JavaScript (ES Modules), WebGL, three.js r128 (CDN)
- **백엔드**: Vercel Serverless Functions (Python, `api/`)
- **AI API**: (Anthropic Claude / OpenAI 중 확정 후 기입)
- **배포**: GitHub + Vercel

## 📁 프로젝트 구조
```
/
├── index.html
├── cloud-2d.html
├── cloud-3d.html
├── quiz.html
├── ai.html
├── css/
│   ├── base.css          # 공유 토큰·타이포·컴포넌트
│   └── themes.css         # 섹션별 테마 변수 오버라이드
├── js/
│   ├── noise.js           # Perlin / FBM / Worley
│   ├── raymarch.js        # 셰이더·렌더 코어
│   ├── ui.js              # 슬라이더 바인딩·상태
│   └── api.js             # 서버리스 fetch 호출
├── api/
│   └── analyze.py         # AI 중계 서버리스 함수
├── requirements.txt
├── .gitignore             # .env 반드시 포함
└── README.md
```

## 🚀 실행 방법 (로컬)
<!-- 개발 진행하며 정확히 채움 -->
```bash
npm i -g vercel      # Vercel CLI
vercel dev           # 로컬에서 프론트 + api/ 함께 실행
# → http://localhost:3000
```

## 🔑 환경 변수
| 변수명 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | AI API 인증 키 (코드·README·스크린샷에 **절대 노출 금지**) |

- **로컬**: 루트에 `.env` 파일 생성 후 키 기입 → `.gitignore`에 `.env` 포함 필수
- **배포**: Vercel 대시보드 → Project → Settings → Environment Variables 에 등록
- 키 유출 의심 시: 즉시 폐기·재발급하고 노출된 커밋 이력 정리

## ☁️ 배포
- GitHub 저장소를 Vercel에 연동 → push 시 자동 배포
- **배포 URL**: (배포 후 기입)

## 📸 증빙 스크린샷
<!-- 완성 후 첨부 -->
- 데스크톱 / 모바일 / AI 기능 동작 장면
- AI 코딩 도구 사용 로그

---
<!-- 제출 체크리스트
[ ] 3섹션 이상 + 네비게이션
[ ] 반응형 (모바일 확인)
[ ] AI API 기능 1개 이상 (입력→출력)
[ ] 실패 처리 1개 이상
[ ] api/ Python 서버리스
[ ] 환경변수로 키 관리
[ ] 배포 URL 재현 가능
-->
