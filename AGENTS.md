# AI 작업 지침 (dagong-admin)

Claude Code, Codex 등 AI 도구는 이 저장소에서 작업하기 전에 이 파일을 따릅니다. 사람도 같은 규칙을 따릅니다.

## 먼저 읽을 문서

- 코딩 스타일: `../dagong-matdagong/docs/coding-style.md`
- 개발 환경: `../dagong-matdagong/docs/home-development-setup.md`
- 이 저장소 구조와 요청 흐름: [README.md](README.md)
- 공통 로그인은 같은 상위 폴더의 `dagong-auth`, 맛다공 서버·화면은 `dagong-matdagong` 저장소입니다.

## 꼭 지킬 것

- 사용자에게 하는 답변·진행 안내·주석·문서는 **한국어**로 씁니다. 작업 중인지 끝났는지 분명히 알립니다.
- 디자인은 밝은 분위기를 유지하고, 화면은 확정한 관리자 시안과 같은 구성·문구·모양으로 만듭니다. 크기가 정해진 칸은 줄바꿈 대신 …로 줄입니다.
- 비밀 값(.env)을 출력·커밋하지 않습니다.
- 포트(관리자 서버 4842, 관리자 화면 5842)와 `localhost` 주소를 바꾸지 않습니다. 커밋·푸시는 사용자가 요청할 때만 합니다.
- 관리자 권한 확인·토큰 검증을 바꿀 때는 이유를 먼저 설명하고 사용자 확인을 받습니다.

## 작업을 마치기 전에

```powershell
npm.cmd run format                     # 화면 서식 (저장소 루트)
.\gradlew.bat :backend:spotlessApply   # Java 서식
cd frontend; npx tsc --noEmit -p .; cd ..
.\gradlew.bat :backend:test
```
