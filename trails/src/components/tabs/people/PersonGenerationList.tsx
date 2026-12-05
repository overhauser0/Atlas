'use client';

import { useMemo } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CalendarDays,
} from 'lucide-react';
import type { Person } from '@/types';
import PersonListRow from './PersonListRow';
import {
  type BirthdaySortOrder,
  groupPeopleByGeneration,
} from './personGeneration';

interface PersonGenerationListProps {
  people: Person[];
  sortOrder: BirthdaySortOrder;
  onToggleSortOrder: () => void;
  onSelectPerson: (person: Person) => void;
}

export default function PersonGenerationList({
  people,
  sortOrder,
  onToggleSortOrder,
  onSelectPerson,
}: PersonGenerationListProps) {
  const groups = useMemo(
    () => groupPeopleByGeneration(people, sortOrder),
    [people, sortOrder],
  );

  if (groups.length === 0) {
    return (
      <div className="trails-card p-10 text-center">
        <CalendarDays className="mx-auto mb-3 h-8 w-8 text-gray-300" />
        <p className="text-sm text-gray-500">
          生年月日が登録されている人物はいません
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end px-1">
        <button
          type="button"
          onClick={onToggleSortOrder}
          aria-label={
            sortOrder === 'asc'
              ? '現在古い順です。新しい順に切り替える'
              : '現在新しい順です。古い順に切り替える'
          }
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-gray-700 shadow-xs transition-colors hover:border-primary-300 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
        >
          {sortOrder === 'asc' ? (
            <>
              <ArrowUpNarrowWide
                className="h-3.5 w-3.5 text-primary-600"
                aria-hidden="true"
              />
              古い順
            </>
          ) : (
            <>
              <ArrowDownWideNarrow
                className="h-3.5 w-3.5 text-primary-600"
                aria-hidden="true"
              />
              新しい順
            </>
          )}
        </button>
      </div>

      {groups.map((group) => (
        <section key={group.schoolYear}>
          <div className="mb-2.5 flex items-baseline justify-between gap-2 px-1">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-bold text-gray-800">
                {group.schoolYear}年度
              </h2>
              {group.fiscalYearAge >= 0 && (
                <span className="text-xs font-medium text-gray-500">
                  今年度{group.fiscalYearAge}歳
                </span>
              )}
            </div>
            <span className="text-xs font-semibold text-gray-400 tabular-nums">
              {group.entries.length}人
            </span>
          </div>

          <div className="trails-card divide-y divide-gray-100 overflow-hidden">
            {group.entries.map((entry) => (
              <PersonListRow
                key={entry.person.id}
                person={entry.person}
                headingAs="h3"
                onSelect={onSelectPerson}
                trailing={
                  <time
                    dateTime={entry.birthday.dateKey}
                    title={entry.birthday.dateKey}
                    className="shrink-0 text-sm font-semibold text-gray-500 tabular-nums"
                  >
                    {entry.monthDayLabel}
                  </time>
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
