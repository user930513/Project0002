-- 이메일 로그인 구조(T-007)의 user_mst 를 아이디 로그인 구조로 옮긴다 (D-032, T-011).
-- user_mst 에 login_id 컬럼이 없을 때만 실행하고, 있으면(처음 만든 DB, 이미 옮긴 DB) 아무것도 하지 않는다.
-- 03_migrate_user_grp.sql 다음에 실행한다. (cd_dtl.cd_val 은 01_schema.sql 이 넣는다)
--
-- 옮기는 규칙 (data-model.md "기존 사용자 이전"):
--   login_id   : 이메일의 @ 앞부분을 소문자로 바꾸고 영문·숫자만 남긴 값 (예: admin@example.com → admin)
--                규칙(^[a-z][a-z0-9]{3,19}$)에 맞지 않거나 겹치면 'user' + 사용자 번호 (예: user12)
--                겹칠 때는 사용자 번호(user_id)가 작은(먼저 가입한) 사용자가 그 아이디를 갖는다.
--                규칙에 맞지 않는 사용자의 'user' + 번호를 먼저 정하고, 그 뒤 user_id 순으로 정한다.
--                그래도 정할 수 없으면(드문 경우) 오류를 내고 전부 되돌린다.
--   pwd_chg_dt : 이전 시점 now()
--   login_fail_cnt = 0, lock_yn = false
--   email      : NULL 허용으로 바꾸고, 대소문자를 구분하던 UNIQUE 를 대소문자 무시 UNIQUE 로 바꾼다
--
-- 한 트랜잭션으로 실행한다. 중간에 실패하면 전부 되돌려 예전 구조 그대로 남는다.

BEGIN;

DO $$
DECLARE
  r record;
  cand text;
  n_derived integer := 0;
  n_fallback integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'user_mst' AND column_name = 'email'
  ) OR EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'user_mst' AND column_name = 'login_id'
  ) THEN
    RETURN;
  END IF;

  -- 1. 새 컬럼. login_id 는 값을 채우기 전이라 처음에는 NULL 을 허용한다
  ALTER TABLE user_mst
    ADD COLUMN login_id varchar(20),
    ADD COLUMN login_fail_cnt integer NOT NULL DEFAULT 0,
    ADD COLUMN lock_yn boolean NOT NULL DEFAULT false,
    ADD COLUMN pwd_chg_dt timestamptz NOT NULL DEFAULT now();

  -- 2. login_id 후보: 이메일 @ 앞부분 → 소문자 → 영문·숫자만
  CREATE TEMP TABLE login_id_cand ON COMMIT DROP AS
    SELECT user_id, regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9]', '', 'g') AS cand
    FROM user_mst;

  -- 2-1. 규칙에 맞지 않는 사용자: 'user' + 사용자 번호
  UPDATE user_mst u SET login_id = 'user' || u.user_id
    FROM login_id_cand c
   WHERE c.user_id = u.user_id AND c.cand !~ '^[a-z][a-z0-9]{3,19}$';

  -- 2-2. 규칙에 맞는 사용자: 사용자 번호 순으로, 이미 쓰인 아이디면 'user' + 사용자 번호
  FOR r IN
    SELECT c.user_id, c.cand FROM login_id_cand c
    JOIN user_mst u ON u.user_id = c.user_id
    WHERE u.login_id IS NULL
    ORDER BY c.user_id
  LOOP
    cand := r.cand;
    IF EXISTS (SELECT 1 FROM user_mst WHERE login_id = cand) THEN
      cand := 'user' || r.user_id;
      IF EXISTS (SELECT 1 FROM user_mst WHERE login_id = cand) THEN
        RAISE EXCEPTION 'user_mst 이전 실패: 사용자 번호 %의 로그인 아이디를 정할 수 없습니다 (% 와 user% 가 모두 쓰임)',
          r.user_id, r.cand, r.user_id;
      END IF;
    END IF;
    UPDATE user_mst SET login_id = cand WHERE user_id = r.user_id;
  END LOOP;

  SELECT count(*) FILTER (WHERE u.login_id = c.cand), count(*) FILTER (WHERE u.login_id <> c.cand)
    INTO n_derived, n_fallback
    FROM user_mst u JOIN login_id_cand c ON c.user_id = u.user_id;

  -- 3. 새 구조의 제약 (01_schema.sql 의 user_mst 와 같게)
  ALTER TABLE user_mst
    ALTER COLUMN login_id SET NOT NULL,
    ADD CONSTRAINT user_mst_login_id_key UNIQUE (login_id),
    ADD CONSTRAINT user_mst_login_id_check CHECK (login_id ~ '^[a-z][a-z0-9]{3,19}$');

  -- 4. 이메일: 선택 입력, 값이 있으면 대소문자 무시 UNIQUE
  ALTER TABLE user_mst ALTER COLUMN email DROP NOT NULL;
  ALTER TABLE user_mst DROP CONSTRAINT IF EXISTS user_mst_email_key;
  CREATE UNIQUE INDEX user_mst_email_lower_key ON user_mst (lower(email));

  RAISE NOTICE 'user_mst 로그인 아이디 이전 완료: 이메일에서 만든 아이디 %명, user+번호 %명', n_derived, n_fallback;
END
$$;

COMMIT;
