import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotalMinutes,
  calculateCategoryBreakdown,
  formatDuration,
  generateMarkdownReport,
  generateLocalFollowUp,
} from '../js/report.js';

test('タスクの合計時間計算と時間フォーマットが正しく動作する', () => {
  const tasks = [
    { category: '企画・資料', title: '提案書作成', minutes: 90 },
    { category: '会議・MTG', title: '定例MTG', minutes: 45 },
  ];
  const total = calculateTotalMinutes(tasks);
  assert.equal(total, 135);
  assert.equal(formatDuration(total), '2時間15分');
  assert.equal(formatDuration(60), '1時間');
  assert.equal(formatDuration(30), '30分');
});

test('会社支給の昼食と振り返りを含む日報Markdownが正しく生成される', () => {
  const md = generateMarkdownReport({
    date: '2026-12-28',
    tasks: [{ category: '開発・作業', title: 'UIダークモード実装', minutes: 60 }],
    lunchMenu: 'チキン南蛮定食',
    lunchPrice: 950,
    note: '明日は社内レビューを実施予定',
  });

  assert.match(md, /2026-12-28/);
  assert.match(md, /合計: 1時間/);
  assert.match(md, /\[開発・作業\] UIダークモード実装（60分）/);
  assert.match(md, /チキン南蛮定食（950円）/);
  assert.match(md, /明日は社内レビューを実施予定/);
});

test('振り返りと昼食内容に応じたフォローコメントが返る', () => {
  const reply = generateLocalFollowUp({
    tasks: [{ category: '開発・作業', title: '設計書作成', minutes: 60 }],
    lunchMenu: '海鮮丼',
    lunchPrice: 1200,
    note: '少しバグ修正で難航した',
  });

  assert.match(reply, /海鮮丼/);
  assert.match(reply, /1,200円/);
  assert.match(reply, /課題/);
});

test('カテゴリ別時間割合（v1.1追加機能）が正しく集計される', () => {
  const breakdown = calculateCategoryBreakdown([
    { category: '企画・資料', title: '企画A', minutes: 30 },
    { category: '開発・作業', title: '実装B', minutes: 60 },
    { category: '企画・資料', title: '企画C', minutes: 30 },
  ]);

  assert.deepEqual(breakdown, [
    { category: '企画・資料', minutes: 60, percent: 50 },
    { category: '開発・作業', minutes: 60, percent: 50 },
  ]);
  assert.deepEqual(calculateCategoryBreakdown([]), []);
});
