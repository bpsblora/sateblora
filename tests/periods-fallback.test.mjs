import test from 'node:test';
import assert from 'node:assert/strict';
import {fallbackYearCandidates,probeFirstYear} from '../assets/js/periods.js';

test('v10: tahun kandidat dibuat seperti fallback v8 tetapi bukan dianggap tersedia',()=>{
  assert.deepEqual(fallbackYearCandidates(2026,8),[2026,2025,2024,2023,2022,2021,2020,2019]);
});
test('v10: metadata PDRB kosong -> ?year=2026 kosong -> ?year=2025 berisi data',async()=>{
  const calls=[];
  const result=await probeFirstYear(
    fallbackYearCandidates(2026,8),
    async year=>{calls.push(year);return {tahun:year===2025?[{val:2025,label:'2025'}]:[],datacontent:year===2025?{'1112020250':42.12}:[]};},
    v=>v.tahun.length>0 && !Array.isArray(v.datacontent)&&Object.keys(v.datacontent).length>0
  );
  assert.equal(result.year,2025);
  assert.deepEqual(calls,[2026,2025]);
  assert.equal(result.result.datacontent['1112020250'],42.12);
});
test('v10: kegagalan API key 403 tidak mengulang request berkali-kali',async()=>{
  let count=0;
  await assert.rejects(probeFirstYear([2026,2025],async()=>{count++;throw Error('Web API BPS menolak request (403).');},()=>false),/403/);
  assert.equal(count,1);
});
test('v10: pergantian tab saat pencarian tahun membatalkan hasil lama',async()=>{
  let active=true;
  const result=await probeFirstYear([2026,2025],async()=>{active=false;return {foo:1};},()=>true,{isCancelled:()=>!active});
  assert.equal(result.cancelled,true);
});
