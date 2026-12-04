(function () {
  const useSupabase = Boolean(window.APP_CONFIG.supabaseUrl && window.APP_CONFIG.supabaseAnonKey);
  const DB = useSupabase ? createSupabaseDB(window.APP_CONFIG) : createLocalDB();

  const el = {
    modeBadge: document.getElementById("modeBadge"),
    userBox: document.getElementById("userBox"),
    authScreen: document.getElementById("authScreen"),
    mainScreen: document.getElementById("mainScreen"),
    tabBar: document.getElementById("tabBar"),
    content: document.getElementById("content"),
    modalRoot: document.getElementById("modalRoot"),
    authEmail: document.getElementById("authEmail"),
    authPassword: document.getElementById("authPassword"),
    authError: document.getElementById("authError"),
    signInBtn: document.getElementById("signInBtn"),
    signUpBtn: document.getElementById("signUpBtn"),
    searchBar: document.getElementById("searchBar"),
    searchInput: document.getElementById("searchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    searchResults: document.getElementById("searchResults"),
    categoryBar: document.getElementById("categoryBar"),
  };

  el.modeBadge.textContent = useSupabase ? "동기화 켜짐" : "로컬 모드";

  const LANG_LABEL = { python: "Python", c: "C" };

  const DEFAULT_CATEGORIES = [
    { id: "c", label: "C언어" },
    { id: "python", label: "Python" },
    { id: "c-examples", label: "C언어 예제 코드" },
    { id: "python-examples", label: "Python 예제 코드" },
    { id: "ai-examples", label: "AI 예제 코드" },
  ];

  let topics = [];
  let categories = [];
  let activeTopicId = null;
  let activeCategory = "python";
  let snippetsByTopic = {};
  let allSnippets = [];
  let pendingScrollSnippetId = null;

  function categoryLabel(id) {
    const cat = categories.find((c) => c.id === id);
    return cat ? cat.label : id;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  // ---------------- auth ----------------

  async function checkAuthAndBoot() {
    if (!useSupabase) {
      el.authScreen.style.display = "none";
      el.mainScreen.style.display = "flex";
      el.userBox.textContent = "";
      await boot();
      return;
    }
    const user = await DB.getUser();
    if (user) {
      el.authScreen.style.display = "none";
      el.mainScreen.style.display = "flex";
      renderUserBox(user);
      await boot();
    } else {
      el.authScreen.style.display = "block";
      el.mainScreen.style.display = "none";
    }
  }

  function renderUserBox(user) {
    el.userBox.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = user.email;
    const btn = document.createElement("button");
    btn.className = "icon-btn";
    btn.textContent = "로그아웃";
    btn.onclick = async () => {
      await DB.signOut();
      location.reload();
    };
    el.userBox.appendChild(span);
    el.userBox.appendChild(btn);
  }

  el.signInBtn.addEventListener("click", async () => {
    el.authError.textContent = "";
    try {
      await DB.signIn(el.authEmail.value.trim(), el.authPassword.value);
      await checkAuthAndBoot();
    } catch (e) {
      el.authError.textContent = e.message || "로그인 실패";
    }
  });

  el.signUpBtn.addEventListener("click", async () => {
    el.authError.textContent = "";
    try {
      await DB.signUp(el.authEmail.value.trim(), el.authPassword.value);
      el.authError.style.color = "green";
      el.authError.textContent = "가입 완료. 이메일 확인 후 로그인하세요 (설정에 따라 바로 로그인될 수도 있습니다).";
    } catch (e) {
      el.authError.textContent = e.message || "회원가입 실패";
    }
  });

  // ---------------- boot / data ----------------

  async function boot() {
    categories = await DB.listCategories();
    if (!categories.length) {
      for (const c of DEFAULT_CATEGORIES) {
        categories.push(await DB.createCategory({ id: c.id, label: c.label }));
      }
    }
    topics = await DB.listTopics();
    allSnippets = await DB.listAllSnippets();
    document.getElementById("mapBtn").style.display = "";
    document.getElementById("backupBtns").style.display = "";
    pickInitialActiveTopic();
    renderCategoryBar();
    renderTabs();
    await renderContent();

    if (useSupabase) {
      // 가져오기처럼 여러 행이 한꺼번에 바뀌면 변경 이벤트가 행 수만큼 오므로, 모아서 한 번만 새로고침
      let changeTimer = null;
      DB.onChange(() => {
        clearTimeout(changeTimer);
        changeTimer = setTimeout(() => reloadAll().catch(console.error), 300);
      });
    }
  }

  async function reloadAll() {
    categories = await DB.listCategories();
    topics = await DB.listTopics();
    allSnippets = await DB.listAllSnippets();
    renderCategoryBar();
    renderTabs();
    await renderContent();
  }

  function pickInitialActiveTopic() {
    if (activeTopicId) return;
    const first = topics.find((t) => t.category === activeCategory);
    activeTopicId = first ? first.id : null;
  }

  async function refreshSnippetsCache() {
    allSnippets = await DB.listAllSnippets();
  }

  // ---------------- category bar ----------------

  function renderCategoryBar() {
    el.categoryBar.innerHTML = "";
    const heading = document.createElement("div");
    heading.className = "category-heading";
    heading.textContent = "대단원";
    el.categoryBar.appendChild(heading);

    categories.forEach((cat) => {
      const btn = document.createElement("button");
      btn.className = "category-btn" + (cat.id === activeCategory ? " active" : "");
      btn.textContent = cat.label;
      btn.addEventListener("click", async () => {
        if (activeCategory === cat.id) return;
        activeCategory = cat.id;
        const first = topics.find((t) => t.category === activeCategory);
        activeTopicId = first ? first.id : null;
        renderCategoryBar();
        renderTabs();
        await renderContent();
      });
      el.categoryBar.appendChild(btn);
    });

    const addBtn = document.createElement("button");
    addBtn.id = "addCategoryBtn";
    addBtn.textContent = "+ 대단원 추가";
    addBtn.addEventListener("click", openNewCategoryModal);
    el.categoryBar.appendChild(addBtn);
  }

  // ---------------- search ----------------

  function normalize(s) {
    return (s || "").toLowerCase();
  }

  function highlightMatch(text, query) {
    const idx = normalize(text).indexOf(normalize(query));
    if (idx === -1) return escapeHtml(text);
    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + query.length);
    const after = text.slice(idx + query.length);
    return `${escapeHtml(before)}<mark>${escapeHtml(match)}</mark>${escapeHtml(after)}`;
  }

  function matchPreview(snippet, q) {
    if (normalize(snippet.note).includes(q)) {
      return { text: snippet.note, isCode: false };
    }
    const lines = snippet.code.split("\n");
    const line = lines.find((l) => normalize(l).includes(q)) || lines[0] || "";
    return { text: line.trim(), isCode: true };
  }

  function runSearch(query) {
    const q = normalize(query.trim());
    if (!q) return [];
    const results = [];
    topics.forEach((topic) => {
      if (normalize(topic.title).includes(q) || normalize(topic.description).includes(q)) {
        results.push({ type: "topic", topic });
      }
    });
    allSnippets.forEach((snippet) => {
      if (normalize(snippet.code).includes(q) || normalize(snippet.note).includes(q)) {
        const topic = topics.find((t) => t.id === snippet.topic_id);
        if (topic) results.push({ type: "snippet", topic, snippet });
      }
    });
    return results.slice(0, 20);
  }

  function renderSearchResults(query) {
    const results = runSearch(query);
    el.searchResults.innerHTML = "";

    if (!results.length) {
      const empty = document.createElement("div");
      empty.id = "searchNoResults";
      empty.textContent = `"${query.trim()}"에 대한 결과가 없습니다.`;
      el.searchResults.appendChild(empty);
      return;
    }

    results.forEach((r) => {
      const btn = document.createElement("button");
      btn.className = "search-result";
      const topicLine = `<div class="sr-topic"><span class="lang-pill lang-${r.topic.language}">${LANG_LABEL[r.topic.language]}</span>${escapeHtml(r.topic.title)}</div>`;

      if (r.type === "topic") {
        const titleHit = normalize(r.topic.title).includes(normalize(query));
        const previewSrc = titleHit ? r.topic.title : (r.topic.description || r.topic.title);
        btn.innerHTML = `${topicLine}<div class="sr-preview">${highlightMatch(previewSrc, query)}</div>`;
        btn.addEventListener("click", () => selectSearchResult(r.topic));
      } else {
        const preview = matchPreview(r.snippet, normalize(query));
        const body = highlightMatch(preview.text, query);
        btn.innerHTML = `${topicLine}<div class="sr-preview">${preview.isCode ? `<code>${body}</code>` : body}</div>`;
        btn.addEventListener("click", () => selectSearchResult(r.topic, r.snippet.id));
      }
      el.searchResults.appendChild(btn);
    });
  }

  async function selectSearchResult(topic, snippetId) {
    activeCategory = topic.category;
    activeTopicId = topic.id;
    pendingScrollSnippetId = snippetId || null;
    el.searchInput.value = "";
    el.searchBar.classList.remove("open", "has-query");
    renderCategoryBar();
    renderTabs();
    await renderContent();
  }

  let searchDebounce = null;
  el.searchInput.addEventListener("input", () => {
    const q = el.searchInput.value;
    el.searchBar.classList.toggle("has-query", q.length > 0);
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      if (q.trim()) {
        renderSearchResults(q);
        el.searchBar.classList.add("open");
      } else {
        el.searchBar.classList.remove("open");
      }
    }, 150);
  });
  el.searchInput.addEventListener("focus", () => {
    if (el.searchInput.value.trim()) el.searchBar.classList.add("open");
  });
  el.searchInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      el.searchBar.classList.remove("open");
      el.searchInput.blur();
    }
  });
  el.searchClearBtn.addEventListener("click", () => {
    el.searchInput.value = "";
    el.searchBar.classList.remove("open", "has-query");
    el.searchInput.focus();
  });
  document.addEventListener("click", (ev) => {
    if (!el.searchBar.contains(ev.target)) el.searchBar.classList.remove("open");
  });

  // ---------------- tab bar ----------------

  function renderTabs() {
    el.tabBar.innerHTML = "";
    const visibleTopics = topics.filter((t) => t.category === activeCategory);
    visibleTopics.forEach((topic) => {
      const tab = document.createElement("div");
      tab.className = `tab lang-${topic.language}` + (topic.id === activeTopicId ? " active" : "");

      const dot = document.createElement("span");
      dot.className = "lang-dot";
      tab.appendChild(dot);

      const label = document.createElement("span");
      label.textContent = topic.title;
      label.className = "tab-label";
      tab.appendChild(label);

      const renameBtn = document.createElement("button");
      renameBtn.className = "rename-btn";
      renameBtn.title = "이름 변경";
      renameBtn.textContent = "✎";
      renameBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        startRenameTab(tab, topic, label);
      });
      tab.appendChild(renameBtn);

      tab.addEventListener("click", async () => {
        activeTopicId = topic.id;
        renderTabs();
        await renderContent();
      });

      tab.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        startRenameTab(tab, topic, label);
      });

      el.tabBar.appendChild(tab);
    });

    const addBtn = document.createElement("button");
    addBtn.id = "addTabBtn";
    addBtn.textContent = "+ 새 탭";
    addBtn.addEventListener("click", openNewTopicModal);
    el.tabBar.appendChild(addBtn);
  }

  function startRenameTab(tabEl, topic, labelEl) {
    const input = document.createElement("input");
    input.className = "rename-input";
    input.value = topic.title;
    tabEl.replaceChild(input, labelEl);
    input.focus();
    input.select();

    async function commit() {
      const newTitle = input.value.trim();
      if (newTitle && newTitle !== topic.title) {
        topic.title = newTitle;
        await DB.renameTopic(topic.id, newTitle);
      }
      renderTabs();
      await renderContent();
    }

    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") input.blur();
      if (ev.key === "Escape") { input.value = topic.title; input.blur(); }
    });
    input.addEventListener("blur", commit);
  }

  // ---------------- content ----------------

  async function renderContent() {
    el.content.innerHTML = "";

    const visibleTopics = topics.filter((t) => t.category === activeCategory);

    if (!visibleTopics.length) {
      const empty = document.createElement("div");
      empty.id = "emptyState";
      empty.textContent = `"${categoryLabel(activeCategory)}"에 탭이 없습니다. 위의 '+ 새 탭'을 눌러 추가해보세요.`;
      el.content.appendChild(empty);
      return;
    }

    const topic = visibleTopics.find((t) => t.id === activeTopicId) || visibleTopics[0];
    activeTopicId = topic.id;

    const header = document.createElement("div");
    header.className = "topic-header";
    header.innerHTML = `
      <span class="lang-pill lang-${topic.language}">${LANG_LABEL[topic.language]}</span>
      <button class="icon-btn danger" id="deleteTopicBtn">탭 삭제</button>
    `;
    el.content.appendChild(header);
    header.querySelector("#deleteTopicBtn").addEventListener("click", async () => {
      if (!confirm(`"${topic.title}" 탭과 그 안의 모든 예제를 삭제할까요?`)) return;
      await DB.deleteTopic(topic.id);
      topics = topics.filter((t) => t.id !== topic.id);
      const remaining = topics.filter((t) => t.category === activeCategory);
      activeTopicId = remaining.length ? remaining[0].id : null;
      await refreshSnippetsCache();
      renderTabs();
      await renderContent();
    });

    const desc = document.createElement("textarea");
    desc.id = "topicDescription";
    desc.placeholder = `${LANG_LABEL[topic.language]} 주제에 대한 설명을 적어보세요...`;
    desc.value = topic.description || "";
    let saveTimer = null;
    desc.addEventListener("input", () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        topic.description = desc.value;
        await DB.updateTopicDescription(topic.id, desc.value);
      }, 500);
    });
    el.content.appendChild(desc);

    const sectionTitle = document.createElement("div");
    sectionTitle.className = "section-title";
    sectionTitle.innerHTML = `<span>예제 코드</span>`;
    el.content.appendChild(sectionTitle);

    const snippets = await DB.listSnippets(topic.id);
    snippetsByTopic[topic.id] = snippets;

    snippets.forEach((snippet) => {
      const card = document.createElement("div");
      card.className = "snippet-card";
      card.dataset.snippetId = snippet.id;

      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.className = `language-${topic.language === "c" ? "c" : "python"}`;
      code.textContent = snippet.code;
      pre.appendChild(code);
      card.appendChild(pre);

      if (snippet.note) {
        const note = document.createElement("div");
        note.className = "snippet-note";
        note.textContent = snippet.note;
        card.appendChild(note);
      }

      const actions = document.createElement("div");
      actions.className = "snippet-actions";

      const copyBtn = document.createElement("button");
      copyBtn.className = "icon-btn";
      copyBtn.textContent = "복사";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(snippet.code);
          copyBtn.textContent = "복사됨!";
          setTimeout(() => { copyBtn.textContent = "복사"; }, 1200);
        } catch (e) {
          alert("클립보드 복사에 실패했습니다.");
        }
      });
      actions.appendChild(copyBtn);

      const editBtn = document.createElement("button");
      editBtn.className = "icon-btn";
      editBtn.textContent = "수정";
      editBtn.addEventListener("click", () => openEditSnippetModal(topic, snippet));
      actions.appendChild(editBtn);

      const delBtn = document.createElement("button");
      delBtn.className = "icon-btn danger";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", async () => {
        await DB.deleteSnippet(snippet.id);
        await refreshSnippetsCache();
        await renderContent();
      });
      actions.appendChild(delBtn);

      card.appendChild(actions);
      el.content.appendChild(card);
    });

    if (window.Prism) Prism.highlightAllUnder(el.content);

    if (pendingScrollSnippetId) {
      const target = el.content.querySelector(`[data-snippet-id="${pendingScrollSnippetId}"]`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("flash-highlight");
        setTimeout(() => target.classList.remove("flash-highlight"), 1500);
      }
      pendingScrollSnippetId = null;
    }

    const addSnippetBtn = document.createElement("button");
    addSnippetBtn.id = "addSnippetBtn";
    addSnippetBtn.textContent = "+ 예제 코드 추가";
    addSnippetBtn.addEventListener("click", () => openNewSnippetModal(topic));
    el.content.appendChild(addSnippetBtn);
  }

  // ---------------- modals ----------------

  function closeModal() {
    el.modalRoot.innerHTML = "";
  }

  function openNewTopicModal() {
    let selectedLang = (activeCategory === "c" || activeCategory === "c-examples") ? "c" : "python";
    el.modalRoot.innerHTML = `
      <div class="modal-overlay" id="overlay">
        <div class="modal">
          <h3>새 탭 추가 <span style="font-weight:400;color:var(--muted);font-size:13px;">(${escapeHtml(categoryLabel(activeCategory))})</span></h3>
          <label>언어</label>
          <div class="lang-choice">
            <button type="button" data-lang="python" class="${selectedLang === "python" ? "selected" : ""}">Python</button>
            <button type="button" data-lang="c" class="${selectedLang === "c" ? "selected" : ""}">C</button>
          </div>
          <label>탭 이름</label>
          <input type="text" id="newTopicTitle" placeholder="예: 파이썬 리스트" />
          <label>설명</label>
          <textarea id="newTopicDesc" placeholder="이 주제에 대한 설명을 적어보세요..."></textarea>
          <div class="modal-actions">
            <button class="secondary" id="cancelBtn">취소</button>
            <button class="primary" id="createBtn">추가</button>
          </div>
        </div>
      </div>
    `;

    const overlay = document.getElementById("overlay");
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });

    const langBtns = el.modalRoot.querySelectorAll(".lang-choice button");
    langBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedLang = btn.dataset.lang;
        langBtns.forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });

    document.getElementById("cancelBtn").addEventListener("click", closeModal);
    document.getElementById("createBtn").addEventListener("click", async () => {
      const title = document.getElementById("newTopicTitle").value.trim();
      const description = document.getElementById("newTopicDesc").value.trim();
      if (!title) {
        document.getElementById("newTopicTitle").focus();
        return;
      }
      const topic = await DB.createTopic({ title, language: selectedLang, description, category: activeCategory });
      topics.push(topic);
      activeTopicId = topic.id;
      closeModal();
      renderTabs();
      await renderContent();
    });

    document.getElementById("newTopicTitle").focus();
  }

  function openNewCategoryModal() {
    el.modalRoot.innerHTML = `
      <div class="modal-overlay" id="overlay">
        <div class="modal">
          <h3>새 대단원 추가</h3>
          <label>이름</label>
          <input type="text" id="newCategoryLabel" placeholder="예: 알고리즘" />
          <div class="modal-actions">
            <button class="secondary" id="cancelBtn">취소</button>
            <button class="primary" id="createBtn">추가</button>
          </div>
        </div>
      </div>
    `;

    const overlay = document.getElementById("overlay");
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });
    document.getElementById("cancelBtn").addEventListener("click", closeModal);
    document.getElementById("createBtn").addEventListener("click", async () => {
      const label = document.getElementById("newCategoryLabel").value.trim();
      if (!label) {
        document.getElementById("newCategoryLabel").focus();
        return;
      }
      const category = await DB.createCategory({ label });
      categories.push(category);
      activeCategory = category.id;
      activeTopicId = null;
      closeModal();
      renderCategoryBar();
      renderTabs();
      await renderContent();
    });

    document.getElementById("newCategoryLabel").focus();
  }

  function openNewSnippetModal(topic) {
    el.modalRoot.innerHTML = `
      <div class="modal-overlay" id="overlay">
        <div class="modal">
          <h3>${escapeHtml(topic.title)} - 예제 코드 추가</h3>
          <label>코드 (${LANG_LABEL[topic.language]})</label>
          <textarea id="newSnippetCode" class="code" placeholder="코드를 붙여넣으세요..."></textarea>
          <label>메모 (선택)</label>
          <textarea id="newSnippetNote" placeholder="이 코드에 대한 짧은 메모..."></textarea>
          <div class="modal-actions">
            <button class="secondary" id="cancelBtn">취소</button>
            <button class="primary" id="createBtn">추가</button>
          </div>
        </div>
      </div>
    `;

    const overlay = document.getElementById("overlay");
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });
    document.getElementById("cancelBtn").addEventListener("click", closeModal);
    document.getElementById("createBtn").addEventListener("click", async () => {
      const code = document.getElementById("newSnippetCode").value;
      const note = document.getElementById("newSnippetNote").value.trim();
      if (!code.trim()) {
        document.getElementById("newSnippetCode").focus();
        return;
      }
      await DB.createSnippet({ topic_id: topic.id, code, note });
      await refreshSnippetsCache();
      closeModal();
      await renderContent();
    });

    document.getElementById("newSnippetCode").focus();
  }

  function openEditSnippetModal(topic, snippet) {
    el.modalRoot.innerHTML = `
      <div class="modal-overlay" id="overlay">
        <div class="modal">
          <h3>${escapeHtml(topic.title)} - 예제 코드 수정</h3>
          <label>코드 (${LANG_LABEL[topic.language]})</label>
          <textarea id="editSnippetCode" class="code"></textarea>
          <label>메모 (선택)</label>
          <textarea id="editSnippetNote"></textarea>
          <div class="modal-actions">
            <button class="secondary" id="cancelBtn">취소</button>
            <button class="primary" id="saveBtn">저장</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("editSnippetCode").value = snippet.code;
    document.getElementById("editSnippetNote").value = snippet.note || "";

    const overlay = document.getElementById("overlay");
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) closeModal(); });
    document.getElementById("cancelBtn").addEventListener("click", closeModal);
    document.getElementById("saveBtn").addEventListener("click", async () => {
      const code = document.getElementById("editSnippetCode").value;
      const note = document.getElementById("editSnippetNote").value.trim();
      if (!code.trim()) {
        document.getElementById("editSnippetCode").focus();
        return;
      }
      await DB.updateSnippet(snippet.id, { code, note });
      await refreshSnippetsCache();
      closeModal();
      await renderContent();
    });

    document.getElementById("editSnippetCode").focus();
  }

  // map.js(학습 지도)가 현재 데이터를 읽고, 노드 클릭 시 해당 탭으로 이동하기 위한 최소 통로
  window.notesApp = {
    mode: useSupabase ? "supabase" : "local",
    getData: () => ({ categories, topics, snippets: allSnippets }),
    // backup.js가 사용: 화면 캐시가 아니라 저장소에서 지금 값을 새로 읽어 옴 (읽기 전용)
    fetchAll: async () => ({
      categories: await DB.listCategories(),
      topics: await DB.listTopics(),
      snippets: await DB.listAllSnippets(),
    }),
    // backup.js가 사용: 새 항목만 추가(기존 항목은 건드리지 않음)한 뒤 화면을 새로고침
    importData: async (payload) => {
      const added = await DB.importAll(payload);
      await reloadAll();
      return added;
    },
    openTopic: async (topic) => {
      activeCategory = topic.category;
      activeTopicId = topic.id;
      renderCategoryBar();
      renderTabs();
      await renderContent();
    },
  };

  checkAuthAndBoot();
})();
