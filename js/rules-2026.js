/* 2026년 귀속(2027년 5월 신고) 종합소득세 수치. 해가 바뀌면 이 파일만 복사해서 고치면 됩니다. 단위: 원 */
(function (root, make) {
  const rules = make();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.TAX_RULES = rules;
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    year: 2026,
    // [과세표준 상한, 세율, 누진공제]
    brackets: [
      [14e6, 0.06, 0],
      [50e6, 0.15, 1.26e6],
      [88e6, 0.24, 5.76e6],
      [150e6, 0.35, 15.44e6],
      [300e6, 0.38, 19.94e6],
      [500e6, 0.40, 25.94e6],
      [1000e6, 0.42, 35.94e6],
      [Infinity, 0.45, 65.94e6],
    ],
    localRate: 0.1,

    // 구간 공제표: [하한, 기본 공제액, 초과분 공제율]
    wageDeduction: { cap: 20e6, steps: [[0, 0, 0.7], [5e6, 3.5e6, 0.4], [15e6, 7.5e6, 0.15], [45e6, 12e6, 0.05], [100e6, 14.75e6, 0.02]] },
    pensionDeduction: { cap: 9e6, steps: [[0, 0, 1], [3.5e6, 3.5e6, 0.4], [7e6, 4.9e6, 0.2], [14e6, 6.3e6, 0.1]] },

    simpleExpenseSplit: 40e6, // 인적용역 단순경비율: 이 금액 초과분은 초과율
    otherIncome: { expenseRate: 0.6, separateLimit: 3e6, withholding: 0.2 },
    financial: { threshold: 20e6, rate: 0.14, grossUp: 0.1 },

    personal: { basic: 1.5e6, senior: 1e6, disabled: 2e6, woman: 5e5, womanIncomeLimit: 30e6, singleParent: 1e6 },
    card: {
      floorRate: 0.25, credit: 0.15, debit: 0.3, culture: 0.3, transit: 0.4, salaryLine: 70e6,
      baseLow: [3e6, 3.5e6, 4e6], baseHigh: [2.5e6, 2.75e6, 3e6], // 자녀 0 / 1 / 2명 이상
      extraLow: 3e6, extraHigh: 2e6,
    },
    yellowUmbrella: [[40e6, 6e6], [100e6, 4e6], [Infinity, 2e6]], // [사업소득금액 상한, 공제 한도]
    housingInterestCap: 20e6,
    combinedDeductionCap: 25e6,

    wageCredit: { line: 1.3e6, low: 0.55, base: 715e3, high: 0.3 },
    child: { one: 250e3, two: 550e3, more: 400e3, birth: [0, 300e3, 500e3, 700e3] },
    pensionAccount: { savingsCap: 6e6, totalCap: 9e6, salaryLine: 55e6, incomeLine: 45e6, high: 0.15, low: 0.12 },
    insurance: { cap: 1e6, rate: 0.12 },
    medical: { floorRate: 0.03, familyCap: 7e6, rate: 0.15 },
    education: { rate: 0.15 },
    donation: { line: 10e6, low: 0.15, high: 0.3 },
    rent: { cap: 10e6, salaryMax: 80e6, incomeMax: 70e6, salaryHigh: 55e6, incomeHigh: 45e6, high: 0.17, low: 0.15 },
    marriage: 500e3,
    standardCredit: { wage: 130e3, other: 70e3 },
    bookkeeping: { rate: 0.2, cap: 1e6 },
  };
});
