/* js/core/noise.js
 * ─────────────────────────────────────────────────────────────
 * 공용 CPU 노이즈 원시함수 (DOM 비의존 순수 함수).
 * "좌표를 넣으면 값이 나오는" 함수들 — 저장된 이미지 없이 즉석 계산한다.
 * 2D 슬라이스·식빵 데모 등 여러 페이지가 공유한다.
 * 클래식 스크립트로 먼저 로드되어 전역에 함수를 정의한다.
 * (페이지 분리 단계에서 ES 모듈 export/import 로 전환 예정)
 * ───────────────────────────────────────────────────────────── */

/* SEED
 * 기능: 모든 난수의 출발점. 같은 SEED면 언제나 같은 구름이 나온다(재현성).
 * 요건: 정수. 값을 바꾸면 전체 노이즈 패턴이 통째로 바뀐다. */
let SEED = 42;

/* fade(t) — 5차 페이드 곡선 6t⁵−15t⁴+10t³
 * 기능: 보간 계수를 매끄럽게 다듬어 격자 칸 경계의 '각진 이음새'를 없앤다.
 * 요건: t는 0~1(좌표의 소수부). 반환도 0~1이며, 양 끝(0·1)에서 1·2차 도함수가 0이라
 *       칸과 칸 사이 값이 부드럽게 이어진다.
 * @param {number} t 0~1
 * @returns {number} 0~1 (매끄럽게 재배치된 t) */
function fade(t){ return t*t*t*(t*(t*6-15)+10); }

/* lerp(a,b,t) — 선형 보간
 * 기능: a와 b 사이를 t 비율로 섞는다.
 * 요건: t=0이면 a, t=1이면 b. 보통 t는 0~1(벗어나면 외삽됨).
 * @returns {number} */
function lerp(a,b,t){ return a+(b-a)*t; }

/* hash3(x,y,z) — 격자점 → 결정론적 난수
 * 기능: 정수 격자 꼭짓점 하나를 0~1 난수로 바꾼다. 저장 없이 즉석 계산.
 * 요건: 정수 좌표에 쓰도록 설계(vnoise3가 칸의 8개 꼭짓점마다 호출).
 *       같은 (x,y,z,SEED)면 항상 같은 값 → 재현성의 근거.
 *       비트 연산이라 32비트 정수 처리에 의존(>>>0 으로 부호 제거).
 * @returns {number} 0 이상 1 미만 */
function hash3(x,y,z){
  let h=x*374761393+y*668265263+z*1274126177+SEED*971;
  h=(h^(h>>13))*1274126177; h=h^(h>>16);
  return ((h>>>0)%10000)/10000;
}

/* vnoise3(x,y,z) — 3D 값노이즈 (한 겹)
 * 기능: 연속적으로 매끄럽게 변하는 노이즈. 가까운 좌표는 비슷한 값, 먼 좌표는 무관.
 * 요건: 임의의 실수 x,y,z 허용. 좌표가 속한 격자 칸의 8개 꼭짓점을 hash3로 뽑고,
 *       소수부를 fade로 매끄럽게 만든 뒤 삼중선형(lerp 3단계) 보간한다.
 *       fade·lerp·hash3 에 의존. 반환은 대략 0~1.
 * @returns {number} ~0~1 */
function vnoise3(x,y,z){
  const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z);
  const xf=x-xi,yf=y-yi,zf=z-zi;
  const u=fade(xf),v=fade(yf),w=fade(zf);
  const c=(dx,dy,dz)=>hash3(xi+dx,yi+dy,zi+dz);
  const x00=lerp(c(0,0,0),c(1,0,0),u),x10=lerp(c(0,1,0),c(1,1,0),u);
  const x01=lerp(c(0,0,1),c(1,0,1),u),x11=lerp(c(0,1,1),c(1,1,1),u);
  return lerp(lerp(x00,x10,v),lerp(x01,x11,v),w);
}

/* fbm3(x,y,z,oct) — Fractional Brownian Motion (프랙탈 노이즈)
 * 기능: vnoise3 한 겹을 '주파수 2배 · 진폭 0.5배'로 oct번 겹쳐
 *       큰 형태 위에 중간·잔무늬를 쌓는다(자연스러운 프랙탈 구조).
 * 요건: oct는 1 이상 정수(= 품질/디테일 양). 마지막에 norm으로 나눠 결과를 ~0~1로 정규화.
 *       oct를 키우면 디테일↑이지만 기여도가 절반씩 줄어 6 이상은 이득이 적고 비용만 늘어난다.
 * @param {number} oct 옥타브 수(≥1)
 * @returns {number} ~0~1 */
function fbm3(x,y,z,oct){
  let val=0,amp=1,f=1,norm=0;
  for(let o=0;o<oct;o++){ val+=vnoise3(x*f,y*f,z*f)*amp; norm+=amp; amp*=0.5; f*=2; }
  return val/norm;
}
