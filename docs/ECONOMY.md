# Economy & Balance

## Gold Sources
| Source | Base value | Scaling |
|---|---|---|
| Gold Mine (idle) | 2 gold/sec | +2/sec per Mine level, cost x1.35 per level |
| Monster kill | 4 + wave | flat |
| Wave clear bonus | 20 + 5 * wave | flat |
| Boss kill (every 10th wave) | 100 + 10 * wave | flat |

## Monster Scaling
- HP: `10 * 1.18^wave`
- Speed: 30 + wave*0.5 px/s, capped at 90
- Every 10th wave: boss with 10x HP, 2x reward.

## Tower Stats (base)
| Tower | Cost | Damage | Fire rate | Range | Upgrades |
|---|---|---|---|---|---|
| Archer | 50 | 5 | 1.2/s | 110px | dmg x1.5, rate +10%, range +8% per level |
| Mage | 120 | 12 | 0.5/s | 130px | splash 40px, dmg x1.6 per level |

Upgrade cost: `baseCost * 0.8 * 1.5^level`.

## Buttons & Feel
- Buying should always be possible within ~30 seconds of active play.
- The Mine should pay for itself within ~60 seconds after purchase.
- No purchase ever invalidates a previous one (no hard resets without prestige).
