// Ruscha tarjima lug'ati (til/ru.js) o'zbekcha sahifalarga mosligini tekshiradi.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('node scripts/ru.js --check o‘tadi (lug‘atdagi har bir bo‘lak sahifada topiladi)', () => {
  const had = fs.existsSync(path.join(ROOT, 'ru'));
  const r = spawnSync(process.execPath, ['scripts/ru.js', '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.equal(fs.existsSync(path.join(ROOT, 'ru')), had, '--check fayl yozmasligi kerak');
});

test('lug‘atdagi menyu qoidalari: standart suvlar ruschaga o‘giriladi', () => {
  const { menyu } = require('../til/ru');
  const nomi = (s) => {
    const rule = menyu.nomi.find(([re]) => re.test(s));
    return rule ? s.replace(rule[0], rule[1]) : null;
  };
  assert.equal(nomi('19 L ichimlik suvi'), 'Питьевая вода 19 л');
  assert.equal(nomi('Aqualife Premium'), null);
  assert.equal(menyu.tavsif['Qadoqlangan ichimlik suvi'], 'Питьевая вода в бутылях');
  assert.equal(menyu.narxMatn('42–46 ming'), '42–46 тыс.');
});

test('lug‘at: «Yaxna ichimliklar» ruschaga o‘giriladi', () => {
  const { menyu } = require('../til/ru');
  const rule = menyu.nomi.find(([re]) => re.test('Yahna ichimliklar'));
  assert.ok(rule);
  assert.equal('Yaxna ichimliklar'.replace(rule[0], rule[1]), 'Прохладительные напитки');
});

test('lug‘at: bitta «Yahna ichimlik» — birlikda, apelsinli ichimlik tavsifi ruschada', () => {
  const { menyu } = require('../til/ru');
  const rule = menyu.nomi.find(([re]) => re.test('Yahna ichimlik'));
  assert.ok(rule);
  assert.equal('Yahna ichimlik'.replace(rule[0], rule[1]), 'Прохладительный напиток');
  assert.equal(menyu.tavsif['0,5 litrlik apelsinli gazli ichimlik'], 'Апельсиновый газированный напиток 0,5 л');
});
