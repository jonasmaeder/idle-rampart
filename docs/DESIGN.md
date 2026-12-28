# Idle Rampart — Game Design Document

## Pitch
An idle/incremental RPG with tower defense aspects. Monsters march down a winding
road toward your keep. You place towers, level them up, and collect gold forever —
even while the game is closed. The loop never stops; waves keep coming, gold keeps
flowing, and every idle hour makes you stronger.

## Core Loop
1. **Waves** of monsters spawn automatically every 12 seconds and follow the road.
2. **Towers** shoot monsters. Kills award gold and XP.
3. **Gold** buys new towers, tower upgrades, and keep upgrades.
4. **Idle income**: your Gold Mine produces gold every second, scaled by upgrades.
5. If monsters reach the keep you **lose a heart**. At zero hearts the wave resets
   but nothing is lost — it is always safe to walk away.

## Progression Pillars
- **Tower upgrades**: each tower has damage, range, and attack speed levels.
- **Keep upgrades**: gold income, max hearts, and wave reward multipliers.
- **Prestige (planned)**: reset the keep for permanent multipliers.

## Session Feel
- First 5 minutes: place an Archer Tower, survive wave 3, buy your first idle income.
- 30 minutes: a full wall of upgraded towers, boss waves every 10th wave.
- Overnight: come back to a pile of gold, upgrade, and clear harder waves.

## Non-Goals (v1)
- No persistent accounts or server. LocalStorage save only.
- No mobile-specific layout (keyboard not required; mouse only).
