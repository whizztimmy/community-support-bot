// Tiny JSON-file store for feedback events and bot state. A database would be
// overkill for one guild: a week of tagged messages is a few hundred rows.
// Events older than RETENTION_DAYS are dropped on every save.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const RETENTION_DAYS = 60;

export class Store {
  constructor(file) {
    this.file = file;
    this.data = { events: [], state: {} };
    this.timer = null;
    if (file && existsSync(file)) {
      try {
        this.data = { events: [], state: {}, ...JSON.parse(readFileSync(file, 'utf8')) };
      } catch {
        console.warn(`[store] ${file} is unreadable, starting empty`);
      }
    }
  }

  get events() {
    return this.data.events;
  }

  addEvent(event) {
    this.data.events.push(event);
    this.scheduleSave();
  }

  getState(key) {
    return this.data.state[key];
  }

  setState(key, value) {
    this.data.state[key] = value;
    this.scheduleSave();
  }

  scheduleSave() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.save();
    }, 2000);
  }

  save() {
    if (!this.file) return;
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    this.data.events = this.data.events.filter((e) => e.ts >= cutoff);
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
}
