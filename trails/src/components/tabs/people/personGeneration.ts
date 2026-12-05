import type { Person } from '../../../types';
import { comparePeopleByRuby } from '../../../utils/person';

export type BirthdaySortOrder = 'asc' | 'desc';

export interface ParsedBirthday {
  year: number;
  month: number;
  day: number;
  dateKey: string;
}

export interface PersonGenerationEntry {
  person: Person;
  birthday: ParsedBirthday;
  monthDayLabel: string;
}

export interface PersonGenerationGroup {
  schoolYear: number;
  fiscalYearAge: number;
  entries: PersonGenerationEntry[];
}

const BIRTHDAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const parseBirthday = (
  birthday: string | null | undefined,
): ParsedBirthday | null => {
  if (!birthday) return null;
  const match = birthday.trim().match(BIRTHDAY_PATTERN);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return {
    year,
    month,
    day,
    dateKey: `${match[1]}-${match[2]}-${match[3]}`,
  };
};

/** 日本の学年（4/2〜翌4/1生まれ）の年度を返す */
export const getBirthSchoolYear = (birthday: ParsedBirthday): number =>
  birthday.month < 4 || (birthday.month === 4 && birthday.day === 1)
    ? birthday.year - 1
    : birthday.year;

/** 日本の年度（4/1〜翌3/31）を返す */
export const getFiscalYear = (date: Date = new Date()): number =>
  date.getMonth() < 3 ? date.getFullYear() - 1 : date.getFullYear();

export const formatBirthdayMonthDay = (birthday: ParsedBirthday): string =>
  `${birthday.month}/${birthday.day}`;

export const groupPeopleByGeneration = (
  people: Person[],
  sortOrder: BirthdaySortOrder = 'asc',
  baseDate: Date = new Date(),
): PersonGenerationGroup[] => {
  const entries: PersonGenerationEntry[] = [];

  for (const person of people) {
    const birthday = parseBirthday(person.birthday);
    if (!birthday) continue;
    entries.push({
      person,
      birthday,
      monthDayLabel: formatBirthdayMonthDay(birthday),
    });
  }

  entries.sort((a, b) => {
    const dateDiff =
      sortOrder === 'asc'
        ? a.birthday.dateKey.localeCompare(b.birthday.dateKey)
        : b.birthday.dateKey.localeCompare(a.birthday.dateKey);
    if (dateDiff !== 0) return dateDiff;
    return comparePeopleByRuby(a.person, b.person);
  });

  const currentFiscalYear = getFiscalYear(baseDate);
  const groups: PersonGenerationGroup[] = [];
  const groupByYear = new Map<number, PersonGenerationGroup>();

  for (const entry of entries) {
    const schoolYear = getBirthSchoolYear(entry.birthday);
    let group = groupByYear.get(schoolYear);
    if (!group) {
      group = {
        schoolYear,
        fiscalYearAge: currentFiscalYear - schoolYear,
        entries: [],
      };
      groupByYear.set(schoolYear, group);
      groups.push(group);
    }
    group.entries.push(entry);
  }

  return groups;
};
