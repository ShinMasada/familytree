import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { birthdayDates, upcomingBirthdays } from './birthdays';
import { type Family } from './family';
import { PersonButton } from './Profile';

const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

export function BirthdayCalendar({ family, onSelect }: { family: Family; onSelect: (id: string) => void }) {
  const [today] = useState(() => new Date());
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const birthdays = useMemo(() => birthdayDates(family.people), [family.people]);
  const upcoming = useMemo(() => upcomingBirthdays(birthdays, today), [birthdays, today]);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const dayCount = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: dayCount }, (_, index) => index + 1);
  const monthBirthdays = birthdays.filter((birthday) => birthday.month === month + 1 && birthday.day <= dayCount)
    .sort((a, b) => a.day - b.day);
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const showingUpcoming = isCurrentMonth && selectedDay === null;
  const listed = showingUpcoming ? upcoming.slice(0, 5) : monthBirthdays.filter(({ day }) => selectedDay === null || selectedDay === day);
  const listHeading = showingUpcoming ? 'これからの誕生日'
    : `${month + 1}月${selectedDay === null ? 'の' : `${selectedDay}日の`}誕生日`;

  function moveMonth(offset: number) {
    setVisibleMonth(new Date(year, month + offset, 1));
    setSelectedDay(null);
  }

  return (
    <section className="family-feature">
      <h2 id="birthdays-title">誕生日カレンダー</h2>
      <div className="birthday-month">
        <button type="button" className="icon-button" aria-label="前の月" onClick={() => moveMonth(-1)}><ChevronLeft size={20} /></button>
        <h3 id="birthday-month-title" aria-live="polite">{year}年{month + 1}月</h3>
        <button type="button" className="icon-button" aria-label="次の月" onClick={() => moveMonth(1)}><ChevronRight size={20} /></button>
      </div>
      <div className="calendar-grid" role="group" aria-labelledby="birthday-month-title">
        {weekdays.map((weekday) => <span key={weekday} className="calendar-weekday">{weekday}</span>)}
        {cells.map((day) => {
          const count = monthBirthdays.filter((birthday) => birthday.day === day).length;
          const style = day === 1 ? { gridColumnStart: visibleMonth.getDay() + 1 } : undefined;
          const current = isCurrentMonth && today.getDate() === day ? 'date' : undefined;
          return count ? (
            <button key={day} className="calendar-day" style={style} type="button" aria-current={current}
              aria-label={`${month + 1}月${day}日、誕生日${count}人`} aria-pressed={selectedDay === day}
              onClick={() => setSelectedDay(selectedDay === day ? null : day)}>{day}<span aria-hidden="true" /></button>
          ) : <span key={day} className="calendar-day" style={style} aria-current={current}>{day}</span>;
        })}
      </div>
      <section className="birthday-list" aria-labelledby="birthday-list-title">
        <h3 id="birthday-list-title" aria-live="polite">{listHeading}</h3>
        {listed.length ? (
          <ul>
            {listed.map(({ id, month: birthMonth, day }) => (
              <li key={id}>
                <span className="birthday-date">{birthMonth}月{day}日</span>
                <PersonButton person={family.people[id]} onClick={() => onSelect(id)} />
              </li>
            ))}
          </ul>
        ) : <p>登録されている誕生日はありません。</p>}
      </section>
    </section>
  );
}
