import { Plugin, TFile, Notice } from 'obsidian';
import { ActiveRecallSettings, DEFAULT_SETTINGS, ActiveRecallSettingTab } from './settings';
import { ActiveRecallModal } from './modal';

export default class ActiveRecallPlugin extends Plugin {
  settings: ActiveRecallSettings;

  async onload() {
    await this.loadSettings();

    // 1. Ribbon Icon to scan and review due notes
    this.addRibbonIcon('brain-circuit', 'Review Active Recall (Jatuh Tempo)', () => {
      this.scanAndReviewDue();
    });

    // 2. Command Palette Command to review the active note on demand
    this.addCommand({
      id: 'review-active-file',
      name: 'Mulai Review Active Recall untuk Note Aktif',
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && activeFile.extension === 'md') {
          new ActiveRecallModal(this.app, this, activeFile).open();
        } else {
          new Notice('Silakan buka catatan Markdown aktif terlebih dahulu.');
        }
      }
    });

    // 3. Settings Tab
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
    
    // Get local today date in YYYY-MM-DD format
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;

    // Filter files that have 'sr-due' property set and it's less than or equal to today
    const dueFiles = files.filter(file => {
      const cache = this.app.metadataCache.getFileCache(file);
      const dueDate = cache?.frontmatter?.['sr-due'];
      return dueDate && dueDate <= todayStr;
    });

    this.startQueueReview(dueFiles);
  }

  startQueueReview(dueFiles: TFile[]) {
    if (dueFiles.length === 0) {
      new Notice('Tidak ada catatan yang harus di-review hari ini!');
      return;
    }

    const currentFile = dueFiles[0];
    const remaining = dueFiles.slice(1);

    new Notice(`Memulai review: ${currentFile.basename} (${dueFiles.length} tersisa)`);

    const modal = new ActiveRecallModal(this.app, this, currentFile, () => {
      if (remaining.length > 0) {
        // Wait a brief moment to open the next modal cleanly
        setTimeout(() => {
          this.startQueueReview(remaining);
        }, 300);
      } else {
        new Notice('Hebat! Semua catatan untuk hari ini telah selesai di-review.');
      }
    });
    modal.open();
  }
}
