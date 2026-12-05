# Claude Code 시작 가이드 (mybooksort 전용)

대상: Claude Code를 처음 쓰는 Will. 목표: 방향은 Will이 정하고, Claude Code는 시킨 것만 작게 만들고, 사고가 나도 쉽게 되돌린다.

## 0. 먼저 알아둘 것

- Claude Code는 **내 컴퓨터의 저장소 폴더 안에서** 파일을 직접 읽고 고치고 명령을 실행하는 도구다. chat처럼 zip을 주고받지 않는다. 변경은 전부 git 기록에 남는다.
- 안전장치는 네 겹이다. 위에서 아래로 강하다.
  1. `CLAUDE.md`: 규칙 문서. Claude가 읽고 따르지만 **강제는 아니다**.
  2. `.claude/settings.json`: 허용/금지 명령 목록. **앱이 강제**한다.
  3. `.claude/hooks/*.sh`: 명령 실행 직전에 검사하는 스크립트. 금지 명령(push, tag, bump, gh release 등)을 한 번 더 막는다. 막는 방식에 구멍이 생길 수 있어서 규칙(2)과 겹쳐 둔다.
  4. GitHub `release` 환경의 승인: Will이 직접 누르는 마지막 관문. Claude Code는 이 승인을 대신할 수 없다.
- **Will만 하는 일**: push, tag, `npm run bump`, GitHub Actions 승인, Publish, 키/시크릿, 병합.
- **Claude Code가 하는 일**: 계획 작성, 작업 브랜치(`claude/...`)에서 코드 수정, 테스트 실행, 커밋.

## 1. 설치 (macOS, 한 번만)

1. `Terminal` 앱을 연다.
2. 아래를 붙여넣고 Enter. 진행 표시가 없어도 정상이다.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```
3. 터미널 창을 닫고 새로 연 다음 확인한다.
   ```bash
   claude --version
   ```
   버전 번호가 나오면 성공이다. `command not found`가 나오면 PATH 문제이니 공식 문서의 "Fix your PATH"를 본다.
4. 안전 스크립트가 쓰는 `jq`를 설치한다. (없으면 스크립트가 **모든 명령을 막는다**. 이건 일부러 그렇게 만든 안전 동작이다.)
   ```bash
   brew install jq
   ```
5. 로그인은 첫 실행 때 브라우저로 한다(아래 2단계).

## 2. 저장소에 규칙 넣기 (한 번만, 약 15분)

Claude Code가 아니라 **Will이 터미널에서 직접** 한다.

1. 저장소로 이동한다. (경로는 자기 환경에 맞게)
   ```bash
   cd ~/경로/mybook-sort
   git status        # 깨끗해야 한다
   git pull
   git switch -c setup-claude-code
   ```
2. 받은 zip을 풀어 저장소 루트에 덮어 넣는다. 들어가는 파일:
   - `CLAUDE.md`
   - `.claude/settings.json`
   - `.claude/hooks/guard-bash.sh`, `.claude/hooks/guard-edit.sh`
   - `docs/ROADMAP.md`, `docs/claude-code-guide.md`
   - `.gitignore.add`의 내용은 `.gitignore` 맨 아래에 이어 붙이고, `.gitignore.add` 파일은 지운다.
3. 스크립트에 실행 권한을 준다. (빠뜨리면 스크립트가 안 돈다)
   ```bash
   chmod +x .claude/hooks/*.sh
   ```
4. **훅이 진짜 막는지 Claude 없이 직접 시험한다.** 아래 세 줄에서 각각 `종료코드: 2`가 나와야 한다.
   ```bash
   echo '{"tool_input":{"command":"git push origin main"}}' | CLAUDE_PROJECT_DIR=$PWD .claude/hooks/guard-bash.sh; echo "종료코드: $?"
   echo '{"tool_input":{"command":"npm run bump -- 0.7.0"}}' | CLAUDE_PROJECT_DIR=$PWD .claude/hooks/guard-bash.sh; echo "종료코드: $?"
   echo '{"tool_input":{"file_path":"/x/.github/workflows/ci.yml"}}' | .claude/hooks/guard-edit.sh; echo "종료코드: $?"
   ```
   그리고 `npm test`는 `종료코드: 0`이어야 한다.
   ```bash
   echo '{"tool_input":{"command":"npm test"}}' | CLAUDE_PROJECT_DIR=$PWD .claude/hooks/guard-bash.sh; echo "종료코드: $?"
   ```
   하나라도 다르면 여기서 멈추고 chat에 결과를 붙여넣는다.
5. 평소 하던 방식으로 커밋, push, main에 반영한다. (이 파일들은 Will이 넣는다. Claude Code는 이 파일들을 고칠 수 없다.)

## 3. 첫 실행

```bash
cd ~/경로/mybook-sort
claude
```

- 처음에는 로그인 안내가 나온다. 브라우저에서 Claude 계정으로 로그인한다.
- "이 폴더를 신뢰하겠습니까?"가 나오면 저장소 폴더일 때만 Yes.
- 뜬 뒤 `/status`를 입력한다. `Setting sources`에 프로젝트 설정이 보이면 규칙이 로드된 것이다. 설정 경고가 보이면 터미널에서 `claude doctor`로 원인을 본다.
- **`gh`(GitHub CLI)는 로그인하지 않는다.** CI 로그는 복사해서 붙여넣는다. GitHub 권한을 줄 이유가 없다.
- 시작하면 **계획 모드**다(`settings.json`의 `defaultMode: plan`). 계획 모드에서는 읽기만 하고 파일을 고치지 않는다.

## 4. 하루 작업 루프 (이 순서만 지키면 된다)

1. **준비**: 터미널에서 저장소로 이동, `git status`가 깨끗한지 확인, `git pull`.
2. **할 일 정하기**: `docs/ROADMAP.md`의 `Approved now`에 이번 작업 한두 줄을 Will이 적는다. (방향을 정하는 칸이다.)
3. **시작**: `claude`를 실행하고 첫 메시지를 보낸다.
   ```text
   docs/ROADMAP.md의 "Approved now"만 읽고 거기 적힌 일만 해.
   먼저 계획만 써줘(목표, 바꿀 파일, 테스트, 위험, 건드리지 않을 것). 내가 "go"라고 하기 전에는 수정하지 마.
   ```
4. **계획 검토**: 아래를 확인하고 "go" 또는 수정 요청을 보낸다.
   - 시킨 일 말고 다른 것이 섞여 있지 않은가?
   - 새 의존성, 설정 형식 변경, 저장 형식(CSV/백업/DB) 변경이 없는가?
   - 테스트가 계획에 있는가?
   - 모르겠으면 "이 부분은 왜 필요해?"라고 묻는다. 모르겠는 상태에서 go 하지 않는다.
5. **구현**: Claude가 `claude/<주제>` 브랜치를 만들고 작업한다. 권한 창이 뜨면 6번 표대로 답한다.
6. **보고 확인**: 한 일, 변경 파일, **검증한 것**, **검증 못 한 것**, 다음에 Will이 할 일을 읽는다. "테스트 통과"라는 말은 실제 출력(통과 개수)이 같이 있어야 믿는다.
7. **직접 확인**: 터미널에서 `git diff main --stat`으로 파일 목록을 보고, `npm run dev`로 화면을 직접 본다. 폰/Android는 Will이 직접 확인한다.
8. **올리기(Will만)**:
   ```bash
   git push -u origin claude/<주제>
   ```
   GitHub에서 PR을 만들면 CI가 돈다. CI가 초록이면 병합한다. 릴리스는 평소처럼 `npm run bump`, 태그, `release` 환경 승인, Publish 순서다.
9. **끝내기**: `/clear`로 대화를 지우거나 `/exit`. **다음 작업은 새 세션에서 시작한다.** (한 세션 = 한 작업. 사용량도 줄고 옆길로 새지 않는다.)

## 5. 권한 창이 뜰 때

| 창 내용 | 선택 |
|---|---|
| 테스트, 타입체크, 빌드 | 뜨지 않는다(미리 허용됨) |
| 계획 승인 후 파일 수정 | Yes. 이번 세션 동안 허용해도 된다 |
| 처음 보는 명령 | 내용을 읽고 **Yes(이번만)**. "다시 묻지 않기"는 고르지 않는다(규칙이 `.claude/settings.local.json`에 남는다) |
| 의존성 설치, 파일 삭제, 인터넷, git 되돌리기 | **No**를 누르고 이유를 묻는다 |
| 이해가 안 되는 것 | Esc 또는 No. 모르는 채로 승인하지 않는다 |

## 6. 문제가 생겼을 때

| 상황 | 할 일 |
|---|---|
| 멈추고 싶다 | `Esc`(지금 하는 일 중지). 안 되면 `Ctrl+C` |
| 방향이 엇나갔다 | "멈춰. 계획으로 돌아가자"라고 하거나 `/clear` 후 새로 시작. 작업물은 git에 남아 있다 |
| 변경을 전부 버리고 싶다(Will이 직접) | 작업 브랜치째 버린다: `git switch main` 후 `git branch -D claude/<주제>` |
| 명령/수정이 막혔다 | 정상 동작이다. 이유를 읽고, 필요하면 Will이 직접 실행한다. Claude가 우회하려 하면 "우회하지 말고 멈춰"라고 한다 |
| 테스트가 두 번 같은 이유로 실패 | 규칙상 Claude가 멈추고 보고한다. 실패 출력을 chat에 붙여넣어 상의한다 |
| 설정 오류 | `/status`, 터미널에서 `claude doctor` |
| 사용량 한도 알림 | 작업을 더 작게 쪼개고 `/clear`. 한도 규칙은 계정 플랜마다 달라서 Claude 지원 페이지에서 확인한다 |
| Claude가 계획에 없던 일을 했다 | 변경을 되돌리고(위 `git branch -D`) 범위를 더 좁혀 다시 시작. 반복되면 `CLAUDE.md` 1번 항목을 chat에서 보강한다 |

## 7. 사용량을 아끼는 습관

- 한 세션에 작업 하나. 끝나면 `/clear`.
- 범위를 알려 준다: "`src/copyMenu.ts`와 `src/main.ts`의 `setupCopyMenu` 부분만 봐" 식으로. 탐색이 줄어든다.
- 0.6.4처럼 7개를 한 번에 시키지 않는다. 항목별로 세션을 나눈다.
- 설계 논의, 백로그 검토, 디자인 의견, 한국어 문구는 chat에서 한다.

## 8. chat과 Claude Code 분업

| chat | Claude Code |
|---|---|
| 방향, 백로그, 디자인 결정, 질문으로 범위 정하기 | 정해진 작업의 구현, 테스트, 리팩터링 |
| 스크린샷 보고 의견 주고받기 | 로컬에서 테스트/빌드 실행, 커밋 |
| README/릴리스 노트 문구, 번역, 공개 글 | 릴리스 노트 초안, CI 실패 원인 분석(로그를 붙여넣어서) |

## 9. 처음 세 번의 연습 (이 순서로)

1. **읽기만**: "`src/search.ts`가 어떻게 동작하는지 설명해줘. 파일은 수정하지 마." 계획 모드라서 절대 못 고친다. 감을 잡는 단계다.
2. **아주 작은 수정**: `ROADMAP.md`의 `Approved now`에 "`.dialog-body`의 `100vh`를 `100dvh`로"라고 적고 3~9단계를 한 바퀴 돈다.
3. **중간 크기**: 반경 토큰 도입 같은 디자인 작업 하나. 여기서 chat 방식과 시간/사용량/수정 횟수를 비교해 본다.

## 10. 최소 용어

- **저장소**: 프로젝트 폴더 + git 기록. **브랜치**: 작업용 갈래. 망쳐도 main은 안전하다.
- **커밋**: 변경을 기록으로 남기는 것. **push**: 그 기록을 GitHub로 올리는 것(Will만).
- **PR**: "이 브랜치를 main에 합치자"는 요청. 올리면 CI가 자동으로 검사한다.
- **CI**: GitHub Actions가 자동으로 도는 검사(`ci.yml`). 초록이면 통과.
