#!/usr/bin/env node
import fs from 'node:fs';
import { duplicateQuestionGroups, validateQuestionPack } from '../js/question-pack.js';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node tools/validate-question-pack.mjs <pack.json> [more-packs.json]');
  process.exit(2);
}

let failed = false;
for (const file of files) {
  try {
    const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
    const result = validateQuestionPack(pack);
    if (result.valid) {
      console.log(`${file}: valid`);
    } else {
      failed = true;
      console.error(`${file}: invalid`);
      result.errors.forEach((error) => console.error(`  - ${error}`));
    }

    duplicateQuestionGroups(result.pack).forEach((group) => {
      console.warn(`${file}: warning: duplicate question text “${group[0].text}” (${group.map((location) => location.label).join(', ')})`);
    });
  } catch (error) {
    failed = true;
    console.error(`${file}: invalid JSON (${error.message})`);
  }
}

process.exit(failed ? 1 : 0);
