import type { Family } from './family';

export function birthdayDates(people: Family['people']) {
  return Object.entries(people).flatMap(([id, person]) => {
    if (!person.birthday) return [];
    const [month, day] = person.birthday;
    const date = new Date(2000, month - 1, day);
    return date.getMonth() === month - 1 && date.getDate() === day ? [{ id, month, day }] : [];
  });
}

export type Birthday = ReturnType<typeof birthdayDates>[number];

export function upcomingBirthdays(birthdays: Birthday[], today: Date) {
  const year = today.getFullYear();
  const start = new Date(year, today.getMonth(), today.getDate());
  return birthdays.map((birthday) => {
    function occurrence(inYear: number) {
      return new Date(inYear, birthday.month - 1, birthday.day);
    }
    let date = occurrence(year);
    while (date < start || date.getMonth() !== birthday.month - 1) date = occurrence(date.getFullYear() + 1);
    return { ...birthday, date };
  }).sort((a, b) => a.date.getTime() - b.date.getTime());
}
