import type { BookcaseStrings } from "./bookcase/editor";
import type { FloorPlanStrings } from "./floorplan/editor";

// Korean wording for the two editors (English is the editors' built-in default).

export const FLOORPLAN_KO: FloorPlanStrings = {
  title: "평면도", add: "책장 추가", undo: "되돌리기", redo: "다시 실행", floorName: "층 이름", columns: "가로 칸", rows: "세로 칸",
  label: "이름", x: "열", y: "행", width: "너비", height: "높이", rotate: "회전", remove: "삭제",
  defaultItem: "책장", overlap: "{n}개가 겹칩니다", hint: "끌어서 이동하고 모서리를 끌어 크기를 바꿉니다. 키보드: 화살표 이동, Shift+화살표 크기, R 회전, Delete 삭제.",
  itemAria: "{label}: {x}열 {y}행, {w}×{h}", resizeAria: "{label} 크기 조절", none: "편집할 책장을 선택하세요.",
  type: "책장 종류", noType: "(선택 안 함)", missingType: "(삭제된 종류)",
};

export const BOOKCASE_KO: BookcaseStrings = {
  name: "책장 종류 이름", numbering: "단 번호 방향", bottomUp: "맨 아래 단이 1", topDown: "맨 위 단이 1",
  quick: "빠른 구성", quickHint: "위에서부터 단마다 칸 수, 예: 3,2,3", quickBad: "1~12 사이 숫자를 1~12개, 3,2,3 처럼 입력하세요.",
  tier: "{n}단", cells: "칸 수", addTier: "단 추가", removeTier: "{n}단 삭제", moveUp: "{n}단 위로", moveDown: "{n}단 아래로",
  more: "{n}단에 칸 추가", fewer: "{n}단에서 칸 삭제", undo: "되돌리기", redo: "다시 실행",
  previewAria: "{name}: {tiers}단, 위에서부터 단별 칸 수 {counts}", tierAria: "{n}단", cellAria: "{t}단 {c}번 칸",
  legend: "단 번호: {dir}. 칸은 왼쪽에서 오른쪽으로 셉니다.", confirmRemove: "삭제하려는 칸에 책 {n}권이 있습니다. 그래도 삭제할까요?", used: "책 {n}권",
};
