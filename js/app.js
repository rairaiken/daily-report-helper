import {
  calculateTotalMinutes,
  calculateCategoryBreakdown,
  formatDuration,
  generateMarkdownReport,
} from './report.js';
import { getSavedApiKey, saveApiKey, requestAiFollowUp } from './ai.js';

const STORAGE_KEY = 'daily_report_helper_v1';
const THEME_STORAGE_KEY = 'daily_report_theme';

const CATEGORY_CLASS_MAP = {
  '企画・資料': 'seg-plan',
  '開発・作業': 'seg-dev',
  '会議・MTG': 'seg-mtg',
  'その他': 'seg-other',
};

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        date: parsed.date || getTodayISO(),
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        lunchMenu: parsed.lunchMenu || '',
        lunchPrice: parsed.lunchPrice ?? '',
        note: parsed.note || '',
      };
    }
  } catch {
    // ignore broken storage
  }
  return {
    date: getTodayISO(),
    tasks: [],
    lunchMenu: '',
    lunchPrice: '',
    note: '',
  };
}

let state = loadState();

// DOM references
const dateInput = document.getElementById('report-date');
const taskForm = document.getElementById('task-form');
const categorySelect = document.getElementById('task-category');
const titleInput = document.getElementById('task-title');
const minutesInput = document.getElementById('task-minutes');
const quickChips = document.querySelectorAll('.chip');
const taskListEl = document.getElementById('task-list');
const totalBadgeEl = document.getElementById('total-duration-badge');
const lunchMenuInput = document.getElementById('lunch-menu');
const lunchPriceInput = document.getElementById('lunch-price');
const noteInput = document.getElementById('reflection-note');
const previewEl = document.getElementById('markdown-preview');
const copyBtn = document.getElementById('copy-btn');
const resetBtn = document.getElementById('reset-day-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const themeLabel = document.getElementById('theme-label');
const categoryChartSection = document.getElementById('category-chart-section');
const categoryBarEl = document.getElementById('category-bar');
const categoryLegendEl = document.getElementById('category-legend');

// AI follow-up & modal
const aiBtn = document.getElementById('ai-followup-btn');
const aiReplyBox = document.getElementById('ai-reply-box');
const aiModeBadge = document.getElementById('ai-mode-badge');
const aiReplyText = document.getElementById('ai-reply-text');
const openModalBtn = document.getElementById('open-api-modal');
const apiStatusLabel = document.getElementById('api-status-label');
const apiModal = document.getElementById('api-modal');
const apiKeyInput = document.getElementById('api-key-input');
const saveApiBtn = document.getElementById('save-api-key');
const clearApiBtn = document.getElementById('clear-api-key');
const closeModalBtn = document.getElementById('close-api-modal');

function persistAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  themeToggleBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
});

applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'dark');
render();
}

function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = normalized;
  localStorage.setItem(THEME_STORAGE_KEY, normalized);
  if (normalized === 'light') {
    themeToggleBtn.firstChild.textContent = '🌙 ';
    themeLabel.textContent = 'ダーク表示';
  } else {
    themeToggleBtn.firstChild.textContent = '☀️ ';
    themeLabel.textContent = 'ライト表示';
  }
}

function renderCategoryChart() {
  const breakdown = calculateCategoryBreakdown(state.tasks);
  if (breakdown.length === 0) {
    categoryChartSection.classList.add('hidden');
    return;
  }

  categoryChartSection.classList.remove('hidden');
  categoryBarEl.innerHTML = '';
  categoryLegendEl.innerHTML = '';

  breakdown.forEach((item) => {
    const colorClass = CATEGORY_CLASS_MAP[item.category] || 'seg-other';

    const seg = document.createElement('div');
    seg.className = `category-segment ${colorClass}`;
    seg.style.width = `${Math.max(item.percent, 3)}%`;
    seg.title = `${item.category}: ${formatDuration(item.minutes)} (${item.percent}%)`;
    categoryBarEl.appendChild(seg);

    const legend = document.createElement('span');
    legend.className = 'legend-item';

    const dot = document.createElement('span');
    dot.className = `legend-dot ${colorClass}`;

    const label = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = item.category;
    label.append(strong, ` ${formatDuration(item.minutes)} (${item.percent}%)`);

    legend.append(dot, label);
    categoryLegendEl.appendChild(legend);
  });
}

function renderApiStatus() {
  const hasKey = Boolean(getSavedApiKey());
  apiStatusLabel.textContent = hasKey ? 'AI設定: Gemini連携中' : 'AI設定: 標準モード';
}

function render() {
  dateInput.value = state.date;
  lunchMenuInput.value = state.lunchMenu;
  lunchPriceInput.value = state.lunchPrice;
  noteInput.value = state.note;

  const totalMins = calculateTotalMinutes(state.tasks);
  totalBadgeEl.textContent = `合計: ${formatDuration(totalMins)}`;

  taskListEl.innerHTML = '';
  if (state.tasks.length === 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'empty-state';
    emptyLi.textContent = 'まだタスクがありません。上のフォームから追加してみましょう！';
    taskListEl.appendChild(emptyLi);
  } else {
    state.tasks.forEach((task) => {
      const li = document.createElement('li');
      li.className = 'task-item';

      const info = document.createElement('div');
      info.className = 'task-info';

      const cat = document.createElement('span');
      cat.className = 'cat-tag';
      cat.textContent = task.category;

      const title = document.createElement('span');
      title.textContent = task.title;

      const mins = document.createElement('span');
      mins.className = 'task-mins';
      mins.textContent = `（${task.minutes}分）`;

      info.append(cat, title, mins);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-btn';
      delBtn.title = '削除';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        persistAndRender();
      });

      li.append(info, delBtn);
      taskListEl.appendChild(li);
    });
  }

  previewEl.textContent = generateMarkdownReport(state);
  renderCategoryChart();
  renderApiStatus();
}

// Event bindings
quickChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    quickChips.forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    minutesInput.value = chip.dataset.mins;
  });
});

taskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const minutes = Number(minutesInput.value);
  if (!title || !minutes) return;

  state.tasks.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    category: categorySelect.value,
    title,
    minutes,
  });
  titleInput.value = '';
  titleInput.focus();
  persistAndRender();
});

dateInput.addEventListener('change', () => {
  state.date = dateInput.value;
  persistAndRender();
});

lunchMenuInput.addEventListener('input', () => {
  state.lunchMenu = lunchMenuInput.value;
  persistAndRender();
});

lunchPriceInput.addEventListener('input', () => {
  state.lunchPrice = lunchPriceInput.value;
  persistAndRender();
});

noteInput.addEventListener('input', () => {
  state.note = noteInput.value;
  persistAndRender();
});

copyBtn.addEventListener('click', async () => {
  await navigator.clipboard.writeText(previewEl.textContent);
  const original = copyBtn.textContent;
  copyBtn.textContent = '✓ コピーしました！';
  setTimeout(() => {
    copyBtn.textContent = original;
  }, 1800);
});

resetBtn.addEventListener('click', () => {
  if (!confirm('本日の入力内容をリセットしますか？')) return;
  state = {
    date: getTodayISO(),
    tasks: [],
    lunchMenu: '',
    lunchPrice: '',
    note: '',
  };
  aiReplyBox.classList.add('hidden');
  persistAndRender();
});

aiBtn.addEventListener('click', async () => {
  aiBtn.disabled = true;
  const originalLabel = aiBtn.textContent;
  aiBtn.textContent = '🤖 返信を生成中...';

  const result = await requestAiFollowUp(state);
  aiReplyBox.classList.remove('hidden');

  if (result.mode === 'gemini') {
    aiModeBadge.textContent = 'Gemini AI メンターからの返信';
  } else if (result.mode === 'fallback') {
    aiModeBadge.textContent = '標準AIコーチ（API接続エラーのため自動切替）';
  } else {
    aiModeBadge.textContent = '標準AIコーチからの返信';
  }
  aiReplyText.textContent = result.message;

  aiBtn.disabled = false;
  aiBtn.textContent = originalLabel;
});

openModalBtn.addEventListener('click', () => {
  apiKeyInput.value = getSavedApiKey();
  apiModal.classList.remove('hidden');
});

closeModalBtn.addEventListener('click', () => {
  apiModal.classList.add('hidden');
});

saveApiBtn.addEventListener('click', () => {
  saveApiKey(apiKeyInput.value);
  apiModal.classList.add('hidden');
  renderApiStatus();
});

clearApiBtn.addEventListener('click', () => {
  saveApiKey('');
  apiKeyInput.value = '';
  apiModal.classList.add('hidden');
  renderApiStatus();
});

themeToggleBtn.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
});

applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'dark');
render();
