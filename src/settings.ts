import { App, PluginSettingTab, Setting } from 'obsidian';
import ActiveRecallPlugin from './main';

export interface ActiveRecallSettings {
  apiKey: string;
  apiUrl: string;
  modelName: string;
}

export const DEFAULT_SETTINGS: ActiveRecallSettings = {
  apiKey: '',
  apiUrl: 'https://api.openai.com/v1',
  modelName: 'gpt-4o-mini',
};

export class ActiveRecallSettingTab extends PluginSettingTab {
  plugin: ActiveRecallPlugin;

  constructor(app: App, plugin: ActiveRecallPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Pengaturan AI Active Recall & Spaced Repetition' });

    new Setting(containerEl)
      .setName('API Key')
      .setDesc('Kunci API untuk mengakses LLM OpenAI-compatible (atau model lokal).')
      .addText((text) =>
        text
          .setPlaceholder('sk-...')
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('API Base URL')
      .setDesc('Endpoint URL dari API yang kompatibel dengan OpenAI.')
      .addText((text) =>
        text
          .setPlaceholder('https://api.openai.com/v1')
          .setValue(this.plugin.settings.apiUrl)
          .onChange(async (value) => {
            this.plugin.settings.apiUrl = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('Model Name')
      .setDesc('Nama model yang digunakan untuk evaluasi semantik (contoh: gpt-4o-mini).')
      .addText((text) =>
        text
          .setPlaceholder('gpt-4o-mini')
          .setValue(this.plugin.settings.modelName)
          .onChange(async (value) => {
            this.plugin.settings.modelName = value.trim();
            await this.plugin.saveSettings();
          })
      );
  }
}
