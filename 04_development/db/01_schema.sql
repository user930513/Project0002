-- 기본 템플릿 스키마 (03_design/data-model.md 기준, D-017·D-018)
-- 여러 번 실행해도 안전하도록 IF EXISTS / IF NOT EXISTS 사용

SET client_min_messages = warning;

-- 예전 테이블 (D-017 이전 구조). 개발용 DB라 데이터는 보존하지 않고 지운다.
DROP TABLE IF EXISTS code_detail;
DROP TABLE IF EXISTS code_group;
DROP TABLE IF EXISTS common_code;
DROP TABLE IF EXISTS users;

-- 사용자 마스터
CREATE TABLE IF NOT EXISTS user_mst (
  user_id  bigserial    PRIMARY KEY,
  email    varchar(255) NOT NULL UNIQUE,
  pwd_hash varchar(255) NOT NULL,
  user_nm  varchar(100) NOT NULL,
  role_cd  varchar(20)  NOT NULL DEFAULT 'USER' CHECK (role_cd IN ('ADMIN', 'USER')),
  reg_dt   timestamptz  NOT NULL DEFAULT now(),
  upd_dt   timestamptz  NOT NULL DEFAULT now()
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

-- 코드 상세. 상세코드가 있으면 코드(cd_mst) 삭제 불가
CREATE TABLE IF NOT EXISTS cd_dtl (
  cd        varchar(50)  NOT NULL REFERENCES cd_mst (cd) ON DELETE RESTRICT,
  dtl_cd    varchar(50)  NOT NULL,
  dtl_cd_nm varchar(100) NOT NULL,
  sort_ord  integer      NOT NULL DEFAULT 0,
  use_yn    boolean      NOT NULL DEFAULT true,
  rmk       varchar(500),
  reg_dt    timestamptz  NOT NULL DEFAULT now(),
  upd_dt    timestamptz  NOT NULL DEFAULT now(),
  PRIMARY KEY (cd, dtl_cd)
);
