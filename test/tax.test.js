const test = require('node:test');
const eq = require('node:assert').strictEqual;
const R = require('../js/rules-2026.js');
const { compute, progressive } = require('../js/tax.js');
const credit = (r, n) => (r.credits.find((c) => c.name === n) || { amount: 0 }).amount;
const ded = (r, n) => (r.deductions.find((c) => c.name === n) || { amount: 0 }).amount;

test('세율표: 구간 경계에서 끊기지 않는다', () => {
  for (const [top] of R.brackets.slice(0, -1)) eq(progressive(top + 100, R) - progressive(top, R) < 50, true);
  eq(progressive(14e6, R), 840000); eq(progressive(50e6, R), 6240000);
  eq(progressive(88e6, R), 15360000); eq(progressive(1000e6, R), 384060000);
});
test('총급여 5천만원 1인: 손계산과 일치', () => {
  const r = compute({ salary: 50e6 }, R);
  eq(r.wage, 37750000); eq(r.base, 36250000); eq(r.gross, 4177500);
  eq(credit(r, '근로소득세액공제'), 660000); eq(credit(r, '표준세액공제'), 130000);
  eq(r.decided, 3387500); eq(r.local, 338750);
});
test('프리랜서: 3.3% 떼고 받은 돈을 돌려받는다', () => {
  const r = compute({ bizRevenue: 30e6, bizMode: 'rate', bizRate: 64.1, bizWithheld: 900000 }, R);
  eq(r.biz, 10770000); eq(r.base, 9270000); eq(r.gross, 556200);
  eq(r.decided, 486200); eq(r.due, -413800); eq(r.localDue, -41380);
});
test('인적용역 단순경비율: 4천만원 초과분은 초과율', () => {
  eq(compute({ bizRevenue: 50e6, bizMode: 'rate', bizRate: 64.1, bizRateOver: 49.7 }, R).biz, 50e6 - 25640000 - 4970000);
});
test('금융소득 2천만원 이하는 합산하지 않는다', () => {
  eq(compute({ salary: 50e6, interest: 20e6 }, R).decided, 3387500);
});
test('과세표준 1억 + 국내배당 3천만원: 추가 부담 159.5만원(지방세 포함)', () => {
  const a = compute({ bizRevenue: 101.5e6 }, R), b = compute({ bizRevenue: 101.5e6, dividendKr: 30e6 }, R);
  eq(a.base, 100e6); eq(b.grossUp, 1e6); eq(credit(b, '배당세액공제'), 1e6);
  eq(b.sum - a.sum, 1595000);
});
test('금융소득만 3천만원: 비교과세로 14%가 바닥', () => {
  const r = compute({ interest: 30e6 }, R);
  eq(r.gross, 4200000); eq(r.compare, 4200000);
});
test('해외계좌 직접 배당은 2천만원 이하여도 14%로 합산, 외국세액은 한도 내 공제', () => {
  const r = compute({ bizRevenue: 41.5e6, dividendDirect: 1e6, foreignTax: 150000 }, R);
  eq(r.gross, progressive(40e6, R) + 140000);
  eq(credit(r, '외국납부세액공제'), Math.floor(r.gross * 1e6 / r.total));
});
test('기타소득 300만원 이하: 유리한 쪽 자동 선택', () => {
  eq(compute({ salary: 30e6, otherRevenue: 5e6 }, R).otherIncluded, true);
  eq(compute({ salary: 150e6, otherRevenue: 5e6 }, R).otherIncluded, false);
  eq(compute({ salary: 150e6, otherRevenue: 10e6 }, R).otherIncluded, true);
});
test('신용카드: 25% 문턱, 기본 한도, 자녀 가산, 추가 한도', () => {
  eq(ded(compute({ salary: 40e6, cardCredit: 20e6 }, R), '신용카드 등'), 1500000);
  eq(ded(compute({ salary: 40e6, cardCredit: 60e6 }, R), '신용카드 등'), 3000000);
  eq(ded(compute({ salary: 40e6, cardCredit: 60e6, children: 1 }, R), '신용카드 등'), 3500000);
  eq(ded(compute({ salary: 80e6, cardCredit: 60e6, children: 2, cardTransit: 10e6 }, R), '신용카드 등'), 5000000);
});
test('자녀·출산·연금계좌', () => {
  const r = compute({ salary: 60e6, children: 3, childrenCredit: 3, birth: '3', pensionSaving: 8e6, irp: 5e6 }, R);
  eq(credit(r, '자녀세액공제'), 950000); eq(credit(r, '출산·입양'), 700000); eq(credit(r, '연금계좌'), 1080000);
});
test('의료비: 3% 문턱은 가족분에서 먼저, 모자라면 본인분에서', () => {
  const r = compute({ salary: 50e6, medicalSelf: 3e6, medicalFamily: 1e6, health: 2e6 }, R);
  eq(credit(r, '의료비'), 375000);
});
test('월세: 1천만원 한도, 소득 요건', () => {
  eq(credit(compute({ salary: 50e6, rent: 12e6 }, R), '월세'), 1700000);
  eq(credit(compute({ salary: 90e6, rent: 12e6, health: 3e6 }, R), '월세'), 0);
});
test('사업 결손은 근로소득에서 빠진다', () => {
  const r = compute({ salary: 50e6, bizRevenue: 10e6, bizCost: 15e6 }, R);
  eq(r.lossUsed, 5e6); eq(r.wage, 32750000);
});
test('중간예납은 지방소득세 기납부에 넣지 않는다', () => {
  const r = compute({ bizRevenue: 50e6, interim: 1e6 }, R);
  eq(r.localDue, Math.trunc(r.local / 10) * 10);
});
test('빈 입력은 0원', () => { eq(compute({}, R).sum, 0); });
