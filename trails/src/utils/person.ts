import type { Person } from '../types';

type PersonNameLike = Pick<Person, 'family_name' | 'given_name'>;
type PersonRubyLike = Pick<Person, 'ruby_family_name' | 'ruby_given_name'>;
type PersonSortable = Pick<
  Person,
  'given_name' | 'ruby_family_name' | 'ruby_given_name'
>;

export const japanesePersonCollator = new Intl.Collator('ja', {
  sensitivity: 'base',
});

export const formatPersonName = (person: PersonNameLike): string =>
  [person.family_name, person.given_name].filter(Boolean).join(' ');

export const formatPersonRuby = (person: PersonRubyLike): string =>
  [person.ruby_family_name, person.ruby_given_name].filter(Boolean).join(' ');

export const comparePeopleByRuby = (
  a: PersonSortable,
  b: PersonSortable,
): number => {
  const aRuby = a.ruby_family_name?.trim() ?? '';
  const bRuby = b.ruby_family_name?.trim() ?? '';
  if (!aRuby && bRuby) return 1;
  if (aRuby && !bRuby) return -1;
  const familyOrder = japanesePersonCollator.compare(aRuby, bRuby);
  if (familyOrder !== 0) return familyOrder;
  return japanesePersonCollator.compare(
    [a.ruby_given_name, a.given_name].filter(Boolean).join(' '),
    [b.ruby_given_name, b.given_name].filter(Boolean).join(' '),
  );
};
