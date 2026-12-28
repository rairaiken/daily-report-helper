/**
 * 時間計算・日報Markdown整形・ローカルAIフォロー生成ロジック
 */

export const CATEGORIES = ['企画・資料', '開発・作業', '会議・MTG', 'その他'];

export function calculateTotalMinutes(tasks = []) {
  return tasks.reduce((sum, task) => {
    const mins = Number(task.minutes);
    return sum + (Number.isFinite(mins) && mins > 0 ? mins : 0);
  }, 0);
}

export function calculateCategoryBreakdown(tasks = []) {
  const total = calculateTotalMinutes(tasks);
  if (total === 0) return [];

  const counts = new Map(CATEGORIES.map((cat) => [cat, 0]));
  for (const task of tasks) {
    const mins = Number(task.minutes);
    if (!Number.isFinite(mins) || mins <= 0) continue;
    const cat = counts.has(task.category) ? task.category : 'その他';
    counts.set(cat, counts.get(cat) + mins);
  }

  return Array.from(counts.entries())
    .filter(([, minutes]) => minutes > 0)
    .map(([category, minutes]) => ({
      category,
      minutes,
      percent: Math.round((minutes / total) * 100),
    }));
}

export function formatDuration(totalMinutes) {
  const mins = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${rem}分`;
  if (rem === 0) return `${hours}時間`;
  return `${hours}時間${rem}分`;
}

export function formatYen(price) {
  if (price === '' || price === null || price === undefined) return '';
  const num = Number(price);
  if (!Number.isFinite(num) || num < 0) return '';
  return `${num.toLocaleString('ja-JP')}円`;
}

export function generateMarkdownReport({
  date = '',
  tasks = [],
  lunchMenu = '',
  lunchPrice = '',
  note = '',
} = {}) {
  const totalMinutes = calculateTotalMinutes(tasks);
  const lines = [];

  lines.push(`## 📅 業務日報（${date || '日付未設定'}）`);
  lines.push('');
  lines.push(`### ✅ 本日の業務実績（合計: ${formatDuration(totalMinutes)}）`);

  if (tasks.length === 0) {
    lines.push('- （まだタスクが登録されていません）');
  } else {
    for (const task of tasks) {
      lines.push(`- [${task.category}] ${task.title}（${task.minutes}分）`);
    }
  }

  lines.push('');
  lines.push('### 🍱 本日の昼食（会社支給）');
  const cleanMenu = String(lunchMenu || '').trim();
  const formattedPrice = formatYen(lunchPrice);
  if (!cleanMenu && !formattedPrice) {
    lines.push('- 記録なし');
  } else if (cleanMenu && formattedPrice) {
    lines.push(`- ${cleanMenu}（${formattedPrice}）`);
  } else if (cleanMenu) {
    lines.push(`- ${cleanMenu}`);
  } else {
    lines.push(`- 金額: ${formattedPrice}`);
  }

  lines.push('');
  lines.push('### 💬 振り返り・共有事項');
  const cleanNote = String(note || '').trim();
  lines.push(cleanNote ? cleanNote : '特になし');

  return lines.join('\n');
}

export function generateLocalFollowUp({
  tasks = [],
  lunchMenu = '',
  lunchPrice = '',
  note = '',
} = {}) {
  const totalMinutes = calculateTotalMinutes(tasks);
  const cleanMenu = String(lunchMenu || '').trim();
  const cleanNote = String(note || '').trim();
  const messages = [];

  if (totalMinutes >= 480) {
    messages.push(`本日は合計${formatDuration(totalMinutes)}のしっかり稼働、本当にお疲れ様でした！長時間の集中だったので今夜はゆっくり目を休めてくださいね。`);
  } else if (totalMinutes > 0) {
    messages.push(`本日も${tasks.length}件（計${formatDuration(totalMinutes)}）のタスク推進お疲れ様でした！着実に前進していますね。`);
  } else {
    messages.push('今日もお仕事お疲れ様です！タスクを追加すると稼働時間にあわせた振り返りもできますよ。');
  }

  if (cleanMenu) {
    const priceText = formatYen(lunchPrice);
    messages.push(
      priceText
        ? `会社支給ランチの「${cleanMenu}」（${priceText}）、とても美味しそうです！良いリフレッシュになりましたね。`
        : `ランチの「${cleanMenu}」でしっかりエネルギー補給できましたね！`
    );
  }

  if (/難航|詰ま|課題|バグ|エラー|大変|疲れ/.test(cleanNote)) {
    messages.push('少し大変な場面もあったようですが、課題を言語化できている時点で素晴らしいです。明日はきっとスムーズに解決できます！');
  } else if (/完了|終わ|達成|順調|リリース|できた/.test(cleanNote)) {
    messages.push('順調な進捗で素晴らしいですね！この良いペースで明日も気持ちよく進められそうです。');
  } else if (/明日|予定|レビュー|MTG|会議|準備/.test(cleanNote)) {
    messages.push('明日への段取りもバッチリ整理されていますね。安心して今日の業務を締めくくりましょう！');
  } else if (cleanNote) {
    messages.push('日々の気づきを丁寧に記録していて素敵です。この積み重ねがあとで大きな財産になりますよ！');
  }

  return messages.join(' ');
}
