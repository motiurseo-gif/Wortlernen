# WortLernen (DeutschLab) Security Specification

## Data Invariants
1. **Identity & RBAC**: `motiur.seo@gmail.com` (email verified) is bootstrapped as `SUPER_ADMIN`. Regular users self-register strictly as `MEMBER` with `approved: true` and `0` initial scores unless their verified email is in active `adminInvites`.
2. **PII Isolation**: User email addresses reside exclusively in `users/{uid}` and `adminInvites/{emailId}`, readable only by the owner or Admins. `leaderboard/{uid}` contains zero email addresses.
3. **Admin Exam Start Lock**: Newly created exams must have `enabled: false`. Starting an `examAttempts` document is rejected unless `exam.published == true`, `exam.enabled == true`, `examTypeConfig.enabled == true`, and `request.time` is within `availableFrom..availableUntil`.
4. **Timed Deadline & Terminal Locking**: `examAttempts` writes to `answers` are strictly rejected if `request.time > existing().deadlineAt` or `existing().status != 'RUNNING'`. Once submitted/graded, members cannot mutate their attempt.
5. **Answer Key Isolation**: Plaintext answers live in `exams/{examId}/solutions/data`, readable only by Admins or members who have completed the exam when `allowAnswerReview == true`.

## The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Role**: Member creates `/users/{uid}` with `role: "SUPER_ADMIN"` -> `PERMISSION_DENIED`.
2. **Role Escalation Update**: Member updates `/users/{uid}` changing `role` to `"ADMIN"` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field**: Member creates `/users/{uid}` with extra field `isBypass: true` -> `PERMISSION_DENIED`.
4. **PII Cross-Read**: Member A calls `get` on `/users/{memberB_uid}` -> `PERMISSION_DENIED`.
5. **Unverified Email Spoof**: Unverified token (`email_verified: false`) with `email: "motiur.seo@gmail.com"` writes to `/exams/e1` -> `PERMISSION_DENIED`.
6. **Start Locked Exam**: Member creates `/examAttempts/a1` when `exam.enabled == false` -> `PERMISSION_DENIED`.
7. **Start Disabled Exam Mode**: Member creates `/examAttempts/a1` when `examTypeConfigs/MCQ.enabled == false` -> `PERMISSION_DENIED`.
8. **Post-Deadline Answer Write**: Member updates `/examAttempts/a1` `answers` when `request.time > deadlineAt` -> `PERMISSION_DENIED`.
9. **Post-Submission Tampering**: Member updates `/examAttempts/a1` when `status == 'SUBMITTED'` -> `PERMISSION_DENIED`.
10. **Answer Key Peek Before Completion**: Member reads `/exams/e1/solutions/data` before completing the exam -> `PERMISSION_DENIED`.
11. **ID Poisoning**: Creating `/vocabulary/` with a 300-character invalid ID containing `$` or `/` -> `PERMISSION_DENIED`.
12. **Orphaned Vocabulary Write**: Admin creates `/vocabulary/w1` referencing nonexistent `batchId: "nonexistent_batch"` -> `PERMISSION_DENIED`.
