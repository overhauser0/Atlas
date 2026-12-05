'use client';

import type { Person } from '@/types';
import PersonGenerationList from './PersonGenerationList';
import type { BirthdaySortOrder } from './personGeneration';

interface PeopleStatsViewProps {
  people: Person[];
  birthdaySortOrder: BirthdaySortOrder;
  onToggleBirthdaySortOrder: () => void;
  onSelectPerson: (person: Person) => void;
}

export default function PeopleStatsView({
  people,
  birthdaySortOrder,
  onToggleBirthdaySortOrder,
  onSelectPerson,
}: PeopleStatsViewProps) {
  return (
    <PersonGenerationList
      people={people}
      sortOrder={birthdaySortOrder}
      onToggleSortOrder={onToggleBirthdaySortOrder}
      onSelectPerson={onSelectPerson}
    />
  );
}
