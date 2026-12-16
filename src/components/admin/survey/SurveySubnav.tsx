import { NavLink } from "react-router-dom";

/** The two parts of the Surveys area for HR: the surveys themselves and the campaigns shown to staff. */
export default function SurveySubnav() {
  const cls = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3.5 py-1.5 text-sm transition-colors ${isActive ? "font-semibold" : "font-medium hover:bg-mist-50"}`;
  const style = ({ isActive }: { isActive: boolean }) => ({ backgroundColor: isActive ? "var(--color-ember-100)" : undefined, color: isActive ? "var(--color-ink-900)" : "var(--color-ink-500)" });
  return (
    <nav aria-label="Surveys area" className="inline-flex gap-1 rounded-full border border-mist-200 bg-surface p-1">
      <NavLink to="/admin/performance/surveys" end className={cls} style={style}>Surveys</NavLink>
      <NavLink to="/admin/performance/surveys/campaigns" className={cls} style={style}>Campaigns</NavLink>
    </nav>
  );
}
