'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const DEFAULTS = {
  downloadDir: path.join(os.homedir(), 'Downloads', 'Arus'),
  maxConcurrent: 4,
  connections: 16,
  speedLimit: 0,
  autoRetry: 3,
  organizeByCategory: false,
  clipboardWatch: true,
  notifications: true,
  minimizeToTray: true,
  launchAtLogin: true,
  theme: 'dark'
};

class Store {
  constructor(dataDir, overrides = {}) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'state.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.data = { settings: { ...DEFAULTS, ...overrides }, downloads: [], stats: null };
    this.saveTimer = null;
    this.load();
    this.ensureStats();
  }

  ensureStats() {
    const completed = this.data.downloads.filter((dl) => dl.status === 'completed');
    const base = {
      completed: completed.length,
      failed: 0,
      bytes: completed.reduce((sum, dl) => sum + (Number(dl.size) || 0), 0),
      since: Date.now()
    };
    this.data.stats = { ...base, ...(this.data.stats || {}) };
    for (const key of ['completed', 'failed', 'bytes']) {
      const value = Number(this.data.stats[key]);
      this.data.stats[key] = Number.isFinite(value) && value >= 0 ? value : 0;
    }
    if (!Number.isFinite(this.data.stats.since)) this.data.stats.since = Date.now();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.data.settings = { ...this.data.settings, ...(raw.settings || {}) };
        if (Array.isArray(raw.downloads)) this.data.downloads = raw.downloads;
        if (raw.stats && typeof raw.stats === 'object') this.data.stats = raw.stats;
      }
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('[store] load failed:', err.message);
    }
  }

  save() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 700);
    this.saveTimer.unref?.();
  }

  flush() {
    const tmp = `${this.file}.tmp`;
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store, DEFAULTS };
