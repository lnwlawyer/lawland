import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  mergeReaderWorkspaces,
  MAX_COMPLETED_LESSONS,
  MAX_SPACED_REVIEW_ENTRIES,
} from '../src/km-workspace.mjs';

const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');

test('Phase AF: mergeReaderWorkspaces merges completedLessons and spacedReview safely with local priority', () => {
  const merged = mergeReaderWorkspaces(
    {
      completedLessons: ['p1-l1', 'p1-l2', '  ', 123],
      spacedReview: {
        'card-1': 'mastered',
        'card-invalid': 'hacked_status',
      },
    },
    {
      completedLessons: ['p1-l2', 'p2-l1'],
      spacedReview: {
        'card-1': 'needs_review',
        'card-2': 'needs_review',
      },
    }
  );

  assert.deepEqual(merged.completedLessons, ['p1-l1', 'p1-l2', 'p2-l1']);
  assert.deepEqual(merged.spacedReview, {
    'card-1': 'mastered',
    'card-2': 'needs_review',
  });
  assert.equal(MAX_COMPLETED_LESSONS, 200);
  assert.equal(MAX_SPACED_REVIEW_ENTRIES, 200);
});

test('Phase AF: Firestore rules lock userWorkspaces/{uid} strictly to owner and validate learning fields', () => {
  assert.match(rules, /match \/userWorkspaces\/\{uid\}/);
  assert.match(rules, /allow get: if request\.auth != null && request\.auth\.uid == uid;/);
  assert.match(rules, /allow list,delete: if false;/);
  assert.match(rules, /allow create,update: if request\.auth != null && request\.auth\.uid == uid && validUserWorkspace\(\);/);
  assert.match(rules, /'completedLessons','spacedReview'/);
  assert.match(rules, /d\.completedLessons is list && d\.completedLessons\.size\(\)<=200/);
  assert.match(rules, /d\.spacedReview is map && d\.spacedReview\.size\(\)<=200/);
});

test('Phase AF: app.mjs syncs learning progress & spaced review to userWorkspaces/{uid} with privacy banner', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(appJs.includes("const learningProgressStorageKey = 'lawland-learning-progress-v1'"));
  assert.ok(appJs.includes("const spacedReviewStorageKey = 'lawland-spaced-review-v1'"));
  assert.ok(appJs.includes('readLearningWorkspaceExtras'));
  assert.ok(appJs.includes('writeLearningWorkspaceExtras'));
  assert.ok(appJs.includes('userWorkspaces/{uid}'));
  assert.ok(appJs.includes('km-workspace-privacy'));
  assert.ok(css.includes('.km-workspace-privacy'));
});
