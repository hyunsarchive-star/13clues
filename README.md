# 13클루 수사본부

13클루를 가입 없이 **방 코드**로 각자 휴대폰에서, 또는 **한 기기**로 돌려가며 하는 사이트입니다.
Cloudflare(무료)에 올리면 `이름.workers.dev` 주소가 생깁니다.

## 폴더 구성

```
public/index.html          학생 화면
public/admin.html          교사 화면 (주소 뒤에 /admin)
public/engine.js           게임 규칙 (화면과 서버가 같이 씀)
functions/api/[[path]].js  온라인 서버 (방 만들기·참가·행동 처리)
src/index.js               Workers 입구 (/api는 서버로, 나머지는 화면 파일로)
wrangler.jsonc             Cloudflare 설정 (데이터베이스 ID를 여기에 넣음)
```

- 카드 정보는 서버에만 있고, 각자에게는 자기가 볼 수 있는 카드만 전달됩니다. 그래서 개발자 도구로 남의 카드나 자기 사건을 엿볼 수 없습니다.
- 데이터베이스 표는 처음 접속할 때 자동으로 만들어집니다. SQL을 따로 입력할 필요가 없습니다.
- 3일 동안 아무도 쓰지 않은 방은 자동으로 지워집니다.

## 배포하기 (GitHub + Cloudflare Workers)

### 1. Cloudflare에 데이터베이스 만들기
1. dash.cloudflare.com → **Storage & Databases → D1 SQL Database → Create Database**로 갑니다.
2. 이름을 `clue13`으로 적고 만듭니다.
3. 만든 데이터베이스 화면에서 **Database ID**(긴 영문·숫자)를 복사해 둡니다.

### 2. GitHub에 올리기
1. 저장소에 `public`, `functions`, `src`, `wrangler.jsonc`, `README.md`를 올립니다.
2. GitHub에서 `wrangler.jsonc`를 열고 연필(✏️) 아이콘을 누릅니다.
3. `"여기에-Database-ID-붙여넣기"`의 따옴표 안을 1번에서 복사한 ID로 바꿉니다.
4. **Commit changes**를 누릅니다.
5. `"name": "13clues"`는 Cloudflare 프로젝트 이름과 같아야 합니다. 다른 이름을 쓸 거라면 이것도 같이 바꿉니다.

### 3. Cloudflare에서 프로젝트 만들기
1. **Workers & Pages → Create application → From Git repository → Continue with GitHub**를 누르고 저장소를 고릅니다.
2. 설정은 이렇게 넣습니다.
   - Project name: `13clues` (wrangler.jsonc의 name과 같게)
   - Build command: 비워 두기
   - Deploy command: `npx wrangler deploy` (기본값 그대로)
3. **Deploy**를 누릅니다.

### 4. 교사 화면 비밀번호 정하기
1. 프로젝트 → **Settings → Variables and Secrets → Add**로 갑니다.
2. Type은 **Secret**, 이름은 **`ADMIN_KEY`**, 값에는 내가 정한 비밀번호를 넣고 **Deploy**(또는 Save)를 누릅니다.

### 5. 접속하기
- 학생: `https://13clues.<내 하위도메인>.workers.dev`
- 교사: 같은 주소 뒤에 `/admin`

정확한 주소는 프로젝트 화면 위쪽에 나옵니다.

### (예전 방식) Cloudflare Pages를 쓸 수 있는 경우
Build output directory를 `public`으로 하고, Settings → Bindings에서 D1 데이터베이스를 `DB`라는 이름으로 연결하면 `functions` 폴더만으로도 동작합니다.

## 교사 화면 쓰는 법
- `https://프로젝트이름.pages.dev/admin`에 들어가서 ADMIN_KEY 비밀번호를 입력합니다. 학생 화면에는 이 주소가 나오지 않습니다.
- 최근 12시간 안에 쓴 방이 모두 3초마다 새로고침되며 보입니다. 수사 중인 방이 맨 앞에 옵니다.
- 방마다 보이는 것:
  - 각 학생이 풀어야 할 사건 3장과 가림막 안 2장
  - 돋보기 개수, 본 제보자, 틀린 고발 횟수
  - 제보자 카드
  - 기록 전체 (탑 시크릿 질문의 답까지)
- 10분 넘게 진행이 없는 방에는 "멈춤" 표시가 붙습니다.
- **처음부터 (대기실로)**를 누르면 그 모둠을 대기실로 돌립니다. **방 삭제**를 누르면 방을 지웁니다.
- 수업 진행 예시: 모둠마다 한 명이 "새 방 만들기"를 누르고 방 코드를 모둠원에게 알려 줍니다. 모둠원은 코드로 참가하고, 방장이 시작합니다.

## 나중에 고칠 때
GitHub에서 파일을 고치고 커밋하면 Cloudflare가 1~2분 안에 자동으로 다시 배포합니다. 그래도 ADMIN_KEY는 그대로 유지됩니다.

## 문제가 생기면
- **배포가 실패함**: Cloudflare의 배포 기록(Build log)을 여세요. database_id 관련 오류라면 wrangler.jsonc에 ID를 제대로 붙여 넣었는지 확인하세요. 따옴표는 남겨 둬야 합니다.
- **"서버에 데이터베이스가 연결되지 않았습니다"가 뜸**: wrangler.jsonc의 d1_databases 부분을 확인하세요.
- **교사 화면에서 "비밀번호가 설정되지 않았습니다"가 뜸**: 4번(ADMIN_KEY)을 확인하세요.

## 무료 사용량
Cloudflare 무료 플랜은 하루 요청 10만 건입니다. 대기 중에는 1.5초마다 화면을 새로 받아 오는데, 5명이 30분 하면 대략 6천 건이라 넉넉합니다.

## 내 컴퓨터에서 미리 돌려 보기 (선택)
Node.js가 설치되어 있다면 다음 명령으로 실행합니다.

```
npx wrangler dev
```
