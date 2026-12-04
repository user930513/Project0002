-- 기초 데이터
-- 1) 권한 기초 데이터 (data-model.md "권한 기초 데이터", D-026. 롤·그룹 정렬순서는 D-029)
-- 2) 샘플 데이터 (D-020: 예전 코드그룹 4건 → cd_mst, 예전 상세코드 18건 → cd_dtl)
-- 3) 시스템 설정 코드 (data-model.md "시스템 설정 코드", D-032: SYS_CONFIG 의 LOGIN_FAIL_LIMIT=5, PWD_CHG_CYCLE=12)
-- 정렬순서와 순서는 승인된 4차 목업(04_development/mockup/lib/mockData.ts)과 같다.
-- 목업 확인용 VIEWER 그룹은 넣지 않는다.
-- user_mst(개발용 관리자)는 setup.sh 가 비밀번호 해시를 만들어 넣는다.
-- 이미 있는 행은 건너뛴다.

-- ---------- 권한 기초 데이터 ----------

INSERT INTO role_mst (role_cd, role_nm, role_lvl, sort_ord, use_yn, rmk) VALUES
  ('ADMIN', '관리자', 9, 1, true, NULL),
  ('USER',  '일반',   1, 2, true, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO user_grp (grp_cd, grp_nm, role_cd, sort_ord, use_yn, rmk) VALUES
  ('ADMIN_GRP', '관리자 그룹', 'ADMIN', 1, true, NULL),
  ('DEFAULT',   '기본 그룹',   'USER',  2, true, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO menu_mst (menu_cd, menu_nm, sort_ord, use_yn) VALUES
  ('SYS',  '시스템 관리', 1, true),
  ('BASE', '기준정보',    2, true)
ON CONFLICT DO NOTHING;

INSERT INTO menu_dtl (menu_cd, menu_dtl_cd, menu_dtl_nm, menu_url, sort_ord, use_yn) VALUES
  ('SYS',  'USER', '사용자 관리', '/users',  1, true),
  ('SYS',  'GRP',  '그룹 관리',   '/groups', 2, true),
  ('SYS',  'ROLE', '롤 관리',     '/roles',  3, true),
  ('SYS',  'MENU', '메뉴 관리',   '/menus',  4, true),
  ('BASE', 'CODE', '코드 관리',   '/codes',  1, true)
ON CONFLICT DO NOTHING;

-- DEFAULT 그룹: 코드 관리 조회·저장 (지금까지 일반 사용자가 쓰던 범위와 같음).
-- ADMIN_GRP 는 최고 레벨 롤이라 행이 없어도 모든 화면을 쓴다 (R-026)
INSERT INTO menu_user_role (grp_cd, menu_cd, menu_dtl_cd, read_yn, save_yn) VALUES
  ('DEFAULT', 'BASE', 'CODE', true, true)
ON CONFLICT DO NOTHING;

-- ---------- 샘플 데이터 (D-020) ----------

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

-- ---------- 시스템 설정 코드 (D-032) ----------
-- 값(cd_val)이 없거나 1 이상의 정수가 아니면(행 삭제·미사용, SYS_CONFIG 코드 미사용 포함) 서버는 기본값(5회, 12개월)을 쓴다 (D-034)

INSERT INTO cd_mst (cd, cd_nm, sort_ord, use_yn, rmk) VALUES
  ('SYS_CONFIG', '시스템 설정', 5, true, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO cd_dtl (cd, dtl_cd, dtl_cd_nm, cd_val, sort_ord, use_yn, rmk) VALUES
  ('SYS_CONFIG', 'LOGIN_FAIL_LIMIT', '로그인 실패 허용 횟수',    '5',  1, true, NULL),
  ('SYS_CONFIG', 'PWD_CHG_CYCLE',    '비밀번호 변경 주기(개월)', '12', 2, true, NULL)
ON CONFLICT DO NOTHING;
