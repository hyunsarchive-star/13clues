# 13클루 수사본부

13클루를 가입 없이 **방 코드**로 각자 휴대폰에서, 또는 **한 기기**로 돌려가며 하는 사이트입니다.
Cloudflare Pages(무료)에 올리면 `이름.pages.dev` 주소가 생깁니다.

## 폴더 구성

```
public/index.html          학생 화면
public/admin.html          교사 화면 (주소 뒤에 /admin)
public/engine.js           게임 규칙 (화면과 서버가 같이 씀)
functions/api/[[path]].js  온라인 서버 (방 만들기·참가·행동 처리)
```

- 카드 정보는 서버에만 있고, 각자에게는 자기가 볼 수 있는 카드만 전달됩니다. 그래서 개발자 도구로 남의 카드나 자기 사건을 엿볼 수 없습니다.
- 데이터베이스 표는 처음 접속할 때 자동으로 만들어집니다. SQL을 따로 입력할 필요가 없습니다.
- 3일 동안 아무도 쓰지 않은 방은 자동으로 지워집니다.

## 배포하기

### 1. GitHub에 올리기
1. github.com에 로그인한 뒤 오른쪽 위 **+** → **New repository**를 누릅니다.
2. 이름(예: `clue13`)을 적고 Public이나 Private 중 하나를 고른 뒤 **Create repository**를 누릅니다.
3. 새 저장소 화면에서 **uploading an existing file** 링크를 누릅니다.
4. ZIP을 푼 폴더 **안의** `public`, `functions`, `README.md`를 끌어다 놓습니다. ZIP 파일 자체를 올리면 안 됩니다.
5. **Commit changes**를 누릅니다.
6. 저장소 첫 화면에 `public`과 `functions` 폴더가 보이면 됩니다. `clue13/public`처럼 폴더가 한 겹 더 들어가 있으면 안 됩니다.

### 2. Cloudflare에 데이터베이스 만들기
1. dash.cloudflare.com에 가입하거나 로그인합니다.
2. 왼쪽 메뉴에서 **Storage & Databases → D1 SQL Database**로 갑니다.
3. **Create Database**를 누르고 이름을 `clue13`으로 적은 뒤 만듭니다.

### 3. Pages 프로젝트 만들기
1. 왼쪽 메뉴 **Workers & Pages** → **Create** 버튼을 누릅니다.
2. **Pages** 탭에서 **Import an existing Git repository**(Connect to Git)를 고릅니다.
   - Workers 화면만 보이면 아래쪽의 "Pages로 시작하기" 링크를 찾아 누르세요.
3. GitHub 계정을 연결하고 1번에서 만든 저장소를 고릅니다.
4. 빌드 설정은 이렇게 넣습니다.
   - Framework preset: **None**
   - Build command: **(비워 둠)**
   - Build output directory: **public**
5. **Save and Deploy**를 누릅니다.

### 4. 데이터베이스 연결하기 (꼭 해야 함)
1. 방금 만든 Pages 프로젝트 → **Settings → Bindings → Add → D1 database**로 갑니다.
2. Variable name에 **`DB`**(대문자)를 적고, 데이터베이스는 `clue13`을 고른 뒤 저장합니다.
3. 연결은 다시 배포해야 적용됩니다. **Deployments** 탭에서 맨 위 배포의 **⋯ → Retry deployment**를 누릅니다.

### 5. 교사 화면 비밀번호 정하기
1. 같은 프로젝트에서 **Settings → Variables and Secrets → Add**로 갑니다.
2. Type은 **Secret**, Variable name은 **`ADMIN_KEY`**, Value에는 내가 정한 비밀번호를 넣고 저장합니다.
3. 4번처럼 **Retry deployment**로 한 번 다시 배포합니다. 4번과 5번을 다 한 뒤 한 번만 다시 배포해도 됩니다.

### 6. 접속하기
`https://프로젝트이름.pages.dev`로 들어가서 방을 만들고, **참가 링크 복사**를 눌러 단톡방에 보내면 됩니다.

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
GitHub에서 파일을 고치고 커밋하면 Cloudflare가 1~2분 안에 자동으로 다시 배포합니다.

## 문제가 생기면
- **"서버에 데이터베이스가 연결되지 않았습니다"가 뜸**: 4번을 다시 확인하세요. 이름은 정확히 `DB`여야 하고, 연결한 뒤 다시 배포해야 합니다.
- **화면은 나오는데 버튼을 눌러도 반응이 없음**: Build output directory가 `public`인지, 저장소 맨 위에 `functions` 폴더가 있는지 확인하세요.

## 무료 사용량
Cloudflare 무료 플랜은 하루 요청 10만 건입니다. 대기 중에는 1.5초마다 화면을 새로 받아 오는데, 5명이 30분 하면 대략 6천 건이라 넉넉합니다.

## 내 컴퓨터에서 미리 돌려 보기 (선택)
Node.js가 설치되어 있다면 다음 명령으로 실행합니다.

```
npx wrangler pages dev public --d1 DB=clue13
```
