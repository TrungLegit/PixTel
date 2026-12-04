import { createFrame, clearFrame, createFx, PAL } from "./pixelfx/core/index.js";
import { textWidth } from "./pixelfx/core/font.js";
import { FxAtlas, type BakedAtlas, type BakeOptions } from "./fxAtlas";
import type { PixelfxFrame, PixelfxInstance, PixelfxModule } from "./pixelfxTypes";
import {
  getGfxSettings,
  onGfxSettingsChange,
  type GfxSettings,
  type QualityTier,
} from "../data/gfxSettings";
import {
  VFX_CUES,
  VFX_PRIORITY,
  getEffectiveVfxBudget,
  type VfxCueSpec,
  type VfxPriority,
  type VfxQualityBudget,
  type VfxSpawnSource,
} from "../data/vfxCues";
import type { JuiceController } from "./juiceController";
import { vnCanvasFont } from "./vnCanvasFont";

// Custom PIXTEL pixelfx effects
import * as colorWaveMod from "./pixelfx/fx/pixtel/color-wave.js";
import * as prismBeamMod from "./pixelfx/fx/pixtel/prism-beam.js";
import * as prismStormMod from "./pixelfx/fx/pixtel/prism-storm.js";
import * as chromaVortexMod from "./pixelfx/fx/pixtel/chroma-vortex.js";
import * as frameSkipMod from "./pixelfx/fx/pixtel/frame-skip.js";
import * as compileTurretMod from "./pixelfx/fx/pixtel/compile-turret.js";
import * as bossTelegraphMod from "./pixelfx/fx/pixtel/boss-telegraph.js";
import * as overdriveAuraMod from "./pixelfx/fx/pixtel/overdrive-aura.js";
import * as rarityAuraMod from "./pixelfx/fx/pixtel/rarity-aura.js";
import * as sonicWaveMod from "./pixelfx/fx/pixtel/sonic-wave.js";
import * as leafStormMod from "./pixelfx/fx/pixtel/leaf-storm.js";
import * as rainbowBurstMod from "./pixelfx/fx/pixtel/rainbow-burst.js";
import * as hexShieldMod from "./pixelfx/fx/pixtel/hex-shield.js";
import * as setAuraMod from "./pixelfx/fx/pixtel/set-aura.js";
import * as cursedAuraMod from "./pixelfx/fx/pixtel/cursed-aura.js";
import * as eclipseReapMod from "./pixelfx/fx/pixtel/eclipse-reap.js";
import * as emberNovaMod from "./pixelfx/fx/pixtel/ember-nova.js";
import * as bleedSlashMod from "./pixelfx/fx/pixtel/bleed-slash.js";
import * as b1ItemRefractLanceMod from "./pixelfx/fx/pixtel/b1_item_refract_lance.js";
import * as b1ItemTempestAstrolabeMod from "./pixelfx/fx/pixtel/b1_item_tempest_astrolabe.js";
import * as b1ItemChronoDisruptorMod from "./pixelfx/fx/pixtel/b1_item_chrono_disruptor.js";
import * as b1ItemCrimsonWardMod from "./pixelfx/fx/pixtel/b1_item_crimson_ward.js";
import * as b1MobZephyrMothMod from "./pixelfx/fx/pixtel/b1_mob_zephyr_moth.js";
import * as b1MobPrismArachnidMod from "./pixelfx/fx/pixtel/b1_mob_prism_arachnid.js";
import * as b1MobAmberCrucibleMod from "./pixelfx/fx/pixtel/b1_mob_amber_crucible.js";
import * as b1MobChronoArbiterMod from "./pixelfx/fx/pixtel/b1_mob_chrono_arbiter.js";

// Melee & Combat pixelfx
import * as swordSlashMod from "./pixelfx/fx/melee/sword-slash.js";
import * as doubleSlashMod from "./pixelfx/fx/melee/double-slash.js";
import * as heavyCleaveMod from "./pixelfx/fx/melee/heavy-cleave.js";
import * as thrustMod from "./pixelfx/fx/melee/thrust.js";
import * as spinSlashMod from "./pixelfx/fx/melee/spin-slash.js";
import * as daggerFlurryMod from "./pixelfx/fx/melee/dagger-flurry.js";
import * as shieldBlockMod from "./pixelfx/fx/impacts/shield-block.js";
import * as hitSparkMod from "./pixelfx/fx/impacts/hit-spark.js";
import * as critHitMod from "./pixelfx/fx/impacts/crit-hit.js";
import * as parryMod from "./pixelfx/fx/impacts/parry.js";
import * as bulletImpactMod from "./pixelfx/fx/impacts/bullet-impact.js";
import * as groundSlamMod from "./pixelfx/fx/impacts/ground-slam.js";
import * as smallExplosionMod from "./pixelfx/fx/explosions/small-explosion.js";
import * as plasmaExplosionMod from "./pixelfx/fx/explosions/plasma-explosion.js";
import * as dirtExplosionMod from "./pixelfx/fx/explosions/dirt-explosion.js";
import * as frostNovaMod from "./pixelfx/fx/ice/frost-nova.js";
import * as iceShatterMod from "./pixelfx/fx/ice/ice-shatter.js";
import * as iceLanceMod from "./pixelfx/fx/ice/ice-lance.js";
import * as fireballMod from "./pixelfx/fx/fire/fireball.js";
import * as poisonCloudMod from "./pixelfx/fx/nature/poison-cloud.js";
import * as acidSplashMod from "./pixelfx/fx/nature/acid-splash.js";
import * as thornsMod from "./pixelfx/fx/nature/thorns.js";
import * as starFallMod from "./pixelfx/fx/arcane/star-fall.js";
import * as glitchMod from "./pixelfx/fx/scifi/glitch.js";
import * as hologramMod from "./pixelfx/fx/scifi/hologram.js";
import * as teleporterPadMod from "./pixelfx/fx/scifi/teleporter-pad.js";
import * as hasteMod from "./pixelfx/fx/status/haste.js";
import * as plasmaShotMod from "./pixelfx/fx/projectiles/plasma-shot.js";
import * as laserBoltMod from "./pixelfx/fx/projectiles/laser-bolt.js";
import * as bulletTracerMod from "./pixelfx/fx/projectiles/bullet-tracer.js";
import * as energyDiscMod from "./pixelfx/fx/projectiles/energy-disc.js";
import * as muzzlePistolMod from "./pixelfx/fx/projectiles/muzzle-pistol.js";
import * as muzzleSmgMod from "./pixelfx/fx/projectiles/muzzle-smg.js";
import * as spawnPortalMod from "./pixelfx/fx/spawn/spawn-portal.js";
import * as disintegrateMod from "./pixelfx/fx/spawn/disintegrate.js";
import * as poofMod from "./pixelfx/fx/spawn/poof.js";
import * as healAoeMod from "./pixelfx/fx/holy/heal-aoe.js";
import * as healMod from "./pixelfx/fx/holy/heal.js";
import * as holyPillarMod from "./pixelfx/fx/holy/holy-pillar.js";
import * as smiteMod from "./pixelfx/fx/holy/smite.js";
import * as zapHitMod from "./pixelfx/fx/lightning/zap-hit.js";
import * as xpOrbMod from "./pixelfx/fx/pickups/xp-orb.js";
import * as collectBurstMod from "./pixelfx/fx/pickups/collect-burst.js";
import * as lootBeamMod from "./pixelfx/fx/pickups/loot-beam.js";
import * as chestOpenMod from "./pixelfx/fx/pickups/chest-open.js";
import * as coinSpinMod from "./pixelfx/fx/pickups/coin-spin.js";
import * as crystalShardMod from "./pixelfx/fx/pickups/crystal-shard.js";
import * as levelUpMod from "./pixelfx/fx/ui/level-up.js";

export const PIXELFX_MODS: Record<string, PixelfxModule> = {
  "pixtel/color-wave": colorWaveMod,
  "pixtel/prism-beam": prismBeamMod,
  "pixtel/prism-storm": prismStormMod,
  "pixtel/chroma-vortex": chromaVortexMod,
  "pixtel/frame-skip": frameSkipMod,
  "pixtel/compile-turret": compileTurretMod,
  "pixtel/boss-telegraph": bossTelegraphMod,
  "pixtel/overdrive-aura": overdriveAuraMod,
  "pixtel/rarity-aura": rarityAuraMod,
  "pixtel/sonic-wave": sonicWaveMod,
  "pixtel/leaf-storm": leafStormMod,
  "pixtel/rainbow-burst": rainbowBurstMod,
  "pixtel/hex-shield": hexShieldMod,
  "pixtel/set-aura": setAuraMod,
  "pixtel/cursed-aura": cursedAuraMod,
  "pixtel/eclipse-reap": eclipseReapMod,
  "pixtel/ember-nova": emberNovaMod,
  "pixtel/bleed-slash": bleedSlashMod,
  "pixtel/b1_item_refract_lance": b1ItemRefractLanceMod,
  "pixtel/b1_item_tempest_astrolabe": b1ItemTempestAstrolabeMod,
  "pixtel/b1_item_chrono_disruptor": b1ItemChronoDisruptorMod,
  "pixtel/b1_item_crimson_ward": b1ItemCrimsonWardMod,
  "pixtel/b1_mob_zephyr_moth": b1MobZephyrMothMod,
  "pixtel/b1_mob_prism_arachnid": b1MobPrismArachnidMod,
  "pixtel/b1_mob_amber_crucible": b1MobAmberCrucibleMod,
  "pixtel/b1_mob_chrono_arbiter": b1MobChronoArbiterMod,
  "melee/sword-slash": swordSlashMod,
  "melee/double-slash": doubleSlashMod,
  "melee/heavy-cleave": heavyCleaveMod,
  "melee/thrust": thrustMod,
  "melee/spin-slash": spinSlashMod,
  "melee/dagger-flurry": daggerFlurryMod,
  "impacts/shield-block": shieldBlockMod,
  "impacts/hit-spark": hitSparkMod,
  "impacts/crit-hit": critHitMod,
  "impacts/parry": parryMod,
  "impacts/bullet-impact": bulletImpactMod,
  "impacts/ground-slam": groundSlamMod,
  "explosions/small-explosion": smallExplosionMod,
  "explosions/plasma-explosion": plasmaExplosionMod,
  "explosions/dirt-explosion": dirtExplosionMod,
  "ice/frost-nova": frostNovaMod,
  "ice/ice-shatter": iceShatterMod,
  "ice/ice-lance": iceLanceMod,
  "fire/fireball": fireballMod,
  "nature/poison-cloud": poisonCloudMod,
  "nature/acid-splash": acidSplashMod,
  "nature/thorns": thornsMod,
  "arcane/star-fall": starFallMod,
  "scifi/glitch": glitchMod,
  "scifi/hologram": hologramMod,
  "scifi/teleporter-pad": teleporterPadMod,
  "status/haste": hasteMod,
  "projectiles/plasma-shot": plasmaShotMod,
  "projectiles/laser-bolt": laserBoltMod,
  "projectiles/bullet-tracer": bulletTracerMod,
  "projectiles/energy-disc": energyDiscMod,
  "projectiles/muzzle-pistol": muzzlePistolMod,
  "projectiles/muzzle-smg": muzzleSmgMod,
  "spawn/spawn-portal": spawnPortalMod,
  "spawn/disintegrate": disintegrateMod,
  "spawn/poof": poofMod,
  "holy/heal-aoe": healAoeMod,
  "holy/heal": healMod,
  "holy/holy-pillar": holyPillarMod,
  "holy/smite": smiteMod,
  "lightning/zap-hit": zapHitMod,
  "pickups/xp-orb": xpOrbMod,
  "pickups/collect-burst": collectBurstMod,
  "pickups/loot-beam": lootBeamMod,
  "pickups/chest-open": chestOpenMod,
  "pickups/coin-spin": coinSpinMod,
  "pickups/crystal-shard": crystalShardMod,
  "ui/level-up": levelUpMod,
};

const PIVOT_OFFSETS: Record<string, [number, number]> = {
  "melee/sword-slash": [0, -26],
  "melee/double-slash": [0, -24],
  "melee/heavy-cleave": [0, 0],
  "melee/thrust": [0, -22],
  "melee/dagger-flurry": [10, -24],
  "impacts/shield-block": [0, -8],
  "melee/spin-slash": [0, -17],
  "ui/level-up": [0, -16],
  "scifi/glitch": [0, -8],
  "spawn/disintegrate": [0, -8],
  "status/haste": [0, -8],
  "pixtel/hex-shield": [0, 0],
};

export const ATLAS_PRESETS: Record<string, { mod: PixelfxModule; opts: BakeOptions }> = {
  // Combat impacts & explosions
  "hit-fire": { mod: hitSparkMod, opts: { options: { palette: PAL.fire, height: 6 }, fps: 22, downscale: 0.65 } },
  "hit-ice": { mod: hitSparkMod, opts: { options: { palette: PAL.ice, height: 6 }, fps: 22, downscale: 0.65 } },
  "hit-poison": { mod: hitSparkMod, opts: { options: { palette: PAL.poison, height: 6 }, fps: 22, downscale: 0.65 } },
  "hit-cyan": { mod: hitSparkMod, opts: { options: { palette: PAL.cyber, height: 6 }, fps: 22, downscale: 0.65 } },
  "hit-gold": { mod: hitSparkMod, opts: { options: { palette: PAL.gold, height: 6 }, fps: 22, downscale: 0.65 } },
  "crit-gold": { mod: critHitMod, opts: { options: { palette: PAL.volt, height: 8 }, fps: 22, downscale: 0.52 } },
  "mine-hit": { mod: bulletImpactMod, opts: { options: { palette: PAL.gold }, fps: 20, maxDuration: 0.7, downscale: 0.55 } },
  "mine-break": { mod: dirtExplosionMod, opts: { options: { palette: PAL.stone }, fps: 18, maxDuration: 1.0, downscale: 0.45 } },
  "explode-fire": { mod: smallExplosionMod, opts: { options: { palette: PAL.fire, size: 0.55 }, fps: 16, maxDuration: 1.2, downscale: 0.6 } },
  "explode-plasma": { mod: plasmaExplosionMod, opts: { options: { palette: PAL.cyber, accent: PAL.arcane }, fps: 18, maxDuration: 1.0, downscale: 0.5 } },
  "explode-void": { mod: plasmaExplosionMod, opts: { options: { palette: PAL.shadow, accent: PAL.neon }, fps: 18, maxDuration: 1.0, downscale: 0.5 } },
  "ice-nova": { mod: frostNovaMod, opts: { options: { palette: PAL.ice, reach: 50 }, fps: 16, maxDuration: 1.4, downscale: 0.5 } },
  "ice-shatter": { mod: iceShatterMod, opts: { options: { palette: PAL.ice }, fps: 18, maxDuration: 1.1, downscale: 0.5 } },
  "acid-splash": { mod: acidSplashMod, opts: { options: { palette: PAL.poison }, fps: 18, maxDuration: 1.1, downscale: 0.52 } },
  "poison-cloud": { mod: poisonCloudMod, opts: { options: { palette: PAL.poison, spread: 36 }, fps: 14, maxDuration: 1.4, downscale: 0.5 } },
  "portal-void": { mod: spawnPortalMod, opts: { options: { palette: PAL.arcane, width: 15 }, fps: 16, maxDuration: 1.5, downscale: 0.6 } },
  "death-poof": { mod: poofMod, opts: { options: { palette: PAL.smoke, stars: PAL.cyber }, fps: 18, maxDuration: 0.85, downscale: 0.5 } },
  "collect-burst": { mod: collectBurstMod, opts: { options: { palette: PAL.cyber }, fps: 20, maxDuration: 0.65, downscale: 0.48 } },
  "collect-burst-rare": { mod: collectBurstMod, opts: { options: { palette: PAL.water }, fps: 20, maxDuration: 0.72, downscale: 0.56 } },
  "collect-burst-epic": { mod: collectBurstMod, opts: { options: { palette: PAL.arcane }, fps: 20, maxDuration: 0.78, downscale: 0.62 } },
  "collect-burst-legendary": { mod: collectBurstMod, opts: { options: { palette: PAL.volt }, fps: 22, maxDuration: 0.88, downscale: 0.72 } },
  "zap-hit": { mod: zapHitMod, opts: { options: { palette: PAL.cyber }, fps: 22, maxDuration: 0.6, downscale: 0.52 } },
  "heal-burst": { mod: healMod, opts: { options: { palette: PAL.heal }, fps: 18, maxDuration: 0.9, downscale: 0.55 } },
  "heal-aoe": { mod: healAoeMod, opts: { options: { palette: PAL.heal, reach: 44 }, fps: 16, maxDuration: 1.2, downscale: 0.52 } },
  "ground-slam": { mod: groundSlamMod, opts: { options: { palette: PAL.blood, reach: 56 }, fps: 16, maxDuration: 1.2, downscale: 0.52 } },
  "ground-slam-nature": { mod: groundSlamMod, opts: { options: { palette: PAL.poison, reach: 52 }, fps: 16, maxDuration: 1.15, downscale: 0.52 } },
  "ground-slam-fire": { mod: groundSlamMod, opts: { options: { palette: PAL.fire, reach: 58 }, fps: 16, maxDuration: 1.2, downscale: 0.52 } },
  "ground-slam-void": { mod: groundSlamMod, opts: { options: { palette: PAL.shadow, reach: 52 }, fps: 16, maxDuration: 1.15, downscale: 0.52 } },
  "dirt-puff": { mod: dirtExplosionMod, opts: { options: { palette: PAL.stone, fire: PAL.poison }, fps: 18, maxDuration: 0.72, downscale: 0.34 } },
  "parry-cyan": { mod: parryMod, opts: { options: { palette: PAL.ice, height: 18 }, fps: 22, maxDuration: 0.65, downscale: 0.52 } },
  "parry-poison": { mod: parryMod, opts: { options: { palette: PAL.poison, height: 16 }, fps: 22, maxDuration: 0.65, downscale: 0.48 } },
  "muzzle-poison": { mod: muzzleSmgMod, opts: { options: { palette: PAL.poison, height: 6 }, fps: 22, maxDuration: 0.32, downscale: 0.48 } },
  "muzzle-fire": { mod: muzzlePistolMod, opts: { options: { palette: PAL.fire, height: 6 }, fps: 22, maxDuration: 0.32, downscale: 0.48 } },
  "muzzle-void": { mod: muzzlePistolMod, opts: { options: { palette: PAL.neon, height: 6 }, fps: 22, maxDuration: 0.32, downscale: 0.48 } },
  "proj-emerald": { mod: fireballMod, opts: { options: { palette: PAL.heal, radius: 5 }, fps: 18, downscale: 0.54 } },
  "boss-thorns": { mod: thornsMod, opts: { options: { palette: PAL.poison, glow: PAL.neon, count: 5 }, fps: 16, maxDuration: 1.2, downscale: 0.52 } },
  "boss-starfall": { mod: starFallMod, opts: { options: { palette: PAL.candy }, fps: 16, maxDuration: 1.4, downscale: 0.6 } },
  "boss-smite": { mod: smiteMod, opts: { options: { palette: PAL.neon }, fps: 16, maxDuration: 1.1, downscale: 0.52 } },
  "waypoint-pillar": { mod: holyPillarMod, opts: { options: { palette: PAL.cyber }, fps: 16, maxDuration: 1.4, downscale: 0.55 } },
  "waypoint-pad": { mod: teleporterPadMod, opts: { options: { palette: PAL.cyber }, fps: 14, downscale: 0.5 } },
  "chest-open": { mod: chestOpenMod, opts: { options: { palette: PAL.gold }, fps: 16, maxDuration: 1.6, downscale: 0.55 } },
  "forge-sparks": { mod: parryMod, opts: { options: { palette: PAL.gold }, fps: 22, downscale: 0.55 } },

  // Rarity Loot Beams & High-Rarity Auras (pixelfx pickups/loot-beam & pixtel/rarity-aura!)
  "beam-common": { mod: lootBeamMod, opts: { options: { palette: PAL.metal }, fps: 14, downscale: 0.36 } },
  "beam-uncommon": { mod: lootBeamMod, opts: { options: { palette: PAL.heal }, fps: 14, downscale: 0.42 } },
  "beam-rare": { mod: lootBeamMod, opts: { options: { palette: PAL.water }, fps: 14, downscale: 0.48 } },
  "beam-epic": { mod: lootBeamMod, opts: { options: { palette: PAL.arcane }, fps: 14, downscale: 0.54 } },
  "beam-cursed": { mod: lootBeamMod, opts: { options: { palette: PAL.blood }, fps: 16, downscale: 0.56 } },
  "beam-legendary": { mod: lootBeamMod, opts: { options: { palette: PAL.volt }, fps: 16, downscale: 0.62 } },
  "item-aura-rare": { mod: rarityAuraMod, opts: { options: { palette: PAL.water, tier: 3, radius: 13, seed: 31 }, fps: 16, downscale: 0.72 } },
  "item-aura-epic": { mod: rarityAuraMod, opts: { options: { palette: PAL.arcane, tier: 4, radius: 14, seed: 47 }, fps: 18, downscale: 0.78 } },
  "item-aura-cursed": { mod: cursedAuraMod, opts: { options: { palette: PAL.blood, radius: 15, seed: 66 }, fps: 18, downscale: 0.8 } },
  "item-aura-legendary": { mod: rarityAuraMod, opts: { options: { palette: PAL.volt, tier: 5, radius: 15, seed: 73 }, fps: 20, downscale: 0.85 } },

  // Bespoke v3.1.1 Core-16 Passive VFX Presets
  "starfall-aoe": { mod: starFallMod, opts: { options: { palette: PAL.volt }, fps: 20, maxDuration: 1.2, downscale: 0.72 } },
  "eclipse-reap": { mod: eclipseReapMod, opts: { fps: 22, maxDuration: 0.55, downscale: 0.78 } },
  "ember-nova": { mod: emberNovaMod, opts: { options: { palette: PAL.fire }, fps: 20, maxDuration: 0.65, downscale: 0.82 } },
  "bleed-slash": { mod: bleedSlashMod, opts: { fps: 22, maxDuration: 0.45, downscale: 0.72 } },
  "thorns-burst": { mod: thornsMod, opts: { options: { palette: PAL.poison, glow: PAL.heal, count: 6 }, fps: 18, maxDuration: 1.0, downscale: 0.58 } },
  "eclipse-slow": { mod: frostNovaMod, opts: { options: { palette: PAL.shadow, reach: 64 }, fps: 18, maxDuration: 1.2, downscale: 0.68 } },
  "blood-shield": { mod: hexShieldMod, opts: { options: { palette: PAL.blood }, fps: 18, maxDuration: 0.9, downscale: 0.64 } },
  "undying-aegis": { mod: holyPillarMod, opts: { options: { palette: PAL.volt }, fps: 18, maxDuration: 1.3, downscale: 0.7 } },
  "mirage-smoke": { mod: poofMod, opts: { options: { palette: PAL.arcane, stars: PAL.cyber }, fps: 20, maxDuration: 0.8, downscale: 0.68 } },

  // Looping projectiles & pickups
  "proj-fireball": { mod: fireballMod, opts: { options: { palette: PAL.fire, radius: 5 }, fps: 18, downscale: 0.52 } },
  "proj-icelance": { mod: iceLanceMod, opts: { options: { palette: PAL.ice, length: 24 }, fps: 18, downscale: 0.52 } },
  "proj-poison": { mod: plasmaShotMod, opts: { options: { palette: PAL.poison, size: 4 }, fps: 18, downscale: 0.52 } },
  "proj-void": { mod: plasmaShotMod, opts: { options: { palette: PAL.neon, size: 4 }, fps: 18, downscale: 0.48 } },
  "proj-amber": { mod: plasmaShotMod, opts: { options: { palette: PAL.volt, size: 4 }, fps: 18, downscale: 0.48 } },
  "proj-laser": { mod: laserBoltMod, opts: { options: { palette: PAL.cyber, length: 26 }, fps: 20, downscale: 0.52 } },
  "proj-bullet": { mod: bulletTracerMod, opts: { options: { palette: PAL.gold, length: 24 }, fps: 20, downscale: 0.48 } },
  "proj-shuriken": { mod: energyDiscMod, opts: { options: { palette: PAL.cyber, size: 5, teeth: 4 }, fps: 20, downscale: 0.52 } },
  "coin-spin": { mod: coinSpinMod, opts: { options: { palette: PAL.gold }, fps: 14, downscale: 0.35 } },
  "crystal-shard": { mod: crystalShardMod, opts: { options: { palette: PAL.cyber }, fps: 14, downscale: 0.38 } },
  "xp-orb": { mod: xpOrbMod, opts: { options: { palette: PAL.cyber }, fps: 14, downscale: 0.4 } },
  "muzzle-pistol": { mod: muzzlePistolMod, opts: { options: { palette: PAL.cyber, height: 6 }, fps: 22, maxDuration: 0.32, downscale: 0.52 } },
  "muzzle-smg": { mod: muzzleSmgMod, opts: { options: { palette: PAL.heal, height: 6 }, fps: 22, maxDuration: 0.36, downscale: 0.52 } },
};

const MAP_WARMUP_PRESETS: Record<string, readonly string[]> = {
  town: [
    "hit-cyan",
    "crit-gold",
    "waypoint-pad",
    "waypoint-pillar",
    "forge-sparks",
    "chest-open",
    "collect-burst",
    "coin-spin",
    "crystal-shard",
    "portal-void",
  ],
  meadow: [
    "hit-poison",
    "parry-poison",
    "muzzle-poison",
    "proj-poison",
    "proj-emerald",
    "acid-splash",
    "poison-cloud",
    "ground-slam-nature",
    "boss-thorns",
    "heal-burst",
  ],
  quartz: [
    "hit-ice",
    "ice-nova",
    "ice-shatter",
    "proj-icelance",
    "proj-laser",
    "zap-hit",
    "parry-cyan",
    "ground-slam",
  ],
  amber: [
    "hit-fire",
    "explode-fire",
    "proj-fireball",
    "proj-amber",
    "muzzle-fire",
    "ground-slam-fire",
    "mine-hit",
    "mine-break",
  ],
  ruins: [
    "explode-void",
    "explode-plasma",
    "proj-void",
    "muzzle-void",
    "boss-smite",
    "boss-starfall",
    "ground-slam-void",
    "zap-hit",
  ],
  marsh: ["hit-poison", "acid-splash", "poison-cloud", "proj-poison", "ground-slam-nature", "boss-thorns"],
  beach: ["hit-cyan", "hit-ice", "zap-hit", "proj-icelance", "collect-burst-rare", "heal-burst"],
  ice_cave: ["hit-ice", "ice-nova", "ice-shatter", "proj-icelance", "ground-slam", "parry-cyan"],
  volcano: ["hit-fire", "explode-fire", "ground-slam-fire", "proj-fireball", "muzzle-fire", "ember-nova"],
};

export interface LiveFxEntry {
  modId: string;
  fx: PixelfxInstance;
  x: number;
  y: number;
  angle: number;
  flip: boolean;
  pivot: [number, number];
  priority: number;
  follow: { x: number; y: number } | null;
  offsetX: number;
  offsetY: number;
  durationScale: number;
  age: number;
  maxLife: number | null;
  isRemoteAlly?: boolean;
  isTelegraph?: boolean;
}

interface LiveFxSlot extends LiveFxEntry {
  slotIdx: number;
  active: boolean;
  importance: number;
  layerFilter: "back" | "front" | null;
}

export interface PooledFxSlot {
  active: boolean;
  atlas: BakedAtlas | null;
  x: number;
  y: number;
  angle: number;
  flip: boolean;
  t: number;
  speed: number;
  alpha: number;
  layer: "back" | "front";
  follow: { x: number; y: number } | null;
  offsetX: number;
  offsetY: number;
  scale: number;
  priority: number;
  isRemoteAlly: boolean;
}

interface FloatingTextSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  outline: string;
  alpha: number;
  crit: boolean;
  reaction: boolean;
  isRemoteAlly: boolean;
  life: number;
  maxLife: number;
}

interface PixelDotSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface SpawnLiveOptions {
  x?: number;
  y?: number;
  angle?: number;
  flip?: boolean;
  options?: Record<string, unknown>;
  priority?: number;
  normalizedPriority?: VfxPriority;
  follow?: { x: number; y: number } | null;
  offsetX?: number;
  offsetY?: number;
  pivot?: [number, number] | null;
  durationScale?: number;
  startTime?: number;
  maxLife?: number | null;
  isRemoteAlly?: boolean;
  source?: VfxSpawnSource;
  layerFilter?: "back" | "front" | null;
}

export interface SpawnPooledOptions {
  x?: number;
  y?: number;
  angle?: number;
  flip?: boolean;
  speed?: number;
  alpha?: number;
  layer?: "back" | "front";
  follow?: { x: number; y: number } | null;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  priority?: number;
  isRemoteAlly?: boolean;
  source?: VfxSpawnSource;
}

export interface SpawnDamageTextOptions {
  crit?: boolean;
  reaction?: boolean;
  color?: string;
  outline?: string;
  alpha?: number;
  isRemoteAlly?: boolean;
}

export interface SpawnCueOptions {
  x?: number;
  y?: number;
  angle?: number;
  flip?: boolean;
  scale?: number;
  radius?: number;
  halfCone?: number;
  length?: number;
  halfWidth?: number;
  maxLife?: number;
  palette?: readonly string[];
  follow?: { x: number; y: number } | null;
  offsetX?: number;
  offsetY?: number;
  isRemoteAlly?: boolean;
  source?: VfxSpawnSource;
  options?: Record<string, unknown>;
  juiceController?: JuiceController;
  targetId?: number | string;
  coopConnected?: boolean;
}

export interface VfxManagerStats {
  qualityTier: QualityTier;
  budget: VfxQualityBudget;
  liveCount: number;
  telegraphCount: number;
  pooledCount: number;
  dotCount: number;
  textCount: number;
  allyLiveCount: number;
  allyPooledCount: number;
  culledByBudget: number;
  lighterSkipped: number;
  bakedAtlasCount: number;
  warmedMaps: string[];
}

const MAX_LIVE_SLOTS = 64; // Ring freelist backing up to 26 active live FX without identity collision
const MAX_TELEGRAPH_SLOTS = 24;
const MAX_POOLED_FX = 200;
const MAX_TEXTS = 64;
const MAX_DOTS = 180;
const CULL_MARGIN = 96;

function dummyPixelfxInstance(): PixelfxInstance {
  return {
    meta: {},
    options: {},
    t: 0,
    update: () => {},
    draw: () => {},
    stop: () => {},
    done: () => true,
  };
}

function makeEmptyLiveSlot(slotIdx: number, isTelegraph: boolean): LiveFxSlot {
  return {
    slotIdx,
    active: false,
    importance: 55,
    layerFilter: null,
    modId: "",
    fx: dummyPixelfxInstance(),
    x: 0,
    y: 0,
    angle: 0,
    flip: false,
    pivot: [0, 0],
    priority: isTelegraph ? 0 : 1,
    follow: null,
    offsetX: 0,
    offsetY: 0,
    durationScale: 1,
    age: 0,
    maxLife: null,
    isRemoteAlly: false,
    isTelegraph,
  };
}

function swapPopAt<T>(arr: T[], idx: number): void {
  const last = arr.length - 1;
  if (idx !== last) {
    arr[idx] = arr[last];
  }
  arr.length = last;
}

/**
 * Viewport-culled, 0-GC fixed-slot pooled pixelfx VFX Manager for Open-World 60 FPS gameplay.
 * Separates a protected 24-slot P0 `telegraphPool` from general `livePool` and enforces
 * dynamic QualityTier, Reduced Motion, Reduced Flash, and Co-op Ally budgets.
 */
export class VfxManager {
  readonly w: number;
  readonly h: number;
  readonly atlas = new FxAtlas();
  private frameBack: PixelfxFrame;
  private frameFront: PixelfxFrame;

  private colorCanvas: HTMLCanvasElement;
  private colorCtx: CanvasRenderingContext2D;
  private colorImg: ImageData;
  private colorU32: Uint32Array;

  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightImg: ImageData;
  private lightU32: Uint32Array;

  // Fixed pre-allocated slot pools (0-GC update/draw/evict)
  private liveSlotPool: LiveFxSlot[];
  private freeLiveRing: Int16Array;
  private freeLiveHead = 0;
  private freeLiveTail = 0;
  private freeLiveCount = MAX_LIVE_SLOTS;
  private livePool: LiveFxSlot[] = [];

  private telegraphSlotPool: LiveFxSlot[];
  private freeTelegraphRing: Int16Array;
  private freeTelegraphHead = 0;
  private freeTelegraphTail = 0;
  private freeTelegraphCount = MAX_TELEGRAPH_SLOTS;
  private telegraphPool: LiveFxSlot[] = [];

  private pooledFx: PooledFxSlot[];
  private textPool: FloatingTextSlot[];
  private dotPool: PixelDotSlot[];

  private qualityTier: QualityTier;
  private reducedFlash: boolean;
  private reducedMotion: boolean;
  private budget: VfxQualityBudget;
  private unsubscribeSettings: (() => void) | null = null;

  private culledByBudget = 0;
  private lighterSkipped = 0;
  private frameLighterCount = 0;
  private warmedMaps = new Set<string>();

  private readonly _tmpPivot = { x: 0, y: 0 };
  private readonly _emptyOpts: Record<string, unknown> = {};

  constructor(width = 480, height = 270) {
    this.w = width;
    this.h = height;
    this.frameBack = createFrame(width, height, 0, 0);
    this.frameFront = createFrame(width, height, 0, 0);

    this.colorCanvas = document.createElement("canvas");
    this.colorCanvas.width = width;
    this.colorCanvas.height = height;
    this.colorCtx = this.colorCanvas.getContext("2d")!;
    this.colorCtx.imageSmoothingEnabled = false;
    this.colorImg = this.colorCtx.createImageData(width, height);
    this.colorU32 = new Uint32Array(this.colorImg.data.buffer);

    this.lightCanvas = document.createElement("canvas");
    this.lightCanvas.width = width;
    this.lightCanvas.height = height;
    this.lightCtx = this.lightCanvas.getContext("2d")!;
    this.lightCtx.imageSmoothingEnabled = false;
    this.lightImg = this.lightCtx.createImageData(width, height);
    this.lightU32 = new Uint32Array(this.lightImg.data.buffer);

    this.liveSlotPool = Array.from({ length: MAX_LIVE_SLOTS }, (_, i) => makeEmptyLiveSlot(i, false));
    this.freeLiveRing = new Int16Array(MAX_LIVE_SLOTS);
    for (let i = 0; i < MAX_LIVE_SLOTS; i++) this.freeLiveRing[i] = i;

    this.telegraphSlotPool = Array.from({ length: MAX_TELEGRAPH_SLOTS }, (_, i) => makeEmptyLiveSlot(i, true));
    this.freeTelegraphRing = new Int16Array(MAX_TELEGRAPH_SLOTS);
    for (let i = 0; i < MAX_TELEGRAPH_SLOTS; i++) this.freeTelegraphRing[i] = i;

    this.pooledFx = Array.from({ length: MAX_POOLED_FX }, () => ({
      active: false,
      atlas: null,
      x: 0,
      y: 0,
      angle: 0,
      flip: false,
      t: 0,
      speed: 1,
      alpha: 1,
      layer: "front",
      follow: null,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      priority: 2,
      isRemoteAlly: false,
    }));

    this.textPool = Array.from({ length: MAX_TEXTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      text: "",
      color: "#ffffff",
      outline: "#100c18",
      alpha: 1,
      crit: false,
      reaction: false,
      isRemoteAlly: false,
      life: 0,
      maxLife: 0.7,
    }));

    this.dotPool = Array.from({ length: MAX_DOTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: "#ffffff",
      size: 1,
      life: 0,
      maxLife: 0.3,
    }));

    const initial = getGfxSettings();
    this.qualityTier = initial.quality;
    this.reducedFlash = initial.reducedFlashEnabled;
    this.reducedMotion = initial.reducedMotion;
    this.budget = getEffectiveVfxBudget(this.qualityTier, this.reducedMotion, this.reducedFlash);

    this.unsubscribeSettings = onGfxSettingsChange((next) => {
      this.applyGfxSettings(next);
    });
  }

  /** Synchronizes quality tier and accessibility caps from a `GfxSettings` snapshot. */
  applyGfxSettings(settings: Readonly<GfxSettings>): void {
    this.qualityTier = settings.quality;
    this.reducedFlash = settings.reducedFlashEnabled;
    this.reducedMotion = settings.reducedMotion;
    this.budget = getEffectiveVfxBudget(this.qualityTier, this.reducedMotion, this.reducedFlash);
    this._enforceActiveBudgets();
  }

  /** Pulls latest `gfxSettings` immediately (useful after mocking `window.matchMedia` in tests). */
  syncFromGfxSettings(): void {
    this.applyGfxSettings(getGfxSettings());
  }

  /** Overrides quality tier on this VfxManager instance dynamically without altering unrelated instances. */
  setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.budget = getEffectiveVfxBudget(tier, this.reducedMotion, this.reducedFlash);
    this._enforceActiveBudgets();
  }

  getQualityTier(): QualityTier {
    return this.qualityTier;
  }

  getBudget(): VfxQualityBudget {
    return this.budget;
  }

  dispose(): void {
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
  }

  private _enforceActiveBudgets(): void {
    while (this.livePool.length > this.budget.maxLiveFx) {
      const victimIdx = this._findEvictableLiveIndex(1000);
      if (victimIdx === -1) break;
      this._releaseLiveAt(victimIdx);
    }

    let activeDots = 0;
    for (let i = 0; i < this.dotPool.length; i++) {
      const d = this.dotPool[i];
      if (!d.active) continue;
      if (activeDots >= this.budget.maxDots) {
        d.active = false;
      } else {
        activeDots++;
      }
    }

    let activePooled = 0;
    for (let i = 0; i < this.pooledFx.length; i++) {
      const f = this.pooledFx[i];
      if (!f.active) continue;
      if (activePooled >= this.budget.maxPooledFx) {
        f.active = false;
      } else {
        activePooled++;
      }
    }

    let activeTexts = 0;
    for (let i = 0; i < this.textPool.length; i++) {
      const t = this.textPool[i];
      if (!t.active) continue;
      if (activeTexts >= this.budget.maxTexts) {
        t.active = false;
      } else {
        activeTexts++;
      }
    }
  }

  warmup() {
    const eager = [
      "hit-cyan", "hit-fire", "hit-ice", "hit-poison", "hit-gold", "crit-gold",
      "mine-hit", "death-poof", "collect-burst", "collect-burst-rare", "collect-burst-epic", "collect-burst-legendary",
      "proj-fireball", "proj-icelance",
      "proj-poison", "proj-laser", "proj-shuriken", "waypoint-pad",
      "beam-uncommon", "beam-rare", "beam-epic", "beam-legendary",
      "item-aura-rare", "item-aura-epic", "item-aura-legendary",
      "parry-cyan", "parry-poison", "muzzle-poison", "proj-emerald", "ground-slam-nature",
    ];
    for (const k of eager) {
      const p = ATLAS_PRESETS[k];
      if (p) this.atlas.get(k, p.mod, p.opts);
    }
    vnCanvasFont.warmup();
  }

  /** Pre-bakes only the atlas presets relevant to a specific map during map loading transitions. */
  warmupForMap(mapId: string): number {
    if (this.warmedMaps.has(mapId)) return 0;
    this.warmedMaps.add(mapId);

    const presets = MAP_WARMUP_PRESETS[mapId] ?? MAP_WARMUP_PRESETS.town;
    let bakedNow = 0;
    for (let i = 0; i < presets.length; i++) {
      const key = presets[i];
      const spec = ATLAS_PRESETS[key];
      if (!spec) continue;
      this.atlas.get(key, spec.mod, spec.opts);
      bakedNow++;
    }
    vnCanvasFont.warmup();
    return bakedNow;
  }

  clearAll() {
    for (let i = this.livePool.length - 1; i >= 0; i--) {
      this._releaseLiveAt(i);
    }
    for (let i = this.telegraphPool.length - 1; i >= 0; i--) {
      this._releaseTelegraphAt(i);
    }
    for (let i = 0; i < this.pooledFx.length; i++) this.pooledFx[i].active = false;
    for (let i = 0; i < this.textPool.length; i++) this.textPool[i].active = false;
    for (let i = 0; i < this.dotPool.length; i++) this.dotPool[i].active = false;
  }

  getAtlas(presetKey: string): BakedAtlas | null {
    const p = ATLAS_PRESETS[presetKey];
    if (!p) return null;
    return this.atlas.get(presetKey, p.mod, p.opts);
  }

  private _acquireLiveSlot(): LiveFxSlot | null {
    if (this.freeLiveCount <= 0) return null;
    const slotIdx = this.freeLiveRing[this.freeLiveHead];
    this.freeLiveHead = (this.freeLiveHead + 1) % MAX_LIVE_SLOTS;
    this.freeLiveCount--;
    return this.liveSlotPool[slotIdx];
  }

  private _returnLiveSlot(slot: LiveFxSlot): void {
    slot.active = false;
    slot.follow = null;
    this.freeLiveRing[this.freeLiveTail] = slot.slotIdx;
    this.freeLiveTail = (this.freeLiveTail + 1) % MAX_LIVE_SLOTS;
    this.freeLiveCount++;
  }

  private _releaseLiveAt(poolIdx: number): void {
    const slot = this.livePool[poolIdx];
    swapPopAt(this.livePool, poolIdx);
    this._returnLiveSlot(slot);
  }

  private _acquireTelegraphSlot(): LiveFxSlot | null {
    if (this.freeTelegraphCount <= 0) return null;
    const slotIdx = this.freeTelegraphRing[this.freeTelegraphHead];
    this.freeTelegraphHead = (this.freeTelegraphHead + 1) % MAX_TELEGRAPH_SLOTS;
    this.freeTelegraphCount--;
    return this.telegraphSlotPool[slotIdx];
  }

  private _returnTelegraphSlot(slot: LiveFxSlot): void {
    slot.active = false;
    slot.follow = null;
    this.freeTelegraphRing[this.freeTelegraphTail] = slot.slotIdx;
    this.freeTelegraphTail = (this.freeTelegraphTail + 1) % MAX_TELEGRAPH_SLOTS;
    this.freeTelegraphCount++;
  }

  private _releaseTelegraphAt(poolIdx: number): void {
    const slot = this.telegraphPool[poolIdx];
    swapPopAt(this.telegraphPool, poolIdx);
    this._returnTelegraphSlot(slot);
  }

  private _computeLiveImportance(opts: SpawnLiveOptions): number {
    if (opts.normalizedPriority !== undefined) {
      switch (opts.normalizedPriority) {
        case 0: return 1000;
        case 1: return 100;
        case 2: return 80;
        case 3: return 50;
        case 4: return 20;
      }
    }
    if (opts.priority === 0) return 1000; // P0 critical (protected)
    if (opts.isRemoteAlly || opts.source === "ally") return 40;
    const legacy = opts.priority ?? 1;
    return 50 + Math.min(20, Math.max(0, legacy)) * 5;
  }

  private _findEvictableLiveIndex(incomingImportance: number): number {
    let victim = -1;
    let lowestImp = Infinity;
    let highestProgress = -1;
    for (let i = 0; i < this.livePool.length; i++) {
      const e = this.livePool[i];
      if (e.importance >= 1000) continue; // P0 criticals are NEVER evicted by normal FX
      const prog = e.maxLife && e.maxLife > 0 ? e.age / e.maxLife : e.age;
      if (e.importance < lowestImp || (e.importance === lowestImp && prog > highestProgress)) {
        lowestImp = e.importance;
        highestProgress = prog;
        victim = i;
      }
    }
    if (victim !== -1 && lowestImp > incomingImportance) return -1;
    return victim;
  }

  private _countAllyLive(): number {
    let n = 0;
    for (let i = 0; i < this.livePool.length; i++) {
      if (this.livePool[i].isRemoteAlly) n++;
    }
    return n;
  }

  private _countAllyPooled(): number {
    let n = 0;
    for (let i = 0; i < this.pooledFx.length; i++) {
      const f = this.pooledFx[i];
      if (f.active && f.isRemoteAlly) n++;
    }
    return n;
  }

  private _resolveLightK(baseLight: unknown, isTelegraph: boolean): number {
    const raw = typeof baseLight === "number" ? baseLight : 1;
    if (!this.budget.enableLighterPass && !isTelegraph) return 0;
    if (this.reducedFlash || this.reducedMotion) return Math.min(raw, 0.35);
    return raw;
  }

  /**
   * Dedicated P0 Boss Telegraph spawner (`telegraphPool`, 24 protected slots).
   * Never evicted by ordinary combat VFX regardless of spawn spam.
   */
  spawnTelegraph(opts: SpawnLiveOptions = {}): LiveFxEntry | null {
    const mod = PIXELFX_MODS["pixtel/boss-telegraph"];
    if (!mod) return null;

    if (this.telegraphPool.length >= MAX_TELEGRAPH_SLOTS) {
      let victim = 0;
      let bestProg = -1;
      for (let i = 0; i < this.telegraphPool.length; i++) {
        const e = this.telegraphPool[i];
        const prog = e.maxLife && e.maxLife > 0 ? e.age / e.maxLife : e.age;
        if (prog > bestProg) {
          bestProg = prog;
          victim = i;
        }
      }
      this._releaseTelegraphAt(victim);
    }

    const slot = this._acquireTelegraphSlot();
    if (!slot) return null;

    const x = opts.x ?? 0;
    const y = opts.y ?? 0;
    const angle = opts.angle ?? 0;
    const flip = !!opts.flip;
    const pivot = opts.pivot ?? PIVOT_OFFSETS["pixtel/boss-telegraph"];
    const px = pivot ? pivot[0] : 0;
    const py = pivot ? pivot[1] : 0;
    const placed = this._applyPivot(x, y, px, py, flip, angle);

    const rawOpts = opts.options ?? this._emptyOpts;
    const reduced = this.reducedFlash || this.reducedMotion;
    const fxOpts: Record<string, unknown> = {
      x: placed.x,
      y: placed.y,
      flip,
      angle,
      seed: ((Math.random() * 9999) | 0) + 1,
      ...rawOpts,
      reducedFlash: Boolean(rawOpts.reducedFlash || reduced),
      light: this._resolveLightK(rawOpts.light, true),
    };
    if (opts.maxLife && !rawOpts.duration) {
      fxOpts.duration = opts.maxLife;
    }

    const fx = createFx(mod, fxOpts);
    if (opts.startTime && opts.startTime > 0) {
      fx.update(opts.startTime);
    }

    slot.active = true;
    slot.modId = "pixtel/boss-telegraph";
    slot.fx = fx;
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.flip = flip;
    slot.pivot[0] = px;
    slot.pivot[1] = py;
    slot.priority = 0;
    slot.importance = 1000;
    slot.follow = opts.follow ?? null;
    slot.offsetX = opts.offsetX ?? 0;
    slot.offsetY = opts.offsetY ?? 0;
    slot.durationScale = opts.durationScale ?? 1;
    slot.age = 0;
    slot.maxLife = opts.maxLife ?? null;
    slot.isRemoteAlly = false;
    slot.isTelegraph = true;
    slot.layerFilter = "back";

    this.telegraphPool[this.telegraphPool.length] = slot;
    return slot;
  }

  spawnLive(modId: string, opts: SpawnLiveOptions = {}): LiveFxEntry | null {
    if (modId === "pixtel/boss-telegraph") {
      return this.spawnTelegraph(opts);
    }

    const mod = PIXELFX_MODS[modId];
    if (!mod) return null;

    const isRemoteAlly = Boolean(opts.isRemoteAlly || opts.source === "ally");
    const importance = this._computeLiveImportance(opts);

    if (isRemoteAlly) {
      if (this.qualityTier === "off" && importance < 1000) {
        this.culledByBudget++;
        return null;
      }
      if (this._countAllyLive() + this._countAllyPooled() >= this.budget.coopAllyCap && importance < 100) {
        this.culledByBudget++;
        return null;
      }
    }

    if (this.livePool.length >= this.budget.maxLiveFx) {
      const victimIdx = this._findEvictableLiveIndex(importance);
      if (victimIdx === -1) {
        this.culledByBudget++;
        return null;
      }
      this._releaseLiveAt(victimIdx);
    }

    const slot = this._acquireLiveSlot();
    if (!slot) {
      this.culledByBudget++;
      return null;
    }

    const x = opts.x ?? 0;
    const y = opts.y ?? 0;
    const angle = opts.angle ?? 0;
    const flip = !!opts.flip;
    const pivot = opts.pivot ?? PIVOT_OFFSETS[modId];
    const px = pivot ? pivot[0] : 0;
    const py = pivot ? pivot[1] : 0;
    const placed = this._applyPivot(x, y, px, py, flip, angle);

    const rawOpts = opts.options ?? this._emptyOpts;
    let lightK = this._resolveLightK(rawOpts.light, false);
    if (isRemoteAlly) {
      lightK *= this.budget.coopAllyAlphaMult;
    }

    const fx = createFx(mod, {
      x: placed.x,
      y: placed.y,
      flip,
      angle,
      seed: ((Math.random() * 9999) | 0) + 1,
      ...rawOpts,
      light: lightK,
    });
    if (opts.startTime && opts.startTime > 0) {
      fx.update(opts.startTime);
    }

    slot.active = true;
    slot.modId = modId;
    slot.fx = fx;
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.flip = flip;
    slot.pivot[0] = px;
    slot.pivot[1] = py;
    slot.priority = opts.normalizedPriority ?? opts.priority ?? 1;
    slot.importance = importance;
    slot.follow = opts.follow ?? null;
    slot.offsetX = opts.offsetX ?? 0;
    slot.offsetY = opts.offsetY ?? 0;
    slot.durationScale = opts.durationScale ?? 1;
    slot.age = 0;
    slot.maxLife = opts.maxLife ?? null;
    slot.isRemoteAlly = isRemoteAlly;
    slot.isTelegraph = false;
    slot.layerFilter = opts.layerFilter ?? null;

    this.livePool[this.livePool.length] = slot;
    return slot;
  }

  expireLive(entry: LiveFxEntry | null | undefined) {
    if (!entry) return;
    entry.maxLife = entry.age;
    for (let i = 0; i < this.livePool.length; i++) {
      if (this.livePool[i] === entry) {
        this._releaseLiveAt(i);
        return;
      }
    }
    for (let i = 0; i < this.telegraphPool.length; i++) {
      if (this.telegraphPool[i] === entry) {
        this._releaseTelegraphAt(i);
        return;
      }
    }
  }

  private _applyPivot(tx: number, ty: number, lx: number, ly: number, flip: boolean, angle: number) {
    if (lx === 0 && ly === 0) {
      this._tmpPivot.x = tx;
      this._tmpPivot.y = ty;
      return this._tmpPivot;
    }
    const fx = flip ? -1 : 1;
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    this._tmpPivot.x = tx - (lx * fx * cs - ly * sn);
    this._tmpPivot.y = ty - (lx * fx * sn + ly * cs);
    return this._tmpPivot;
  }

  spawnPooled(presetKey: string, opts: SpawnPooledOptions = {}) {
    const atlas = this.getAtlas(presetKey);
    if (!atlas) return null;

    const isRemoteAlly = Boolean(opts.isRemoteAlly || opts.source === "ally");
    const priority = opts.priority ?? (isRemoteAlly ? VFX_PRIORITY.COOP_ALLY : VFX_PRIORITY.LOCAL_CORE);

    if (isRemoteAlly) {
      if (this.qualityTier === "off" && priority > 0) {
        this.culledByBudget++;
        return null;
      }
      if (this._countAllyLive() + this._countAllyPooled() >= this.budget.coopAllyCap && priority >= VFX_PRIORITY.COOP_ALLY) {
        this.culledByBudget++;
        return null;
      }
    }

    const cap = Math.min(MAX_POOLED_FX, this.budget.maxPooledFx);
    if (cap <= 0) {
      this.culledByBudget++;
      return null;
    }

    let slot: PooledFxSlot | null = null;
    let oldestSlot: PooledFxSlot | null = null;
    let oldestT = -1;
    for (let i = 0; i < cap; i++) {
      const s = this.pooledFx[i];
      if (!s.active) {
        slot = s;
        break;
      }
      if (s.t > oldestT) {
        oldestT = s.t;
        oldestSlot = s;
      }
    }

    if (!slot) {
      if (isRemoteAlly || priority >= VFX_PRIORITY.DECORATIVE) {
        this.culledByBudget++;
        return null;
      }
      slot = oldestSlot ?? this.pooledFx[0];
    }

    const scaleMult = isRemoteAlly ? this.budget.coopAllyVfxScale : 1;
    const alphaMult = isRemoteAlly ? this.budget.coopAllyAlphaMult : 1;

    slot.active = true;
    slot.atlas = atlas;
    slot.x = opts.x ?? 0;
    slot.y = opts.y ?? 0;
    slot.angle = opts.angle ?? 0;
    slot.flip = !!opts.flip;
    slot.t = 0;
    slot.speed = opts.speed ?? 1;
    slot.alpha = Math.min(1, (opts.alpha ?? 1) * alphaMult);
    slot.layer = opts.layer ?? "front";
    slot.follow = opts.follow ?? null;
    slot.offsetX = opts.offsetX ?? 0;
    slot.offsetY = opts.offsetY ?? 0;
    slot.scale = (opts.scale ?? 1) * scaleMult;
    slot.priority = priority;
    slot.isRemoteAlly = isRemoteAlly;
    return slot;
  }

  spawnDamageText(x: number, y: number, text: string, opts: SpawnDamageTextOptions = {}) {
    const isRemoteAlly = Boolean(opts.isRemoteAlly);
    const isImportant = Boolean(opts.crit || opts.reaction);
    if (isRemoteAlly && (this.qualityTier === "low" || this.qualityTier === "off") && !isImportant) {
      this.culledByBudget++;
      return;
    }

    const cap = Math.min(MAX_TEXTS, this.budget.maxTexts);
    if (cap <= 0) return;

    let overlapCount = 0;
    let slot: FloatingTextSlot | null = null;
    let recycleCandidate: FloatingTextSlot | null = null;
    let bestRecycleScore = -1;

    for (let i = 0; i < cap; i++) {
      const s = this.textPool[i];
      if (!s.active) {
        if (!slot) slot = s;
        continue;
      }
      if (s.life < 0.12 && Math.abs(s.x - x) < 14 && Math.abs(s.y - (y - 8)) < 14) {
        overlapCount++;
      }
      const score = (s.crit || s.reaction ? 0 : 100) + s.life;
      if (score > bestRecycleScore) {
        bestRecycleScore = score;
        recycleCandidate = s;
      }
    }

    if (!slot) {
      if (isRemoteAlly && !isImportant) {
        this.culledByBudget++;
        return;
      }
      slot = recycleCandidate ?? this.textPool[0];
    }

    const staggerSign = (overlapCount & 1) === 0 ? -1 : 1;
    slot.active = true;
    slot.x = x + (this.reducedMotion ? 0 : (Math.random() - 0.5) * 6);
    slot.y = y - 8 - overlapCount * 7;
    slot.vx = overlapCount > 0 ? staggerSign * 7 : (this.reducedMotion ? 0 : (Math.random() - 0.5) * 14);
    slot.vy = opts.crit ? -46 : opts.reaction ? -50 : -34;
    slot.text = text;
    slot.color = opts.crit ? "#ffe25a" : (opts.color ?? "#ffffff");
    slot.outline = opts.outline ?? "#100c18";
    slot.alpha = opts.alpha ?? (isRemoteAlly ? 0.75 : 1);
    slot.crit = !!opts.crit;
    slot.reaction = !!opts.reaction;
    slot.isRemoteAlly = isRemoteAlly;
    slot.life = 0;
    slot.maxLife = opts.reaction ? 0.95 : opts.crit ? 0.85 : 0.65;
  }

  spawnPixelDot(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    life = 0.25,
    size = 1,
    opts?: { isRemoteAlly?: boolean; priority?: number }
  ) {
    if (opts?.isRemoteAlly || this.budget.maxDots <= 0) {
      this.culledByBudget++;
      return;
    }

    const cap = Math.min(MAX_DOTS, this.budget.maxDots);
    let slot: PixelDotSlot | null = null;
    for (let i = 0; i < cap; i++) {
      if (!this.dotPool[i].active) {
        slot = this.dotPool[i];
        break;
      }
    }
    if (!slot) {
      this.culledByBudget++;
      return;
    }

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = this.reducedMotion ? vx * 0.7 : vx;
    slot.vy = this.reducedMotion ? vy * 0.7 : vy;
    slot.color = color;
    slot.size = size;
    slot.life = 0;
    slot.maxLife = life;
  }

  /**
   * Data-driven VFX Cue launcher referencing `VFX_CUES`.
   * Applies quality budgets, Co-op ally throttling, Reduced Motion fallbacks, and optional JuiceController triggers.
   */
  spawnCue(cueId: string, opts: SpawnCueOptions = {}): LiveFxEntry | PooledFxSlot | null {
    const cue: VfxCueSpec | undefined = VFX_CUES[cueId];
    if (!cue) return null;

    const isRemoteAlly = Boolean(opts.isRemoteAlly || opts.source === "ally");
    if (isRemoteAlly && this.qualityTier === "off" && cue.coopRule.hideInMinimal && cue.priority > 0) {
      this.culledByBudget++;
      return null;
    }

    if (opts.juiceController && cue.juice) {
      opts.juiceController.applyCueJuice(cue.juice, {
        coopConnected: opts.coopConnected,
        targetId: opts.targetId,
        angleRad: opts.angle,
        crit: cue.id === "cue_crit_hit",
        reaction: cue.category === "reaction",
        guardBreak: cue.id === "cue_guard_break" || cue.id === "cue_parry_break",
      });
    }

    const layer: "back" | "front" =
      cue.layer === "back-ground" || cue.layer === "y-sorted-back" ? "back" : "front";

    if (cue.priority === 0 && cue.liveModId === "pixtel/boss-telegraph") {
      return this.spawnTelegraph({
        x: opts.x,
        y: opts.y,
        angle: opts.angle,
        flip: opts.flip,
        follow: opts.follow,
        offsetX: opts.offsetX,
        offsetY: opts.offsetY,
        maxLife: opts.maxLife ?? cue.durationMs / 1000,
        options: {
          shape: cue.telegraphShape ?? "circle",
          radius: opts.radius ?? cue.telegraphRadius ?? 38,
          halfCone: opts.halfCone ?? 0.55,
          length: opts.length ?? 0,
          halfWidth: opts.halfWidth ?? 0,
          palette: opts.palette ?? cue.palette,
          light: cue.lightK,
          ...(opts.options ?? {}),
        },
      });
    }

    if ((this.reducedMotion || this.reducedFlash) && cue.reducedMotion.staticFallback) {
      const fb = cue.reducedMotion.staticFallback;
      if (ATLAS_PRESETS[fb]) {
        return this.spawnPooled(fb, {
          x: opts.x,
          y: opts.y,
          angle: opts.angle,
          flip: opts.flip,
          scale: (opts.scale ?? cue.scale ?? 1) * (isRemoteAlly ? cue.coopRule.scaleMult : 1),
          alpha: isRemoteAlly ? cue.coopRule.alphaMult : 1,
          layer,
          follow: opts.follow,
          offsetX: opts.offsetX,
          offsetY: opts.offsetY,
          priority: cue.priority,
          isRemoteAlly,
        });
      }
    }

    let primary: LiveFxEntry | PooledFxSlot | null = null;
    if (cue.kind === "live" && cue.liveModId) {
      const cappedLight =
        this.reducedMotion || this.reducedFlash
          ? Math.min(cue.lightK, cue.reducedMotion.capLightK)
          : cue.lightK;
      primary = this.spawnLive(cue.liveModId, {
        x: opts.x,
        y: opts.y,
        angle: opts.angle,
        flip: opts.flip,
        follow: opts.follow,
        offsetX: opts.offsetX,
        offsetY: opts.offsetY,
        maxLife: opts.maxLife ?? cue.durationMs / 1000,
        normalizedPriority: cue.priority,
        isRemoteAlly,
        layerFilter: null,
        options: {
          ...(cue.palette || opts.palette ? { palette: opts.palette ?? cue.palette } : {}),
          light: cappedLight,
          ...(opts.options ?? {}),
        },
      });
    } else if (cue.atlasPreset) {
      primary = this.spawnPooled(cue.atlasPreset, {
        x: opts.x,
        y: opts.y,
        angle: opts.angle,
        flip: opts.flip,
        scale: (opts.scale ?? cue.scale ?? 1) * (isRemoteAlly ? cue.coopRule.scaleMult : 1),
        alpha: isRemoteAlly ? cue.coopRule.alphaMult : 1,
        layer,
        follow: opts.follow,
        offsetX: opts.offsetX,
        offsetY: opts.offsetY,
        priority: cue.priority,
        isRemoteAlly,
      });
    }

    if (cue.subCues && (!isRemoteAlly || this.qualityTier === "high")) {
      for (let i = 0; i < cue.subCues.length; i++) {
        const sub = cue.subCues[i];
        if (ATLAS_PRESETS[sub]) {
          this.spawnPooled(sub, {
            x: opts.x,
            y: opts.y,
            angle: opts.angle,
            flip: opts.flip,
            scale: (opts.scale ?? cue.scale ?? 1) * 0.92,
            layer,
            follow: opts.follow,
            offsetX: opts.offsetX,
            offsetY: opts.offsetY,
            priority: cue.priority,
            isRemoteAlly,
          });
        }
      }
    }

    return primary;
  }

  update(dt: number) {
    for (let i = this.telegraphPool.length - 1; i >= 0; i--) {
      const e = this.telegraphPool[i];
      e.age += dt;
      if (e.follow) {
        e.x = e.follow.x + e.offsetX;
        e.y = e.follow.y + e.offsetY;
        const placed = this._applyPivot(e.x, e.y, e.pivot[0], e.pivot[1], e.flip, e.angle);
        e.fx.options.x = placed.x;
        e.fx.options.y = placed.y;
        e.fx.options.flip = e.flip;
        e.fx.options.angle = e.angle;
      }
      e.fx.update(dt * e.durationScale);
      if (e.fx.done() || (e.maxLife !== null && e.age >= e.maxLife)) {
        this._releaseTelegraphAt(i);
      }
    }

    for (let i = this.livePool.length - 1; i >= 0; i--) {
      const e = this.livePool[i];
      e.age += dt;
      if (e.follow) {
        e.x = e.follow.x + e.offsetX;
        e.y = e.follow.y + e.offsetY;
        const placed = this._applyPivot(e.x, e.y, e.pivot[0], e.pivot[1], e.flip, e.angle);
        e.fx.options.x = placed.x;
        e.fx.options.y = placed.y;
        e.fx.options.flip = e.flip;
        e.fx.options.angle = e.angle;
      }
      e.fx.update(dt * e.durationScale);
      if (e.fx.done() || (e.maxLife !== null && e.age >= e.maxLife)) {
        this._releaseLiveAt(i);
      }
    }

    for (let i = 0; i < this.pooledFx.length; i++) {
      const f = this.pooledFx[i];
      if (!f.active || !f.atlas) continue;
      f.t += dt * f.speed;
      if (f.follow) {
        f.x = f.follow.x + f.offsetX;
        f.y = f.follow.y + f.offsetY;
      }
      if (!f.atlas.loop && f.t >= f.atlas.duration) f.active = false;
    }

    for (let i = 0; i < this.textPool.length; i++) {
      const t = this.textPool[i];
      if (!t.active) continue;
      t.life += dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy += (t.reaction ? 48 : 65) * dt;
      if (t.reaction) {
        t.vx *= 1 - Math.min(1, 3.2 * dt);
      }
      if (t.life >= t.maxLife) t.active = false;
    }

    for (let i = 0; i < this.dotPool.length; i++) {
      const d = this.dotPool[i];
      if (!d.active) continue;
      d.life += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const damp = 1 - Math.min(1, 4 * dt);
      d.vx *= damp;
      d.vy *= damp;
      if (d.life >= d.maxLife) d.active = false;
    }
  }

  drawLayer(ctx: CanvasRenderingContext2D, camX: number, camY: number, layer: "back" | "front") {
    const ox = Math.round(camX);
    const oy = Math.round(camY);
    if (layer === "back") {
      this.frameLighterCount = 0;
    }

    // 1. Pooled baked pixelfx (strictly viewport-culled)
    for (let i = 0; i < this.pooledFx.length; i++) {
      const f = this.pooledFx[i];
      if (!f.active || !f.atlas || f.layer !== layer) continue;
      const sx = f.x - ox;
      const sy = f.y - oy;
      if (sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > this.w + CULL_MARGIN || sy > this.h + CULL_MARGIN) continue;
      this.drawAtlasInstance(ctx, f.atlas, sx, sy, f.t, f.angle, f.flip, f.scale, f.alpha);
    }

    // 2. Live pixelfx + P0 Telegraphs (telegraphs always belong to "back" layer)
    let anyLive = false;
    const frame = layer === "back" ? this.frameBack : this.frameFront;

    if (layer === "back") {
      for (let i = 0; i < this.telegraphPool.length; i++) {
        const e = this.telegraphPool[i];
        const sx = e.x - ox;
        const sy = e.y - oy;
        if (sx < -220 || sy < -220 || sx > this.w + 220 || sy > this.h + 220) continue;
        if (!anyLive) {
          clearFrame(frame);
          frame.ox = ox;
          frame.oy = oy;
          anyLive = true;
        }
        e.fx.draw(frame, "back");
      }
    }

    for (let i = 0; i < this.livePool.length; i++) {
      const e = this.livePool[i];
      if (e.layerFilter && e.layerFilter !== layer) continue;
      const sx = e.x - ox;
      const sy = e.y - oy;
      if (sx < -200 || sy < -200 || sx > this.w + 200 || sy > this.h + 200) continue;
      if (!anyLive) {
        clearFrame(frame);
        frame.ox = ox;
        frame.oy = oy;
        anyLive = true;
      }
      e.fx.draw(frame, layer);
    }
    if (anyLive) {
      const allowLighter = this._shouldAllowLighterPass(layer === "back" && this.telegraphPool.length > 0);
      this._blitFrame(ctx, frame, allowLighter);
    }

    if (layer === "front") {
      this._drawDotsAndTexts(ctx, ox, oy);
    }
  }

  private _shouldAllowLighterPass(isCritical = false): boolean {
    if (!this.budget.enableLighterPass || this.reducedFlash) {
      this.lighterSkipped++;
      return false;
    }
    if (!isCritical && this.budget.lighterMaxSlots > 0 && this.frameLighterCount >= this.budget.lighterMaxSlots) {
      this.lighterSkipped++;
      return false;
    }
    this.frameLighterCount++;
    return true;
  }

  drawAtlasInstance(
    ctx: CanvasRenderingContext2D,
    atlas: BakedAtlas | null,
    sx: number,
    sy: number,
    t: number,
    angle = 0,
    flip = false,
    scale = 1,
    alpha = 1
  ) {
    if (!atlas) return;
    if (sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > this.w + CULL_MARGIN || sy > this.h + CULL_MARGIN) return;
    const rawIdx = Math.floor(t * atlas.fps);
    const idx = atlas.loop
      ? ((rawIdx % atlas.count) + atlas.count) % atlas.count
      : Math.min(atlas.count - 1, Math.max(0, rawIdx));
    const gx = (idx % atlas.cols) * atlas.fw;
    const gy = Math.floor(idx / atlas.cols) * atlas.fh;
    const dw = Math.round(atlas.fw * scale);
    const dh = Math.round(atlas.fh * scale);
    const px = Math.round(atlas.pivotX * scale);
    const py = Math.round(atlas.pivotY * scale);
    const allowLighter = this._shouldAllowLighterPass(false);

    // Fast path: skip ctx.save() / ctx.restore() when unrotated, unflipped, and opaque
    if (angle === 0 && !flip && alpha >= 1) {
      const dx = Math.round(sx) - px;
      const dy = Math.round(sy) - py;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, dx, dy, dw, dh);
      if (allowLighter) {
        const prevComp = ctx.globalCompositeOperation || "source-over";
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(atlas.lightCanvas, gx, gy, atlas.fw, atlas.fh, dx, dy, dw, dh);
        ctx.globalCompositeOperation = prevComp;
      }
      return;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(sx), Math.round(sy));
    if (angle !== 0) ctx.rotate(angle);
    if (flip) ctx.scale(-1, 1);
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
    if (allowLighter) {
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(atlas.lightCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
    }
    ctx.restore();
  }

  private _blitFrame(ctx: CanvasRenderingContext2D, frame: PixelfxFrame, allowLighter: boolean) {
    this.colorU32.set(frame.color);
    this.colorCtx.putImageData(this.colorImg, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.colorCanvas, 0, 0);

    if (allowLighter) {
      this.lightU32.set(frame.light);
      this.lightCtx.putImageData(this.lightImg, 0, 0);
      const prevComp = ctx.globalCompositeOperation || "source-over";
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.lightCanvas, 0, 0);
      ctx.globalCompositeOperation = prevComp;
    }
  }

  private _drawDotsAndTexts(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
    if (this.budget.maxDots > 0) {
      for (let i = 0; i < this.dotPool.length; i++) {
        const d = this.dotPool[i];
        if (!d.active) continue;
        const sx = Math.round(d.x - ox);
        const sy = Math.round(d.y - oy);
        if (sx < -4 || sy < -4 || sx > this.w + 4 || sy > this.h + 4) continue;
        if (!this.reducedFlash && 1 - d.life / d.maxLife < 0.25 && ((Math.floor(d.life * 30) + i) & 1)) continue;
        ctx.fillStyle = d.color;
        ctx.fillRect(sx, sy, d.size, d.size);
      }
    }

    for (let i = 0; i < this.textPool.length; i++) {
      const t = this.textPool[i];
      if (!t.active) continue;
      const font = t.crit || t.reaction ? "big" : "mini";
      const tw = textWidth(t.text, font);
      const jitterX = !this.reducedMotion && t.crit && t.life < 0.2 ? Math.round((Math.random() - 0.5) * 2) : 0;
      const px = Math.round(t.x - ox - tw * 0.5) + jitterX;
      const py = Math.round(t.y - oy);
      if (px + tw < -12 || py < -16 || px > this.w + 12 || py > this.h + 16) continue;
      if (!this.reducedFlash && 1 - t.life / t.maxLife < 0.2 && ((Math.floor(t.life * 24) + i) & 1)) continue;

      const fillColor = t.life < 0.04 ? (this.reducedFlash ? "#e2e8f0" : "#ffffff") : t.color;
      vnCanvasFont.draw(ctx, t.text, px, py, {
        font,
        color: fillColor,
        outline: t.outline,
        alpha: t.alpha,
        align: "left",
      });
    }
  }

  /** Returns live pool utilization, budget truncation, and atlas warmup stats for `/dev/vfx` telemetry. */
  getStats(out?: VfxManagerStats): VfxManagerStats {
    let pooledCount = 0;
    let allyPooledCount = 0;
    for (let i = 0; i < this.pooledFx.length; i++) {
      const f = this.pooledFx[i];
      if (f.active) {
        pooledCount++;
        if (f.isRemoteAlly) allyPooledCount++;
      }
    }

    let dotCount = 0;
    for (let i = 0; i < this.dotPool.length; i++) {
      if (this.dotPool[i].active) dotCount++;
    }

    let textCount = 0;
    for (let i = 0; i < this.textPool.length; i++) {
      if (this.textPool[i].active) textCount++;
    }

    const allyLiveCount = this._countAllyLive();
    const bakedAtlasCount =
      (this.atlas as unknown as { cache?: Map<string, unknown> }).cache?.size ?? 0;

    if (out) {
      out.qualityTier = this.qualityTier;
      out.budget = this.budget;
      out.liveCount = this.livePool.length;
      out.telegraphCount = this.telegraphPool.length;
      out.pooledCount = pooledCount;
      out.dotCount = dotCount;
      out.textCount = textCount;
      out.allyLiveCount = allyLiveCount;
      out.allyPooledCount = allyPooledCount;
      out.culledByBudget = this.culledByBudget;
      out.lighterSkipped = this.lighterSkipped;
      out.bakedAtlasCount = bakedAtlasCount;
      out.warmedMaps = Array.from(this.warmedMaps);
      return out;
    }

    return {
      qualityTier: this.qualityTier,
      budget: this.budget,
      liveCount: this.livePool.length,
      telegraphCount: this.telegraphPool.length,
      pooledCount,
      dotCount,
      textCount,
      allyLiveCount,
      allyPooledCount,
      culledByBudget: this.culledByBudget,
      lighterSkipped: this.lighterSkipped,
      bakedAtlasCount,
      warmedMaps: Array.from(this.warmedMaps),
    };
  }
}
