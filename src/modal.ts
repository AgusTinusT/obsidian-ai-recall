import { App, Modal, TFile, Notice } from 'obsidian';
import { evaluateAnswer, AIResult } from './ai';
import { calculateSM2 } from './sm2';
import ActiveRecallPlugin from './main';

export class ActiveRecallModal extends Modal {
  plugin: ActiveRecallPlugin;
  file: TFile;
  onComplete?: () => void;

  constructor(app: App, plugin: ActiveRecallPlugin, file: TFile, onComplete?: () => void) {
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
    contentEl.addClass('ai-recall-modal');

    // Title
    contentEl.createEl('h2', { text: this.file.basename, cls: 'ai-recall-title' });
    
    // Instruction
    contentEl.createEl('p', {
      text: 'Tuliskan apa yang Anda ingat tentang catatan ini tanpa melihat referensi.',
      cls: 'ai-recall-instruction'
    });

    // Text Area
    const textarea = contentEl.createEl('textarea', {
      cls: 'ai-recall-textarea'
    });
    textarea.placeholder = 'Tulis ingatan Anda secara detail di sini...';
    textarea.focus();

    // Button Container
    const buttonContainer = contentEl.createDiv({ cls: 'ai-recall-button-container' });
    
    const cancelBtn = buttonContainer.createEl('button', {
      text: 'Batal',
      cls: 'ai-recall-button secondary'
    });
    cancelBtn.addEventListener('click', () => this.close());

    const submitBtn = buttonContainer.createEl('button', {
      text: 'Submit & Evaluasi',
      cls: 'ai-recall-button primary'
    });

    submitBtn.addEventListener('click', async () => {
      const answer = textarea.value.trim();
      if (!answer) {
        new Notice('Tolong tuliskan ingatan Anda terlebih dahulu!');
        return;
      }
      await this.runEvaluation(answer);
    });
  }

  async runEvaluation(userAnswer: string) {
    const { contentEl } = this;
    const settings = this.plugin.settings;

    if (!settings.apiKey) {
      new Notice('API Key belum diatur! Silakan atur di pengaturan plugin.');
      return;
    }

    // 1. Show Loading State
    contentEl.empty();
    const loadingContainer = contentEl.createDiv({ cls: 'ai-recall-loading-container' });
    loadingContainer.createDiv({ cls: 'ai-recall-spinner' });
    loadingContainer.createEl('p', {
      text: 'AI sedang mengevaluasi tingkat pemahaman Anda...',
      cls: 'ai-recall-loading-text'
    });

    try {
      // 2. Read Note Content
      const noteContent = await this.app.vault.read(this.file);

      // 3. Call API
      const result = await evaluateAnswer(
        settings.apiKey,
        settings.apiUrl,
        settings.modelName,
        noteContent,
        userAnswer
      );

      // 4. Update Spaced Repetition Frontmatter
      const cache = this.app.metadataCache.getFileCache(this.file);
      const frontmatter = cache?.frontmatter;
      const currentSM2 = {
        interval: frontmatter?.['sr-interval'] ?? 0,
        repetition: frontmatter?.['sr-reps'] ?? 0,
        easeFactor: frontmatter?.['sr-ease'] ?? 2.5,
        dueDate: frontmatter?.['sr-due'] ?? '',
      };

      const nextSM2 = calculateSM2(result.score, currentSM2);

      await this.app.fileManager.processFrontMatter(this.file, (fm) => {
        fm['sr-due'] = nextSM2.dueDate;
        fm['sr-interval'] = nextSM2.interval;
        fm['sr-reps'] = nextSM2.repetition;
        fm['sr-ease'] = parseFloat(nextSM2.easeFactor.toFixed(2));
      });

      // 5. Render Evaluation Results
      this.renderResultState(result, nextSM2.dueDate);

    } catch (error) {
      new Notice(`Evaluasi gagal: ${error.message || error}`);
      // Fallback: restore input state so the user doesn't lose their answer
      this.renderInputState();
    }
  }

  renderResultState(result: AIResult, nextDueDate: string) {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('h2', { text: `Hasil Evaluasi: ${this.file.basename}`, cls: 'ai-recall-title' });

    // Score Badge Container
    const scoreContainer = contentEl.createDiv({ cls: 'ai-recall-score-container' });
    const scoreVal = result.score;
    
    // Choose badge style based on score
    let scoreClass = 'score-low';
    if (scoreVal >= 4) {
      scoreClass = 'score-high';
    } else if (scoreVal >= 3) {
      scoreClass = 'score-medium';
    }

    const badge = scoreContainer.createDiv({
      cls: `ai-recall-score-badge ${scoreClass}`,
      text: `Score: ${scoreVal} / 5`
    });

    scoreContainer.createEl('span', {
      text: `Jadwal Berikutnya: ${nextDueDate}`,
      cls: 'ai-recall-due-info'
    });

    // Feedback Section
    const feedbackBox = contentEl.createDiv({ cls: 'ai-recall-feedback-box' });
    feedbackBox.createEl('h3', { text: 'Feedback AI', cls: 'ai-recall-section-title' });
    feedbackBox.createEl('p', { text: result.feedback, cls: 'ai-recall-feedback-text' });

    // Details Grid Layout (Flex/Grid)
    const detailsContainer = contentEl.createDiv({ cls: 'ai-recall-details-container' });

    // 1. Correct Points
    if (result.correct_points && result.correct_points.length > 0) {
      const div = detailsContainer.createDiv({ cls: 'ai-recall-result-section correct' });
      div.createEl('h4', { text: 'Poin yang Diingat dengan Baik', cls: 'ai-recall-section-sub' });
      const ul = div.createEl('ul', { cls: 'ai-recall-list' });
      result.correct_points.forEach(pt => {
        ul.createEl('li', { text: pt, cls: 'ai-recall-item-correct' });
      });
    }

    // 2. Missing Points
    if (result.missing_points && result.missing_points.length > 0) {
      const div = detailsContainer.createDiv({ cls: 'ai-recall-result-section missing' });
      div.createEl('h4', { text: 'Poin Penting yang Terlewat', cls: 'ai-recall-section-sub' });
      const ul = div.createEl('ul', { cls: 'ai-recall-list' });
      result.missing_points.forEach(pt => {
        ul.createEl('li', { text: pt, cls: 'ai-recall-item-missing' });
      });
    }

    // 3. Misconceptions
    if (result.misconceptions && result.misconceptions.length > 0) {
      const div = detailsContainer.createDiv({ cls: 'ai-recall-result-section misconception' });
      div.createEl('h4', { text: 'Miskonsepsi / Koreksi', cls: 'ai-recall-section-sub' });
      const ul = div.createEl('ul', { cls: 'ai-recall-list' });
      result.misconceptions.forEach(pt => {
        ul.createEl('li', { text: pt, cls: 'ai-recall-item-misconception' });
      });
    }

    // Action Button
    const buttonContainer = contentEl.createDiv({ cls: 'ai-recall-button-container end' });
    const doneBtn = buttonContainer.createEl('button', {
      text: 'Selesai',
      cls: 'ai-recall-button primary'
    });

    doneBtn.addEventListener('click', () => {
      this.close();
      if (this.onComplete) {
        this.onComplete();
      }
    });
  }
}
