-- 예전 구조의 user_mst(role_cd)를 새 구조(grp_cd)로 옮긴다 (D-023, T-007).
-- user_mst 에 role_cd 컬럼이 있을 때만 실행하고, 없으면(처음 만든 DB, 이미 옮긴 DB) 아무것도 하지 않는다.
-- 02_seed.sql 다음에 실행해야 한다 (옮길 그룹 ADMIN_GRP, DEFAULT 가 있어야 FK 를 걸 수 있다).
--
-- 옮기는 규칙 (data-model.md "권한 기초 데이터"):
--   role_cd = 'ADMIN' → grp_cd = 'ADMIN_GRP' (관리자 그룹, 롤 ADMIN 레벨 9)
--   그 밖의 값        → grp_cd = 'DEFAULT'   (기본 그룹, 롤 USER)
--
-- 한 트랜잭션으로 실행한다. 중간에 실패하면 전부 되돌려 예전 구조 그대로 남는다.

BEGIN;

DO $$
DECLARE
  n_admin integer;
  n_default integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'user_mst' AND column_name = 'role_cd'
  ) THEN
    RETURN;
  END IF;

  -- 1. 새 컬럼. 값을 채우기 전이라 처음에는 NULL 을 허용한다
  ALTER TABLE user_mst ADD COLUMN grp_cd varchar(50);

  -- 2. 기존 사용자의 그룹을 정한다
  UPDATE user_mst
     SET grp_cd = CASE WHEN role_cd = 'ADMIN' THEN 'ADMIN_GRP' ELSE 'DEFAULT' END;
  SELECT count(*) FILTER (WHERE grp_cd = 'ADMIN_GRP'), count(*) FILTER (WHERE grp_cd = 'DEFAULT')
    INTO n_admin, n_default
    FROM user_mst;

  -- 3. 새 구조의 제약 (01_schema.sql 의 user_mst 와 같게): NOT NULL, 기본값 DEFAULT, FK → user_grp (ON DELETE RESTRICT)
  ALTER TABLE user_mst
    ALTER COLUMN grp_cd SET DEFAULT 'DEFAULT',
    ALTER COLUMN grp_cd SET NOT NULL,
    ADD CONSTRAINT user_mst_grp_cd_fkey FOREIGN KEY (grp_cd) REFERENCES user_grp (grp_cd) ON DELETE RESTRICT;

  -- 4. 예전 컬럼 삭제 (CHECK 제약 user_mst_role_cd_check 도 함께 없어진다)
  ALTER TABLE user_mst DROP COLUMN role_cd;

  RAISE NOTICE 'user_mst.role_cd → grp_cd 이전 완료: ADMIN_GRP %명, DEFAULT %명', n_admin, n_default;
END
$$;

COMMIT;
