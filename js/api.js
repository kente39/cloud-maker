/* js/api.js
 * ─────────────────────────────────────────────────────────────
 * AI 자연어 → 구름 파라미터 루프.
 * /api/analyze 를 호출하고, 응답 JSON을 각 슬라이더의 실제 범위로 매핑해 3D 랩에 반영한다.
 *
 * 이 파일은 페이지 스크립트가 제공하는 '전역'에 의존한다:
 *   - updateGLControls()  : 슬라이더 값을 읽어 uniform 갱신
 *   - stillMode           : 고품질 스틸 정지 상태 여부(boolean)
 *   - resumeRealtime()    : 실시간 렌더로 복귀
 * (페이지 분리 단계에서 ES 모듈 import 로 연결 예정)
 * ───────────────────────────────────────────────────────────── */

/* fillExample(el)
 * 기능: 예시 칩을 클릭하면 그 문구를 입력창에 채우고 포커스를 준다.
 * 요건: DOM에 #ai-input 이 있어야 함. el 은 textContent 를 가진 요소(예시 칩 span). */
function fillExample(el){
  const inp=document.getElementById('ai-input');
  inp.value=el.textContent; inp.focus();
}

/* TYPE_KR
 * 기능: 서버가 주는 구름 유형 코드(cloudType)를 한국어 라벨로 바꾸는 표.
 * 요건: 키가 서버 스키마의 cloudType enum(clear/cirrus/…/cumulonimbus)과 일치해야 함.
 *       표에 없는 값이 오면 runAnalyze 가 원본 코드를 그대로 표시(폴백). */
const TYPE_KR={clear:'맑음',cirrus:'권운',stratus:'층운',altostratus:'고층운',
  cumulus:'적운',nimbostratus:'난층운',cumulonimbus:'적란운'};

/* applyCloudParams(p) — 문장→구름 변화의 마지막 연결 고리
 * 기능: AI가 준 정규화 파라미터(0~1)를 각 슬라이더의 실제 범위로 매핑해 값을 꽂고 렌더를 갱신한다.
 * 요건:
 *   - p 는 서버 sanitize()를 거쳐 이미 검증·범위보정된 객체여야 함
 *     (coverage·density·softness·altitude·turbulence·sunAltitude·warmth: 0~1 / sunAzimuth: 0~360).
 *   - 각 슬라이더 DOM id(s-cov 등)가 존재해야 함(없으면 setV가 조용히 건너뜀 → 안전).
 *   - 매핑식은 각 슬라이더의 min/max와 반드시 일치(슬라이더 범위를 바꾸면 여기 식도 함께 수정).
 *   - 전역 updateGLControls / stillMode / resumeRealtime 이 필요.
 * 부작용: 슬라이더 value 변경 + uniform 갱신(화면이 바뀐다). */
function applyCloudParams(p){
  const setV=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
  setV('s-cov',    Math.round(32 + p.coverage*43));  // 하한↑: 저커버리지도 보이게
  setV('s-dens',   Math.round(55 + p.density*125));   // 하한↑: 옅은 구름도 존재감
  setV('s-soft',   Math.round(5  + p.softness*45));
  setV('s-sun',    Math.round(p.sunAzimuth/5)*5);
  setV('s-warp',   Math.round(p.turbulence*40));    // → uWarp (워핑 세기)
  setV('s-stretch',Math.round(p.altitude*20));      // → uStretch (결 늘이기)
  setV('s-sunalt', Math.round(p.sunAltitude*100));  // → uSun.y (태양 고도)
  setV('s-warmth', Math.round(p.warmth*100));       // → uWarmth (빛 따뜻함)
  if(stillMode) resumeRealtime(); else updateGLControls();
}

/* runAnalyze() — 루프 전체 (async)
 * 기능: 입력 검증 → /api/analyze 호출 → 상태코드별 처리 → 성공 시 슬라이더 반영 + 결과 표시.
 * 요건 / 보장:
 *   - DOM에 #ai-input, #ai-status 가 필요.
 *   - /api/analyze 는 서버 환경(vercel dev·배포)에서만 동작. 정적 열람 시엔 catch로 안내.
 *   - 실패 처리 4종을 모두 다룸:
 *       ① 빈 입력(프론트 1차 검증)  ② 타임아웃(12초 AbortController)
 *       ③ 서버 상태코드(400 · 기타 오류)  ④ 연결 실패
 *   - (보안) AI가 준 explanation 은 innerHTML 이 아니라 textContent/createTextNode 로 주입
 *     → 스크립트 주입(XSS) 방지. */
async function runAnalyze(){
  const input=document.getElementById('ai-input');
  const status=document.getElementById('ai-status');
  const text=input.value.trim();
  // 실패 처리 ①: 빈 입력 (프론트 1차 검증)
  if(!text){ status.className='ai-status error'; status.textContent='구름 설명을 입력해주세요.'; return; }
  // 입력 길이 제한(서버 500자 컷오프와 일치) — 불필요한 요청 사전 차단
  if(text.length>500){ status.className='ai-status error'; status.textContent='입력은 500자 이하로 작성해주세요.'; return; }

  // 중복 전송 방지: 이미 요청 중이면 무시(Enter 연타 대비)
  const btn=document.getElementById('ai-go');
  if(btn && btn.disabled) return;

  status.className='ai-status loading';
  status.textContent='AI가 구름 분위기를 분석하고 있어요…';
  const label=btn?btn.textContent:'';
  if(btn){ btn.disabled=true; btn.textContent='생성 중…'; }   // 요청 잠금
  input.disabled=true;                                        // 입력창도 잠금(요청 중 표시)

  // 실패 처리 ②: 타임아웃 (서버리스 지연 대비, 12초)
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(), 12000);
  try{
    const res=await fetch('/api/analyze',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text}),
      signal:ctrl.signal
    });
    clearTimeout(timer);
    // 실패 처리 ③: 서버가 알려준 상태코드별 안내
    if(res.status===400){ status.className='ai-status error'; status.textContent='구름 설명을 입력해주세요.'; return; }
    if(!res.ok){
      let msg='분석에 실패했어요. 잠시 후 다시 시도해주세요.';
      try{ const e=await res.json(); if(e&&e.detail) msg='분석 실패: '+e.detail; }catch(_){}
      status.className='ai-status error'; status.textContent=msg; return;
    }

    const p=await res.json();
    applyCloudParams(p);

    // 성공: 유형 칩 + 설명. (보안) AI 텍스트는 innerHTML 아닌 textContent로 주입
    const kr=TYPE_KR[p.cloudType]||p.cloudType;
    status.className='ai-status ok';
    status.textContent='';
    const chip=document.createElement('span');
    chip.className='chip'; chip.textContent=kr;
    status.appendChild(chip);
    status.appendChild(document.createTextNode(p.explanation||'구름을 갱신했어요.'));
  }catch(err){
    clearTimeout(timer);
    // 실패 처리 ④: 타임아웃 / 연결 실패 구분
    if(err.name==='AbortError'){
      status.className='ai-status error';
      status.textContent='응답이 지연되고 있어요. 입력을 조금 짧게 바꿔 다시 시도해주세요.';
    }else{
      status.className='ai-status error';
      status.textContent='AI 서버에 연결할 수 없어요. (로컬은 vercel dev 로 실행해야 /api 가 동작합니다)';
    }
  }finally{
    clearTimeout(timer);
    if(btn){ btn.disabled=false; btn.textContent=label; }   // 요청 잠금 해제
    input.disabled=false;                                   // 입력창 잠금 해제
  }
}
