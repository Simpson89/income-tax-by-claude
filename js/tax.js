/* 종합소득세 계산 엔진. 화면과 무관한 순수 함수라 test/에서 그대로 검산합니다. */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Tax = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const pos = (n) => Math.max(0, n);
  const won = (n) => Math.floor(n + 1e-6);

  function progressive(base, R) {
    if (base <= 0) return 0;
    const [, rate, minus] = R.brackets.find(([top]) => base <= top);
    return won(base * rate - minus);
  }

  function stepped(amount, table) {
    if (amount <= 0) return 0;
    const [from, fixed, rate] = [...table.steps].reverse().find(([f]) => amount > f);
    return won(Math.min(table.cap, amount, fixed + (amount - from) * rate));
  }

  function cardDeduction(i, salary, R) {
    const C = R.card, low = salary <= C.salaryLine;
    // 총급여 7천만원을 넘으면 문화체육비 우대가 없어 신용카드율로 봅니다(보수적).
    const culture = low ? i.cardCulture : 0;
    const credit = i.cardCredit + (low ? 0 : i.cardCulture);
    let left = salary * C.floorRate, sum = 0;
    for (const [used, rate] of [[credit, C.credit], [i.cardDebit + culture, C.debit], [i.cardTransit, C.transit]]) {
      const eaten = Math.min(left, used); // 공제율이 낮은 것부터 25% 문턱을 채움
      left -= eaten;
      sum += (used - eaten) * rate;
    }
    const limit = (low ? C.baseLow : C.baseHigh)[Math.min(2, i.children)];
    const extra = Math.min(pos(sum - limit), i.cardTransit * C.transit + culture * C.culture, low ? C.extraLow : C.extraHigh);
    return won(Math.min(sum, limit) + extra);
  }

  function wageCreditLimit(s) {
    if (s <= 33e6) return 740e3;
    if (s <= 70e6) return Math.max(660e3, 740e3 - (s - 33e6) * 0.008);
    if (s <= 120e6) return Math.max(500e3, 660e3 - (s - 70e6) * 0.5);
    return Math.max(200e3, 500e3 - (s - 120e6) * 0.5);
  }

  const yellowLimit = (bizIncome, R) => R.yellowUmbrella.find(([top]) => bizIncome <= top)[1];

  function run(i, R, opt) {
    /* 1. 소득금액 */
    const salary = i.salary + i.stockComp;
    let wage = salary - stepped(salary, R.wageDeduction);
    let bizCost = i.bizCost;
    if (i.bizMode === 'rate') {
      const line = R.simpleExpenseSplit;
      const over = i.bizRateOver || i.bizRate;
      bizCost = Math.min(i.bizRevenue, line) * i.bizRate / 100 + pos(i.bizRevenue - line) * over / 100;
    }
    const bizNet = won(i.bizRevenue - bizCost);
    const biz = pos(bizNet);
    let pension = i.pension - stepped(i.pension, R.pensionDeduction);
    const otherAmount = pos(won(i.otherRevenue - (i.otherMode === 'cost' ? i.otherCost : i.otherRevenue * R.otherIncome.expenseRate)));
    let other = opt.other ? otherAmount : 0;

    // 사업 결손금은 근로 → 연금 → 기타 순으로 공제 (금융소득에서 빼는 단계는 생략)
    let loss = pos(-bizNet);
    const absorb = (x) => { const cut = Math.min(x, loss); loss -= cut; return x - cut; };
    const beforeLoss = wage + pension + other;
    wage = absorb(wage); pension = absorb(pension); other = absorb(other);
    const lossUsed = beforeLoss - wage - pension - other;

    /* 2. 금융소득 */
    const FI = R.financial;
    const withheldFin = i.interest + i.dividendKr + i.dividendEtc;
    const finAll = withheldFin + i.dividendDirect;
    const finOver = finAll > FI.threshold;
    // 2천만원은 이자 → 가산 제외 배당 → 가산 대상 배당 순으로 채웁니다.
    const grossUp = finOver ? won(Math.min(i.dividendKr, finAll - FI.threshold) * FI.grossUp) : 0;
    const finPlain = finOver ? finAll : i.dividendDirect;
    const fin = finPlain + grossUp;

    const total = wage + biz + pension + other + fin;

    /* 3. 소득공제 */
    const P = R.personal, ded = [];
    const add = (list, name, amount, note) => { if (amount > 0) list.push({ name, amount: won(amount), note }); };
    const heads = 1 + (i.spouse ? 1 : 0) + i.children + i.dependents;
    add(ded, '기본공제', heads * P.basic, `${heads}명 × 150만원`);
    add(ded, '경로우대', i.seniors * P.senior);
    add(ded, '장애인', i.disabled * P.disabled);
    if (i.household === 'single') add(ded, '한부모', P.singleParent);
    if (i.household === 'woman' && total <= P.womanIncomeLimit) add(ded, '부녀자', P.woman);
    add(ded, '국민연금 등 연금보험료', i.nps);
    const itemize = opt.itemize && salary > 0;
    let housing = 0;
    if (itemize) {
      const health = Math.min(i.health, wage);
      add(ded, '건강·고용보험료', health);
      housing = Math.min(i.housing, R.housingInterestCap, wage - health);
    }
    const card = salary > 0 ? Math.min(cardDeduction(i, salary, R), wage) : 0;
    const yellow = Math.min(i.yellow, yellowLimit(biz, R), biz);
    const capped = [['주택자금', housing], ['신용카드 등', card], ['노란우산', yellow], ['그 밖의 소득공제', i.otherDeduction]];
    capped.forEach(([n, a]) => add(ded, n, a));
    const overCap = pos(capped.reduce((s, [, a]) => s + a, 0) - R.combinedDeductionCap);
    const dedSum = pos(ded.reduce((s, d) => s + d.amount, 0) - overCap);
    const base = pos(total - dedSum);

    /* 4. 산출세액 (금융소득 비교과세) */
    let gross, compare = 0, ladderBase = base;
    if (finOver) {
      ladderBase = pos(base - FI.threshold);
      const combined = progressive(ladderBase, R) + won(FI.threshold * FI.rate);
      compare = progressive(pos(base - fin), R) + won(finPlain * FI.rate);
      gross = Math.max(combined, compare);
      if (compare > combined) ladderBase = pos(base - fin);
    } else {
      ladderBase = pos(base - fin);
      gross = progressive(ladderBase, R) + won(Math.min(base, fin) * FI.rate);
    }

    /* 5. 세액공제 */
    const cr = [], share = (x) => (total > 0 ? gross * x / total : 0);
    const wageTax = share(wage);
    if (salary > 0) {
      const W = R.wageCredit;
      const raw = wageTax <= W.line ? wageTax * W.low : W.base + (wageTax - W.line) * W.high;
      add(cr, '근로소득세액공제', Math.min(raw, wageCreditLimit(salary)));
    }
    if (finOver) add(cr, '배당세액공제', Math.min(grossUp, gross - compare));
    add(cr, '외국납부세액공제', Math.min(i.foreignTax, share(i.dividendDirect)));
    if (i.doubleEntry) add(cr, '기장세액공제', Math.min(share(biz) * R.bookkeeping.rate, R.bookkeeping.cap));
    const kids = Math.min(i.childrenCredit, i.children);
    add(cr, '자녀세액공제', kids === 0 ? 0 : kids === 1 ? R.child.one : R.child.two + (kids - 2) * R.child.more);
    add(cr, '출산·입양', R.child.birth[+i.birth] || 0);
    const A = R.pensionAccount;
    const wageOnly = salary > 0 && total === wage;
    const paRate = (wageOnly ? salary <= A.salaryLine : total <= A.incomeLine) ? A.high : A.low;
    const paBase = Math.min(Math.min(i.pensionSaving, A.savingsCap) + i.irp, A.totalCap);
    add(cr, '연금계좌', paBase * paRate, `${paBase / 1e4 >= 1 ? Math.floor(paBase / 1e4).toLocaleString('ko-KR') : 0}만원 × ${paRate * 100}%`);
    if (i.marriage) add(cr, '결혼세액공제', R.marriage);
    if (itemize) {
      const M = R.medical, D = R.donation, T = R.rent;
      const floor = salary * M.floorRate;
      const family = Math.min(i.medicalFamily - floor, M.familyCap); // 음수면 본인 의료비에서 마저 차감
      const list = [
        ['보장성보험료', Math.min(i.insurance, R.insurance.cap) * R.insurance.rate],
        ['의료비', pos(i.medicalSelf + family) * M.rate],
        ['교육비', i.education * R.education.rate],
      ];
      if (salary <= T.salaryMax && total <= T.incomeMax) {
        const rate = salary <= T.salaryHigh && total <= T.incomeHigh ? T.high : T.low;
        list.push(['월세', Math.min(i.rent, T.cap) * rate]);
      }
      let room = wageTax; // 근로소득분 산출세액이 한도
      for (const [n, a] of list) { const use = Math.min(room, a); room -= use; add(cr, n, use); }
      add(cr, '기부금', Math.min(i.donation, D.line) * D.low + pos(i.donation - D.line) * D.high);
    } else if (total > 0) {
      add(cr, '표준세액공제', salary > 0 ? R.standardCredit.wage : R.standardCredit.other);
    }
    add(cr, '그 밖의 세액공제', i.otherCredit);
    const crSum = Math.min(gross, cr.reduce((s, c) => s + c.amount, 0));
    const decided = gross - crSum;

    /* 6. 이미 낸 세금과 정산 */
    const paid = [];
    add(paid, '근로소득 결정세액', i.wageWithheld);
    add(paid, '사업소득 원천징수', i.bizWithheld);
    if (opt.other) add(paid, '기타소득 원천징수(20%)', otherAmount * R.otherIncome.withholding);
    if (finOver) add(paid, '금융소득 원천징수(14%)', withheldFin * FI.rate);
    const withheld = paid.reduce((s, p) => s + p.amount, 0);
    add(paid, '중간예납', i.interim);
    const paidSum = withheld + i.interim;
    // 지방소득세에는 중간예납이 없으므로 원천징수분에 대해서만 10%를 미리 낸 것으로 봅니다.
    const local = won(decided * R.localRate), localPaid = won(withheld * R.localRate);
    const cut10 = (n) => Math.trunc(n / 10) * 10;
    const due = cut10(decided - paidSum), localDue = cut10(local - localPaid);

    return {
      salary, wage, biz, pension, other, otherAmount, fin, finAll, finOver, grossUp, total, loss, lossUsed,
      deductions: ded, dedSum, overCap, base, ladderBase, gross, compare, credits: cr, crSum, decided,
      paid, paidSum, local, localPaid, due, localDue, sum: due + localDue,
      burden: decided + local, itemize, otherIncluded: opt.other, paRate, paBase,
      yellowLimit: biz > 0 ? Math.min(yellowLimit(biz, R), biz) : 0,
    };
  }

  /* 특별공제 vs 표준세액공제, 기타소득 합산 vs 분리과세를 모두 돌려 가장 적게 내는 쪽을 고릅니다. */
  function compute(input, R) {
    const i = { ...EMPTY, ...input };
    const all = [];
    for (const itemize of [true, false]) for (const other of [true, false]) all.push(run(i, R, { itemize, other }));
    const small = all[0].otherAmount > 0 && all[0].otherAmount <= R.otherIncome.separateLimit;
    return all.filter((r) => r.otherIncluded || small).reduce((a, b) => (b.sum < a.sum ? b : a));
  }

  /* 기본세율이 적용된 금액을 구간별로 쪼갭니다. */
  function ladder(base, R) {
    let from = 0;
    return R.brackets.map(([top, rate]) => {
      const amount = pos(Math.min(base, top) - from);
      const row = { from, top, rate, amount, tax: amount * rate, fill: top === Infinity ? (amount > 0 ? 1 : 0) : amount / (top - from) };
      from = top;
      return row;
    });
  }

  const EMPTY = {
    salary: 0, stockComp: 0, wageWithheld: 0,
    bizRevenue: 0, bizMode: 'cost', bizCost: 0, bizRate: 0, bizRateOver: 0, bizWithheld: 0, doubleEntry: false,
    interest: 0, dividendKr: 0, dividendEtc: 0, dividendDirect: 0, foreignTax: 0,
    pension: 0, otherRevenue: 0, otherMode: 'rate', otherCost: 0,
    spouse: false, children: 0, childrenCredit: 0, birth: '0', dependents: 0, seniors: 0, disabled: 0, household: 'none', marriage: false,
    nps: 0, health: 0, housing: 0, cardCredit: 0, cardDebit: 0, cardCulture: 0, cardTransit: 0, yellow: 0, otherDeduction: 0,
    pensionSaving: 0, irp: 0, insurance: 0, medicalSelf: 0, medicalFamily: 0, education: 0, donation: 0, rent: 0, otherCredit: 0,
    interim: 0,
  };
  return { compute, ladder, progressive, EMPTY };
});
