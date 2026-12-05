import { Link } from "react-router-dom";
import type { SiteEvent } from "../../supabase";
import { getActivity } from "../../data/activities";
import { formatDate, tsToDate } from "../../lib/articles";
import { ArrowRight, CalendarIcon, PinIcon } from "./Icons";

type Props = { event: SiteEvent; variant?: "default" | "featured" | "past" };

export default function EventCard({ event, variant = "default" }: Props) {
  const start = tsToDate(event.startsAt);
  const end = tsToDate(event.endsAt);
  const activity = getActivity(event.activityId);
  const cover = event.coverImage && /^https?:\/\//i.test(event.coverImage) ? event.coverImage : null;

  const dateText = start
    ? `${formatDate(start, { dateStyle: "long" })}${
        start.getHours() || start.getMinutes() ? `, ${formatDate(start, { timeStyle: "short" })}` : ""
      }${end && end.toDateString() !== start.toDateString() ? ` – ${formatDate(end, { dateStyle: "long" })}` : ""}`
    : "Date to be announced";

  return (
    <article className={`s-ecard s-ecard--${variant}`}>
      {cover && (
        <div className="s-ecard__media">
          <img src={cover} alt={`${event.title} event photo`} loading="lazy" decoding="async" />
        </div>
      )}
      <div className="s-ecard__body">
        {activity && <p className="s-tag">{activity.name}</p>}
        <h3 className="s-ecard__title">{event.title}</h3>
        <ul className="s-ecard__facts">
          <li><CalendarIcon width={18} height={18} /><span>{start ? <time dateTime={start.toISOString()}>{dateText}</time> : dateText}</span></li>
          {event.location && <li><PinIcon width={18} height={18} /><span>{event.location}</span></li>}
        </ul>
        {event.description && <p className="s-ecard__text">{event.description}</p>}
        {event.articleId && (
          <Link to={`/news/${event.articleId}`} className="s-link-arrow">
            Read the story <ArrowRight width={16} height={16} />
          </Link>
        )}
      </div>
    </article>
  );
}
