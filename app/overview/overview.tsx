"use client";

import Link from "next/link";
import { useMemo } from "react";
import DailyMission from "@/components/study/DailyMission";
import { auth, useAccount } from "@/lib/account";
import { useProgress } from "@/lib/progress";
import { summarizeProgress } from "./summary";
import styles from "./overview.module.css";

const tools = [
  { href: "/roadmap", title: "Preparation roadmap", detail: "Follow a structured learning plan." },
  { href: "/mistakes", title: "Mistake notebook", detail: "Keep track of concepts to revisit." },
  { href: "/topic-tests", title: "Topic tests", detail: "Check understanding, one topic at a time." },
  { href: "/mock", title: "Timed mocks", detail: "Practise under time pressure." },
  { href: "/readiness", title: "Readiness check", detail: "Find gaps before your next interview." },
  { href: "/achievements", title: "Achievements", detail: "See milestones earned through practice." },
];

export default function Overview() {
  const { user, loading } = useAccount();
  const { answers, ready, warning, retryLoad } = useProgress();
  const dataReady = !loading && ready && !warning;
  const summary = useMemo(() => summarizeProgress(answers), [answers]);

  return (
    <main className={"wrap " + styles.dashboard}>
      <div className={styles.intro}>
        <div>
          <h1>Your dashboard</h1>
          <p>Build your placement preparation one exercise at a time.</p>
        </div>
        <div className={styles.identity}>
          <span className={styles.source}>
            <span className={styles.dot} aria-hidden="true" />
            {loading ? "Checking account…" : user ? "Account progress" : "Progress on this browser"}
          </span>
          {!loading && !user && auth && <Link href="/account">Sign in to sync progress</Link>}
          {user && <Link href="/account">Manage account</Link>}
        </div>
      </div>

      {warning && <div className={styles.notice} role="alert">
        <p>{warning}</p><button onClick={retryLoad}>Retry progress</button>
      </div>}
      {!dataReady && !warning && <p role="status">Loading your progress…</p>}

      <section className={styles.metrics} aria-label="Practice snapshot">
        <article className={styles.metric}>
          <h2>Exercises solved</h2>
          <strong>{dataReady ? summary.solved : "—"} <span>/ {summary.total}</span></strong>
          {dataReady && <progress aria-label="Exercises solved" max={summary.total} value={summary.solved} />}
          <p>{dataReady ? summary.attempted + " attempted · Includes self-assessed drills" : "Saved practice progress"}</p>
        </article>
        <article className={styles.metric}>
          <h2>Latest quiz accuracy</h2>
          <strong>{dataReady && summary.quizAccuracy !== null ? summary.quizAccuracy + "%" : "—"}</strong>
          <p>{!dataReady ? "Based on saved quiz answers" : summary.quizAccuracy === null
            ? "Answer at least 5 quizzes (" + summary.quizCount + " recorded)"
            : "Based on " + summary.quizCount + " latest saved quiz answers"}</p>
        </article>
        <article className={styles.metric}>
          <h2>Missed quizzes</h2>
          <strong>{dataReady ? summary.missed : "—"}</strong>
          <p>Latest answers to revisit, not a review schedule.</p>
          <Link href="/dashboard?missed=1">Review missed quizzes <span aria-hidden="true">→</span></Link>
        </article>
      </section>

      <div className={styles.columns}>
        <div className={styles.today}>
          <DailyMission answers={answers} ready={dataReady} fromOverview progressUnavailable={Boolean(warning)} />
        </div>
        <section className={styles.tracks} aria-labelledby="track-progress">
          <h2 id="track-progress">Your learning tracks</h2>
          <p>Choose a weak area or pick up a new exercise.</p>
          {summary.tracks.map(track => (
            <article className={styles.track} key={track.track}>
              <div className={styles.trackHeading}>
                <h3>{track.track}</h3>
                <span>{dataReady ? track.solved + " / " + track.total : "—"}</span>
              </div>
              {dataReady && <progress aria-label={track.track + " solved"} max={Math.max(1, track.total)} value={track.solved} />}
              {dataReady && track.next && <Link className={styles.next} href={"/practice/" + track.next.question.id} prefetch={false}>
                <span>{track.next.state === "review" ? "Review" : "Next exercise"}</span>
                {track.next.question.title} <span aria-hidden="true">→</span>
              </Link>}
              {dataReady && !track.next && <p>Track complete. Revisit any exercise to refresh.</p>}
              <Link className={styles.trackLink} href={"/dashboard?track=" + encodeURIComponent(track.track)} prefetch={false}>Browse {track.track}</Link>
            </article>
          ))}
        </section>
      </div>

      <section className={styles.toolSection} aria-labelledby="study-links">
        <div className={styles.sectionHeading}>
          <h2 id="study-links">Keep preparing</h2>
          <Link href="/dashboard" className="secondary">Browse all practice</Link>
        </div>
        <div className={styles.tools}>
          {tools.map(tool => <Link className={styles.tool} key={tool.href} href={tool.href} prefetch={false}>
            <h3>{tool.title} <span aria-hidden="true">↗</span></h3>
            <p>{tool.detail}</p>
          </Link>)}
        </div>
      </section>
    </main>
  );
}
