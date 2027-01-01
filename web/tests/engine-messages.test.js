import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  localizeInspectorReport,
  localizeReport,
  translateLimitation,
  translateSignal,
} from '../src/scripts/engine-messages.js';

const CJK = /[\u4e00-\u9fff]/;

// Reads the sentences out of the Rust source, so a reworded engine message
// fails here instead of reaching English visitors in Chinese again.
test('every detector sentence in the Rust engine has an English translation', async () => {
  const web = await readFile(new URL('../../src/web.rs', import.meta.url), 'utf8');
  const c2pa = await readFile(new URL('../../src/web_c2pa.rs', import.meta.url), 'utf8');
  const strings = (source) =>
    [...source.matchAll(/"((?:[^"\\]|\\.)*[\u4e00-\u9fff](?:[^"\\]|\\.)*)"/g)].map(
      (match) => match[1],
    );

  const limitationBlocks =
    [...web.matchAll(/limitations: vec!\[([\s\S]*?)\]/g)].map((match) => match[1]).join('\n') +
    web.slice(web.indexOf('fn media_limitations'), web.indexOf('fn js_err'));
  const limitations = strings(limitationBlocks);
  assert.ok(limitations.length >= 10, `found ${limitations.length} limitations`);
  for (const message of limitations)
    assert.doesNotMatch(translateLimitation(message, 'en'), CJK, message);

  const detectors = web.slice(web.indexOf('fn detect_filename'), web.indexOf('fn png_dimensions'));
  const signals = [...strings(detectors), ...strings(c2pa)];
  assert.ok(signals.length >= 20, `found ${signals.length} signals`);
  for (const message of signals) {
    const sample = message.replace(/\{[^}]*\}/g, '1.0');
    assert.doesNotMatch(translateSignal(sample, 'en'), CJK, sample);
  }
});

test('every PNG parser warning has an English translation', async () => {
  const source = await readFile(new URL('../../src/png_text_core.rs', import.meta.url), 'utf8');
  const pushed = [
    ...source
      .split('#[cfg(test)]')[0]
      .matchAll(/"((?:[^"\\]|\\.)*[\u4e00-\u9fff](?:[^"\\]|\\.)*)"/g),
  ]
    .map((match) => match[1].replace(/\{[^}]*\}/g, 'X'))
    // These two are only ever shown inside the "解压失败：" warning.
    .map((message) => (message.startsWith('解压后') ? `iTXt X 解压失败：${message}` : message));
  assert.ok(pushed.length >= 15, `found ${pushed.length} warnings`);
  for (const message of pushed) {
    assert.doesNotMatch(
      localizeInspectorReport({ warnings: [message] }, 'en').warnings[0],
      CJK,
      message,
    );
  }
});

test('keeps captured values and leaves Chinese reports untouched', () => {
  const report = {
    signals: [
      {
        source: 'C2PA',
        description: 'C2PA digitalSourceType 指向 AI 来源：trainedAlgorithmicMedia',
      },
    ],
    limitations: ['unknown'],
  };
  assert.equal(localizeReport(report, 'zh-CN'), report);
  const english = localizeReport(report, 'en');
  assert.equal(
    english.signals[0].description,
    'C2PA digitalSourceType points to an AI source: trainedAlgorithmicMedia',
  );
  assert.equal(english.limitations[0], 'unknown');
});

test('localizes raw inspector labels for non-Chinese locales only', () => {
  const report = {
    summary: ['发现 2 个 PNG 文本块。'],
    warnings: [],
    fields: [{ group: '基础', key: 'width', value: '1024' }],
  };
  const korean = localizeInspectorReport(report, 'ko');
  assert.equal(korean.summary[0], '2 PNG text chunks found.');
  assert.equal(korean.fields[0].group, 'Basics');
  assert.equal(localizeInspectorReport(report, 'zh-TW').fields[0].group, '基础');
});

test('translates image corner visible watermark separately from video frame wording', () => {
  assert.equal(
    translateSignal('图片角落发现疑似可见 AI 水印：bottom-right。', 'en'),
    'Possible visible AI watermark in an image corner (bottom-right).',
  );
  assert.equal(
    translateSignal('视频帧角落发现疑似可见 AI 水印：bottom-right。', 'en'),
    'Possible visible AI watermark in a video frame corner (bottom-right).',
  );
});
