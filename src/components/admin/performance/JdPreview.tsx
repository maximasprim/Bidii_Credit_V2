import type { JobDescription } from "../../../lib/performanceApi";

const lines = (v: string | undefined | null) => (v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
const cell = "border border-ink-900/40 px-2 py-1.5 align-top";
const head = `${cell} bg-mist-100 font-bold`;

function Lines({ items, style }: { items: string[]; style: "number" | "bullet" | "plain" }) {
  if (items.length === 0) return null;
  return (
    <>
      {items.map((t, i) => (
        <p key={i} className={style === "plain" ? "" : "pl-4 -indent-4"}>
          {style === "number" ? `${i + 1}. ` : style === "bullet" ? "• " : ""}
          {t}
        </p>
      ))}
    </>
  );
}

/**
 * The job description drawn the way the company's printed JD looks: position box, "Key Responsibilities | % of Time | Performance
 * Measurement Criteria" table, Other Responsibilities, the qualifications and competencies boxes, then acceptance and approvals.
 * It only displays what is in `jd` (including unsaved edits); the Word download uses the same layout.
 */
export const DEFAULT_ACCEPTANCE =
  "I have read and understood my Job Description. I understand that this Job Description together with agreed objectives will be used as a basis to evaluate my performance.";

export default function JdPreview({ jd }: { jd: JobDescription }) {
  const rows = [
    ["Reporting Relationships: Indicate the jobs that report to this position.", jd.reporting],
    ["Decision Making Mandates/Constraints:", jd.mandates],
    ["Planning Responsibility:", jd.planning],
    ["Relationship Management: departments that the position holder will need to relate/liaise with as part of this role:", jd.relationships],
  ].filter(([label, value], i) => i === 0 || lines(value).length > 0 || !label);
  const filled = jd.approvals.filter((a) => a.trim() !== "");
  const approvals = filled.length ? filled : ["Supervisor"];

  return (
    <article aria-label="Job description preview" className="overflow-x-auto rounded-2xl border border-mist-200 bg-white p-5 text-[12px] leading-snug text-ink-900 shadow-sm sm:p-8">
      <div className="min-w-[640px]">
        <img src="/Bidii-logo.png" alt="Bidii Credit" className="mb-2 h-12 w-auto" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <h2 className="mb-2 text-sm font-bold">Job description-{jd.title}</h2>

        <table className="mb-3 w-full border-collapse border-2 border-ink-900/60">
          <tbody>
            <tr>
              <td className={`${cell} w-[14%] font-bold`}>Position Title:</td>
              <td className={`${cell} w-[33%]`}>{jd.title}</td>
              <td className={`${cell} w-[14%] font-bold`}>Reports To:</td>
              <td className={cell}>{jd.reports_to}</td>
            </tr>
            <tr>
              <td className={`${cell} font-bold`}>Branch</td>
              <td className={cell}>{jd.branch}</td>
              <td className={`${cell} font-bold`}>Department</td>
              <td className={cell}>{jd.department}</td>
            </tr>
            <tr>
              <td className={`${cell} font-bold`}>Grade</td>
              <td className={cell}>{jd.grade}</td>
              <td className={`${cell} font-bold`}>Date</td>
              <td className={cell}>{jd.date}</td>
            </tr>
            <tr>
              <td colSpan={4} className={cell}><span className="font-bold">Overall Role Purpose: </span>{jd.purpose}</td>
            </tr>
          </tbody>
        </table>

        <table className="mb-3 w-full border-collapse border-2 border-ink-900/60">
          <thead>
            <tr>
              <th className={`${head} w-[50%] text-left`}>Key Responsibilities</th>
              <th className={`${head} w-[10%] text-center`}>% of Time</th>
              <th className={`${head} text-left`}>Performance Measurement Criteria to Meet Objectives</th>
            </tr>
          </thead>
          <tbody>
            {jd.responsibilities.map((r, i) => {
              const duties = lines(r.description);
              const sentences = duties.length > 1 && duties.reduce((n, d) => n + d.length, 0) / duties.length > 40;
              const criteria = r.criteria.map((c) => c.trim()).filter(Boolean);
              return (
                <tr key={i}>
                  <td className={cell}>
                    <p className="underline">{r.title}</p>
                    <Lines items={duties} style={duties.length < 2 ? "plain" : sentences ? "number" : "bullet"} />
                  </td>
                  <td className={`${cell} text-center`}>{r.weight_pct}%</td>
                  <td className={cell}><Lines items={criteria} style={criteria.length > 1 ? "bullet" : "plain"} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <p className="mb-1 mt-3 text-[13px] font-bold underline">Other Responsibilities</p>
        <table className="mb-3 w-full border-collapse border-2 border-ink-900/60">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <td className={`${cell} w-1/2`}>{label}</td>
                <td className={cell}><Lines items={lines(value)} style="plain" /></td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="mb-3 w-full border-collapse border-2 border-ink-900/60">
          <thead>
            <tr><th className={`${head} text-left`}>Essential role related knowledge, skills, qualifications and experience at selection.</th></tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell}>
                <p className="font-bold underline">Minimum Qualifications</p>
                <Lines items={jd.qualifications.filter((x) => x.trim())} style="bullet" />
                <p className="mt-2 font-bold underline">Experience and Skills</p>
                <Lines items={(jd.skills ?? []).filter((x) => x.trim())} style="bullet" />
              </td>
            </tr>
          </tbody>
        </table>

        <table className="mb-4 w-full border-collapse border-2 border-ink-900/60">
          <thead>
            <tr><th className={`${head} text-left`}>Performance and Behavioral Competencies</th></tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell}>
                {jd.competencies.map((c, i) => (
                  <p key={i} className="mb-1 pl-5 -indent-5">
                    ⇒ <span className="font-bold">{c.title}</span>
                    {c.description ? ` – ${c.description}` : ""}
                  </p>
                ))}
              </td>
            </tr>
          </tbody>
        </table>

        <p className="mt-6 font-bold underline">ACCEPTANCE</p>
        <p className="mb-3">{jd.acceptance?.trim() || DEFAULT_ACCEPTANCE}</p>
        <p className="font-bold">SIGNED BY JOB HOLDER</p>
        <p className="mb-4 font-bold">Name ____________________  Signature ____________________  Date ____________</p>
        <p className="mb-2 font-bold underline">APPROVALS</p>
        {approvals.map((a) => (
          <div key={a} className="mb-3">
            <p className="text-ink-500">______________________________   ____________</p>
            <p className="flex font-bold"><span className="w-72">{a}</span><span>Date</span></p>
          </div>
        ))}
      </div>
    </article>
  );
}
