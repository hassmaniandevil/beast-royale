# Beast Royale tactical gameplay pass

## Multi-agent design review
This pass combined four actual model-provider reviews in the same coordinating Codex conversation. Grok Build, Claude Code and Antigravity were asked for read-only design recommendations based on the relevant game code and a game-specific brief; Codex inspected and simulated the existing rules and coordinated implementation.

- **Grok**: the core loop should be path, read, spend, leave. Combat should have meaningful commitment and beast-specific threats, and mutation choices should cost an opportunity rather than collect every upgrade. 
- **Claude**: correct heavy knockback that prevents follow-ups, remove guard self-lockout, reward timing and punishment, differentiate dash signatures and replace reflexive opponents with contextual decisions.
- **Antigravity**: sharpen controls and tactical readability, surface vulnerable opponents and prop interaction, create mid-match reasons to rotate through timed contested POIs.
- **Codex**: the previous game had very passive opening AI and a held-attack dominant strategy. Preserve the BR circle and artwork while building a fair, skillful new combat loop and measuring match pacing.

## Integrated changes
- Five-second opening grace. Variety of bot aggro, context-based signature use, pursuit/retreat, reaction to attack geometry, and balanced early/mid/late aggression.
- Committed basic attacks with species-specific windups, a longer miss recovery, successful-contact advantage, and protection against cancelling strikes with free defensive inputs.
- Tight perfect guard/evade window (0.20s). Negate a direct hit, open an exposed target for 1.3s, and consume that opening on a 30% bonus counter. Arena hazards cannot be parried. Defensive moves follow deliberate steering; static guard can release into an attack after its initial commitment.
- Lower excessive basic shove on heavy beasts; confirmed Riftstalker lunge refunds part of signature cooldown; Ironback resists shove in roll; charging against cover creates a distinct impact. Moonwing decoy no longer locks its own follow-up.
- Five total mutation ranks across three stats, health pickups reserved for meaningful healing, KO supplies appear at the defeated beast rather than granting passive healing.
- Wild Caches announce at 22s and 68s, open at 32s and 78s, and grant healing/ability recovery and essence choices when one beast holds the radius alone for 1.55 seconds. Rival presence contests the capture; candidates are chosen within future safe territory. The map, in-world ring and directional cue communicate the objective.
- Tactical feedback: perfect guard, counter, exposed and whiff effects; concise contextual control hints; opponent mutation indicators; nearby prop highlight and held-object trajectory cue. The existing authored beast art is preserved.

## Validation
The four-round tuning sample finished in 114–161 seconds, with first eliminations in 18–31 seconds and 5–8 survivors at 45 seconds. All 23 shared tests pass across both arenas, including all core battle royale mechanics, animation timing, perfect guards, counter windows, misses, directional dodges, reward drops, and cache contention. Landscape browser checks cover mutation budget, guard, miss feedback and cache announcement.

The final goal is still human playtesting, not merely automated simulation. Public room hosting remains a separate deployment issue.
