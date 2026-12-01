(() => {
  "use strict";
  const REPO = "williamEKim/mybook-sort";
  const API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const DL_PREFIX = `https://github.com/${REPO}/releases/download/`;
  const RELEASES = `https://github.com/${REPO}/releases/latest`;
  const WEB_APP = "https://mybooksort.wkim.dev";

  const T = {
    en: {
      notice: "Notice: version 0.6.0 is available only as the web app (iPhone / browser) for now. The desktop and Android 0.6.0 builds are delayed, so the download buttons below still give the previous version.",
      tagline: "Keep a private record of the books and documents you read.",
      mac: "Mac", windows: "Windows", linux: "Linux", android: "Android", ios: "iPhone / iPad",
      dlFor: "Download for", getIt: "Download", version: "Version", loading: "Checking the latest version…",
      fallback: "Couldn't load the file list. Open the release page and pick your file:", openRel: "Open release page",
      macTitle: "Mac", macSub: "Pick the one that matches your Mac.", macSi: "Apple Silicon", macSiSub: "Mac with M1, M2, M3, M4…", macIntel: "Intel Mac", macIntelSub: "Older Macs with an Intel chip",
      macHow: "Not sure which Mac you have? Apple menu  → About This Mac. “Chip: Apple M…” means Apple Silicon; “Processor: Intel” means Intel.",
      winTitle: "Windows", winSub: "Windows 10 or 11, 64-bit.", winMsi: "MSI installer (for IT managers)",
      linTitle: "Linux", linSub: "Debian, Ubuntu, Mint, Kali… (.deb). Other formats below.", linApp: "AppImage (any distro)", linRpm: "RPM (Fedora, openSUSE)",
      andTitle: "Android", andSub: "Download the APK and open it. Android may ask you to allow installs from this browser.", andObt: "Want automatic updates? Add the repository to Obtainium: ", andNote: "Updates: the app tells you when a new version is out.",
      iosTitle: "iPhone / iPad", iosSub: "There is no App Store app. Add the web version to your Home Screen. It works offline.", iosBtn: "Open mybooksort", iosBtnSub: "in Safari",
      iosS1: "Open the link above in <b>Safari</b>.", iosS2: "Tap the <b>Share</b> button, then <b>Add to Home Screen</b>.", iosS3: "From now on, open mybooksort from that Home Screen icon.",
      iosWarn: "Records saved in a normal Safari tab are not carried over to the Home Screen app. Your records live inside the browser on your phone and iOS can clear them, so use Settings → Export full backup (or CSV) now and then.",
      warnTitle: "A warning appeared when opening it?",
      macW1: "The app isn't signed by Apple yet, so macOS may say the file is damaged or from an unidentified developer.",
      macW2: "Drag mybooksort to Applications, then run this once in Terminal:",
      macW3: "Or right-click the app → Open.",
      winW1: "Windows SmartScreen may say “Windows protected your PC”. Click <b>More info</b>, then <b>Run anyway</b>.",
      winW2: "The installer isn't code-signed yet.",
      linW1: "Open a terminal in your Downloads folder:", linW2: "AppImage: right-click → Properties → allow running as a program, or run chmod +x.",
      andW1: "Android shows a warning for apps installed outside Google Play. This is normal for APK files.",
      verTitle: "Check that the file is genuine (optional)", verBody: "Every release has a SHA256SUMS.txt and signed build provenance. Compare the checksum before you open the file:",
      verSha: "SHA256SUMS.txt", verMore: "Details", f1t: "Your data stays with you", f1d: "No account, no cloud. Records are stored on your device.", f2t: "Search that forgives typos", f2d: "Titles, authors, tags. Korean initial consonants work too.", f3t: "Move data with CSV", f3d: "Export and import a plain book list for spreadsheets and for switching devices.",
      f4t: "Know where every book is", f4d: "Draw your floors and bookcases, then see which shelf and cell a book is in on the floor plan.", f5t: "Full backup in one file", f5d: "Books, copies, places and your layout together. Add what is missing, or restore everything.",
      allReleases: "All releases", source: "Source code", security: "Security",
      privacy: "This page asks GitHub for the latest version number. Nothing about you is sent anywhere else. The hosting provider keeps ordinary request logs."
    },
    ko: {
      notice: "안내: 0.6.0 버전은 지금은 웹 앱(아이폰·브라우저)에서만 쓸 수 있습니다. 데스크톱·안드로이드 0.6.0 빌드는 지연되고 있어, 아래 다운로드 버튼은 당분간 이전 버전을 받게 됩니다.",
      tagline: "읽은 책과 문서를 내 기기에 비공개로 기록하세요.",
      mac: "Mac", windows: "Windows", linux: "Linux", android: "Android", ios: "iPhone / iPad",
      dlFor: "다운로드:", getIt: "다운로드", version: "버전", loading: "최신 버전 확인 중…",
      fallback: "파일 목록을 불러오지 못했습니다. 릴리스 페이지에서 파일을 골라 주세요:", openRel: "릴리스 페이지 열기",
      macTitle: "Mac", macSub: "사용 중인 Mac에 맞는 것을 고르세요.", macSi: "Apple Silicon", macSiSub: "M1, M2, M3, M4… 칩이 들어간 Mac", macIntel: "Intel Mac", macIntelSub: "Intel 칩이 들어간 이전 Mac",
      macHow: "어떤 Mac인지 모르겠다면: 화면 왼쪽 위  메뉴 → 이 Mac에 관하여. “칩: Apple M…”이면 Apple Silicon, “프로세서: Intel”이면 Intel입니다.",
      winTitle: "Windows", winSub: "Windows 10 / 11, 64비트.", winMsi: "MSI 설치 파일 (관리자용)",
      linTitle: "Linux", linSub: "Debian, Ubuntu, Mint, Kali… (.deb). 다른 형식은 아래에 있습니다.", linApp: "AppImage (모든 배포판)", linRpm: "RPM (Fedora, openSUSE)",
      andTitle: "Android", andSub: "APK를 받아 열어 주세요. 이 브라우저에서 설치를 허용하라는 안내가 나올 수 있습니다.", andObt: "자동 업데이트를 원하면 Obtainium에 저장소를 추가하세요: ", andNote: "새 버전이 나오면 앱 안에서 알려 줍니다.",
      iosTitle: "iPhone / iPad", iosSub: "App Store 앱은 없고, 웹 버전을 홈 화면에 추가해 쓰며 오프라인에서도 동작합니다.", iosBtn: "mybooksort 열기", iosBtnSub: "Safari에서",
      iosS1: "위 버튼의 링크를 <b>Safari</b>에서 엽니다.", iosS2: "<b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누릅니다.", iosS3: "이후에는 항상 홈 화면의 아이콘으로 여세요.",
      iosWarn: "일반 Safari 탭에 저장한 기록은 홈 화면 앱으로 옮겨지지 않습니다. 기록은 폰의 브라우저 안에 저장되고 iOS가 지울 수 있으니, 가끔 설정 → 전체 백업 내보내기(또는 CSV)로 백업하세요.",
      warnTitle: "열 때 경고가 나왔나요?",
      macW1: "아직 Apple 서명이 없어서 “손상되었다”거나 “확인되지 않은 개발자”라는 안내가 나올 수 있습니다.",
      macW2: "mybooksort를 응용 프로그램 폴더로 옮긴 뒤 터미널에서 한 번만 실행하세요:",
      macW3: "또는 앱을 우클릭 → 열기.",
      winW1: "Windows SmartScreen이 “PC를 보호했습니다”라고 할 수 있습니다. <b>추가 정보</b> → <b>실행</b>을 누르세요.",
      winW2: "설치 파일에는 아직 코드 서명이 없습니다.",
      linW1: "다운로드 폴더에서 터미널을 열고:", linW2: "AppImage: 우클릭 → 속성 → 프로그램으로 실행 허용, 또는 chmod +x.",
      andW1: "Google Play 밖에서 설치하는 앱이라 Android가 경고를 보여 줍니다. APK 설치에서는 정상입니다.",
      verTitle: "파일이 진짜인지 확인하기 (선택)", verBody: "모든 릴리스에는 SHA256SUMS.txt와 서명된 빌드 출처 증명이 있습니다. 파일을 열기 전에 체크섬을 비교해 보세요:",
      verSha: "SHA256SUMS.txt", verMore: "자세히", f1t: "데이터는 내 기기에", f1d: "계정도 클라우드도 없습니다. 기록은 기기 안에 저장됩니다.", f2t: "오타에도 찾아 주는 검색", f2d: "제목, 저자, 태그. 한글 초성 검색도 됩니다.", f3t: "CSV로 옮기기", f3d: "스프레드시트용 책 목록을 내보내고 가져옵니다. 기기를 옮길 때도 쓸 수 있습니다.",
      f4t: "책이 어디 있는지 한눈에", f4d: "층과 책장을 그려 두면, 책이 어느 책장 몇 번 칸에 있는지 평면도에서 바로 볼 수 있습니다.", f5t: "전체 백업 한 파일로", f5d: "책, 소장본, 위치, 서고 배치를 한꺼번에. 없는 것만 추가하거나 통째로 복원할 수 있습니다.",
      allReleases: "모든 릴리스", source: "소스 코드", security: "보안",
      privacy: "이 페이지는 최신 버전 번호를 GitHub에 요청합니다. 그 외에는 아무것도 전송하지 않습니다. 호스팅 업체는 일반적인 요청 로그를 보관합니다."
    }
  };

  // file name patterns for the assets of a release
  const PICK = {
    macSi: /_aarch64\.dmg$/, macIntel: /_x64\.dmg$/,
    winExe: /_x64-setup\.exe$/, winMsi: /_x64_en-US\.msi$/,
    deb: /_amd64\.deb$/, appimage: /_amd64\.AppImage$/, rpm: /\.x86_64\.rpm$/,
    apk: /-android-arm64\.apk$/, sums: /^SHA256SUMS\.txt$/
  };

  let lang = (localStorage.getItem("lang") || (navigator.language || "en")).toLowerCase().startsWith("ko") ? "ko" : "en";
  try { const s = localStorage.getItem("lang"); if (s) lang = s === "ko" ? "ko" : "en"; } catch (_) {}
  let platform = detect();
  let release = null; // {version, assets: {key: {url, size}}} | "failed" | null (loading)

  function detect() {
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
    if (/Android/.test(ua)) return "android";
    if (/Windows/.test(ua)) return "windows";
    if (/Macintosh|Mac OS X/.test(ua)) return "mac";
    return "linux";
  }
  const t = (k) => T[lang][k];
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "html") n.innerHTML = v; // only used with the static strings above
      else if (k in n && k !== "href" && k !== "role") n[k] = v;
      else n.setAttribute(k, v);
    }
    for (const c of kids) n.append(c);
    return n;
  };
  const mb = (bytes) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0) + " MB";

  function asset(key) {
    return release && release !== "failed" ? release.assets[key] : null;
  }
  function dlLink(key, title, sub, cls = "big") {
    const a = asset(key);
    const link = el("a", { className: cls + (a ? "" : " disabled"), href: a ? a.url : RELEASES });
    link.append(title);
    const s = sub || (a ? mb(a.size) : "");
    if (cls === "big" && s) link.append(el("small", {}, s));
    return link;
  }
  function warnBlock(items, pre) {
    const d = el("details");
    d.append(el("summary", {}, t("warnTitle")));
    const ul = el("ul");
    items.forEach((h) => ul.append(el("li", { html: h })));
    d.append(ul);
    if (pre) d.append(el("pre", {}, pre));
    return d;
  }
  function verifyBlock() {
    const d = el("details");
    d.append(el("summary", {}, t("verTitle")));
    d.append(el("p", { className: "note" }, t("verBody")));
    d.append(el("pre", {}, "shasum -a 256 <file>        # macOS / Linux\ncertutil -hashfile <file> SHA256   # Windows\ngh attestation verify <file> --repo " + REPO));
    const sums = asset("sums");
    const alts = el("div", { className: "alts" });
    alts.style.marginTop = "0.6rem";
    alts.append(el("a", { className: "alt", href: sums ? sums.url : RELEASES }, t("verSha")));
    alts.append(el("a", { className: "alt", href: `https://github.com/${REPO}/blob/main/SECURITY.md#verifying-a-download` }, t("verMore")));
    d.append(alts);
    return d;
  }

  function renderPanel() {
    const p = document.getElementById("panel");
    p.replaceChildren();
    const btns = el("div", { className: "btns" });
    const alts = el("div", { className: "alts" });
    const add = (title, sub) => p.append(el("h2", {}, title), el("p", { className: "sub" }, sub));
    switch (platform) {
      case "mac":
        add(t("macTitle"), t("macSub"));
        btns.append(dlLink("macSi", t("macSi"), t("macSiSub")));
        alts.append(dlLink("macIntel", t("macIntel") + " — " + t("macIntelSub"), "", "alt"));
        p.append(btns, el("div", { style: "height:.6rem" }), alts, el("p", { className: "note" }, t("macHow")));
        p.append(warnBlock([t("macW1"), t("macW2"), t("macW3")], "xattr -dr com.apple.quarantine /Applications/mybooksort.app"));
        break;
      case "windows":
        add(t("winTitle"), t("winSub"));
        btns.append(dlLink("winExe", t("dlFor") + " Windows", ""));
        alts.append(dlLink("winMsi", t("winMsi"), "", "alt"));
        p.append(btns, el("div", { style: "height:.6rem" }), alts);
        p.append(warnBlock([t("winW1"), t("winW2")]));
        break;
      case "linux":
        add(t("linTitle"), t("linSub"));
        btns.append(dlLink("deb", t("dlFor") + " Debian / Ubuntu (.deb)", ""));
        alts.append(dlLink("appimage", t("linApp"), "", "alt"), dlLink("rpm", t("linRpm"), "", "alt"));
        p.append(btns, el("div", { style: "height:.6rem" }), alts);
        p.append(warnBlock([t("linW1"), t("linW2")], "cd ~/Downloads\nsudo apt install ./mybooksort_*_amd64.deb"));
        break;
      case "android":
        add(t("andTitle"), t("andSub"));
        btns.append(dlLink("apk", t("dlFor") + " Android (.apk)", ""));
        p.append(btns);
        const note = el("p", { className: "note" }, t("andObt"));
        note.append(el("a", { href: "https://github.com/ImranR98/Obtainium" }, "Obtainium"), ". " + t("andNote"));
        p.append(note, warnBlock([t("andW1")]));
        break;
      case "ios": {
        add(t("iosTitle"), t("iosSub"));
        const a = el("a", { className: "big", href: WEB_APP });
        a.append(t("iosBtn"), el("small", {}, t("iosBtnSub") + " · mybooksort.wkim.dev"));
        btns.append(a);
        p.append(btns);
        const d = el("details");
        d.open = true;
        d.append(el("summary", {}, lang === "ko" ? "설치 방법" : "How to install"));
        const ol = el("ol");
        [t("iosS1"), t("iosS2"), t("iosS3")].forEach((h) => ol.append(el("li", { html: h })));
        d.append(ol, el("p", { className: "note" }, t("iosWarn")));
        p.append(d);
        break;
      }
    }
    if (platform !== "ios") {
      let v;
      if (release === null) v = t("loading");
      else if (release === "failed") v = null;
      else v = `${t("version")} ${release.version}`;
      if (v) p.append(el("p", { className: "ver" }, v));
      if (release === "failed") {
        const f = el("p", { className: "note" }, t("fallback") + " ");
        f.append(el("a", { href: RELEASES }, t("openRel")));
        p.append(f);
      }
      p.append(verifyBlock());
    }
  }

  function renderTabs() {
    const nav = document.getElementById("tabs");
    nav.replaceChildren();
    ["mac", "windows", "linux", "android", "ios"].forEach((id) => {
      const b = el("button", { type: "button", role: "tab" }, t(id));
      b.setAttribute("aria-selected", String(id === platform));
      b.addEventListener("click", () => { platform = id; render(); });
      nav.append(b);
    });
    const sel = nav.querySelector('[aria-selected="true"]');
    if (sel && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = sel.offsetLeft - 12;
  }
  function renderStatic() {
    document.documentElement.lang = lang;
    document.title = lang === "ko" ? "mybooksort 설치" : "Install mybooksort";
    document.querySelectorAll("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
    document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }
  function render() { renderStatic(); renderTabs(); renderPanel(); }

  document.querySelectorAll(".lang button").forEach((b) =>
    b.addEventListener("click", () => { lang = b.dataset.lang; try { localStorage.setItem("lang", lang); } catch (_) {} render(); })
  );

  async function load() {
    try {
      const cached = JSON.parse(sessionStorage.getItem("release") || "null");
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) { release = cached.data; return; }
    } catch (_) {}
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" }, signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const body = await res.json();
      const assets = {};
      for (const a of body.assets || []) {
        // only trust links that point at this repository's release downloads
        if (typeof a.browser_download_url !== "string" || !a.browser_download_url.startsWith(DL_PREFIX)) continue;
        for (const [key, re] of Object.entries(PICK)) if (re.test(a.name) && !assets[key]) assets[key] = { url: a.browser_download_url, size: a.size || 0 };
      }
      release = { version: String(body.tag_name || "").replace(/^v/, ""), assets };
      try { sessionStorage.setItem("release", JSON.stringify({ at: Date.now(), data: release })); } catch (_) {}
    } catch (_) {
      release = "failed";
    } finally { clearTimeout(timer); }
  }

  render();
  load().then(render);
})();