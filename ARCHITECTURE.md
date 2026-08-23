# 🧩 JS 구조 & 최적화 가이드 (하늘 실험실 · Sky Atelier)

> ⚠️ **이 문서의 성격 — "현재 구현 설명"이 아니라 "현재 상태 + 향후 모듈화 설계안"입니다.**
>
> **현재 구현 상태 (실제):**
> - 페이지별 데모 스크립트는 아직 **각 HTML 내부 인라인 스크립트 + 전역 함수** 중심이다.
> - 공용화는 **일부만** 적용됨 — `js/core/noise.js`(3D·슬라이스 데모에서 공용), `js/api.js`(AI 루프)만 파일로 분리했고, `js/api.js`는 완전 독립 모듈이 아니라 **3D 페이지의 전역 인터페이스(`updateGLControls` 등)에 의존**한다.
> - `cloud-noise-lab.html`(2D 랩)은 교육 설명용으로 **Perlin/FBM을 페이지 내부에 독립 구현**한다(공용 `noise.js`와 별개).
> - 즉 현재 구조는 **"기능 우선 구현 후 공용 코어를 점진 분리하는 하이브리드"** 단계다.
>
> **아래 2장의 ES Modules 구조는 "목표 설계안(향후 계획)"이며, 아직 전면 적용되지 않았다.**

이 문서는 **"JS가 비대해지는 것"을 막기 위한 두 축** — ① 기능 모듈화, ② 성능 최적화 — 의 방향을 정리한다.
멀티 페이지 + 공유 CSS/JS 구조에서는 **파일을 나누는 것이 지향점**이다.

---

## 1. 왜 나누는가 (문제 정의)

한 파일에 노이즈 함수, 셰이더, 슬라이더 핸들러, fetch 호출이 뒤섞이면:
- 어디를 고쳐야 할지 찾기 어렵다 (검색 비용 ↑)
- 전역 변수가 서로 충돌한다 (`SEED`, `state`가 파일마다 다른 의미)
- 2D 랩과 3D 랩이 코드를 공유하지 못하고 복붙된다
- 무거운 캔버스가 안 보이는데도 계속 돈다 (성능 ↓)

→ 해법은 **관심사 분리(모듈) + 상태-렌더 분리 + 게으른 실행** 세 가지.

---

## 2. 모듈 구조 (ES Modules) — 🎯 목표 설계안 (향후 계획)

> 아래는 아직 전면 적용된 구조가 **아니라**, 리팩터링 방향이다. 현재는 `noise.js`·`api.js`만 부분 분리된 상태.

바닐라 JS도 `<script type="module">`로 `import` / `export`를 네이티브 지원한다.
**이것은 프레임워크가 아니라 JS 표준**이므로 미션의 "React/Vue 금지" 제약에 걸리지 않는다.

```
js/
├── noise.js      # 순수 함수: perlin, fbm, worley (상태 없음)
├── raymarch.js   # 렌더 코어: 셰이더 컴파일, 프레임 렌더
├── state.js      # 파라미터 상태 객체 하나 (single source of truth)
├── ui.js         # 슬라이더 → state 업데이트, DOM 바인딩
├── api.js        # 서버리스 fetch (AI 기능 A·B 공유)
└── app.js        # 페이지별 진입점: 위 모듈을 조립
```

각 HTML은 자기 진입점만 부른다:
```html
<script type="module" src="./js/app.js"></script>
```

### 모듈별 책임 (한 줄 원칙)
| 모듈 | 책임 | 하지 말 것 |
|---|---|---|
| `noise.js` | 좌표 → 값 계산 | DOM·캔버스 접근 금지 (순수 함수 유지) |
| `raymarch.js` | state 읽어서 그림 | 슬라이더 이벤트 직접 처리 금지 |
| `state.js` | 파라미터 보관 | 렌더·fetch 로직 금지 |
| `ui.js` | 입력 → state 갱신 | 픽셀 계산 금지 |
| `api.js` | 서버 통신 | UI 메시지 표시는 호출부에 위임 |

---

## 3. 상태 ↔ 렌더 분리 패턴

슬라이더가 렌더 함수를 직접 부르게 하지 말고, **가운데 상태 객체**를 둔다.
핸드오프의 "렌더링 코어를 플랫폼 독립 코어로 분리" 원칙을 실제로 구현하는 부분.

```js
// state.js
export const state = {
  coverage: 0.5, octaves: 5, sunAzimuth: 45,
  density: 1.0, wind: 0.1, /* ... */
  dirty: true,          // 값이 바뀌면 true → 다음 프레임에 한 번만 렌더
};

// ui.js
slider.addEventListener('input', e => {
  state.coverage = +e.target.value;
  state.dirty = true;    // 렌더 트리거는 이 플래그 하나로
});

// raymarch.js — render-on-demand
function loop() {
  if (state.dirty) { render(state); state.dirty = false; }
  requestAnimationFrame(loop);
}
```

**효과**: 바람 애니메이션이 없는 정지 구름은 슬라이더를 만질 때만 다시 그린다.
정지 상태의 GPU 부하가 사실상 0이 된다. (바람이 켜지면 `dirty`를 매 프레임 true로.)

---

## 4. 성능 최적화 규칙

### 4-1. 안 보이면 멈춘다 (가장 큰 효과)
멀티 페이지라 페이지마다 캔버스가 하나뿐이지만, 탭 전환/스크롤 이탈 시에도 낭비를 막는다.
```js
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;      // 탭이 백그라운드면 렌더 중지
});
```
같은 페이지 안에서 여러 캔버스를 쓸 경우 `IntersectionObserver`로 화면 밖 캔버스의
`requestAnimationFrame`을 멈춘다.

### 4-2. 슬라이더 디바운스
드래그 한 번에 이벤트가 초당 수십 번 터진다. 무거운 재렌더를 매번 하면 버벅인다.
`dirty` 플래그 방식(3절)이 이미 디바운스 역할을 한다 — 이벤트는 플래그만 켜고,
실제 렌더는 프레임당 한 번만 실행되므로 중복 렌더가 자동으로 합쳐진다.

### 4-3. 모바일 가드
```js
const isMobile = window.matchMedia('(max-width: 768px)').matches;
const dpr   = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2);
const steps = isMobile ? 28 : 64;   // 레이마칭 걸음수 (핸드오프 권장 24~32)
```
저해상도로 렌더 후 CSS로 업스케일하면 체감 화질 손해 없이 부담이 크게 준다.

### 4-4. GLSL 루프 상한 유지
WebGL1(ES 1.00) 호환을 위해 셰이더 루프 상한은 상수여야 한다 (`i<128`, `j<6`).
`uSteps`로 실제 걸음수를 조절하되 `for` 상한 자체는 상수로 두는 현재 패턴을 유지한다.

### 4-5. AI 입력 이미지 축소
서버리스 함수는 실행 시간 제한(약 10초)이 있다. 비전 모델에 원본 사진을 그대로 보내면
느려지므로 **프론트에서 리사이즈(긴 변 ~1024px) 후 전송**한다.

---

## 5. 멀티 페이지에서 공유 코드 다루기

페이지가 나뉘어도 `js/` 모듈은 그대로 재사용된다.
- `noise.js`, `raymarch.js`, `api.js` 는 2D·3D·AI 페이지가 **공유**
- 페이지별 차이는 `app.js`(진입점)에서만 조립
- CSS도 동일 원리: `base.css`(공유) + `themes.css`(섹션별 `[data-theme]` 오버라이드)

```html
<!-- 각 페이지 <body data-theme="graphics"> 처럼 테마만 지정 -->
<link rel="stylesheet" href="./css/base.css">
<link rel="stylesheet" href="./css/themes.css">
```

이렇게 하면 "세 스타일(학습·구름·그래픽스)을 합친다"가
**하나의 디자인 시스템 안에서 섹션마다 색만 바뀐다**로 정리된다.

---

## 6. 체크리스트

- [ ] 전역 변수 없음 — 모든 공유 상태는 `state.js` 하나로
- [ ] `noise.js` 는 DOM을 모른다 (순수 함수)
- [ ] 렌더는 `dirty` 플래그 기반 on-demand
- [ ] 백그라운드/화면 밖에서 `requestAnimationFrame` 정지
- [ ] 모바일 dpr·steps 가드 적용
- [ ] AI 이미지 전송 전 리사이즈
- [ ] 2D·3D·AI 가 `noise.js`/`api.js` 를 복붙 없이 공유
