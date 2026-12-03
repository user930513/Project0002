-- 샘플 데이터 (D-020: 예전 코드그룹 4건 → cd_mst, 예전 상세코드 18건 → cd_dtl)
-- 정렬순서와 순서는 승인된 2차 목업(04_development/mockup/lib/mockData.ts)과 같다.
-- user_mst(개발용 관리자)는 setup.sh 가 비밀번호 해시를 만들어 넣는다.
-- 이미 있는 행은 건너뛴다.

INSERT INTO cd_mst (cd, cd_nm, sort_ord, use_yn, rmk) VALUES
  ('USER_STATUS',  '사용자 상태', 1, true, NULL),
  ('ORDER_STATUS', '주문 상태',   2, true, NULL),
  ('PAY_METHOD',   '결제 수단',   3, true, NULL),
  ('REGION',       '지역',        4, true, '광역 단위')
ON CONFLICT DO NOTHING;

INSERT INTO cd_dtl (cd, dtl_cd, dtl_cd_nm, sort_ord, use_yn, rmk) VALUES
  ('USER_STATUS',  'ACTIVE',    '활성',     1, true,  NULL),
  ('USER_STATUS',  'LOCKED',    '잠김',     2, true,  NULL),
  ('USER_STATUS',  'WITHDRAWN', '탈퇴',     3, true,  NULL),
  ('ORDER_STATUS', 'ORDERED',   '주문접수', 1, true,  NULL),
  ('ORDER_STATUS', 'PAID',      '결제완료', 2, true,  NULL),
  ('ORDER_STATUS', 'SHIPPING',  '배송중',   3, true,  NULL),
  ('ORDER_STATUS', 'DELIVERED', '배송완료', 4, true,  NULL),
  ('ORDER_STATUS', 'CANCELED',  '취소',     5, true,  NULL),
  ('PAY_METHOD',   'CARD',      '신용카드', 1, true,  NULL),
  ('PAY_METHOD',   'BANK',      '계좌이체', 2, true,  NULL),
  ('PAY_METHOD',   'VBANK',     '가상계좌', 3, true,  NULL),
  ('PAY_METHOD',   'POINT',     '포인트',   4, false, '추후 도입 예정'),
  ('REGION',       'SEOUL',     '서울',     1, true,  NULL),
  ('REGION',       'BUSAN',     '부산',     2, true,  NULL),
  ('REGION',       'DAEGU',     '대구',     3, true,  NULL),
  ('REGION',       'INCHEON',   '인천',     4, true,  NULL),
  ('REGION',       'GWANGJU',   '광주',     5, true,  NULL),
  ('REGION',       'DAEJEON',   '대전',     6, true,  NULL)
ON CONFLICT DO NOTHING;
