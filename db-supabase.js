// Supabase 백엔드: PC/폰 실시간 동기화
function createSupabaseDB(config) {
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);

  async function requireUser() {
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error("로그인이 필요합니다.");
    return data.user;
  }

  return {
    mode: "supabase",
    requiresAuth: true,
    client,

    async getUser() {
      const { data } = await client.auth.getUser();
      return data.user || null;
    },

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data.user;
    },

    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({ email, password });
      if (error) throw error;
      return data.user;
    },

    async signOut() {
      await client.auth.signOut();
    },

    async listTopics() {
      const { data, error } = await client.from("topics").select("*").order("position");
      if (error) throw error;
      return data;
    },

    async createTopic({ title, language, description, category }) {
      const user = await requireUser();
      const { count } = await client
        .from("topics")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      const { data, error } = await client
        .from("topics")
        .insert({
          title,
          language,
          category: category || "python",
          description: description || "",
          position: count || 0,
          user_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async renameTopic(id, title) {
      const { data, error } = await client.from("topics").update({ title }).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },

    async updateTopicDescription(id, description) {
      const { data, error } = await client
        .from("topics")
        .update({ description })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteTopic(id) {
      const { error } = await client.from("topics").delete().eq("id", id);
      if (error) throw error;
    },

    async listSnippets(topicId) {
      const { data, error } = await client
        .from("snippets")
        .select("*")
        .eq("topic_id", topicId)
        .order("position");
      if (error) throw error;
      return data;
    },

    async createSnippet({ topic_id, code, note }) {
      const user = await requireUser();
      const { count } = await client
        .from("snippets")
        .select("id", { count: "exact", head: true })
        .eq("topic_id", topic_id);
      const { data, error } = await client
        .from("snippets")
        .insert({
          topic_id,
          code,
          note: note || "",
          position: count || 0,
          user_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async updateSnippet(id, { code, note }) {
      const { data, error } = await client
        .from("snippets")
        .update({ code, note: note || "" })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteSnippet(id) {
      const { error } = await client.from("snippets").delete().eq("id", id);
      if (error) throw error;
    },

    async listAllSnippets() {
      const { data, error } = await client.from("snippets").select("*");
      if (error) throw error;
      return data;
    },

    async listCategories() {
      const { data, error } = await client.from("categories").select("*").order("position");
      if (error) throw error;
      return data;
    },

    async createCategory({ id, label }) {
      const user = await requireUser();
      const { count } = await client
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      const { data, error } = await client
        .from("categories")
        .insert({
          id: id || crypto.randomUUID(),
          label,
          position: count || 0,
          user_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    // 백업 가져오기 전용: 이미 있는 id는 건드리지 않고(ON CONFLICT DO NOTHING), 없는 항목만 추가한다.
    // 덮어쓰기·삭제 없음. 외래키 순서(categories → topics → snippets)대로 넣는다.
    async importAll({ categories = [], topics = [], snippets = [] }) {
      const user = await requireUser();
      const added = { categories: 0, topics: 0, snippets: 0 };
      const CHUNK = 200;

      async function insertMissing(table, rows, key) {
        for (let i = 0; i < rows.length; i += CHUNK) {
          const chunk = rows.slice(i, i + CHUNK).map((row) => ({ ...row, user_id: user.id }));
          const { data, error } = await client
            .from(table)
            .upsert(chunk, { onConflict: "id", ignoreDuplicates: true })
            .select("id");
          if (error) throw error;
          added[key] += data ? data.length : 0;
        }
      }

      await insertMissing("categories", categories, "categories");
      await insertMissing("topics", topics, "topics");
      await insertMissing("snippets", snippets, "snippets");
      return added;
    },

    onChange(cb) {
      client
        .channel("db-changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "topics" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "snippets" }, cb)
        .on("postgres_changes", { event: "*", schema: "public", table: "categories" }, cb)
        .subscribe();
    },
  };
}
