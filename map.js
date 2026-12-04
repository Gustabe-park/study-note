// 학습 지도: 대단원마다 가로 한 줄(레인)로, 탭(주제)을 만든 순서대로 왼쪽 → 오른쪽으로 잇는 읽기 전용 화면
(function () {
  function make(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function onKey(ev) {
    if (ev.key === "Escape") close();
  }

  function close() {
    const old = document.getElementById("mapOverlay");
    if (old) old.remove();
    document.removeEventListener("keydown", onKey);
  }

  function open() {
    const app = window.notesApp;
    if (!app) return;
    close();

    const { categories, topics, snippets } = app.getData();
    const snippetCount = {};
    snippets.forEach((s) => {
      snippetCount[s.topic_id] = (snippetCount[s.topic_id] || 0) + 1;
    });

    const overlay = make("div", "map-overlay");
    overlay.id = "mapOverlay";

    const head = make("div", "map-head");
    head.appendChild(make("strong", "", "학습 지도"));
    head.appendChild(make("span", "map-summary", `대단원 ${categories.length}개 · 주제 ${topics.length}개`));
    const closeBtn = make("button", "icon-btn", "닫기 ✕");
    closeBtn.addEventListener("click", close);
    head.appendChild(closeBtn);
    overlay.appendChild(head);

    const scroll = make("div", "map-scroll");
    categories.forEach((cat) => {
      const lane = make("div", "map-lane");
      lane.appendChild(make("div", "map-cat", cat.label));

      const laneTopics = topics
        .filter((t) => t.category === cat.id)
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

      if (!laneTopics.length) {
        lane.appendChild(make("div", "map-empty", "아직 주제 없음"));
      }
      laneTopics.forEach((topic) => {
        const node = make("button", `map-node lang-${topic.language}`);
        node.appendChild(make("div", "map-node-title", topic.title));
        const date = topic.created_at ? String(topic.created_at).slice(0, 10) : "";
        const count = snippetCount[topic.id] || 0;
        node.appendChild(make("div", "map-node-meta", `${date} · 예제 ${count}`));
        node.addEventListener("click", async () => {
          close();
          await app.openTopic(topic);
        });
        lane.appendChild(node);
      });
      scroll.appendChild(lane);
    });
    overlay.appendChild(scroll);

    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKey);
  }

  document.getElementById("mapBtn").addEventListener("click", open);
})();
