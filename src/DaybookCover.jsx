import React from "react";
import "./daybook.css";

export function DaybookCover({ week, day, select }) {
  const index = (day.getDay() + 6) % 7;
  return (
    <section
      className="daybook-cover"
      aria-label="School week"
      style={{ "--day-index": index }}
    >
      <div className="daybook-print">
        <div className="daybook-date">
          <strong key={day.toDateString()}>
            {day.toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </strong>
        </div>
      </div>
      <div className="daybook-week" role="group" aria-label="Select a day">
        {week.map((d, i) => (
          <button
            key={d.getTime()}
            aria-pressed={index === i}
            aria-label={d.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
            onClick={() => select(d)}
          >
            <span>{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
            <b>{d.getDate()}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
