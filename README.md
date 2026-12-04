# Project0002

## 역할
- **총괄 PM**: 프로젝트 방향, 우선순위, 최종 의사결정
- **개발 PM (Claude)**: 개발자 AI 작업 배분·관리, 진행 현황 보고, 품질 관리

## 폴더 구조
| 폴더 | 단계 | 내용 |
|---|---|---|
| `01_setup` | 세팅 | 개발 환경, 규칙, 협업 방식 |
| `02_analysis` | 분석 | 요구사항, 현황 분석, 범위 |
| `03_design` | 설계 | 아키텍처, 데이터, API, 화면 |
| `04_development` | 개발 | 소스 코드, 구현 현황 |
| `05_test` | 테스트 | 테스트 계획·결과, 결함 관리 |
| `06_operation` | 운영 | 배포, 운영 매뉴얼, 장애 대응 |

## 설치된 스킬
| 스킬 | 위치 | 용도 |
|---|---|---|
| hallmark | `.claude/skills/hallmark` | 웹 페이지/UI 디자인 (`/hallmark`) |

## 개발 도구
| 도구 | 위치 | 용도 |
|---|---|---|
| DB 셋업 | `04_development/db/setup.sh` | 클라우드 세션 VM의 PostgreSQL에 DB·테이블·샘플 데이터·개발용 관리자 생성 |
| DB 초기화 | `04_development/db/reset.sh` | 개발용 DB 데이터를 처음 상태로 되돌림 |
| 목업 | `04_development/mockup` | 가짜 데이터로 동작하는 목업 (새 화면은 여기서 먼저 만들어 승인받음) |
| 모바일 미리보기 | `04_development/preview/build.sh` | 목업을 Claude 앱(모바일)에서 볼 수 있는 한 장짜리 HTML로 빌드 |
