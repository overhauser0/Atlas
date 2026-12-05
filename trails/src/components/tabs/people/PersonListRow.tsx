'use client';

import type { ReactNode } from 'react';
import { UsersRound } from 'lucide-react';
import type { Person } from '@/types';
import { formatPersonName, formatPersonRuby } from '@/utils/person';

interface PersonListRowProps {
  person: Person;
  onSelect: (person: Person) => void;
  trailing?: ReactNode;
  headingAs?: 'h2' | 'h3';
}

export default function PersonListRow({
  person,
  onSelect,
  trailing,
  headingAs = 'h2',
}: PersonListRowProps) {
  const Heading = headingAs;

  return (
    <article
      onClick={() => onSelect(person)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(person);
        }
      }}
      role="button"
      tabIndex={0}
      className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
        <UsersRound className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <Heading className="truncate text-sm font-bold text-gray-900">
          {formatPersonName(person)}
        </Heading>
        {(person.ruby_family_name || person.ruby_given_name) && (
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {formatPersonRuby(person)}
          </p>
        )}
        {person.tags && person.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {person.tags.map((tag) => (
              <span key={tag} className="trails-badge">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      {trailing}
    </article>
  );
}
