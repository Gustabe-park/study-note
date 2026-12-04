// 백업: 모든 대단원/탭/예제를 JSON 파일로 내보내고, JSON 파일에서 가져온다.
//  - 내보내기는 읽기만 한다 (데이터를 바꾸지 않음).
//  - 가져오기는 "새 항목만 추가"한다. 이미 있는 id는 건드리지 않고, 아무것도 삭제·덮어쓰지 않는다.
//    같은 파일을 여러 번 가져와도 중복이 생기지 않는다.
(function () {
  const APP_ID = "coding_notes_app";
  const FORMAT_VERSION = 1;
  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const LANGS = ["python", "c"];

  const fileInput = document.getElementById("importFile");
  let busy = false;

  // ---------------- 작은 도구들 ----------------

  function make(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function closeModal() {
    document.getElementById("modalRoot").innerHTML = "";
  }

  // 파일 내용은 textContent로만 화면에 넣는다 (HTML로 해석되지 않음)
  function showModal(title, lines, actions, options) {
    const dismissable = !options || options.dismissable !== false;
    const root = document.getElementById("modalRoot");
    root.innerHTML = "";
    const overlay = make("div", "modal-overlay");
    const box = make("div", "modal");
    box.appendChild(make("h3", "", title));
    lines.forEach((line) => {
      const item = typeof line === "string" ? { text: line } : line;
      const p = make("p", "", item.text);
      p.style.margin = "6px 0";
      p.style.fontSize = "13px";
      p.style.lineHeight = "1.5";
      if (item.muted) p.style.color = "var(--muted)";
      if (item.bold) p.style.fontWeight = "600";
      box.appendChild(p);
    });
    if (actions.length) {
      const row = make("div", "modal-actions");
      actions.forEach((a) => {
        const b = make("button", a.primary ? "primary" : "secondary", a.label);
        b.type = "button";
        if (a.disabled) {
          b.disabled = true;
          b.style.opacity = "0.5";
          b.style.cursor = "not-allowed";
        }
        b.addEventListener("click", a.onClick || closeModal);
        row.appendChild(b);
      });
      box.appendChild(row);
    }
    overlay.appendChild(box);
    if (dismissable) {
      overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });
    }
    root.appendChild(overlay);
  }

  const CLOSE = [{ label: "닫기", primary: true }];

  function pad(n) { return String(n).padStart(2, "0"); }
  function stamp(d) {
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }
  function counts(c, t, s) { return `대단원 ${c}개 · 탭 ${t}개 · 예제 ${s}개`; }

  // ---------------- 내보내기 (읽기 전용) ----------------

  async function exportBackup() {
    if (busy) return;
    busy = true;
    try {
      const { categories, topics, snippets } = await window.notesApp.fetchAll();
      const now = new Date();
      // user_id 등 계정 정보는 넣지 않고, 복원에 필요한 필드만 명시적으로 고른다
      const payload = {
        app: APP_ID,
        version: FORMAT_VERSION,
        exported_at: now.toISOString(),
        source_mode: window.notesApp.mode,
        categories: categories.map((c) => ({
          id: c.id, label: c.label, position: c.position, created_at: c.created_at,
        })),
        topics: topics.map((t) => ({
          id: t.id, title: t.title, language: t.language, category: t.category,
          description: t.description, position: t.position, created_at: t.created_at,
        })),
        snippets: snippets.map((s) => ({
          id: s.id, topic_id: s.topic_id, code: s.code, note: s.note,
          position: s.position, created_at: s.created_at,
        })),
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `coding-notes-backup-${stamp(now)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      showModal("내보내기 완료", [
        `${counts(categories.length, topics.length, snippets.length)}를 파일로 저장했습니다.`,
        { text: "브라우저의 다운로드 폴더를 확인하세요. 이 파일을 OneDrive 등 PC 밖에도 보관해 두면 안전합니다.", muted: true },
      ], CLOSE);
    } catch (e) {
      showModal("내보내기 실패", [e.message || String(e)], CLOSE);
    } finally {
      busy = false;
    }
  }

  // ---------------- 가져오기: 검사 + 계획 (아직 아무것도 쓰지 않음) ----------------

  const clean = (s) => s.replace(/\u0000/g, ""); // NUL 문자는 DB(text)에 들어가지 않음
  const dateOrNow = (v) => {
    const ms = typeof v === "string" ? Date.parse(v) : NaN;
    return new Date(Number.isNaN(ms) ? Date.now() : ms).toISOString();
  };
  const intOr0 = (v) => {
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) ? Math.max(-2147483648, Math.min(2147483647, n)) : 0;
  };

  // data: 파일 내용, existing: 지금 저장된 데이터, strictUuid: Supabase면 탭/예제 id가 UUID여야 함
  function planImport(data, existing, strictUuid) {
    if (!data || typeof data !== "object" || data.app !== APP_ID) {
      return { fatal: "이 앱에서 내보낸 백업 파일이 아닙니다." };
    }
    if (!Number.isInteger(data.version) || data.version < 1 || data.version > FORMAT_VERSION) {
      return { fatal: `지원하지 않는 백업 형식입니다. (파일: ${String(data.version)}, 이 앱: ${FORMAT_VERSION})` };
    }
    if (![data.categories, data.topics, data.snippets].every(Array.isArray)) {
      return { fatal: "백업 파일의 구조가 올바르지 않습니다." };
    }

    const have = {
      categories: new Set(existing.categories.map((x) => x.id)),
      topics: new Set(existing.topics.map((x) => x.id)),
      snippets: new Set(existing.snippets.map((x) => x.id)),
    };
    const add = { categories: [], topics: [], snippets: [] };
    const skipped = { categories: 0, topics: 0, snippets: 0 };
    const invalid = new Map();
    const bad = (reason) => invalid.set(reason, (invalid.get(reason) || 0) + 1);
    const okId = (id, uuid) => typeof id === "string" && ID_RE.test(id) && (!uuid || UUID_RE.test(id));
    const isText = (v, max) => typeof v === "string" && v.trim() !== "" && v.length <= max;

    // 1) 대단원
    const seenCat = new Set();
    data.categories.forEach((c) => {
      if (!c || !okId(c.id, false)) return bad("대단원 id 형식 오류");
      if (seenCat.has(c.id)) return bad("파일 안에서 id가 중복됨");
      seenCat.add(c.id);
      if (!isText(c.label, 200)) return bad("대단원 이름 형식 오류");
      if (have.categories.has(c.id)) { skipped.categories++; return; }
      add.categories.push({
        id: c.id, label: clean(c.label), position: intOr0(c.position), created_at: dateOrNow(c.created_at),
      });
    });
    const catAvail = new Set([...have.categories, ...add.categories.map((c) => c.id)]);

    // 2) 탭 (소속 대단원이 이미 있거나 이번에 추가될 때만)
    const seenTopic = new Set();
    data.topics.forEach((t) => {
      if (!t || !okId(t.id, strictUuid)) return bad("탭 id 형식 오류");
      if (seenTopic.has(t.id)) return bad("파일 안에서 id가 중복됨");
      seenTopic.add(t.id);
      if (!isText(t.title, 500)) return bad("탭 이름 형식 오류");
      if (!LANGS.includes(t.language)) return bad("지원하지 않는 언어(python, c만 가능)");
      if (have.topics.has(t.id)) { skipped.topics++; return; }
      if (typeof t.category !== "string" || !catAvail.has(t.category)) return bad("소속 대단원이 없는 탭");
      add.topics.push({
        id: t.id, title: clean(t.title), language: t.language, category: t.category,
        description: typeof t.description === "string" ? clean(t.description) : "",
        position: intOr0(t.position), created_at: dateOrNow(t.created_at),
      });
    });
    const topicAvail = new Set([...have.topics, ...add.topics.map((t) => t.id)]);

    // 3) 예제 코드 (소속 탭이 이미 있거나 이번에 추가될 때만)
    const seenSnip = new Set();
    data.snippets.forEach((s) => {
      if (!s || !okId(s.id, strictUuid)) return bad("예제 id 형식 오류");
      if (seenSnip.has(s.id)) return bad("파일 안에서 id가 중복됨");
      seenSnip.add(s.id);
      if (typeof s.code !== "string" || !s.code.trim()) return bad("예제 코드가 비어 있음");
      if (have.snippets.has(s.id)) { skipped.snippets++; return; }
      if (typeof s.topic_id !== "string" || !topicAvail.has(s.topic_id)) return bad("소속 탭이 없는 예제");
      add.snippets.push({
        id: s.id, topic_id: s.topic_id, code: clean(s.code),
        note: typeof s.note === "string" ? clean(s.note) : "",
        position: intOr0(s.position), created_at: dateOrNow(s.created_at),
      });
    });

    return {
      add,
      skipped,
      invalid,
      fileCounts: { categories: data.categories.length, topics: data.topics.length, snippets: data.snippets.length },
      exportedAt: typeof data.exported_at === "string" && !Number.isNaN(Date.parse(data.exported_at))
        ? new Date(data.exported_at).toLocaleString("ko-KR") : "",
    };
  }

  // ---------------- 가져오기: 화면 흐름 ----------------

  async function onFileChosen() {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = ""; // 같은 파일을 다시 골라도 change 이벤트가 오도록
    if (!file || busy) return;
    busy = true;
    try {
      if (file.size > MAX_FILE_BYTES) {
        showModal("가져오기 불가", ["파일이 너무 큽니다. (최대 20MB)"], CLOSE);
        return;
      }
      let data;
      try {
        data = JSON.parse(await file.text());
      } catch (e) {
        showModal("가져오기 불가", ["JSON 파일을 읽을 수 없습니다. 이 앱에서 내보낸 .json 파일인지 확인하세요."], CLOSE);
        return;
      }

      const existing = await window.notesApp.fetchAll();
      const plan = planImport(data, existing, window.notesApp.mode === "supabase");
      if (plan.fatal) {
        showModal("가져오기 불가", [plan.fatal], CLOSE);
        return;
      }

      const a = plan.add;
      const total = a.categories.length + a.topics.length + a.snippets.length;
      const skippedTotal = plan.skipped.categories + plan.skipped.topics + plan.skipped.snippets;
      const lines = [
        { text: `파일 내용: ${counts(plan.fileCounts.categories, plan.fileCounts.topics, plan.fileCounts.snippets)}` + (plan.exportedAt ? ` (${plan.exportedAt} 내보냄)` : "") },
        { text: `새로 추가될 항목: ${counts(a.categories.length, a.topics.length, a.snippets.length)}`, bold: true },
      ];
      if (skippedTotal > 0) {
        lines.push({ text: `이미 있어서 건너뜀: ${counts(plan.skipped.categories, plan.skipped.topics, plan.skipped.snippets)}` });
      }
      plan.invalid.forEach((n, reason) => lines.push({ text: `제외됨 (${reason}): ${n}개` }));
      lines.push({
        text: "기존 항목은 수정·삭제되지 않습니다. 앱에서 삭제했던 항목이 이 파일에 있으면 다시 추가됩니다.",
        muted: true,
      });
      if (total === 0) lines.push({ text: "추가할 새 항목이 없습니다.", muted: true });

      showModal("가져오기 미리보기", lines, [
        { label: "취소" },
        { label: total ? `새 항목 ${total}개 추가` : "추가할 항목 없음", primary: true, disabled: total === 0, onClick: () => runImport(plan) },
      ]);
    } catch (e) {
      showModal("가져오기 실패", [e.message || String(e), { text: "아무것도 변경되지 않았습니다.", muted: true }], CLOSE);
    } finally {
      busy = false;
    }
  }

  async function runImport(plan) {
    if (busy) return;
    busy = true;
    showModal("가져오는 중...", ["잠시만 기다려 주세요. 창을 닫지 마세요."], [], { dismissable: false });
    try {
      const added = await window.notesApp.importData(plan.add);
      showModal("가져오기 완료", [
        `추가됨: ${counts(added.categories, added.topics, added.snippets)}`,
        { text: "기존 항목은 수정·삭제되지 않았습니다.", muted: true },
      ], CLOSE);
    } catch (e) {
      showModal("가져오기 중 오류", [
        e.message || String(e),
        { text: "일부 항목은 이미 추가됐을 수 있습니다. 같은 파일을 다시 가져오면 아직 없는 항목만 추가되고 중복은 생기지 않습니다. 기존 항목은 수정·삭제되지 않았습니다.", muted: true },
      ], CLOSE);
    } finally {
      busy = false;
    }
  }

  document.getElementById("exportBtn").addEventListener("click", exportBackup);
  document.getElementById("importBtn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", onFileChosen);
})();
