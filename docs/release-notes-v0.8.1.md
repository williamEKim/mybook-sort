# mybooksort 0.8.1

A visual overhaul of the whole app, plus a new grid view with generated covers. This release includes everything planned for 0.8.0 (there is no separate 0.8.0 release; the version goes from 0.7.0 straight to 0.8.1).

No data or schema changes. Existing libraries and backups work as before.

## Highlights

- **New look.** A softer "plum" palette for light and dark mode, gentler borders, and one accent color. The old cappuccino palette is retired; a saved cappuccino setting falls back to plum.
- **Grid view (new, default).** Books show as covers in a grid (2 columns on phones, 3 on tablets, up to 6 on wide screens). Switch between grid and list with the toggle next to the sort menu. Your choice is remembered per device.
- **Generated covers.** Every book gets a cover in one of six pastel colors, chosen from the book's ID, so a book keeps its color. A genre icon (33 icons, 22 genres) is picked from the book's tags, then from words in the title and author. E-documents get a document-style card.
- **Redesigned list.** One row per book with a format icon, up to two tags (+N), and a ⋮ menu (pin, edit, delete; restore or delete permanently in the trash). When a search matches only a hidden field (description, publisher, a hidden tag), the matching text is shown under the row.

## Also new

- **Book info view.** Opening a book shows a read-only detail view first. Tap a field to copy it (also works on iPhone over plain HTTP). Edit from there.
- **Add/edit form.** Only the title is required; the error appears after you leave the field or try to save. Duplicate warnings use a clearer warning style.
- **Selection mode.** Tonal checkboxes, a top bar on desktop, and a bottom action bar below 1024 px. Works in both list and grid.
- **Settings.** Section headings, stacked labels, accordion rows, equal-width backup buttons, smaller scroll shadows.
- **Shelf layout editor.** Segmented tabs, clearer selected states, and a "Saved" toast when you save (it now shows above the dialog).
- **Toasts** appear at the bottom center, above the selection bar on small screens.
- **Empty states** for an empty library, no search results, an empty trash, and a Places tab without a layout.
- **Search by place.** With `loc:` in the search box, grid cards show the matching location.
- **Focus ring** is thinner and no longer appears after a tap or click. It still shows when you use the keyboard.

## Fixes

- List rows: the format icon and ⋮ now line up with the title instead of floating in the middle of tall rows.
- Toasts without an action button have equal padding on both sides.
- Grid cards: the ⋮ button no longer overlaps the cover or sticks out of the card.

## Good to know

- Existing users start in grid view. Switch to list with the toggle; the choice is saved on that device only (not in backups).
- A book's cover color follows its ID. Restoring a backup or merging a CSV keeps colors. Books newly created from a CSV import get new IDs, so their colors may differ from before.
- Grid cards do not show tags or location. Both are in the book info view; location is also in the Places tab.
- Sort and format filters are not saved between sessions.
- Keyboard and screen-reader improvements (Tab order on small screens, arrow-key navigation in the bottom bar) are planned for 0.9.0.

---

# mybooksort 0.8.1 (한국어)

앱 전체의 디자인을 새로 정리하고, 생성형 표지가 있는 그리드 보기를 추가했습니다. 0.8.0에 계획했던 내용이 모두 포함됩니다(0.8.0은 따로 릴리스하지 않고 0.7.0에서 바로 0.8.1로 올립니다).

데이터와 스키마는 바뀌지 않았습니다. 기존 서재와 백업은 그대로 사용할 수 있습니다.

## 주요 변경

- **새 디자인.** 라이트·다크 모두 부드러운 "플럼" 팔레트, 순해진 테두리, 하나의 강조색. 기존 카푸치노 팔레트는 없어졌고, 저장된 카푸치노 설정은 플럼으로 바뀝니다.
- **그리드 보기(신규, 기본값).** 책을 표지 그리드로 봅니다(휴대폰 2열, 태블릿 3열, 넓은 화면 최대 6열). 정렬 옆 전환 버튼으로 그리드와 목록을 바꿉니다. 선택은 기기별로 기억됩니다.
- **생성형 표지.** 모든 책에 6가지 파스텔 색 중 하나가 책 ID로 정해져서 항상 같은 색입니다. 장르 아이콘(아이콘 33종, 장르 22개)은 태그, 그다음 제목·저자의 단어로 고릅니다. 전자문서는 문서 모양 카드입니다.
- **새 목록.** 책마다 한 줄에 형식 아이콘, 태그 최대 2개(+N), ⋮ 메뉴(고정, 수정, 삭제. 휴지통은 복원, 영구 삭제). 검색이 숨은 필드(설명, 출판사, 숨은 태그)에서만 맞으면 일치한 내용을 행 아래에 보여줍니다.

## 그 밖의 변경

- **책 정보 보기.** 책을 열면 읽기 전용 상세 화면이 먼저 나오고, 항목을 누르면 복사됩니다(HTTP 환경의 iPhone에서도 동작). 수정은 거기서 합니다.
- **추가/수정 폼.** 제목만 필수이고, 오류는 입력칸을 벗어나거나 저장을 시도한 뒤에 표시됩니다. 중복 경고는 더 분명한 경고 스타일입니다.
- **선택 모드.** 톤온톤 체크박스, 데스크톱 상단 바, 1024px 미만 하단 액션 바. 목록과 그리드 모두 지원합니다.
- **설정.** 섹션 제목, 위에 쌓은 라벨, 아코디언 행, 같은 폭의 백업 버튼, 더 작아진 스크롤 그림자.
- **서고 배치 편집기.** 분할 탭, 더 분명한 선택 상태, 저장 시 "저장되었습니다" 토스트(대화상자 위에 보입니다).
- **토스트**는 화면 하단 중앙에 뜨고, 작은 화면의 선택 모드에서는 하단 바 위로 올라옵니다.
- **빈 상태 화면**: 빈 서재, 검색 결과 없음, 빈 휴지통, 배치가 없는 위치 탭.
- **위치 검색.** 검색창에 `loc:`를 쓰면 그리드 카드에 일치한 위치가 표시됩니다.
- **포커스 링**이 더 얇아졌고, 탭이나 클릭 뒤에는 나타나지 않습니다. 키보드를 쓰면 그대로 보입니다.

## 수정

- 목록 행: 형식 아이콘과 ⋮가 키가 큰 행에서 가운데에 떠 있지 않고 제목 줄에 맞춰집니다.
- 버튼이 없는 토스트의 좌우 여백이 같아졌습니다.
- 그리드 카드: ⋮ 버튼이 표지와 겹치거나 카드 밖으로 나가지 않습니다.

## 알아 둘 점

- 기존 사용자도 처음에는 그리드 보기입니다. 전환 버튼으로 목록으로 바꿀 수 있고, 선택은 그 기기에만 저장됩니다(백업에는 들어가지 않습니다).
- 표지 색은 책 ID를 따릅니다. 백업 복원과 CSV 병합에서는 색이 유지되고, CSV로 새로 만든 책은 새 ID라 이전과 색이 다를 수 있습니다.
- 그리드 카드에는 태그와 위치가 보이지 않습니다. 둘 다 책 정보 보기에서 볼 수 있고, 위치는 위치 탭에서도 볼 수 있습니다.
- 정렬과 형식 필터는 세션 사이에 저장되지 않습니다.
- 키보드와 스크린리더 개선(작은 화면의 Tab 순서, 하단 바 방향키 이동)은 0.9.0에서 다룹니다.