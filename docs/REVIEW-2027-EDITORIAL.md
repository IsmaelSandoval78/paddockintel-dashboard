# 2027 editorial review — backlog

Ideas and lessons collected during the 2026 season to decide before the 2027 season starts.
Nothing here is approved yet: each item needs a founder decision before it becomes a rule or a
template. Started 2026-12-06 (Abu Dhabi GP race day).

## Formats to build

1. **Stewards' hearings explainer (evergreen guide).** How a stewards' hearing works: who attends
   (driver and team representative), what evidence is used (video, telemetry, team submissions),
   the penalty scale, the 1-hour notice of intention to appeal and the right of review. Searched
   all year; every Feed note about a penalty links to it. Trigger: the Norris last-lap hearing in
   Abu Dhabi 2026 that decided third place in the constructors' championship by one point.
2. **Pre-race "what the numbers say" note, one per race.** Published Saturday night or about 3 hours
   before the start. Conditional data, not a winner pick: pole conversion at the circuit, winning
   strategy by number of stops (FIA pit stop summaries), last year's winner vs grid, title
   permutations. Label descriptive vs predictive (DATA-EXPERT.md). The race result note then states
   "the numbers said X, Y happened" and links back. Founder said on 2026-12-06 it is too early to
   define; revisit here.
3. **DNF note format (agreed 2026-12-06).** At the next retirement, publish the driver's season in
   numbers (unclassified count, streak, rank in the season). Never a cause unless the team or the
   FIA confirms it; never when a crash raises a health question (rule 3d excludes health). Use
   "unclassified" (position_text not numeric) as the count, not the status label, which mixes
   cases. First used: Bottas, Abu Dhabi 2026.

## Rules to decide

4. **Open investigations that move a championship.** In Abu Dhabi the race note carried the Norris
   scenario at 14:34, but competitors published standalone "McLaren risk losing third" stories
   between 14:41 and 15:04 and owned the search. Proposal: extend rule 3c so an open investigation
   whose outcome changes a championship position gets its own note within 5 minutes, with our
   computed scenarios and a clear "under investigation, not decided" line.

## Data and content fixes

5. **Prize money methodology.** The Melbourne and Miami 2026 prize money articles disagree with each
   other ($8–12M vs $3M per position) and the Miami table labels total payments as championship
   positions. Unify on one method (our Liberty Media Q3 analysis plus attributed estimates) and
   correct both articles with visible notes. Scheduled with the 2026 close note on 2026-12-07.
6. **Driver code collisions.** "VER" covers both Max Verstappen and Jean-Éric Vergne in the results
   data. Any per-driver query must use `driver_ref`, never `code`.
7. **Beagle timestamps.** Autosport, Motorsport.com EN, Sky Sports and RaceFans often arrive without
   a usable time, which weakens the "who published first" comparison. Formula1.com was fixed with
   `datePublished` page lookups (scripts/beagle.mjs); extend the same approach.

## Abu Dhabi 2026 benchmarks (for reference)

- FP3 note published 14 minutes before Formula1.com; pole note 19 minutes before; race result note
  at 14:33 UTC, 2 minutes after the flag and 19 minutes before Formula1.com (14:52).
- Lesson from the pole note: precompute milestones (first win, records) so the hook is in the
  headline from the first minute. Done for the race and it worked ("76th F1 victory").
