/* 화면: 입력 칸 만들기, 저장, 결과 그리기 */
{
  const R = window.TAX_RULES, { compute, ladder, EMPTY } = window.Tax;
  const $ = (id) => document.getElementById(id);
  const num = (n) => Math.round(n).toLocaleString('ko-KR');
  const pct = (n) => (n * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const KEY = 'income-tax-2026';

  const read = (n) => { // 50000000 → 5,000만원
    if (!n) return '';
    const eok = Math.floor(n / 1e8), man = Math.floor(n % 1e8 / 1e4), rest = n % 1e4;
    return [eok && num(eok) + '억', man && num(man) + '만', rest && num(rest)].filter(Boolean).join(' ') + '원';
  };

  /* ---------- 입력 칸 정의 ---------- */
  const w = (k, label, hint, more) => ({ k, label, hint, type: 'won', ...more });
  const isWage = (s) => s.salary + s.stockComp > 0;
  const SECTIONS = [
    { id: 'wage', title: '근로소득', open: true, sum: (s) => read(s.salary + s.stockComp), fields: [
      w('salary', '총급여', '연말정산 영수증의 총급여. 회사가 여럿이면 합친 금액'),
      w('wageWithheld', '연말정산 결정세액', '영수증의 결정세액 중 소득세. 지방소득세는 자동으로 더해요'),
      w('stockComp', '회사가 정산하지 않은 주식보상', '외국 본사가 준 RSU처럼 연말정산에 안 들어간 금액. 이미 총급여에 있으면 비워 두세요'),
    ] },
    { id: 'biz', title: '사업소득', open: true, sum: (s) => read(s.bizRevenue), fields: [
      w('bizRevenue', '1년 매출', '프리랜서는 3.3% 떼기 전 금액'),
      { k: 'bizMode', label: '경비 계산 방법', type: 'select', opts: [['cost', '실제 쓴 경비(장부)'], ['rate', '단순경비율']], hint: '단순경비율은 대상자만 쓸 수 있어요. 홈택스 신고 안내문에서 확인' },
      w('bizCost', '필요경비', '매입원가, 수수료, 배송비, 광고비 등', { show: (s) => s.bizMode === 'cost' }),
      { k: 'bizRate', label: '단순경비율', type: 'pct', hint: '홈택스에서 업종코드로 조회한 기본율', show: (s) => s.bizMode === 'rate' },
      { k: 'bizRateOver', label: '4천만원 초과분 경비율', type: 'pct', hint: '프리랜서(인적용역) 업종만. 없으면 비워 두세요', show: (s) => s.bizMode === 'rate' && s.bizRevenue > R.simpleExpenseSplit },
      w('bizWithheld', '미리 뗀 소득세', '3.3% 중 소득세 3%', { fill: ['매출의 3%로 채우기', (s) => Math.floor(s.bizRevenue * 0.03)] }),
      { k: 'doubleEntry', label: '간편장부 대상인데 복식부기로 신고', type: 'check', hint: '기장세액공제 20%, 최대 100만원', show: (s) => s.bizMode === 'cost' },
    ] },
    { id: 'fin', title: '이자·배당', sum: (s) => read(s.interest + s.dividendKr + s.dividendEtc + s.dividendDirect), fields: [
      w('interest', '이자', '세금 떼기 전 금액. 비과세·분리과세 상품은 빼세요'),
      w('dividendKr', '국내 주식 배당', '고배당기업 분리과세를 신청할 배당은 빼세요'),
      w('dividendEtc', '펀드·ETF·해외주식 배당', '국내 증권사를 통해 받은 금액'),
      w('dividendDirect', '해외 증권계좌로 직접 받은 배당', '국내에서 세금을 떼지 않아 금액이 적어도 신고 대상'),
      w('foreignTax', '그 배당에서 외국이 뗀 세금', '한도 안에서 공제', { show: (s) => s.dividendDirect > 0 }),
    ] },
    { id: 'etc', title: '연금·기타소득', sum: (s) => read(s.pension + s.otherRevenue), fields: [
      w('pension', '합산할 연금 수령액', '국민연금 등 공적연금의 과세 대상 금액, 종합과세를 고른 사적연금'),
      w('otherRevenue', '기타소득 총수입', '강연료, 원고료 등 일시적 수입. 세금 떼기 전 금액'),
      { k: 'otherMode', label: '기타소득 경비', type: 'select', opts: [['rate', '60% 인정(강연·원고 등)'], ['cost', '직접 입력']], show: (s) => s.otherRevenue > 0 },
      w('otherCost', '기타소득 필요경비', '', { show: (s) => s.otherRevenue > 0 && s.otherMode === 'cost' }),
    ] },
    { id: 'family', title: '가족', sum: (s) => `기본공제 ${1 + s.spouse + s.children + s.dependents}명`, fields: [
      { k: 'spouse', label: '배우자 공제', type: 'check', hint: '배우자 소득금액 100만원 이하(근로소득만 있으면 총급여 500만원 이하)' },
      { k: 'children', label: '20세 이하 자녀', type: 'int', hint: '배우자가 공제받는 자녀는 빼세요' },
      { k: 'childrenCredit', label: '그중 2017년 이전 출생', type: 'int', hint: '자녀세액공제 대상. 2026년은 9세 이상', show: (s) => s.children > 0 },
      { k: 'birth', label: '2026년 출산·입양', type: 'select', opts: [['0', '없음'], ['1', '첫째'], ['2', '둘째'], ['3', '셋째 이상']], show: (s) => s.children > 0 },
      { k: 'dependents', label: '부모님 등 다른 부양가족', type: 'int', hint: '60세 이상 부모님, 20세 이하·60세 이상 형제자매' },
      { k: 'seniors', label: '공제 대상 중 70세 이상', type: 'int' },
      { k: 'disabled', label: '공제 대상 중 장애인', type: 'int' },
      { k: 'household', label: '한부모·부녀자', type: 'select', opts: [['none', '해당 없음'], ['single', '한부모 100만원'], ['woman', '부녀자 50만원']], hint: '부녀자는 종합소득금액 3천만원 이하만 적용' },
      { k: 'marriage', label: '2026년에 혼인신고', type: 'check', hint: '생애 한 번 50만원 세액공제' },
    ] },
    { id: 'ded', title: '소득공제', sum: (s) => read(s.nps + s.health + s.housing + s.yellow + s.otherDeduction), fields: [
      w('nps', '국민연금 보험료', '1년간 본인이 낸 금액'),
      w('health', '건강·고용보험료', '급여에서 뗀 금액', { show: isWage }),
      w('housing', '주택자금 공제액', '주택담보대출 이자나 전세대출 상환액 중 공제되는 금액. 요건과 한도는 대출마다 달라요', { show: isWage }),
      w('cardCredit', '신용카드 사용액', '아래 세 칸에 적은 금액은 빼고', { show: isWage }),
      w('cardDebit', '체크카드·현금영수증', '', { show: isWage }),
      w('cardTransit', '전통시장·대중교통', '', { show: isWage }),
      w('cardCulture', '도서·공연·헬스장 등', '총급여 7천만원 이하만 우대', { show: isWage }),
      w('yellow', '노란우산 납입액', '사업소득금액에 따라 연 200만~600만원 한도', { show: (s) => s.bizRevenue > 0 }),
      w('otherDeduction', '그 밖의 소득공제액', '주택청약 등. 납입액이 아니라 공제되는 금액'),
    ] },
    { id: 'cr', title: '세액공제', sum: (s) => read(s.pensionSaving + s.irp + s.insurance + s.medicalSelf + s.medicalFamily + s.education + s.donation + s.rent), fields: [
      w('pensionSaving', '연금저축 납입액', '600만원까지 인정'),
      w('irp', 'IRP·퇴직연금 본인 납입액', '연금저축과 합쳐 900만원까지'),
      w('insurance', '보장성 보험료', '100만원까지 인정', { show: isWage }),
      w('medicalSelf', '본인 등 의료비', '본인, 6세 이하, 65세 이상, 장애인', { show: isWage }),
      w('medicalFamily', '그 외 가족 의료비', '총급여 3% 초과분, 700만원 한도', { show: isWage }),
      w('education', '교육비', '자녀별 한도를 적용한 금액', { show: isWage }),
      w('donation', '기부금', '사업자는 필요경비에 넣으세요', { show: isWage }),
      w('rent', '월세', '무주택, 총급여 8천만원 이하. 1천만원까지 인정', { show: isWage }),
      w('otherCredit', '그 밖의 세액공제액', '고향사랑기부 등. 공제되는 금액을 직접 입력'),
    ] },
    { id: 'pre', title: '중간예납', sum: (s) => read(s.interim), fields: [
      w('interim', '11월에 낸 중간예납 세액', '사업자가 고지서로 미리 낸 소득세'),
    ] },
  ];
  const FIELDS = SECTIONS.flatMap((s) => s.fields);

  const PRESETS = [
    ['직장인 + 온라인 판매', { salary: 62e6, wageWithheld: 3131250, bizRevenue: 48e6, bizCost: 36e6, spouse: true, children: 1, nps: 2.8e6, health: 2.7e6, cardCredit: 18e6, cardDebit: 9e6, pensionSaving: 3e6 }],
    ['프리랜서', { bizRevenue: 38e6, bizMode: 'rate', bizRate: 64.1, bizWithheld: 1.14e6, nps: 1.8e6 }],
    ['직장인 + 외국 본사 주식', { salary: 95e6, wageWithheld: 10651000, stockComp: 40e6, dividendDirect: 1.2e6, foreignTax: 180e3, nps: 3.4e6, health: 4.2e6, cardCredit: 30e6 }],
    ['금융소득 3천만원', { salary: 80e6, wageWithheld: 7.6e6, interest: 12e6, dividendKr: 18e6, nps: 3.4e6, health: 3.6e6 }],
  ];

  /* ---------- 상태 ---------- */
  let state = { ...EMPTY }, sample = 0;
  const clean = (saved) => { // 저장된 값 중 형식이 맞는 것만
    const out = { ...EMPTY };
    for (const k in EMPTY) if (saved && typeof saved[k] === typeof EMPTY[k] && (typeof saved[k] !== 'number' || (saved[k] >= 0 && Number.isFinite(saved[k])))) out[k] = saved[k];
    return out;
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ state, sample })); } catch { /* 저장이 막힌 브라우저 */ } };

  /* ---------- 폼 ---------- */
  const fieldHtml = (f) => {
    const hint = f.hint ? `<p id="${f.k}-h">${f.hint}</p>` : '', by = f.hint ? ` aria-describedby="${f.k}-h"` : '';
    if (f.type === 'check') return `<div class="f check" data-k="${f.k}"><label><input type="checkbox" id="${f.k}"${by}>${f.label}</label>${hint}</div>`;
    if (f.type === 'select') return `<div class="f" data-k="${f.k}"><label for="${f.k}">${f.label}</label><select id="${f.k}"${by}>${f.opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>${hint}</div>`;
    const unit = { won: '원', int: '명', pct: '%' }[f.type];
    return `<div class="f" data-k="${f.k}"><label for="${f.k}">${f.label}</label><div class="box"><input id="${f.k}" type="text" inputmode="${f.type === 'pct' ? 'decimal' : 'numeric'}" placeholder="0"${by}><u>${unit}</u></div>${f.type === 'won' ? `<p class="read" id="${f.k}-r"></p>` : ''}${hint}${f.fill ? `<button type="button" class="btn" data-fill="${f.k}">${f.fill[0]}</button>` : ''}</div>`;
  };
  $('form').innerHTML = SECTIONS.map((s) => `<details class="sec" id="sec-${s.id}"${s.open ? ' open' : ''}><summary><h3>${s.title}</h3><span id="s-${s.id}"></span></summary><div class="fields">${s.fields.map(fieldHtml).join('')}</div></details>`).join('');
  $('presets').insertAdjacentHTML('beforeend', PRESETS.map(([n], i) => `<button type="button" class="btn" data-preset="${i}">${n}</button>`).join('') + '<button type="button" class="btn" id="clear">비우고 직접 입력</button>');

  const show = (f) => {
    const el = $(f.k), v = state[f.k];
    if (f.type === 'check') el.checked = v;
    else if (f.type === 'select') el.value = v;
    else el.value = v ? (f.type === 'won' ? num(v) : String(v)) : '';
  };
  const fillForm = () => FIELDS.forEach(show);

  $('form').addEventListener('submit', (e) => e.preventDefault());
  $('form').addEventListener('input', (e) => {
    const f = FIELDS.find((x) => x.k === e.target.id);
    if (!f) return;
    const el = e.target;
    if (f.type === 'check') state[f.k] = el.checked;
    else if (f.type === 'select') state[f.k] = el.value;
    else if (f.type === 'pct') state[f.k] = Math.min(100, parseFloat(el.value) || 0);
    else {
      const after = el.value.slice(el.selectionStart).replace(/\D/g, '').length; // 커서 뒤 숫자 개수 유지
      const digits = el.value.replace(/\D/g, '').slice(0, f.type === 'int' ? 2 : 13);
      state[f.k] = Number(digits) || 0;
      el.value = digits ? (f.type === 'won' ? num(state[f.k]) : String(state[f.k])) : '';
      let p = el.value.length, left = after;
      while (p > 0 && left > 0) if (/\d/.test(el.value[--p])) left--;
      el.setSelectionRange(p, p);
    }
    sample = -1;
    draw();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.fill) { const f = FIELDS.find((x) => x.k === b.dataset.fill); state[f.k] = f.fill[1](state); sample = -1; show(f); draw(); }
    if (b.dataset.preset) { sample = +b.dataset.preset; state = { ...EMPTY, ...PRESETS[sample][1] }; fillForm(); draw(); }
    if (b.id === 'clear') { sample = -1; state = { ...EMPTY }; fillForm(); draw(); }
    if (b.id === 'copy') navigator.clipboard.writeText(report()).then(() => { b.textContent = '복사했어요'; }, () => { b.textContent = '복사가 막혀 있어요'; }).finally(() => setTimeout(() => { b.textContent = '결과 복사'; }, 1800));
  });

  /* ---------- 결과 ---------- */
  const verdict = (r) => (r.sum > 0 ? '5월에 더 낼 세금' : r.sum < 0 ? '돌려받을 세금' : '더 낼 세금 없음');
  const signed = (n) => (n < 0 ? '−' : '') + num(Math.abs(n));

  const flowRows = (r) => {
    const rows = [], put = (name, n, note, t) => rows.push({ name, n, note, t });
    [['근로소득금액', r.wage, '근로소득공제 후'], ['사업소득금액', r.biz, '경비 차감 후'], ['금융소득', r.fin, r.grossUp ? '배당가산 포함' : ''], ['연금소득금액', r.pension], ['기타소득금액', r.other]]
      .forEach(([n, a, note]) => a > 0 && put(n, a, note));
    put('종합소득금액', r.total, '', 1);
    r.deductions.forEach((d) => put(d.name, -d.amount, d.note));
    if (r.overCap) put('종합한도 초과분 제외', r.overCap, '2,500만원 한도');
    put('과세표준', r.base, '', 1);
    put('산출세액', r.gross, r.finOver ? '금융소득 비교과세' : '', 1);
    r.credits.forEach((c) => put(c.name, -c.amount, c.note));
    put('결정세액', r.decided, '', 1);
    r.paid.forEach((p) => put(p.name, -p.amount));
    put('소득세 정산', r.due, '', 1);
    put('지방소득세 정산', r.localDue, '소득세의 10%', 1);
    return rows;
  };
  const report = () => {
    const r = compute(state, R);
    return ['종합소득세 계산 (2026년 귀속, 추정)', ...flowRows(r).map((x) => `${x.t ? '= ' : '  '}${x.name}: ${signed(x.n)}원`), `${verdict(r)}: ${num(Math.abs(r.sum))}원`].join('\n');
  };

  const SOURCES = [
    ['총급여', ['salary']], ['주식보상', ['stockComp']], ['사업', ['bizRevenue', 'bizCost']],
    ['이자·배당', ['interest', 'dividendKr', 'dividendEtc', 'dividendDirect']], ['연금', ['pension']], ['기타소득', ['otherRevenue', 'otherCost']],
  ];

  function levers(r) {
    const out = [], room = R.pensionAccount.totalCap - r.paBase;
    if (room > 0) {
      const addSaving = Math.min(room, Math.max(0, R.pensionAccount.savingsCap - state.pensionSaving));
      const gain = r.burden - compute({ ...state, pensionSaving: state.pensionSaving + addSaving, irp: state.irp + room - addSaving }, R).burden;
      out.push([`연금저축·IRP에 ${read(room)} 더 넣으면`, gain]);
    }
    const y = r.yellowLimit - state.yellow;
    if (y > 0) out.push([`노란우산에 ${read(y)} 더 넣으면`, r.burden - compute({ ...state, yellow: r.yellowLimit }, R).burden]);
    return out.filter(([, g]) => g >= 1e4);
  }

  function draw() {
    const r = compute(state, R), steps = ladder(r.ladderBase, R);
    $('label').textContent = $('docklabel').textContent = verdict(r);
    $('sum').innerHTML = `${num(Math.abs(r.sum))}<small>원</small>`;
    $('docksum').textContent = num(Math.abs(r.sum)) + '원';
    $('figs').innerHTML = [['1년 전체 세금', num(r.burden) + '원'], ['이미 낸 세금', num(r.paidSum + r.localPaid) + '원'], ['소득금액 대비', r.total ? pct(r.burden / r.total) : '0%']]
      .map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');

    let now = -1;
    steps.forEach((s, i) => { if (s.amount > 0) now = i; });
    $('stairs').innerHTML = steps.map((s, i) => `<div class="${i === now ? 'now' : ''}"><b>${Math.round(s.rate * 100)}%</b><i style="height:${Math.round(12 + s.rate * 290)}px;--f:${(s.fill * 100).toFixed(1)}%"></i>${s.top === Infinity ? '초과' : s.top / 1e8 + '억'}</div>`).join('');
    const cur = steps[now];
    $('stairnote').textContent = !cur ? '기본세율이 붙는 금액이 아직 없어요.'
      : cur.top === Infinity ? '가장 높은 45% 구간이에요.'
      : `지금 ${Math.round(cur.rate * 100)}% 구간이고, 과세표준이 ${read(Math.floor(cur.top - r.ladderBase)) || '1원'} 늘면 ${Math.round(steps[now + 1].rate * 100)}%가 붙기 시작해요.`;

    const by = SOURCES.map(([n, ks]) => {
      if (!ks.some((k) => state[k] > 0)) return null;
      const without = { ...state }; ks.forEach((k) => { without[k] = 0; });
      return [n, r.burden - compute(without, R).burden];
    }).filter((x) => x && x[1] > 0).sort((a, b) => b[1] - a[1]);
    $('bysource').hidden = by.length < 2;
    $('bars').innerHTML = by.map(([n, v], i) => `<div class="${i ? '' : 'hot'}"><p><span>${n}</span><b>${num(v)}원</b></p><i style="width:${Math.max(1, v / by[0][1] * 100)}%"></i></div>`).join('');

    const lv = levers(r);
    $('leversec').hidden = !lv.length;
    $('levers').innerHTML = lv.map(([t, g]) => `<div class="lever">${t}<br><b>${num(g)}원</b> 줄어요</div>`).join('');

    $('flow').innerHTML = flowRows(r).map((x) => `<div class="${x.t ? 't' : ''}"><dt>${x.name}${x.note ? `<small>${x.note}</small>` : ''}</dt><dd>${signed(x.n)}</dd></div>`).join('');

    const notes = [];
    if (r.salary) notes.push(r.itemize ? '보험료·의료비 등 항목별 공제가 표준세액공제 13만원보다 유리해 항목별로 계산했어요.' : '항목별 공제보다 표준세액공제 13만원이 같거나 유리해 표준을 적용했어요.');
    else if (r.total) notes.push('근로소득이 없어 표준세액공제 7만원을 적용했어요.');
    if (r.finAll) notes.push(r.finOver ? '금융소득이 2천만원을 넘어 다른 소득과 합쳤고, 전부 14%로 낸 세금과 비교해 큰 쪽을 썼어요.' : r.fin ? '금융소득이 2천만원 이하라 해외계좌로 직접 받은 배당만 14%로 신고해요.' : '금융소득이 2천만원 이하라 이미 뗀 세금으로 끝나고 합산하지 않아요.');
    if (r.otherAmount) notes.push(r.otherIncluded ? '기타소득은 합산해서 신고하는 쪽으로 계산했어요.' : '기타소득금액이 300만원 이하이고 이미 뗀 20%로 끝내는 쪽이 유리해 합산하지 않았어요.');
    if (r.lossUsed) notes.push(`사업 적자 ${read(r.lossUsed)}을 다른 소득에서 뺐어요.`);
    if (r.loss) notes.push(`남은 적자 ${read(r.loss)}은 다음 해로 넘길 수 있어요.`);
    if (r.salary && !state.wageWithheld) notes.push('연말정산 결정세액이 비어 있어요. 채우지 않으면 월급에서 낸 세금까지 더 낼 금액으로 나옵니다.');
    if (state.rent && r.salary && !r.credits.some((c) => c.name === '월세')) notes.push('월세는 소득 요건을 넘었거나 표준세액공제가 유리해 빠졌어요.');
    if (state.household === 'woman' && r.total > R.personal.womanIncomeLimit) notes.push('종합소득금액이 3천만원을 넘어 부녀자공제는 빠졌어요.');
    if (!notes.length) notes.push('소득을 입력하면 유리한 방식을 골라 여기에 적어 드려요.');
    $('notes').innerHTML = notes.map((n) => `<li>${n}</li>`).join('');

    FIELDS.forEach((f) => {
      if (f.show) document.querySelector(`[data-k="${f.k}"]`).hidden = !f.show(state);
      if (f.type === 'won') $(f.k + '-r').textContent = read(state[f.k]);
    });
    SECTIONS.forEach((s) => { $('s-' + s.id).textContent = s.sum(state); });
    $('sample').textContent = sample >= 0 ? `지금 숫자는 예시(${PRESETS[sample][0]})예요. 고치면 바로 다시 계산합니다.` : '예시를 불러오면 지금 입력한 숫자가 바뀌어요.';
    save();
  }

  /* ---------- 시작 ---------- */
  const start = (hot) => {
    let kept = hot && hot.state ? hot : null;
    if (!kept) try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* 저장이 막힌 브라우저 */ }
    if (kept && kept.state) { state = clean(kept.state); sample = PRESETS[kept.sample] ? kept.sample : -1; }
    else state = { ...EMPTY, ...PRESETS[0][1] };
    fillForm(); draw();
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ state, sample }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);

  const dockWatch = new IntersectionObserver(([e]) => $('dock').classList.toggle('on', !e.isIntersecting));
  dockWatch.observe($('sum'));
}
