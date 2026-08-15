// 로컬 모드 백엔드: localStorage에만 저장 (기기 간 동기화 없음)
function createLocalDB() {
  const KEY = "coding_notes_data_v1";

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : { topics: [], snippets: [], categories: [] };
      if (!data.categories) data.categories = [];
      data.topics.forEach((t) => { if (!t.category) t.category = "python"; });
      return data;
    } catch (e) {
      return { topics: [], snippets: [], categories: [] };
    }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function uid() {
    return (crypto.randomUUID && crypto.randomUUID()) ||
      "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  return {
    mode: "local",
    requiresAuth: false,

    async getUser() {
      return { id: "local-user", email: "local" };
    },
    async signIn() { throw new Error("로컬 모드에서는 로그인이 필요 없습니다."); },
    async signUp() { throw new Error("로컬 모드에서는 회원가입이 필요 없습니다."); },
    async signOut() {},

    async listTopics() {
      const data = load();
      return data.topics.slice().sort((a, b) => a.position - b.position);
    },

    async createTopic({ title, language, description, category }) {
      const data = load();
      const topic = {
        id: uid(),
        title,
        language,
        category: category || "python",
        description: description || "",
        position: data.topics.length,
        created_at: new Date().toISOString(),
      };
      data.topics.push(topic);
      save(data);
      return topic;
    },

    async renameTopic(id, title) {
      const data = load();
      const t = data.topics.find((t) => t.id === id);
      if (t) {
        t.title = title;
        save(data);
      }
      return t;
    },

    async updateTopicDescription(id, description) {
      const data = load();
      const t = data.topics.find((t) => t.id === id);
      if (t) {
        t.description = description;
        save(data);
      }
      return t;
    },

    async deleteTopic(id) {
      const data = load();
      data.topics = data.topics.filter((t) => t.id !== id);
      data.snippets = data.snippets.filter((s) => s.topic_id !== id);
      save(data);
    },

    async listSnippets(topicId) {
      const data = load();
      return data.snippets
        .filter((s) => s.topic_id === topicId)
        .sort((a, b) => a.position - b.position);
    },

    async createSnippet({ topic_id, code, note }) {
      const data = load();
      const count = data.snippets.filter((s) => s.topic_id === topic_id).length;
      const snippet = {
        id: uid(),
        topic_id,
        code,
        note: note || "",
        position: count,
        created_at: new Date().toISOString(),
      };
      data.snippets.push(snippet);
      save(data);
      return snippet;
    },

    async updateSnippet(id, { code, note }) {
      const data = load();
      const s = data.snippets.find((s) => s.id === id);
      if (s) {
        s.code = code;
        s.note = note || "";
        save(data);
      }
      return s;
    },

    async deleteSnippet(id) {
      const data = load();
      data.snippets = data.snippets.filter((s) => s.id !== id);
      save(data);
    },

    async listAllSnippets() {
      const data = load();
      return data.snippets.slice();
    },

    async listCategories() {
      const data = load();
      return data.categories.slice().sort((a, b) => a.position - b.position);
    },

    async createCategory({ id, label }) {
      const data = load();
      const category = {
        id: id || uid(),
        label,
        position: data.categories.length,
        created_at: new Date().toISOString(),
      };
      data.categories.push(category);
      save(data);
      return category;
    },

    onChange() {
      // 로컬 모드는 다른 기기가 없으므로 실시간 구독이 필요 없음
    },
  };
}
