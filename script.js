const STORAGE_KEY = "blogify_posts_v1";
let posts = [];
let editId = null;
let autosaveTimer = null;

const refs = {
  title: document.getElementById("title"),
  content: document.getElementById("content"),
  tags: document.getElementById("tags"),
  status: document.getElementById("status"),
  saveBtn: document.getElementById("saveBtn"),
  clearBtn: document.getElementById("clearBtn"),
  postsContainer: document.getElementById("postsContainer"),
  formTitle: document.getElementById("formTitle"),
  tabButtons: document.querySelectorAll(".tab-btn"),
  searchInput: document.getElementById("searchInput"),
  totalCount: document.getElementById("totalCount"),
  publishedCount: document.getElementById("publishedCount"),
  draftCount: document.getElementById("draftCount"),
  autoText: document.getElementById("autosaveText"),
  postCardTemplate: document.getElementById("postCardTemplate"),
};

function loadPosts() {
  try {
    const data = window.localStorage.getItem(STORAGE_KEY);
    posts = data ? JSON.parse(data) : [];
  } catch (err) {
    console.error("Load failed", err);
    posts = [];
  }
}

function savePosts() {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  renderStats();
}

function newPostId() {
  return `post_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

function formatDate(ts) {
  const date = new Date(ts);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function getExcerpt(text) {
  const trimmed = text.trim();
  return trimmed.length > 130 ? trimmed.slice(0, 127) + "..." : trimmed;
}

function renderStats() {
  refs.totalCount.textContent = posts.length;
  refs.publishedCount.textContent = posts.filter((p) => p.status === "published").length;
  refs.draftCount.textContent = posts.filter((p) => p.status === "draft").length;
}

function renderPosts(filter = "all", query = "") {
  refs.postsContainer.innerHTML = "";
  const normalizedQ = query.trim().toLowerCase();
  const shown = posts.filter((post) => {
    const statusMatch = filter === "all" || post.status === filter;
    const fullText = `${post.title} ${post.content} ${post.tags}`.toLowerCase();
    const queryMatch = normalizedQ ? fullText.includes(normalizedQ) : true;
    return statusMatch && queryMatch;
  });

  if (shown.length === 0) {
    refs.postsContainer.innerHTML = `<p class="hint">No posts found. Add your first post above.</p>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  shown.forEach((post) => {
    const node = refs.postCardTemplate.content.cloneNode(true);
    const card = node.querySelector("article");
    card.dataset.id = post.id;
    node.querySelector(".post-title").textContent = post.title || "Untitled post";
    const statusEl = node.querySelector(".post-status");
    statusEl.textContent = post.status;
    statusEl.dataset.status = post.status;
    node.querySelector(".post-date").textContent = formatDate(post.updatedAt);
    node.querySelector(".post-tags").textContent = post.tags || "no tags";
    node.querySelector(".post-excerpt").textContent = getExcerpt(post.content);

    const editBtn = node.querySelector(".edit-btn");
    const publishBtn = node.querySelector(".publish-btn");
    const deleteBtn = node.querySelector(".delete-btn");

    editBtn.addEventListener("click", () => startEdit(post.id));
    publishBtn.addEventListener("click", () => togglePublish(post.id));
    deleteBtn.addEventListener("click", () => deletePost(post.id));

    if (post.status === "published") {
      publishBtn.textContent = "Unpublish";
      publishBtn.classList.remove("primary");
      publishBtn.classList.add("outline");
    } else {
      publishBtn.textContent = "Publish";
      publishBtn.classList.remove("outline");
      publishBtn.classList.add("primary");
    }

    fragment.appendChild(node);
  });

  refs.postsContainer.appendChild(fragment);
}

function resetEditor() {
  editId = null;
  refs.title.value = "";
  refs.content.value = "";
  refs.tags.value = "";
  refs.status.value = "draft";
  refs.formTitle.textContent = "Create New Post";
  refs.saveBtn.textContent = "Save";
}

function validateForm() {
  if (!refs.title.value.trim()) {
    alert("Please enter a title for the post.");
    refs.title.focus();
    return false;
  }
  if (!refs.content.value.trim()) {
    alert("Please enter content for the post.");
    refs.content.focus();
    return false;
  }
  return true;
}

function storeFromEditor() {
  return {
    title: refs.title.value.trim(),
    content: refs.content.value.trim(),
    tags: refs.tags.value.trim().replace(/\s*,\s*/g, ", "),
    status: refs.status.value,
    updatedAt: Date.now(),
  };
}

function savePost() {
  if (!validateForm()) return;

  const payload = storeFromEditor();

  if (editId) {
    posts = posts.map((post) => (post.id === editId ? { ...post, ...payload } : post));
    showToast("Post updated successfully.");
  } else {
    const newEntry = {
      id: newPostId(),
      createdAt: Date.now(),
      ...payload,
    };
    posts.unshift(newEntry);
    showToast("Post created successfully.");
  }

  savePosts();
  renderPosts(getActiveFilter(), refs.searchInput.value);
  resetEditor();
}

function startEdit(postId) {
  const post = posts.find((p) => p.id === postId);
  if (!post) return;
  editId = postId;
  refs.title.value = post.title;
  refs.content.value = post.content;
  refs.tags.value = post.tags;
  refs.status.value = post.status;
  refs.formTitle.textContent = "Edit Post";
  refs.saveBtn.textContent = "Update";
  refs.title.focus();
}

function deletePost(postId) {
  if (!confirm("Delete this post permanently?")) return;
  posts = posts.filter((post) => post.id !== postId);
  savePosts();
  renderPosts(getActiveFilter(), refs.searchInput.value);
  showToast("Post deleted.");
}

function togglePublish(postId) {
  posts = posts.map((post) => {
    if (post.id !== postId) return post;
    const mode = post.status === "published" ? "draft" : "published";
    return { ...post, status: mode, updatedAt: Date.now() };
  });
  savePosts();
  renderPosts(getActiveFilter(), refs.searchInput.value);
  showToast("Status updated.");
}

function getActiveFilter() {
  const active = document.querySelector(".tab-btn.active");
  return active?.dataset.filter || "all";
}

function setActiveFilter(filter) {
  refs.tabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === filter);
  });
  renderPosts(filter, refs.searchInput.value);
}

function clearEditor() {
  if (refs.title.value || refs.content.value || refs.tags.value) {
    if (!confirm("Clear unsaved changes?")) return;
  }
  resetEditor();
}

function autoSaveDraft() {
  if (!refs.title.value.trim() && !refs.content.value.trim()) return;
  const draftData = storeFromEditor();
  if (!editId) {
    const tempDraft = {
      id: "autosave_draft",
      ...draftData,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    window.sessionStorage.setItem("blogify_autosave", JSON.stringify(tempDraft));
  } else {
    window.sessionStorage.setItem("blogify_autosave", JSON.stringify({ id: editId, ...draftData }));
  }
  refs.autoText.textContent = `Autosaved at ${new Date().toLocaleTimeString()}`;
}

function restoreAutosave() {
  const saved = window.sessionStorage.getItem("blogify_autosave");
  if (!saved) return;
  try {
    const draft = JSON.parse(saved);
    if (!draft.title && !draft.content) return;
    if (confirm("A draft from your last session exists. Restore it?")) {
      refs.title.value = draft.title || "";
      refs.content.value = draft.content || "";
      refs.tags.value = draft.tags || "";
      refs.status.value = draft.status || "draft";
      editId = draft.id && draft.id !== "autosave_draft" ? draft.id : null;
      refs.formTitle.textContent = editId ? "Edit Post (restored)" : "Create New Post (restored)";
      refs.saveBtn.textContent = editId ? "Update" : "Save";
    }
  } catch {
    // ignore
  }
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.position = "fixed";
  toast.style.left = "50%";
  toast.style.bottom = "24px";
  toast.style.transform = "translateX(-50%)";
  toast.style.background = "#111827";
  toast.style.color = "#ffffff";
  toast.style.padding = "10px 16px";
  toast.style.borderRadius = "10px";
  toast.style.boxShadow = "0 5px 20px rgba(0,0,0,.25)";
  toast.style.zIndex = 9999;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 1300);
}

function init() {
  loadPosts();
  renderStats();
  renderPosts();
  restoreAutosave();

  refs.saveBtn.addEventListener("click", savePost);
  refs.clearBtn.addEventListener("click", clearEditor);
  refs.tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => setActiveFilter(btn.dataset.filter));
  });
  refs.searchInput.addEventListener("input", () => {
    renderPosts(getActiveFilter(), refs.searchInput.value);
  });

  [refs.title, refs.content, refs.tags, refs.status].forEach((el) => {
    el.addEventListener("input", () => {
      clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(autoSaveDraft, 8000);
    });
  });
}

init();
