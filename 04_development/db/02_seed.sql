-- 샘플 데이터 (목업 web/lib/mockData.ts 와 같은 내용)
-- users 는 비밀번호 해시 방식이 T-002에서 정해지므로 여기서 넣지 않는다.
-- 이미 있는 행은 건너뛴다.

INSERT INTO common_code (code, code_name, sort_order, use_yn, remark, created_at, updated_at) VALUES
  ('DEPT_HR',    '인사팀',     1,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_FIN',   '재무팀',     2,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_DEV',   '개발팀',     3,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-25T14:30:00+09:00'),
  ('DEPT_SALES', '영업팀',     4,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_MKT',   '마케팅팀',   5,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_CS',    '고객지원팀', 6,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-25T14:30:00+09:00'),
  ('DEPT_PLAN',  '기획팀',     7,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_LEGAL', '법무팀',     8,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_QA',    '품질관리팀', 9,  true,  NULL, '2026-11-20T09:00:00+09:00', '2026-11-20T09:00:00+09:00'),
  ('DEPT_OPS',   '운영팀',     10, false, '2026년 조직 개편으로 미사용', '2026-11-20T09:00:00+09:00', '2026-11-25T14:30:00+09:00')
ON CONFLICT DO NOTHING;

INSERT INTO code_group (group_code, group_name, use_yn, remark) VALUES
  ('USER_STATUS',  '사용자 상태', true, NULL),
  ('ORDER_STATUS', '주문 상태',   true, NULL),
  ('PAY_METHOD',   '결제 수단',   true, NULL),
  ('REGION',       '지역',        true, '광역 단위')
ON CONFLICT DO NOTHING;

INSERT INTO code_detail (group_code, code, code_name, sort_order, use_yn, remark) VALUES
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
