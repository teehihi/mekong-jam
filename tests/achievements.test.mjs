import { deepEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  ACHIEVEMENTS, achievementCoins, achievementStatus, bankAchievementVisits, markAchievementsSeen,
  newAchievementRound, readAchievementProgress, recordAchievementArrival, recordAchievementBump,
  settleAchievements, trackAchievementChoice, trackAchievementMove, unlockAchievements, unseenAchievementCount,
} from '../src/achievements.ts';
import { collect, start } from '../src/rules.ts';
import { solve } from '../src/solver.ts';

const LEVEL_IDS = [1, 2, 3, 4, 5];
const campaign = (ids = []) => ({ completed: new Set(ids), levelIds: LEVEL_IDS, levelCoins: 60 * ids.length });

test('Migration sanitizes and deduplicates reward receipts, and backfills actual first wins', () => {
  const p = readAchievementProgress({ docked: -1, streak: 3, bestStreak: 2, cleanWin: 1, paid: ['first-win', 'first-win', 'unknown'], seen: ['wealthy'] });
  deepEqual(p.paid, ['first-win']);
  equal(p.bestStreak, 3);
  equal(p.docked, 0);
  equal(p.cleanWin, false);
  equal(achievementCoins(p), 50);
  equal(unseenAchievementCount(p), 1);
  markAchievementsSeen(p);
  equal(unseenAchievementCount(p), 0);
  deepEqual(readAchievementProgress(JSON.parse(JSON.stringify(p))), p);
  deepEqual(unlockAchievements(p, campaign([1])), []);
  const old = readAchievementProgress(undefined);
  deepEqual(unlockAchievements(old, campaign([1])), ['first-win']);
  deepEqual(unlockAchievements(old, campaign([1])), []);
});

test('Only actual arrivals are persisted; closing the page, replaying or duplicate settlement cannot duplicate pay', () => {
  const p = readAchievementProgress(undefined);
  const round = newAchievementRound(500);
  trackAchievementChoice(round, 3, false);
  equal(p.docked, 0);
  recordAchievementArrival(p);
  trackAchievementChoice(round, 4, true);
  recordAchievementArrival(p);
  deepEqual(settleAchievements(p, round, true, 1, campaign([1]), 3000), ['first-win', 'quick-win', 'comeback']);
  deepEqual(settleAchievements(p, round, true, 1, campaign([1]), 3000), []);
  equal(p.docked, 2);
  equal(p.streak, 1);
  equal(achievementCoins(p), 300);
  const next = newAchievementRound(50);
  trackAchievementMove(next, 0, false);
  bankAchievementVisits(p, next);
  bankAchievementVisits(p, next);
  equal(p.docked, 3);
  settleAchievements(p, next, false, 1, campaign([1]), 500);
  equal(p.streak, 0);
  equal(p.bestStreak, 1);
  equal(achievementCoins(p), 300);
});

test('No-mistakes can be earned retrying final level using valid moves, regardless of ever filling to 4', () => {
  const level = JSON.parse(readFileSync(new URL('../levels/05.json', import.meta.url), 'utf8'));
  const { path } = solve(level);
  ok(path);
  const p = readAchievementProgress(undefined);
  const miss = newAchievementRound(0);
  recordAchievementBump(miss);
  settleAchievements(p, miss, false, 5, campaign([1, 2, 3, 4]), 40000);
  equal(p.perfectFinal, false);
  let state = start(level);
  const retry = newAchievementRound(0);
  for (const index of path) {
    const move = collect(level, state, index);
    ok(move.accepted);
    trackAchievementChoice(retry, state.dock.length, move.removed.length === 3);
    state = move.next;
  }
  equal(state.status, 'won');
  unlockAchievements(p, campaign(LEVEL_IDS));
  ok(settleAchievements(p, retry, true, 5, campaign(LEVEL_IDS), 40_000).includes('perfect-final'));
});

test('Wealth threshold excludes its own and legendary payouts; mastery is not mutually circular', () => {
  const p = readAchievementProgress({ paid: ['wealthy', 'legend', 'first-win'] });
  const goal = ACHIEVEMENTS.find(a => a.id === 'wealthy');
  deepEqual(goal.measure(p, campaign([1])), [110, 1000]);
  const qualified = readAchievementProgress({
    docked: 100, bestStreak: 5, cleanWin: true, quickWin: true, comeback: true, perfectFinal: true,
  });
  const all = unlockAchievements(qualified, campaign(LEVEL_IDS));
  equal(all.length, 10);
  equal(new Set(qualified.paid).size, 10);
  equal(achievementCoins(qualified), ACHIEVEMENTS.reduce((sum, a) => sum + a.coins, 0));
  deepEqual(unlockAchievements(qualified, campaign([...LEVEL_IDS, 6])), []);
  equal(achievementStatus(ACHIEVEMENTS.find(a => a.id === 'all-levels'), qualified, { ...campaign(LEVEL_IDS), levelIds: [...LEVEL_IDS, 6] }).owned, true);
});
