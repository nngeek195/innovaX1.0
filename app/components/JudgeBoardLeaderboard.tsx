'use client';
/**
 * Admin-only Phase 1 leaderboard for the registered Judge Board.
 *
 * Read-only view: ranks each judge's group (their assigned proposals) by
 * judgeScore.total. Selecting for Round 2 and sending emails are delegated to
 * the admin page's existing handlers, so no new data paths are introduced.
 */
import React, { useState } from 'react';
import { PHASE1_CRITERIA } from '@/lib/rubrics';
import { judgeDisplayName, judgeInstitution, type JudgeProfile } from '@/lib/judges';
import { scoreColor } from '@/app/components/JudgeScoring';

interface Props {
  confirmedJudges: JudgeProfile[];
  allUsers: any[];
  onToggleRound2: (userId: string, currentStatus: boolean) => void;
  onSendRound2Emails: () => void;
  onRefresh: () => void;
}

const teamLabel = (u: any) =>
  u.type === 'team' ? u.teamName : `${u.leader?.firstName || ''} ${u.leader?.lastName || ''}`.trim();

const scoreOf = (u: any): number | null =>
  typeof u?.judgeScore?.total === 'number' ? u.judgeScore.total : null;

/** Highest score first; unscored proposals sink to the bottom. */
const byScore = (a: any, b: any) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1);

export default function JudgeBoardLeaderboard({ confirmedJudges, allUsers, onToggleRound2, onSendRound2Emails, onRefresh }: Props) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<string>('all'); // 'all' or a judge id

  const usersById = new Map(allUsers.map(u => [u.id, u]));
  const judgeOf = new Map<string, JudgeProfile>();
  confirmedJudges.forEach(j => (j.assignedUserIds || []).forEach(id => judgeOf.set(id, j)));

  const groups = confirmedJudges
    .map(j => ({ judge: j, users: (j.assignedUserIds || []).map(id => usersById.get(id)).filter(Boolean) }))
    .filter(g => g.users.length > 0);

  const activeGroup = groups.find(g => g.judge.id === group);
  const rows = (activeGroup ? activeGroup.users : groups.flatMap(g => g.users)).slice().sort(byScore);

  const totalAssigned = groups.reduce((n, g) => n + g.users.length, 0);
  const totalScored = groups.reduce((n, g) => n + g.users.filter(u => scoreOf(u) !== null).length, 0);
  const selectedCount = allUsers.filter(u => u.selectedForRound2).length;

  /** One row per confirmed judge: marking progress + completed / pending teams. */
  const downloadProgressCsv = () => {
    // Quote every cell; neutralise spreadsheet formulas in user-entered text.
    const cell = (v: unknown) => {
      const s = String(v ?? '');
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const header = ['Judge', 'Email', 'Phone', 'Type', 'Institution', 'Assigned', 'Scored', 'Remaining',
      'Progress %', 'Status', 'Completed Teams', 'Pending Teams'];
    const lines = confirmedJudges.map(j => {
      const users = (j.assignedUserIds || []).map(id => usersById.get(id)).filter(Boolean);
      const done = users.filter(u => scoreOf(u) !== null);
      const pending = users.filter(u => scoreOf(u) === null);
      const status = users.length === 0 ? 'No proposals assigned'
        : pending.length === 0 ? 'Completed'
        : done.length === 0 ? 'Not started' : 'In progress';
      return [
        judgeDisplayName(j), j.email, j.phone, j.category, judgeInstitution(j),
        users.length, done.length, pending.length,
        users.length ? Math.round((done.length / users.length) * 100) : 0,
        status, done.map(teamLabel).join('; '), pending.map(teamLabel).join('; '),
      ].map(cell).join(',');
    });
    const csv = '\uFEFF' + [header.map(cell).join(','), ...lines].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `InnovaX_Judge_Marking_Progress_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pt-8 mt-8 border-t border-white/10">
      <div className="flex justify-between items-start flex-wrap gap-4 mb-4">
        <div>
          <p className="text-[#00E5FF] font-mono text-[10px] uppercase tracking-widest mb-1">
            🏆 Judge Board Leaderboard — Phase 1 Scores
          </p>
          <p className="text-gray-600 font-mono text-[10px]">
            {totalScored}/{totalAssigned} assigned proposals scored · {selectedCount} selected for Round 2.
            Tick teams to advance them, then send the Round 2 selection email.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={downloadProgressCsv}
            disabled={confirmedJudges.length === 0}
            className="text-[10px] font-mono tracking-widest uppercase text-green-400 border border-green-500/40 hover:bg-green-500/10 px-3 py-1.5 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ⬇ Marking Progress CSV
          </button>
          {open && (
            <button
              onClick={onRefresh}
              className="text-[10px] font-mono tracking-widest uppercase text-gray-400 border border-gray-600 hover:bg-white/5 px-3 py-1.5 rounded transition-colors"
            >
              ↻ Refresh Scores
            </button>
          )}
          <button
            onClick={() => setOpen(!open)}
            className="text-[10px] font-mono tracking-widest uppercase border border-[#00E5FF]/50 text-[#00E5FF] hover:bg-[#00E5FF]/10 px-3 py-1.5 rounded transition-colors"
          >
            {open ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {open && (groups.length === 0 ? (
        <p className="text-gray-600 font-mono text-xs text-center py-6 border border-white/5 rounded">
          No proposals have been distributed to confirmed judges yet.
        </p>
      ) : (
        <div className="animate-fade-in">
          {/* Group tabs */}
          <div className="flex gap-2 flex-wrap mb-4">
            {[{ id: 'all', label: `All Groups (${totalAssigned})` },
              ...groups.map(g => {
                const scored = g.users.filter(u => scoreOf(u) !== null).length;
                return { id: g.judge.id, label: `${judgeDisplayName(g.judge)} (${scored}/${g.users.length})` };
              })].map(t => (
              <button
                key={t.id}
                onClick={() => setGroup(t.id)}
                className={`text-[10px] font-mono tracking-widest uppercase px-3 py-1.5 rounded border transition-colors ${
                  group === t.id ? 'border-[#00E5FF] text-[#00E5FF] bg-[#00E5FF]/10' : 'border-white/10 text-gray-500 hover:text-white'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeGroup && (
            <p className="text-gray-500 font-mono text-[10px] mb-3">
              Group judged by <span className="text-white">{judgeDisplayName(activeGroup.judge)}</span> · {judgeInstitution(activeGroup.judge)}
            </p>
          )}

          <div className="overflow-x-auto rounded border border-[#00E5FF]/20 mb-6">
            <table className="w-full text-left text-sm font-mono whitespace-nowrap">
              <thead className="bg-[#05080C] text-gray-500 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="p-3 font-normal text-center">Rank</th>
                  <th className="p-3 font-normal">Team / Participant</th>
                  <th className="p-3 font-normal">University</th>
                  {!activeGroup && <th className="p-3 font-normal">Judge</th>}
                  {PHASE1_CRITERIA.map(c => (
                    <th key={c.key} className="p-3 font-normal text-center" title={c.label}>
                      {c.label.split(' ')[0]} <span className="text-gray-600">/{c.max}</span>
                    </th>
                  ))}
                  <th className="p-3 font-normal text-center">Total /100</th>
                  <th className="p-3 font-normal text-center">Proposal</th>
                  <th className="p-3 font-normal text-center">Round 2</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((u, idx) => {
                  const total = scoreOf(u);
                  const judge = judgeOf.get(u.id);
                  return (
                    <tr key={u.id} className={`hover:bg-white/5 transition-colors ${u.selectedForRound2 ? 'bg-green-500/5' : ''}`}>
                      <td className="p-3 text-center text-gray-400 font-bold">{total === null ? '—' : `#${idx + 1}`}</td>
                      <td className="p-3 text-white text-xs font-bold">{teamLabel(u)}</td>
                      <td className="p-3 text-gray-400 text-xs whitespace-normal max-w-[200px]">{u.university || '—'}</td>
                      {!activeGroup && <td className="p-3 text-gray-500 text-xs">{judge ? judgeDisplayName(judge) : '—'}</td>}
                      {PHASE1_CRITERIA.map(c => (
                        <td key={c.key} className="p-3 text-center text-gray-300 text-xs">
                          {total === null ? '—' : (u.judgeScore?.[c.key] ?? 0)}
                        </td>
                      ))}
                      <td className="p-3 text-center font-bold">
                        {total === null
                          ? <span className="text-[var(--gold)] text-[10px] uppercase">Not scored</span>
                          : <span className={scoreColor(total)}>{total}</span>}
                      </td>
                      <td className="p-3 text-center">
                        {u.proposalLink
                          ? <a href={u.proposalLink} target="_blank" rel="noreferrer" className="text-[10px] uppercase text-green-400 hover:underline">View</a>
                          : <span className="text-gray-600 text-[10px]">—</span>}
                      </td>
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={u.selectedForRound2 || false}
                          onChange={() => onToggleRound2(u.id, u.selectedForRound2 || false)}
                          className="w-4 h-4 accent-green-500 cursor-pointer"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex gap-4 items-center flex-wrap">
            <button
              onClick={onSendRound2Emails}
              disabled={selectedCount === 0}
              className="py-2.5 px-5 rounded text-xs font-bold tracking-widest uppercase bg-green-500/20 text-green-400 border border-green-500/50 hover:bg-green-500/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ✉ Send Round 2 Selection Email ({selectedCount})
            </button>
            <p className="text-gray-500 font-mono text-[10px]">
              Emails every team currently selected for Round 2 (same as the existing Phase 1 email button).
              Use the “R2 Results” toggle in the control panel to reveal selections on dashboards.
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
