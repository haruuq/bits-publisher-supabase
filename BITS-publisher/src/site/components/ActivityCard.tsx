import { Link } from "react-router-dom";
import type { Activity } from "../../data/activities";
import Glyph from "./Glyph";
import { ArrowRight } from "./Icons";

type Props = { activity: Activity; index: number };

export default function ActivityCard({ activity, index }: Props) {
  return (
    <Link to={`/activities#${activity.id}`} className={`s-actcard s-actcard--${activity.tone}`}>
      <span className="s-actcard__num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      <Glyph seed={activity.seed} className="s-actcard__glyph" />
      <span className="s-actcard__text">
        <span className="s-actcard__name">{activity.name}</span>
        <span className="s-actcard__tag">{activity.tagline}</span>
      </span>
      <span className="s-actcard__go" aria-hidden="true"><ArrowRight width={22} height={22} /></span>
    </Link>
  );
}
