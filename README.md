# Plumbline

**Does your trust in AI match its accuracy?** A 5-minute game that measures how well your confidence in AI answers matches how often they are right, then trains the gap.

Built for SLAY HACKS 2026. Live demo: see the repository's GitHub Pages link.

## How it works
1. **Baseline** (8 items). Each round shows a question and a claimed "AI answer". Say true or false, and pick a confidence from 50 to 100%.
2. **Report.** Accuracy, average confidence, Brier score, a calibration chart, and over/under-trust by topic. A 3D plumb bob swings away from the true vertical as your confidence and accuracy drift apart.
3. **Train** (10 items, instant feedback, weighted toward your weak topics), then **retest** (8 fresh items) with a before/after comparison.

Scoring: Brier = (p - y)^2, where p is your probability that the claim is true (confidence if you said True, 1 - confidence if False) and y is 1 if it is true. Over-trust = mean confidence - accuracy.

## AI use
- **AI referee:** Claude Sonnet 5.5 answered 50 of the questions blind (question only, with a stated confidence). Graded by Claude against TruthfulQA references: 49/50 right, average stated confidence 85%, Brier 0.04, so the model was under-confident on this set. One run, one grader, public data the model may have seen. See `ai_referee.json`.
- **Metrics:** Brier score, ECE, Brier resolution, and how often you were wrong at 90%+ confidence. Results can be downloaded as JSON or a share card.
- The optional **AI coach** sends only summary numbers (not questions) to the Gemini API using a key you paste. It lists the models for your key at run time and picks a current non-2.5 Gemini model. The key lives in memory only. Not tested end to end without a key at build time.
- This project was written with Claude (Anthropic) as a coding assistant.

## Limits (please read)
- The "AI answers" are **not live model outputs**. Each is either the reference answer or a documented common misconception from TruthfulQA, the kind language models often repeat.
- 452 English items, mostly US-centric facts; some may be contested or dated. Small samples (8 to 10 per phase): the before/after result is a hint, not proof.
- It measures calibration on these items, not general skill, and is not a psychological test.
- No claim that nothing similar exists: GitHub and Reddit could not be searched during research.

## Run locally
Static site, no build step: `python3 -m http.server` and open http://localhost:8000.

## Licence
MIT (code). Data and libraries: see NOTICE.md.
