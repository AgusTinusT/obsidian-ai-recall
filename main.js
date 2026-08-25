var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ActiveRecallPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian4 = require("obsidian");

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  apiKey: "",
  apiUrl: "https://api.openai.com/v1",
  modelName: "gpt-4o-mini"
};
var ActiveRecallSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Pengaturan AI Active Recall & Spaced Repetition" });
    new import_obsidian.Setting(containerEl).setName("API Key").setDesc("Kunci API untuk mengakses LLM OpenAI-compatible (atau model lokal).").addText(
      (text) => text.setPlaceholder("sk-...").setValue(this.plugin.settings.apiKey).onChange(async (value) => {
        this.plugin.settings.apiKey = value.trim();
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("API Base URL").setDesc("Endpoint URL dari API yang kompatibel dengan OpenAI.").addText(
      (text) => text.setPlaceholder("https://api.openai.com/v1").setValue(this.plugin.settings.apiUrl).onChange(async (value) => {
        this.plugin.settings.apiUrl = value.trim();
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Model Name").setDesc("Nama model yang digunakan untuk evaluasi semantik (contoh: gpt-4o-mini).").addText(
      (text) => text.setPlaceholder("gpt-4o-mini").setValue(this.plugin.settings.modelName).onChange(async (value) => {
        this.plugin.settings.modelName = value.trim();
        await this.plugin.saveSettings();
      })
    );
  }
};

// src/modal.ts
var import_obsidian3 = require("obsidian");

// src/ai.ts
var import_obsidian2 = require("obsidian");
async function evaluateAnswer(apiKey, apiUrl, modelName, noteContent, userAnswer) {
  const cleanApiUrl = apiUrl.replace(/\/$/, "");
  const endpoint = `${cleanApiUrl}/chat/completions`;
  const systemPrompt = `You are a semantic evaluator for an active recall application.
Compare the user's recall attempt (userAnswer) against the original note content (noteContent).
Identify correct points recalled, missing points, and misconceptions.
Assign a score from 0 to 5 based on the user's recall quality:
- 5: Perfect recall, covers all key points accurately.
- 4: Good recall, covers most key points with minor details missing.
- 3: Moderate recall, covers about half the points, or has minor inaccuracies.
- 2: Poor recall, missed critical points, or contains significant errors.
- 1: Very poor recall, only recalled a tiny fragment or highly inaccurate.
- 0: Completely failed to recall, or answer is completely unrelated.

Your response must be in JSON format matching this schema:
{
  "score": number, // integer 0-5
  "correct_points": string[], // points the user recalled correctly
  "missing_points": string[], // key points from the note that the user missed
  "misconceptions": string[], // incorrect assumptions or errors in the user's answer
  "feedback": string // 1-2 sentences constructive feedback in the language of the note/answer
}

You must return valid JSON. Do not include any markdown backticks in your response.`;
  const userPrompt = `[Original Note Content]
${noteContent}

[User Answer / Recall Attempt]
${userAnswer}`;
  try {
    const response = await (0, import_obsidian2.requestUrl)({
      url: endpoint,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.2
      })
    });
    if (response.status !== 200) {
      throw new Error(`API returned status ${response.status}: ${response.text}`);
    }
    const data = JSON.parse(response.text);
    const messageContent = data.choices?.[0]?.message?.content;
    if (!messageContent) {
      throw new Error("Invalid API response format");
    }
    const result = JSON.parse(messageContent);
    return {
      score: typeof result.score === "number" ? Math.min(5, Math.max(0, Math.round(result.score))) : 0,
      correct_points: Array.isArray(result.correct_points) ? result.correct_points : [],
      missing_points: Array.isArray(result.missing_points) ? result.missing_points : [],
      misconceptions: Array.isArray(result.misconceptions) ? result.misconceptions : [],
      feedback: typeof result.feedback === "string" ? result.feedback : "Penilaian selesai."
    };
  } catch (error) {
    console.error("AI Evaluation failed: ", error);
    throw error;
  }
}

// src/sm2.ts
var DEFAULT_SM2_STATE = {
  interval: 0,
  repetition: 0,
  easeFactor: 2.5,
  dueDate: ""
};
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function calculateSM2(score, currentState) {
  const state = {
    interval: currentState?.interval ?? DEFAULT_SM2_STATE.interval,
    repetition: currentState?.repetition ?? DEFAULT_SM2_STATE.repetition,
    easeFactor: currentState?.easeFactor ?? DEFAULT_SM2_STATE.easeFactor,
    dueDate: currentState?.dueDate ?? formatDate(/* @__PURE__ */ new Date())
  };
  state.easeFactor = Math.max(
    1.3,
    state.easeFactor + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02))
  );
  if (score < 3) {
    state.repetition = 0;
    state.interval = 1;
  } else {
    if (state.repetition === 0) {
      state.interval = 1;
    } else if (state.repetition === 1) {
      state.interval = 3;
    } else {
      state.interval = Math.round(state.interval * state.easeFactor);
    }
    state.repetition += 1;
  }
  const today = /* @__PURE__ */ new Date();
  today.setDate(today.getDate() + state.interval);
  state.dueDate = formatDate(today);
  return state;
}

// src/modal.ts
var ActiveRecallModal = class extends import_obsidian3.Modal {
  constructor(app, plugin, file, onComplete) {
    super(app);
    this.plugin = plugin;
    this.file = file;
    this.onComplete = onComplete;
  }
  onOpen() {
    this.renderInputState();
  }
  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
  renderInputState() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("ai-recall-modal");
    contentEl.createEl("h2", { text: this.file.basename, cls: "ai-recall-title" });
    contentEl.createEl("p", {
      text: "Tuliskan apa yang Anda ingat tentang catatan ini tanpa melihat referensi.",
      cls: "ai-recall-instruction"
    });
    const textarea = contentEl.createEl("textarea", {
      cls: "ai-recall-textarea"
    });
    textarea.placeholder = "Tulis ingatan Anda secara detail di sini...";
    textarea.focus();
    const buttonContainer = contentEl.createDiv({ cls: "ai-recall-button-container" });
    const cancelBtn = buttonContainer.createEl("button", {
      text: "Batal",
      cls: "ai-recall-button secondary"
    });
    cancelBtn.addEventListener("click", () => this.close());
    const submitBtn = buttonContainer.createEl("button", {
      text: "Submit & Evaluasi",
      cls: "ai-recall-button primary"
    });
    submitBtn.addEventListener("click", async () => {
      const answer = textarea.value.trim();
      if (!answer) {
        new import_obsidian3.Notice("Tolong tuliskan ingatan Anda terlebih dahulu!");
        return;
      }
      await this.runEvaluation(answer);
    });
  }
  async runEvaluation(userAnswer) {
    const { contentEl } = this;
    const settings = this.plugin.settings;
    if (!settings.apiKey) {
      new import_obsidian3.Notice("API Key belum diatur! Silakan atur di pengaturan plugin.");
      return;
    }
    contentEl.empty();
    const loadingContainer = contentEl.createDiv({ cls: "ai-recall-loading-container" });
    loadingContainer.createDiv({ cls: "ai-recall-spinner" });
    loadingContainer.createEl("p", {
      text: "AI sedang mengevaluasi tingkat pemahaman Anda...",
      cls: "ai-recall-loading-text"
    });
    try {
      const noteContent = await this.app.vault.read(this.file);
      const result = await evaluateAnswer(
        settings.apiKey,
        settings.apiUrl,
        settings.modelName,
        noteContent,
        userAnswer
      );
      const cache = this.app.metadataCache.getFileCache(this.file);
      const frontmatter = cache?.frontmatter;
      const currentSM2 = {
        interval: frontmatter?.["sr-interval"] ?? 0,
        repetition: frontmatter?.["sr-reps"] ?? 0,
        easeFactor: frontmatter?.["sr-ease"] ?? 2.5,
        dueDate: frontmatter?.["sr-due"] ?? ""
      };
      const nextSM2 = calculateSM2(result.score, currentSM2);
      await this.app.fileManager.processFrontMatter(this.file, (fm) => {
        fm["sr-due"] = nextSM2.dueDate;
        fm["sr-interval"] = nextSM2.interval;
        fm["sr-reps"] = nextSM2.repetition;
        fm["sr-ease"] = parseFloat(nextSM2.easeFactor.toFixed(2));
      });
      this.renderResultState(result, nextSM2.dueDate);
    } catch (error) {
      new import_obsidian3.Notice(`Evaluasi gagal: ${error.message || error}`);
      this.renderInputState();
    }
  }
  renderResultState(result, nextDueDate) {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: `Hasil Evaluasi: ${this.file.basename}`, cls: "ai-recall-title" });
    const scoreContainer = contentEl.createDiv({ cls: "ai-recall-score-container" });
    const scoreVal = result.score;
    let scoreClass = "score-low";
    if (scoreVal >= 4) {
      scoreClass = "score-high";
    } else if (scoreVal >= 3) {
      scoreClass = "score-medium";
    }
    const badge = scoreContainer.createDiv({
      cls: `ai-recall-score-badge ${scoreClass}`,
      text: `Score: ${scoreVal} / 5`
    });
    scoreContainer.createEl("span", {
      text: `Jadwal Berikutnya: ${nextDueDate}`,
      cls: "ai-recall-due-info"
    });
    const feedbackBox = contentEl.createDiv({ cls: "ai-recall-feedback-box" });
    feedbackBox.createEl("h3", { text: "Feedback AI", cls: "ai-recall-section-title" });
    feedbackBox.createEl("p", { text: result.feedback, cls: "ai-recall-feedback-text" });
    const detailsContainer = contentEl.createDiv({ cls: "ai-recall-details-container" });
    if (result.correct_points && result.correct_points.length > 0) {
      const div = detailsContainer.createDiv({ cls: "ai-recall-result-section correct" });
      div.createEl("h4", { text: "Poin yang Diingat dengan Baik", cls: "ai-recall-section-sub" });
      const ul = div.createEl("ul", { cls: "ai-recall-list" });
      result.correct_points.forEach((pt) => {
        ul.createEl("li", { text: pt, cls: "ai-recall-item-correct" });
      });
    }
    if (result.missing_points && result.missing_points.length > 0) {
      const div = detailsContainer.createDiv({ cls: "ai-recall-result-section missing" });
      div.createEl("h4", { text: "Poin Penting yang Terlewat", cls: "ai-recall-section-sub" });
      const ul = div.createEl("ul", { cls: "ai-recall-list" });
      result.missing_points.forEach((pt) => {
        ul.createEl("li", { text: pt, cls: "ai-recall-item-missing" });
      });
    }
    if (result.misconceptions && result.misconceptions.length > 0) {
      const div = detailsContainer.createDiv({ cls: "ai-recall-result-section misconception" });
      div.createEl("h4", { text: "Miskonsepsi / Koreksi", cls: "ai-recall-section-sub" });
      const ul = div.createEl("ul", { cls: "ai-recall-list" });
      result.misconceptions.forEach((pt) => {
        ul.createEl("li", { text: pt, cls: "ai-recall-item-misconception" });
      });
    }
    const buttonContainer = contentEl.createDiv({ cls: "ai-recall-button-container end" });
    const doneBtn = buttonContainer.createEl("button", {
      text: "Selesai",
      cls: "ai-recall-button primary"
    });
    doneBtn.addEventListener("click", () => {
      this.close();
      if (this.onComplete) {
        this.onComplete();
      }
    });
  }
};

// src/main.ts
var ActiveRecallPlugin = class extends import_obsidian4.Plugin {
  async onload() {
    await this.loadSettings();
    this.addRibbonIcon("brain-circuit", "Review Active Recall (Jatuh Tempo)", () => {
      this.scanAndReviewDue();
    });
    this.addCommand({
      id: "review-active-file",
      name: "Mulai Review Active Recall untuk Note Aktif",
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && activeFile.extension === "md") {
          new ActiveRecallModal(this.app, this, activeFile).open();
        } else {
          new import_obsidian4.Notice("Silakan buka catatan Markdown aktif terlebih dahulu.");
        }
      }
    });
    this.addSettingTab(new ActiveRecallSettingTab(this.app, this));
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  scanAndReviewDue() {
    const files = this.app.vault.getMarkdownFiles();
    const today = /* @__PURE__ */ new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    const todayStr = `${year}-${month}-${day}`;
    const dueFiles = files.filter((file) => {
      const cache = this.app.metadataCache.getFileCache(file);
      const dueDate = cache?.frontmatter?.["sr-due"];
      return dueDate && dueDate <= todayStr;
    });
    this.startQueueReview(dueFiles);
  }
  startQueueReview(dueFiles) {
    if (dueFiles.length === 0) {
      new import_obsidian4.Notice("Tidak ada catatan yang harus di-review hari ini!");
      return;
    }
    const currentFile = dueFiles[0];
    const remaining = dueFiles.slice(1);
    new import_obsidian4.Notice(`Memulai review: ${currentFile.basename} (${dueFiles.length} tersisa)`);
    const modal = new ActiveRecallModal(this.app, this, currentFile, () => {
      if (remaining.length > 0) {
        setTimeout(() => {
          this.startQueueReview(remaining);
        }, 300);
      } else {
        new import_obsidian4.Notice("Hebat! Semua catatan untuk hari ini telah selesai di-review.");
      }
    });
    modal.open();
  }
};
