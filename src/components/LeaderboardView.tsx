import React, { useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { formatDurationSeconds, getMonthKey, getRankEmoji, getWeekKey } from '../lib/utils';

type Period = 'overall' | 'weekly' | 'monthly';

export const LeaderboardView: React.FC = () => {
  const { userProfile } = useAuth();
  const { leaderboard } = useData();
  const [period, setPeriod] = useState<Period>('overall');

  const currentWeek = getWeekKey();
  const currentMonth = getMonthKey();

  const rankedList = useMemo(() => {
    const scoreFor = (e: (typeof leaderboard)[number]) => {
      if (period === 'weekly') return e.weekKey === currentWeek ? e.weeklyScore : 0;
      if (period === 'monthly') return e.monthKey === currentMonth ? e.monthlyScore : 0;
      return e.totalScore;
    };

    const timeFor = (e: (typeof leaderboard)[number]): number => {
      if (period === 'weekly') {
        return e.weekKey === currentWeek ? e.weeklyTimeSeconds || 0 : 0;
      }
      if (period === 'monthly') {
        return e.monthKey === currentMonth ? e.monthlyTimeSeconds || 0 : 0;
      }
      return e.totalTimeSeconds || 0;
    };

    const sorted = [...leaderboard].sort((a, b) => {
      const scoreDiff = scoreFor(b) - scoreFor(a);
      if (scoreDiff !== 0) return scoreDiff;

      const avgDiff = b.averagePercentage - a.averagePercentage;
      if (avgDiff !== 0) return avgDiff;

      const rawTimeA = timeFor(a);
      const rawTimeB = timeFor(b);
      const timeA = rawTimeA > 0 ? rawTimeA : Number.MAX_SAFE_INTEGER;
      const timeB = rawTimeB > 0 ? rawTimeB : Number.MAX_SAFE_INTEGER;
      if (timeA !== timeB) return timeA - timeB;

      return (
        b.completedExams - a.completedExams ||
        (a.displayName || '').localeCompare(b.displayName || '')
      );
    });

    return sorted.map((entry, idx) => {
      const rank = idx + 1;
      const periodTimeSec = timeFor(entry);
      return {
        entry,
        rank,
        emoji: getRankEmoji(rank),
        periodScore: scoreFor(entry),
        periodTimeSec,
        periodTimeText: periodTimeSec > 0 ? formatDurationSeconds(periodTimeSec) : '—',
      };
    });
  }, [leaderboard, period, currentWeek, currentMonth]);

  const myStanding = useMemo(
    () => rankedList.find((item) => item.entry.uid === userProfile?.uid) || null,
    [rankedList, userProfile?.uid]
  );

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Award className="w-5 h-5 text-[#0f766e] dark:text-[#14b8a6] shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              DeutschLab Rankings ({rankedList.length} Learners)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ranked by score, then fastest completion time ·{' '}
              {period === 'weekly' ? currentWeek : period === 'monthly' ? currentMonth : 'All-time'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-lg w-full sm:w-auto shrink-0">
          {(
            [
              { id: 'overall', label: 'Overall' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer text-center ${
                period === tab.id
                  ? 'bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {myStanding && (
        <section className="bg-teal-50/80 dark:bg-[#14b8a6]/10 border border-[#99f6e4] dark:border-[#14b8a6]/35 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="text-2xl leading-none select-none shrink-0"
              aria-hidden="true"
            >
              {myStanding.emoji}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0f766e] dark:text-[#14b8a6]">
                Your Current Rank
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                #{myStanding.rank} of {rankedList.length} · {myStanding.entry.displayName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-5 sm:text-right tabular-nums">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Obtained Marks</p>
              <p className="text-base font-bold font-mono text-[#0f766e] dark:text-[#14b8a6]">
                {myStanding.periodScore}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Time Taken</p>
              <p className="text-base font-bold font-mono text-slate-900 dark:text-slate-100">
                {myStanding.periodTimeText}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Average %</p>
              <p className="text-base font-bold font-mono text-slate-900 dark:text-slate-100">
                {myStanding.entry.averagePercentage}%
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl overflow-hidden">
        {rankedList.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No leaderboard entries yet.
          </div>
        ) : (
          <>
            {/* Mobile Card Layout */}
            <div className="sm:hidden divide-y divide-[#e2f4ee] dark:divide-[#132738]">
              {rankedList.map(({ entry, rank, emoji, periodScore, periodTimeText }) => {
                const isMe = entry.uid === userProfile?.uid;
                return (
                  <div
                    key={entry.uid}
                    className={`p-4 flex items-center justify-between gap-3 ${
                      isMe ? 'bg-teal-50/70 dark:bg-[#14b8a6]/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center gap-1.5 w-14 shrink-0">
                        <span className="text-lg leading-none select-none" aria-hidden="true">
                          {emoji}
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">
                          #{rank}
                        </span>
                      </div>
                      {entry.photoURL ? (
                        <img
                          src={entry.photoURL}
                          alt={entry.displayName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-[#cfeae2] dark:border-[#183044] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-[#14b8a6]/20 text-[#0f766e] dark:text-[#14b8a6] flex items-center justify-center text-xs font-bold shrink-0">
                          {entry.displayName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {entry.displayName} {isMe ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {entry.completedExams} exams · {entry.averagePercentage}% · {periodTimeText}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold font-mono tabular-nums text-[#0f766e] dark:text-[#14b8a6]">
                        {periodScore}
                      </p>
                      <p className="text-[11px] text-slate-400">marks</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#cfeae2] dark:border-[#183044] text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-5">Rank</th>
                    <th className="py-3.5 px-5">Learner</th>
                    <th className="py-3.5 px-5 text-right">Exams</th>
                    <th className="py-3.5 px-5 text-right">Time Taken</th>
                    <th className="py-3.5 px-5 text-right">Average %</th>
                    <th className="py-3.5 px-5 text-right hidden md:table-cell">Best %</th>
                    <th className="py-3.5 px-5 text-right">Obtained Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2f4ee] dark:divide-[#132738] text-sm">
                  {rankedList.map(({ entry, rank, emoji, periodScore, periodTimeText }) => {
                    const isMe = entry.uid === userProfile?.uid;
                    return (
                      <tr
                        key={entry.uid}
                        className={
                          isMe
                            ? 'bg-teal-50/70 dark:bg-[#14b8a6]/10'
                            : 'hover:bg-[#f0fdf9] dark:hover:bg-[#102233]/70'
                        }
                      >
                        <td className="py-3.5 px-5 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span className="text-base leading-none select-none" aria-hidden="true">
                              {emoji}
                            </span>
                            <span>#{rank}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            {entry.photoURL ? (
                              <img
                                src={entry.photoURL}
                                alt={entry.displayName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-[#cfeae2] dark:border-[#183044] shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-[#14b8a6]/20 text-[#0f766e] dark:text-[#14b8a6] flex items-center justify-center text-xs font-bold shrink-0">
                                {entry.displayName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {entry.displayName} {isMe ? '(You)' : ''}
                              </p>
                              <p className="text-xs text-slate-400 dark:text-slate-500">
                                {entry.role.replace('_', ' ')}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                          {entry.completedExams}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {periodTimeText}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                          {entry.averagePercentage}%
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums hidden md:table-cell">
                          {entry.highestPercentage}%
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#0f766e] dark:text-[#14b8a6]">
                          {periodScore}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
