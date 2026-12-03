# T-008 통합 테스트: 기본 템플릿 DB 연결 버전

| 항목 | 내용 |
|---|---|
| 작업 ID | T-008 |
| 담당 | 테스터 AI (개발에 참여하지 않은 개발자 AI) |
| 지시 | 개발 PM, 2026-12-03 |
| 우선순위 | 높음 |
| 상태 | 완료 (2026-12-03) |

## 목표
`05_test/test-plan.md`대로, 설계서만 기준으로 DB 연결 버전(`04_development/web`)을 독립적으로 테스트하고 결과를 남긴다.

## 범위
**할 일**
1. `05_test/test-cases.md`: 시나리오 TS-01~13의 세부 단계와 기대 결과를 설계서에서 뽑아 작성한다. 각 케이스에 근거(요구사항·설계서 절·결정 ID)를 적는다.
2. 테스트를 자동 스크립트(Playwright, API 직접 호출, psql)로 실행한다. 개발자 AI의 기존 검증 스크립트는 보지 않고 새로 작성한다(독립성).
3. `05_test/defects.md`: 결함을 계획서 5장 형식으로 적는다. 없으면 "없음".
4. `05_test/test-report.md`: 실행 일시·환경, 시나리오별 결과(케이스 수, 통과/실패), 결함 요약, 결정 필요, 실행 방법(스크립트 위치)을 적는다.

**하지 않을 일**
- 제품 코드(`04_development/**`)와 설계 문서 수정. 결함은 고치지 말고 기록만 한다.

## 참고 자료
- `05_test/test-plan.md`
- `02_analysis/requirements.md`, `03_design/*.md`, `01_setup/decision-log.md`
- `04_development/db/README.md`, `04_development/web/README.md` (실행 방법만)

## 완료 기준
1. TS-01~13 모든 시나리오의 케이스 작성과 실행
2. 결과 문서 3개(test-cases, defects, test-report) 작성
3. 테스트 후 DB를 `reset.sh`로 기초 상태로 되돌림
