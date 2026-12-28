import { formatDuration, calculateTotalMinutes, generateLocalFollowUp } from './report.js';

const API_KEY_STORAGE = 'daily_report_gemini_api_key';

export function getSavedApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

export function saveApiKey(key) {
  const trimmed = String(key || '').trim();
  if (trimmed) {
    localStorage.setItem(API_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
}

export async function requestAiFollowUp(state) {
  const apiKey = getSavedApiKey();
  if (!apiKey) {
    return {
      mode: 'local',
      message: generateLocalFollowUp(state),
    };
  }

  const totalText = formatDuration(calculateTotalMinutes(state.tasks));
  const taskSummary =
    state.tasks.length > 0
      ? state.tasks.map((t) => `[${t.category}] ${t.title}(${t.minutes}分)`).join(', ')
      : '未登録';
  const lunchSummary = state.lunchMenu
    ? `${state.lunchMenu}${state.lunchPrice ? ` (${state.lunchPrice}円)` : ''}`
    : '記録なし';

  const prompt = [
    'あなたは優しく頼もしい業務日報のAIメンターです。',
    '以下の本日の日報データを読んで、労いと前向きなフォロー返信を日本語で2〜3文（140文字程度）で返してください。',
    '昼食（会社支給ランチ）のメニューがあれば一言軽く触れて和ませてください。',
    '',
    `・業務実績（合計 ${totalText}）: ${taskSummary}`,
    `・会社支給の昼食: ${lunchSummary}`,
    `・本人の振り返りコメント: ${state.note || '（未入力）'}`,
  ].join('\n');

  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const data = await response.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!reply) {
      throw new Error('Empty response from Gemini API');
    }

    return {
      mode: 'gemini',
      message: reply,
    };
  } catch (err) {
    return {
      mode: 'fallback',
      error: err.message,
      message: generateLocalFollowUp(state),
    };
  }
}
