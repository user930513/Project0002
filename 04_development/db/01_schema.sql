-- 기본 템플릿 스키마 (03_design/data-model.md 기준)
-- 여러 번 실행해도 안전하도록 IF NOT EXISTS 사용

SET client_min_messages = warning;

CREATE TABLE IF NOT EXISTS users (
  id            bigserial    PRIMARY KEY,
  email         varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  name          varchar(100) NOT NULL,
  role          varchar(20)  NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'USER')),
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS common_code (
  code       varchar(50)  PRIMARY KEY,
  code_name  varchar(100) NOT NULL,
  sort_order integer      NOT NULL DEFAULT 0,
  use_yn     boolean      NOT NULL DEFAULT true,
  remark     varchar(500),
  created_at timestamptz  NOT NULL DEFAULT now(),
  updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS code_group (
  group_code varchar(50)  PRIMARY KEY,
  group_name varchar(100) NOT NULL,
  use_yn     boolean      NOT NULL DEFAULT true,
  remark     varchar(500),
  created_at timestamptz  NOT NULL DEFAULT now(),
  updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS code_detail (
  group_code varchar(50)  NOT NULL REFERENCES code_group (group_code) ON DELETE RESTRICT,
  code       varchar(50)  NOT NULL,
  code_name  varchar(100) NOT NULL,
  sort_order integer      NOT NULL DEFAULT 0,
  use_yn     boolean      NOT NULL DEFAULT true,
  remark     varchar(500),
  created_at timestamptz  NOT NULL DEFAULT now(),
  updated_at timestamptz  NOT NULL DEFAULT now(),
  PRIMARY KEY (group_code, code)
);
