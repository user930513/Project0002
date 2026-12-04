-- 기본 템플릿 스키마 (03_design/data-model.md 기준, D-017·D-018·D-023)
-- 여러 번 실행해도 안전하도록 IF EXISTS / IF NOT EXISTS 사용
-- 이미 있는 테이블은 건드리지 않는다. 예전 구조의 user_mst(role_cd)는 03_migrate_user_grp.sql 이 grp_cd 로 옮기고,
-- 이메일 로그인 구조의 user_mst·cd_dtl 은 04_migrate_login_id.sql 이 새 컬럼을 넣는다.

SET client_min_messages = warning;

-- 예전 테이블 (D-017 이전 구조). 개발용 DB라 데이터는 보존하지 않고 지운다.
DROP TABLE IF EXISTS code_detail;
DROP TABLE IF EXISTS code_group;
DROP TABLE IF EXISTS common_code;
DROP TABLE IF EXISTS users;

-- 롤 마스터 (R-023). 레벨은 1~9, 9가 최고 레벨 (D-025)
CREATE TABLE IF NOT EXISTS role_mst (
  role_cd  varchar(50)  PRIMARY KEY,
  role_nm  varchar(100) NOT NULL,
  role_lvl integer      NOT NULL CHECK (role_lvl BETWEEN 1 AND 9),
  sort_ord integer      NOT NULL DEFAULT 0,
  use_yn   boolean      NOT NULL DEFAULT true,
  rmk      varchar(500),
  reg_dt   timestamptz  NOT NULL DEFAULT now(),
  upd_dt   timestamptz  NOT NULL DEFAULT now()
);

-- 사용자 그룹 (R-021). 그룹이 쓰고 있는 롤은 삭제 불가
CREATE TABLE IF NOT EXISTS user_grp (
  grp_cd   varchar(50)  PRIMARY KEY,
  grp_nm   varchar(100) NOT NULL,
  role_cd  varchar(50)  NOT NULL REFERENCES role_mst (role_cd) ON DELETE RESTRICT,
  sort_ord integer      NOT NULL DEFAULT 0,
  use_yn   boolean      NOT NULL DEFAULT true,
  rmk      varchar(500),
  reg_dt   timestamptz  NOT NULL DEFAULT now(),
  upd_dt   timestamptz  NOT NULL DEFAULT now()
);

-- 사용자 마스터. 사용자가 있는 그룹은 삭제 불가 (R-021, R-024)
-- 로그인 아이디(R-017), 이메일 선택(값이 있으면 대소문자 무시 UNIQUE), 로그인 실패 잠금(R-028), 비밀번호 변경일(R-029) (D-032)
-- 제약 이름을 정해 두어 예전 구조에서 옮긴 DB(03_migrate_user_grp.sql, 04_migrate_login_id.sql)와 같은 이름이 되게 한다
CREATE TABLE IF NOT EXISTS user_mst (
  user_id        bigserial    PRIMARY KEY,
  login_id       varchar(20)  NOT NULL,
  email          varchar(255),
  login_fail_cnt integer      NOT NULL DEFAULT 0,
  lock_yn        boolean      NOT NULL DEFAULT false,
  pwd_chg_dt     timestamptz  NOT NULL DEFAULT now(),
  pwd_hash       varchar(255) NOT NULL,
  user_nm        varchar(100) NOT NULL,
  grp_cd         varchar(50)  NOT NULL DEFAULT 'DEFAULT',
  reg_dt         timestamptz  NOT NULL DEFAULT now(),
  upd_dt         timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT user_mst_login_id_key UNIQUE (login_id),
  CONSTRAINT user_mst_login_id_check CHECK (login_id ~ '^[a-z][a-z0-9]{3,19}$'),
  CONSTRAINT user_mst_grp_cd_fkey FOREIGN KEY (grp_cd) REFERENCES user_grp (grp_cd) ON DELETE RESTRICT
);
-- 이메일: 값이 있을 때만 대소문자 무시 UNIQUE (NULL 은 여러 건 가능). 예전 구조의 DB 에는 04_migrate_login_id.sql 이 만든다
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'user_mst' AND column_name = 'login_id') THEN
    CREATE UNIQUE INDEX IF NOT EXISTS user_mst_email_lower_key ON user_mst (lower(email));
  END IF;
END
$$;

-- 대메뉴 (R-025). 소메뉴가 있으면 삭제 불가
CREATE TABLE IF NOT EXISTS menu_mst (
  menu_cd  varchar(50)  PRIMARY KEY,
  menu_nm  varchar(100) NOT NULL,
  sort_ord integer      NOT NULL DEFAULT 0,
  use_yn   boolean      NOT NULL DEFAULT true,
  reg_dt   timestamptz  NOT NULL DEFAULT now(),
  upd_dt   timestamptz  NOT NULL DEFAULT now()
);

-- 소메뉴(화면) (R-025). 경로는 "/" 로 시작하고 전체에서 중복 불가
CREATE TABLE IF NOT EXISTS menu_dtl (
  menu_cd     varchar(50)  NOT NULL REFERENCES menu_mst (menu_cd) ON DELETE RESTRICT,
  menu_dtl_cd varchar(50)  NOT NULL,
  menu_dtl_nm varchar(100) NOT NULL,
  menu_url    varchar(200) NOT NULL UNIQUE CHECK (menu_url LIKE '/%'),
  sort_ord    integer      NOT NULL DEFAULT 0,
  use_yn      boolean      NOT NULL DEFAULT true,
  reg_dt      timestamptz  NOT NULL DEFAULT now(),
  upd_dt      timestamptz  NOT NULL DEFAULT now(),
  PRIMARY KEY (menu_cd, menu_dtl_cd)
);

-- 그룹별 화면 권한 (R-021). 행이 없으면 조회·저장 모두 없음.
-- 그룹·소메뉴를 삭제하면 권한도 함께 지운다. 저장 권한은 조회 권한이 있을 때만
CREATE TABLE IF NOT EXISTS menu_user_role (
  grp_cd      varchar(50) NOT NULL REFERENCES user_grp (grp_cd) ON DELETE CASCADE,
  menu_cd     varchar(50) NOT NULL,
  menu_dtl_cd varchar(50) NOT NULL,
  read_yn     boolean     NOT NULL DEFAULT false,
  save_yn     boolean     NOT NULL DEFAULT false,
  reg_dt      timestamptz NOT NULL DEFAULT now(),
  upd_dt      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (grp_cd, menu_cd, menu_dtl_cd),
  FOREIGN KEY (menu_cd, menu_dtl_cd) REFERENCES menu_dtl (menu_cd, menu_dtl_cd) ON DELETE CASCADE,
  CHECK (NOT save_yn OR read_yn)
);

-- 코드 마스터
CREATE TABLE IF NOT EXISTS cd_mst (
  cd       varchar(50)  PRIMARY KEY,
  cd_nm    varchar(100) NOT NULL,
  sort_ord integer      NOT NULL DEFAULT 0,
  use_yn   boolean      NOT NULL DEFAULT true,
  rmk      varchar(500),
  reg_dt   timestamptz  NOT NULL DEFAULT now(),
  upd_dt   timestamptz  NOT NULL DEFAULT now()
);

-- 코드 상세. 상세코드가 있으면 코드(cd_mst) 삭제 불가. cd_val 은 코드값(설정값 등, D-032)
CREATE TABLE IF NOT EXISTS cd_dtl (
  cd        varchar(50)  NOT NULL REFERENCES cd_mst (cd) ON DELETE RESTRICT,
  dtl_cd    varchar(50)  NOT NULL,
  dtl_cd_nm varchar(100) NOT NULL,
  cd_val    varchar(100),
  sort_ord  integer      NOT NULL DEFAULT 0,
  use_yn    boolean      NOT NULL DEFAULT true,
  rmk       varchar(500),
  reg_dt    timestamptz  NOT NULL DEFAULT now(),
  upd_dt    timestamptz  NOT NULL DEFAULT now(),
  PRIMARY KEY (cd, dtl_cd)
);

-- 이메일 로그인 구조(T-007)의 DB 에서 옮길 때: 코드값 컬럼 추가 (D-032). 이미 있으면 건너뛴다.
-- 02_seed.sql 의 시스템 설정 코드가 이 컬럼을 쓰므로 여기서 넣는다. 옮긴 DB 에서는 이 컬럼이 맨 끝에 붙는다
ALTER TABLE cd_dtl ADD COLUMN IF NOT EXISTS cd_val varchar(100);
