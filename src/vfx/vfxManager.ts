import { createFrame, clearFrameDirty, createFx, PAL } from "./pixelfx/core/index.js";
import { rasterText, textWidth } from "./pixelfx/core/font.js";
import { FxAtlas, type BakedAtlas, type BakeOptions } from "./fxAtlas";
import {
  clampFinite,
  createSafeCanvas,
  detectInitialQualityTier,
  getQualityBudgets,
  isCanvasDrawable,
  isPreGameIntroActive,
  releaseCanvas,
  type GraphicsQualityTier,
} from "./graphicsSafety";
import type { PixelfxFrame, PixelfxInstance, PixelfxModule } from "./pixelfxTypes";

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
import * as dashBurstMod from "./pixelfx/fx/pixtel/dash-burst.js";
import * as shieldSlamMod from "./pixelfx/fx/pixtel/shield-slam.js";
import * as arcaneBurstMod from "./pixelfx/fx/pixtel/arcane-burst.js";
import * as rangerShotMod from "./pixelfx/fx/pixtel/ranger-shot.js";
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
  "pixtel/dash-burst": dashBurstMod,
  "pixtel/shield-slam": shieldSlamMod,
  "pixtel/arcane-burst": arcaneBurstMod,
  "pixtel/ranger-shot": rangerShotMod,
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
  "pixtel/shield-slam": [0, -10],
  "pixtel/dash-burst": [0, 0],
  "pixtel/ranger-shot": [0, 0],
  "pixtel/arcane-burst": [0, 0],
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
  "crit-gold": { mod: critHitMod, opts: { options: { palette: PAL.volt, height: 8 }, fps: 22, downscale: 0.4 } },
  "mine-hit": { mod: bulletImpactMod, opts: { options: { palette: PAL.gold }, fps: 20, maxDuration: 0.7, downscale: 0.55 } },
  "mine-break": { mod: dirtExplosionMod, opts: { options: { palette: PAL.stone }, fps: 18, maxDuration: 1.0, downscale: 0.45 } },
  "explode-fire": { mod: smallExplosionMod, opts: { options: { palette: PAL.fire, size: 0.55 }, fps: 16, maxDuration: 1.2, downscale: 0.6 } },
  "explode-plasma": { mod: plasmaExplosionMod, opts: { options: { palette: PAL.cyber, accent: PAL.arcane }, fps: 18, maxDuration: 1.0, downscale: 0.5 } },
  "explode-void": { mod: plasmaExplosionMod, opts: { options: { palette: PAL.shadow, accent: PAL.neon }, fps: 18, maxDuration: 1.0, downscale: 0.5 } },
  "ice-nova": { mod: frostNovaMod, opts: { options: { palette: PAL.ice, reach: 50 }, fps: 16, maxDuration: 1.4, downscale: 0.5 } },
  "ice-shatter": { mod: iceShatterMod, opts: { options: { palette: PAL.ice }, fps: 18, maxDuration: 1.1, downscale: 0.5 } },
  "acid-splash": { mod: acidSplashMod, opts: { options: { palette: PAL.poison }, fps: 18, maxDuration: 1.1, downscale: 0.52 } },
  "poison-cloud": { mod: poisonCloudMod, opts: { options: { palette: PAL.poison, spread: 0.48 }, fps: 14, maxDuration: 1.4, downscale: 0.5 } },
  "portal-void": { mod: spawnPortalMod, opts: { options: { palette: PAL.arcane, width: 15 }, fps: 16, maxDuration: 1.5, downscale: 0.6 } },
  "death-poof": { mod: poofMod, opts: { options: { palette: PAL.smoke, stars: PAL.cyber }, fps: 18, maxDuration: 0.85, downscale: 0.44 } },
  "collect-burst": { mod: collectBurstMod, opts: { options: { palette: PAL.cyber }, fps: 20, maxDuration: 0.65, downscale: 0.46 } },
  "collect-burst-rare": { mod: collectBurstMod, opts: { options: { palette: PAL.water }, fps: 20, maxDuration: 0.72, downscale: 0.52 } },
  "collect-burst-epic": { mod: collectBurstMod, opts: { options: { palette: PAL.arcane }, fps: 20, maxDuration: 0.78, downscale: 0.56 } },
  "collect-burst-legendary": { mod: collectBurstMod, opts: { options: { palette: PAL.volt }, fps: 22, maxDuration: 0.88, downscale: 0.56 } },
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

  // Class-specific directional [Space] Dash & [E] Skill Presets (zero generic cyan rings!)
  "dash-knight": { mod: dashBurstMod, opts: { options: { palette: PAL.holy, accent: PAL.fire }, fps: 24, maxDuration: 0.48, downscale: 0.68 } },
  "dash-mage": { mod: dashBurstMod, opts: { options: { palette: PAL.arcane, accent: PAL.gold }, fps: 24, maxDuration: 0.48, downscale: 0.68 } },
  "dash-rogue": { mod: dashBurstMod, opts: { options: { palette: PAL.neon, accent: PAL.blood }, fps: 24, maxDuration: 0.48, downscale: 0.68 } },
  "dash-tinker": { mod: dashBurstMod, opts: { options: { palette: PAL.volt, accent: PAL.heal }, fps: 24, maxDuration: 0.48, downscale: 0.68 } },
  "dash-ranger": { mod: dashBurstMod, opts: { options: { palette: PAL.heal, accent: PAL.gold }, fps: 24, maxDuration: 0.48, downscale: 0.68 } },
  "shield-slam": { mod: shieldSlamMod, opts: { options: { palette: PAL.holy, accent: PAL.fire }, fps: 24, maxDuration: 0.58, downscale: 0.68 } },
  "arcane-burst": { mod: arcaneBurstMod, opts: { options: { palette: PAL.arcane, accent: PAL.gold }, fps: 22, maxDuration: 0.74, downscale: 0.68 } },
  "emp-blast": { mod: arcaneBurstMod, opts: { options: { palette: PAL.volt, accent: PAL.fire }, fps: 22, maxDuration: 0.74, downscale: 0.66 } },
  "ranger-shot": { mod: rangerShotMod, opts: { options: { palette: PAL.heal, accent: PAL.gold, rays: 1 }, fps: 24, maxDuration: 0.50, downscale: 0.68 } },
  "ranger-volley": { mod: rangerShotMod, opts: { options: { palette: PAL.heal, accent: PAL.gold, rays: 5 }, fps: 24, maxDuration: 0.50, downscale: 0.68 } },
  "ranger-heavy": { mod: rangerShotMod, opts: { options: { palette: PAL.fire, accent: PAL.volt, rays: 1, heavy: true }, fps: 24, maxDuration: 0.50, downscale: 0.68 } },
  "ranger-prism": { mod: rangerShotMod, opts: { options: { palette: PAL.neon, accent: PAL.gold, rays: 3, heavy: true }, fps: 24, maxDuration: 0.50, downscale: 0.68 } },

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
}

interface PooledFxSlot {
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
  crit: boolean;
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

export type GroundDecalKind = "scorch" | "frost" | "volt" | "quake" | "void";

interface GroundDecalSlot {
  active: boolean;
  x: number;
  y: number;
  kind: GroundDecalKind;
  scale: number;
  life: number;
  maxLife: number;
}

const MAX_LIVE_FX = 26;
const MAX_POOLED_FX = 200;
const MAX_TEXTS = 64;
const MAX_DOTS = 180;
const MAX_DECALS = 36;
const DECAL_LIFE = 3.5;
const DECAL_W = 20;
const DECAL_H = 12;
const MAX_EXTERNAL_LIGHTS = 512;
const CULL_MARGIN = 96;
const MAX_TEXT_STAMPS = 192;

const DECAL_STAMP_CACHE: Partial<Record<GroundDecalKind, HTMLCanvasElement>> = {};

function bakeGroundDecalStamp(kind: GroundDecalKind): HTMLCanvasElement {
  const { canvas, ctx } = createSafeCanvas(DECAL_W, DECAL_H);
  if (!ctx) return canvas;
  const px = (x: number, y: number, col: string, w = 1, h = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  if (kind === "scorch") {
    // Jagged charred blast crater with radial soot streaks & cooling ember flecks
    px(5, 3, "#261716", 10, 6);
    px(3, 5, "#261716", 14, 2);
    px(7, 2, "#261716", 6, 8);
    px(6, 4, "#120b0d", 8, 4);
    px(8, 3, "#120b0d", 4, 6);
    px(2, 4, "#261716", 2, 1);
    px(16, 7, "#261716", 2, 1);
    px(4, 9, "#261716", 2, 1);
    px(14, 2, "#261716", 2, 1);
    px(8, 5, "#7c2d12", 2, 1);
    px(11, 6, "#7c2d12", 2, 1);
    px(9, 5, "#d95b1e", 1, 1);
    px(6, 6, "#9a3816", 1, 1);
  } else if (kind === "frost") {
    // Faceted 6-point crystalline frost star with specular ice glints
    px(2, 5, "#153048", 16, 2);
    px(9, 1, "#153048", 2, 10);
    px(5, 3, "#153048", 10, 6);
    px(3, 5, "#4eaee0", 14, 2);
    px(9, 2, "#4eaee0", 2, 8);
    px(6, 3, "#4eaee0", 2, 2);
    px(12, 7, "#4eaee0", 2, 2);
    px(12, 3, "#4eaee0", 2, 2);
    px(6, 7, "#4eaee0", 2, 2);
    px(5, 5, "#b8f2ff", 10, 1);
    px(9, 3, "#b8f2ff", 1, 6);
    px(9, 5, "#ffffff", 2, 1);
    px(4, 5, "#ffffff", 1, 1);
    px(15, 5, "#ffffff", 1, 1);
  } else if (kind === "volt") {
    // Branched ozone lightning scorch web
    px(3, 5, "#161228", 14, 2);
    px(7, 3, "#161228", 6, 6);
    px(2, 6, "#3bc4e8", 3, 1);
    px(5, 5, "#3bc4e8", 4, 1);
    px(9, 6, "#3bc4e8", 4, 1);
    px(13, 5, "#3bc4e8", 5, 1);
    px(8, 2, "#3bc4e8", 1, 3);
    px(11, 7, "#3bc4e8", 1, 3);
    px(6, 5, "#ffe45e", 2, 1);
    px(10, 6, "#ffe45e", 3, 1);
    px(9, 5, "#ffffff", 1, 1);
    px(15, 5, "#ffe45e", 1, 1);
  } else if (kind === "quake") {
    // Shattered radial stone fault fissures with sunlit fracture lip
    px(2, 6, "#120e0b", 5, 1);
    px(7, 5, "#120e0b", 6, 2);
    px(13, 6, "#120e0b", 5, 1);
    px(9, 2, "#120e0b", 2, 4);
    px(10, 7, "#120e0b", 2, 4);
    px(5, 3, "#120e0b", 3, 2);
    px(13, 8, "#120e0b", 3, 2);
    px(3, 5, "#46382f", 4, 1);
    px(13, 5, "#46382f", 4, 1);
    px(8, 2, "#46382f", 1, 3);
    px(12, 7, "#46382f", 1, 3);
    px(7, 4, "#8c7660", 3, 1);
    px(4, 5, "#8c7660", 2, 1);
    px(11, 6, "#8c7660", 2, 1);
  } else {
    // Jagged abyssal void tear scar
    px(3, 5, "#4c1d78", 14, 3);
    px(6, 3, "#4c1d78", 8, 6);
    px(5, 5, "#0d0516", 10, 2);
    px(8, 4, "#0d0516", 4, 4);
    px(2, 6, "#4c1d78", 2, 1);
    px(16, 4, "#4c1d78", 2, 1);
    px(6, 4, "#c060ff", 2, 1);
    px(12, 7, "#c060ff", 2, 1);
    px(9, 5, "#ff5ea8", 2, 1);
    px(4, 6, "#c060ff", 1, 1);
  }
  return canvas;
}

function getGroundDecalStamp(kind: GroundDecalKind): HTMLCanvasElement {
  let stamp = DECAL_STAMP_CACHE[kind];
  if (!stamp || !isCanvasDrawable(stamp)) {
    stamp = bakeGroundDecalStamp(kind);
    DECAL_STAMP_CACHE[kind] = stamp;
  }
  return stamp;
}

export interface LightDrawCollector {
  push(img: HTMLCanvasElement, dx: number, dy: number, alpha: number, dw?: number, dh?: number): void;
}

interface TextStamp {
  canvas: HTMLCanvasElement;
  tw: number;
}

const TEXT_STAMP_CACHE = new Map<string, TextStamp>();

function getDamageTextStamp(text: string, font: "mini" | "big", color: string, outline: string): TextStamp {
  const key = `${font}|${outline}|${color}|${text}`;
  let entry = TEXT_STAMP_CACHE.get(key);
  if (entry && isCanvasDrawable(entry.canvas)) {
    TEXT_STAMP_CACHE.delete(key);
    TEXT_STAMP_CACHE.set(key, entry);
    return entry;
  }
  if (TEXT_STAMP_CACHE.size >= MAX_TEXT_STAMPS) {
    const oldest = TEXT_STAMP_CACHE.keys().next().value;
    if (oldest !== undefined) {
      const evicted = TEXT_STAMP_CACHE.get(oldest);
      if (evicted) releaseCanvas(evicted.canvas);
      TEXT_STAMP_CACHE.delete(oldest);
    }
  }
  const tw = textWidth(text, font);
  const fh = font === "big" ? 7 : 5;
  const { canvas, ctx: g } = createSafeCanvas(Math.max(4, tw + 5), fh + 9);
  if (g) {
    g.fillStyle = outline;
    rasterText(text, font, (gx: number, gy: number) => {
      g.fillRect(2 + gx - 1, 5 + gy - 1, 3, 3);
    });
    g.fillStyle = color;
    rasterText(text, font, (gx: number, gy: number) => {
      g.fillRect(2 + gx, 5 + gy, 1, 1);
    });
  }
  entry = { canvas, tw };
  TEXT_STAMP_CACHE.set(key, entry);
  return entry;
}

interface BatchedLightSlot {
  canvas: HTMLCanvasElement | null;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  tx: number;
  ty: number;
  angle: number;
  flip: boolean;
  alpha: number;
}

function createBatchedLightSlot(): BatchedLightSlot {
  return {
    canvas: null,
    sx: 0,
    sy: 0,
    sw: 0,
    sh: 0,
    dx: 0,
    dy: 0,
    dw: 0,
    dh: 0,
    tx: 0,
    ty: 0,
    angle: 0,
    flip: false,
    alpha: 1,
  };
}

function drawBatchedLightList(ctx: CanvasRenderingContext2D, list: BatchedLightSlot[], count: number): void {
  if (count === 0) return;
  const prevSmooth = ctx.imageSmoothingEnabled;
  const prevComp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  if (prevSmooth) ctx.imageSmoothingEnabled = false;
  if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
  let curAlpha = prevAlpha;

  for (let i = 0; i < count; i++) {
    const item = list[i]!;
    const canvas = item.canvas;
    item.canvas = null;
    if (!isCanvasDrawable(canvas)) continue;
    if (!Number.isFinite(item.dx) || !Number.isFinite(item.dy)) continue;
    if (item.angle !== 0 || item.flip) {
      const savedAlpha = curAlpha;
      ctx.save();
      ctx.translate(item.tx, item.ty);
      if (item.angle !== 0) ctx.rotate(item.angle);
      if (item.flip) ctx.scale(-1, 1);
      if (item.alpha !== curAlpha) {
        ctx.globalAlpha = item.alpha;
        curAlpha = item.alpha;
      }
      if (item.sw > 0 && item.sh > 0 && item.dw > 0 && item.dh > 0) {
        ctx.drawImage(canvas!, item.sx, item.sy, item.sw, item.sh, item.dx, item.dy, item.dw, item.dh);
      } else if (item.dw > 0 && item.dh > 0) {
        ctx.drawImage(canvas!, item.dx, item.dy, item.dw, item.dh);
      } else {
        ctx.drawImage(canvas!, item.dx, item.dy);
      }
      ctx.restore();
      curAlpha = savedAlpha;
    } else {
      if (item.alpha !== curAlpha) {
        ctx.globalAlpha = item.alpha;
        curAlpha = item.alpha;
      }
      if (item.sw > 0 && item.sh > 0 && item.dw > 0 && item.dh > 0) {
        ctx.drawImage(canvas!, item.sx, item.sy, item.sw, item.sh, item.dx, item.dy, item.dw, item.dh);
      } else if (item.dw > 0 && item.dh > 0) {
        ctx.drawImage(canvas!, item.dx, item.dy, item.dw, item.dh);
      } else {
        ctx.drawImage(canvas!, item.dx, item.dy);
      }
    }
  }

  if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
  if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
  if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
}

interface LayerBlitSurface {
  colorCanvas: HTMLCanvasElement;
  colorCtx: CanvasRenderingContext2D | null;
  colorImg: ImageData | null;
  colorU32: Uint32Array | null;
  lightCanvas: HTMLCanvasElement;
  lightCtx: CanvasRenderingContext2D | null;
  lightImg: ImageData | null;
  lightU32: Uint32Array | null;
}

function createLayerBlitSurface(width: number, height: number): LayerBlitSurface {
  const cRes = createSafeCanvas(width, height);
  const colorImg = cRes.ctx ? cRes.ctx.createImageData(cRes.canvas.width, cRes.canvas.height) : null;
  const colorU32 = colorImg ? new Uint32Array(colorImg.data.buffer) : null;

  const lRes = createSafeCanvas(width, height);
  const lightImg = lRes.ctx ? lRes.ctx.createImageData(lRes.canvas.width, lRes.canvas.height) : null;
  const lightU32 = lightImg ? new Uint32Array(lightImg.data.buffer) : null;

  return {
    colorCanvas: cRes.canvas,
    colorCtx: cRes.ctx,
    colorImg,
    colorU32,
    lightCanvas: lRes.canvas,
    lightCtx: lRes.ctx,
    lightImg,
    lightU32,
  };
}

function resizeLayerBlitSurface(s: LayerBlitSurface, w: number, h: number): void {
  const cw = Math.round(clampFinite(w, 64, 1024, 480));
  const ch = Math.round(clampFinite(h, 64, 1024, 270));
  releaseCanvas(s.colorCanvas);
  s.colorCanvas.width = cw;
  s.colorCanvas.height = ch;
  if (s.colorCtx) {
    s.colorCtx.imageSmoothingEnabled = false;
    s.colorImg = s.colorCtx.createImageData(cw, ch);
    s.colorU32 = new Uint32Array(s.colorImg.data.buffer);
  } else {
    s.colorImg = null;
    s.colorU32 = null;
  }

  releaseCanvas(s.lightCanvas);
  s.lightCanvas.width = cw;
  s.lightCanvas.height = ch;
  if (s.lightCtx) {
    s.lightCtx.imageSmoothingEnabled = false;
    s.lightImg = s.lightCtx.createImageData(cw, ch);
    s.lightU32 = new Uint32Array(s.lightImg.data.buffer);
  } else {
    s.lightImg = null;
    s.lightU32 = null;
  }
}

/**
 * Viewport-culled, object-pooled pixelfx VFX Manager for Open-World 60 FPS gameplay.
 */
export class VfxManager {
  private static readonly sharedAtlas = new FxAtlas();
  private static idleWarmupScheduled = false;

  w: number;
  h: number;
  readonly atlas = VfxManager.sharedAtlas;
  private frameBack: PixelfxFrame;
  private frameFront: PixelfxFrame;

  private backSurface: LayerBlitSurface;
  private frontSurface: LayerBlitSurface;

  private qualityTier: GraphicsQualityTier = detectInitialQualityTier();
  private maxLiveFx: number;
  private maxDots: number;
  private maxDecals: number;

  private livePool: LiveFxEntry[] = [];
  private pooledFx: PooledFxSlot[];
  private pooledCount = 0;

  get liveCount(): number {
    return this.livePool.length;
  }
  private textPool: FloatingTextSlot[];
  private textCount = 0;
  private textCursor = 0;
  private dotPool: PixelDotSlot[];
  private dotCount = 0;
  private decalPool: GroundDecalSlot[];
  private decalCursor = 0;
  private decalActiveCount = 0;
  private _sparkSeed = 0x9e3779b9;

  private layerLights: BatchedLightSlot[];
  private externalLights: BatchedLightSlot[];
  private externalLightCount = 0;

  readonly lightCollector: LightDrawCollector = {
    push: (img, dx, dy, alpha, dw = 0, dh = 0) => {
      if (!isCanvasDrawable(img) || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const slot = this._allocExternalLightSlot();
      if (!slot) return;
      slot.canvas = img;
      slot.sx = 0;
      slot.sy = 0;
      slot.sw = 0;
      slot.sh = 0;
      slot.dx = dx;
      slot.dy = dy;
      slot.dw = dw;
      slot.dh = dh;
      slot.tx = 0;
      slot.ty = 0;
      slot.angle = 0;
      slot.flip = false;
      slot.alpha = clampFinite(alpha, 0, 1, 1);
    },
  };

  constructor(width = 480, height = 270) {
    const safeW = Math.round(clampFinite(width, 64, 1024, 480));
    const safeH = Math.round(clampFinite(height, 64, 1024, 270));
    this.w = safeW;
    this.h = safeH;

    const initBudgets = getQualityBudgets(this.qualityTier);
    this.maxLiveFx = Math.min(MAX_LIVE_FX, initBudgets.maxLiveFx);
    this.maxDots = Math.min(MAX_DOTS, initBudgets.maxDots);
    this.maxDecals = Math.min(MAX_DECALS, initBudgets.maxGroundDecals);

    this.frameBack = createFrame(safeW, safeH, 0, 0);
    this.frameFront = createFrame(safeW, safeH, 0, 0);

    // Separate back/front surfaces avoid mobile GPU pipeline stalls when both layers draw in one frame
    this.backSurface = createLayerBlitSurface(safeW, safeH);
    this.frontSurface = createLayerBlitSurface(safeW, safeH);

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
      crit: false,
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

    this.decalPool = Array.from({ length: MAX_DECALS }, () => ({
      active: false,
      x: 0,
      y: 0,
      kind: "scorch" as GroundDecalKind,
      scale: 1,
      life: 0,
      maxLife: DECAL_LIFE,
    }));

    this.layerLights = Array.from({ length: MAX_POOLED_FX }, createBatchedLightSlot);
    this.externalLights = Array.from({ length: 256 }, createBatchedLightSlot);
  }

  getQualityTier(): GraphicsQualityTier {
    return this.qualityTier;
  }

  setQualityTier(tier: GraphicsQualityTier): void {
    this.qualityTier = tier;
    const budgets = getQualityBudgets(tier);
    this.maxLiveFx = Math.min(MAX_LIVE_FX, Math.max(1, budgets.maxLiveFx));
    this.maxDots = Math.min(MAX_DOTS, Math.max(0, budgets.maxDots));
    this.maxDecals = Math.min(MAX_DECALS, Math.max(0, budgets.maxGroundDecals));
    this.atlas.setMaxCacheEntries(budgets.atlasCacheCap);

    if (this.maxDecals === 0 && this.decalActiveCount > 0) {
      for (let i = 0; i < MAX_DECALS; i++) this.decalPool[i]!.active = false;
      this.decalActiveCount = 0;
      this.decalCursor = 0;
    }
    while (this.dotCount > this.maxDots) {
      this._deactivateDotAt(this.dotCount - 1);
    }
  }

  private _nextRand(): number {
    let x = this._sparkSeed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this._sparkSeed = x;
    return ((x >>> 0) & 0x7fffffff) / 0x80000000;
  }

  private _allocExternalLightSlot(): BatchedLightSlot | null {
    if (this.externalLightCount >= MAX_EXTERNAL_LIGHTS) return null;
    if (this.externalLightCount < this.externalLights.length) {
      return this.externalLights[this.externalLightCount++]!;
    }
    const slot = createBatchedLightSlot();
    this.externalLights.push(slot);
    this.externalLightCount++;
    return slot;
  }

  private _removeLiveAt(idx: number): void {
    const last = this.livePool.length - 1;
    if (idx !== last) {
      this.livePool[idx] = this.livePool[last]!;
    }
    this.livePool.pop();
  }

  private _deactivatePooledAt(idx: number): void {
    const last = this.pooledCount - 1;
    const slot = this.pooledFx[idx]!;
    slot.active = false;
    slot.follow = null;
    if (idx !== last) {
      this.pooledFx[idx] = this.pooledFx[last]!;
      this.pooledFx[last] = slot;
    }
    this.pooledCount = last;
  }

  private _deactivateTextAt(idx: number): void {
    const last = this.textCount - 1;
    const slot = this.textPool[idx]!;
    slot.active = false;
    if (idx !== last) {
      this.textPool[idx] = this.textPool[last]!;
      this.textPool[last] = slot;
    }
    this.textCount = last;
  }

  private _deactivateDotAt(idx: number): void {
    const last = this.dotCount - 1;
    const slot = this.dotPool[idx]!;
    slot.active = false;
    if (idx !== last) {
      this.dotPool[idx] = this.dotPool[last]!;
      this.dotPool[last] = slot;
    }
    this.dotCount = last;
  }

  warmup() {
    const isNode = Boolean(
      (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node
    );
    const eager = isNode
      ? [
          "hit-cyan",
          "hit-gold",
          "crit-gold",
          "death-poof",
          "collect-burst",
          "waypoint-pad",
          "coin-spin",
          "crystal-shard",
        ]
      : ["hit-cyan", "hit-gold", "crit-gold"];
    for (const k of eager) {
      const p = ATLAS_PRESETS[k];
      if (p) this.atlas.get(k, p.mod, p.opts);
    }

    // Trickle-bake priority [E] & combat presets 1-by-1 during browser idle slices,
    // strictly paused while the pre-game cinematic intro is playing so intro runs at 60 FPS with 0 stalls.
    if (!isNode && !VfxManager.idleWarmupScheduled && typeof window !== "undefined") {
      VfxManager.idleWarmupScheduled = true;
      const prioritySkillPresets = [
        "death-poof", "collect-burst", "coin-spin", "crystal-shard", "waypoint-pad",
        "hit-fire", "hit-ice", "hit-poison", "mine-hit",
        "collect-burst-rare", "collect-burst-epic", "collect-burst-legendary",
        "proj-fireball", "proj-icelance", "proj-poison", "proj-laser", "proj-shuriken", "proj-emerald",
        "beam-uncommon", "beam-rare", "beam-epic", "beam-legendary",
        "item-aura-rare", "item-aura-epic", "item-aura-legendary",
        "parry-cyan", "parry-poison", "muzzle-poison", "ground-slam-nature",
        "dash-knight", "dash-mage", "dash-rogue", "dash-tinker", "dash-ranger",
        "shield-slam", "arcane-burst", "emp-blast", "ranger-shot", "ranger-volley", "ranger-heavy", "ranger-prism",
        "eclipse-reap", "ember-nova", "bleed-slash",
        "explode-plasma", "explode-fire", "explode-void", "ice-nova", "ice-shatter",
        "ground-slam", "ground-slam-fire", "ground-slam-void", "acid-splash", "zap-hit",
        "heal-burst", "boss-smite", "boss-thorns", "proj-void", "proj-amber", "proj-bullet",
        "muzzle-fire", "muzzle-void", "muzzle-pistol", "muzzle-smg",
      ];
      const eagerSet = new Set(eager);
      const prioritySet = new Set(prioritySkillPresets);
      const budgetCap = Math.max(0, this.atlas.getCacheStats().maxEntries - eager.length);
      const remaining = [
        ...prioritySkillPresets.filter((k) => !eagerSet.has(k) && Boolean(ATLAS_PRESETS[k])),
        ...Object.keys(ATLAS_PRESETS).filter((k) => !eagerSet.has(k) && !prioritySet.has(k)),
      ].slice(0, budgetCap);
      let cursor = 0;
      const ric = (
        window as Window & {
          requestIdleCallback?: (
            cb: (deadline?: { timeRemaining?: () => number; didTimeout?: boolean }) => void,
            opts?: { timeout: number }
          ) => number;
        }
      ).requestIdleCallback;
      const scheduleNext = (delayMs: number) => {
        if (cursor >= remaining.length) return;
        if (typeof ric === "function" && delayMs <= 40) {
          ric(step, { timeout: 600 });
        } else {
          window.setTimeout(() => {
            if (typeof ric === "function") ric(step, { timeout: 600 });
            else step();
          }, delayMs);
        }
      };
      const step = (deadline?: { timeRemaining?: () => number; didTimeout?: boolean }) => {
        if (cursor >= remaining.length) return;
        if (isPreGameIntroActive()) {
          scheduleNext(220);
          return;
        }
        if (deadline && !deadline.didTimeout && typeof deadline.timeRemaining === "function" && deadline.timeRemaining() < 6) {
          scheduleNext(30);
          return;
        }
        const key = remaining[cursor++];
        const preset = ATLAS_PRESETS[key];
        if (preset) this.atlas.get(key, preset.mod, preset.opts);
        scheduleNext(cursor < remaining.length ? 35 : 0);
      };
      if (remaining.length > 0) {
        // Delay first trickle slice slightly so LoginScreenUI.show() can flag preGameIntroActive before baking begins
        scheduleNext(180);
      }
    }
  }

  /** Resizes internal pixelfx framebuffers when dynamic camera zoom changes viewport dimensions. */
  resize(width: number, height: number) {
    const w = Math.round(clampFinite(width, 64, 1024, 480));
    const h = Math.round(clampFinite(height, 64, 1024, 270));
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    this.frameBack = createFrame(w, h, 0, 0);
    this.frameFront = createFrame(w, h, 0, 0);

    resizeLayerBlitSurface(this.backSurface, w, h);
    resizeLayerBlitSurface(this.frontSurface, w, h);
  }

  clearAll() {
    this.livePool.length = 0;
    for (let i = 0; i < this.pooledCount; i++) {
      const f = this.pooledFx[i]!;
      f.active = false;
      f.follow = null;
    }
    this.pooledCount = 0;
    for (let i = 0; i < this.textCount; i++) this.textPool[i]!.active = false;
    this.textCount = 0;
    this.textCursor = 0;
    for (let i = 0; i < this.dotCount; i++) this.dotPool[i]!.active = false;
    this.dotCount = 0;
    for (let i = 0; i < MAX_DECALS; i++) this.decalPool[i]!.active = false;
    this.decalActiveCount = 0;
    this.decalCursor = 0;
    for (let i = 0; i < this.externalLightCount; i++) this.externalLights[i]!.canvas = null;
    this.externalLightCount = 0;
  }

  clearLive() {
    this.livePool.length = 0;
  }

  getAtlas(presetKey: string): BakedAtlas | null {
    const p = ATLAS_PRESETS[presetKey];
    if (!p) return null;
    return this.atlas.get(presetKey, p.mod, p.opts);
  }

  spawnLive(
    modId: string,
    opts: {
      x?: number;
      y?: number;
      angle?: number;
      flip?: boolean;
      options?: Record<string, unknown>;
      priority?: number;
      follow?: { x: number; y: number } | null;
      offsetX?: number;
      offsetY?: number;
      pivot?: [number, number] | null;
      durationScale?: number;
      startTime?: number;
      maxLife?: number | null;
    } = {}
  ): LiveFxEntry | null {
    const mod = PIXELFX_MODS[modId];
    if (!mod) return null;

    while (this.livePool.length >= this.maxLiveFx && this.livePool.length > 0) {
      let victim = 0;
      for (let i = 1; i < this.livePool.length; i++) {
        if (this.livePool[i].priority < this.livePool[victim].priority) victim = i;
      }
      this._removeLiveAt(victim);
    }

    const x = clampFinite(opts.x ?? 0, -1e6, 1e6, 0);
    const y = clampFinite(opts.y ?? 0, -1e6, 1e6, 0);
    const angle = clampFinite(opts.angle ?? 0, -1e4, 1e4, 0);
    const flip = !!opts.flip;
    const pivot = opts.pivot ?? PIVOT_OFFSETS[modId] ?? [0, 0];
    const placed = this._applyPivot(x, y, pivot[0], pivot[1], flip, angle);

    const fx = createFx(mod, {
      x: placed.x,
      y: placed.y,
      flip,
      angle,
      seed: ((Math.random() * 9999) | 0) + 1,
      ...(opts.options ?? {}),
    });
    if (opts.startTime && Number.isFinite(opts.startTime) && opts.startTime > 0) {
      fx.update(opts.startTime);
    }

    const entry: LiveFxEntry = {
      modId,
      fx,
      x,
      y,
      angle,
      flip,
      pivot,
      priority: opts.priority ?? 1,
      follow: opts.follow ?? null,
      offsetX: opts.offsetX ?? 0,
      offsetY: opts.offsetY ?? 0,
      durationScale: opts.durationScale ?? 1,
      age: 0,
      maxLife: opts.maxLife ?? null,
    };
    this.livePool.push(entry);
    return entry;
  }

  expireLive(entry: LiveFxEntry | null | undefined) {
    if (!entry) return;
    entry.maxLife = entry.age;
    const idx = this.livePool.indexOf(entry);
    if (idx !== -1) {
      this._removeLiveAt(idx);
    }
  }

  private _applyPivot(tx: number, ty: number, lx: number, ly: number, flip: boolean, angle: number) {
    if (lx === 0 && ly === 0) return { x: tx, y: ty };
    const fx = flip ? -1 : 1;
    const cs = Math.cos(angle), sn = Math.sin(angle);
    return {
      x: tx - (lx * fx * cs - ly * sn),
      y: ty - (lx * fx * sn + ly * cs),
    };
  }

  spawnPooled(
    presetKey: string,
    opts: {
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
    } = {}
  ) {
    const atlas = this.getAtlas(presetKey);
    if (!atlas) return null;

    let slot: PooledFxSlot;
    if (this.pooledCount < MAX_POOLED_FX) {
      slot = this.pooledFx[this.pooledCount++]!;
    } else {
      let oldest = this.pooledFx[0]!;
      for (let i = 1; i < MAX_POOLED_FX; i++) {
        const cand = this.pooledFx[i]!;
        if (cand.t > oldest.t) oldest = cand;
      }
      slot = oldest;
    }

    slot.active = true;
    slot.atlas = atlas;
    slot.x = clampFinite(opts.x ?? 0, -1e6, 1e6, 0);
    slot.y = clampFinite(opts.y ?? 0, -1e6, 1e6, 0);
    slot.angle = clampFinite(opts.angle ?? 0, -1e4, 1e4, 0);
    slot.flip = !!opts.flip;
    slot.t = 0;
    slot.speed = clampFinite(opts.speed ?? 1, 0.05, 10, 1);
    slot.alpha = clampFinite(opts.alpha ?? 1, 0, 1, 1);
    slot.layer = opts.layer ?? "front";
    slot.follow = opts.follow ?? null;
    slot.offsetX = opts.offsetX ?? 0;
    slot.offsetY = opts.offsetY ?? 0;
    slot.scale = clampFinite(opts.scale ?? 1, 0.1, 8, 1);
    return slot;
  }

  spawnDamageText(
    x: number,
    y: number,
    text: string,
    opts: { crit?: boolean; color?: string; outline?: string } = {}
  ) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const slot =
      this.textCount < MAX_TEXTS
        ? this.textPool[this.textCount++]!
        : this.textPool[(this.textCursor++) % MAX_TEXTS]!;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 6;
    slot.y = y - 8;
    slot.vx = (Math.random() - 0.5) * 14;
    slot.vy = opts.crit ? -46 : -34;
    slot.text = text;
    slot.color = opts.crit ? "#ffe25a" : (opts.color ?? "#ffffff");
    slot.outline = opts.outline ?? "#100c18";
    slot.crit = !!opts.crit;
    slot.life = 0;
    slot.maxLife = opts.crit ? 0.85 : 0.65;
  }

  spawnPixelDot(x: number, y: number, vx: number, vy: number, color: string, life = 0.25, size = 1) {
    if (this.dotCount >= this.maxDots) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const slot = this.dotPool[this.dotCount++]!;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = clampFinite(vx, -2000, 2000, 0);
    slot.vy = clampFinite(vy, -2000, 2000, 0);
    slot.color = color;
    slot.size = Math.round(clampFinite(size, 1, 6, 1));
    slot.life = 0;
    slot.maxLife = clampFinite(life, 0.04, 5, 0.25);
  }

  /**
   * Emits a crisp directional burst of pixel impact sparks using the zero-GC dotPool.
   */
  spawnImpactSparks(x: number, y: number, angle: number, color: string, count = 6): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || this.maxDots <= 0) return;
    const baseAngle = clampFinite(angle, -1e4, 1e4, 0);
    const n = Math.round(clampFinite(count, 1, 18, 6));
    for (let i = 0; i < n; i++) {
      if (this.dotCount >= this.maxDots) break;
      const spread = (this._nextRand() - 0.5) * 1.15;
      const a = baseAngle + spread;
      const speed = 52 + this._nextRand() * 98;
      const isHot = i === 0 || (i < 2 && this._nextRand() < 0.65);
      const life = 0.14 + this._nextRand() * 0.16;
      this.spawnPixelDot(
        x + Math.cos(a) * 1.5,
        y + Math.sin(a) * 1.5,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        isHot ? "#ffffff" : color,
        life,
        isHot && i === 0 ? 2 : 1
      );
    }
  }

  /**
   * Stamps a pre-baked 20x12 pixel-art ground impact decal into the fixed zero-GC ring buffer.
   */
  spawnGroundDecal(x: number, y: number, kind: GroundDecalKind, scale = 1): void {
    if (this.maxDecals <= 0) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const cap = this.maxDecals;
    const idx = this.decalCursor % cap;
    this.decalCursor = (idx + 1) % cap;
    const slot = this.decalPool[idx]!;
    if (!slot.active) this.decalActiveCount++;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.kind = kind;
    slot.scale = clampFinite(scale, 0.5, 2.5, 1);
    slot.life = 0;
    slot.maxLife = DECAL_LIFE;
  }

  /**
   * Renders active ground impact decals with viewport culling and stepped pixel fade (0 runtime canvas allocs).
   */
  drawGroundDecals(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW = this.w,
    viewH = this.h
  ): void {
    if (this.decalActiveCount <= 0 || this.maxDecals <= 0) return;
    if (!Number.isFinite(camX) || !Number.isFinite(camY)) return;
    const ox = Math.round(camX);
    const oy = Math.round(camY);
    const vw = clampFinite(viewW, 64, 2048, this.w);
    const vh = clampFinite(viewH, 64, 2048, this.h);

    const prevSmooth = ctx.imageSmoothingEnabled;
    const prevAlpha = ctx.globalAlpha;
    if (prevSmooth) ctx.imageSmoothingEnabled = false;
    let curAlpha = prevAlpha;

    const limit = Math.min(MAX_DECALS, this.maxDecals);
    for (let i = 0; i < limit; i++) {
      const d = this.decalPool[i]!;
      if (!d.active) continue;
      const sx = Math.round(d.x - ox);
      const sy = Math.round(d.y - oy);
      if (sx < -32 || sy < -24 || sx > vw + 32 || sy > vh + 24) continue;

      const u = d.life / d.maxLife;
      // Stepped dither-like quantized alpha fade for authentic crisp pixel art
      const alpha = u < 0.55 ? 0.92 : u < 0.75 ? 0.68 : u < 0.90 ? 0.42 : 0.20;
      const stamp = getGroundDecalStamp(d.kind);
      if (!isCanvasDrawable(stamp)) continue;

      if (alpha !== curAlpha) {
        ctx.globalAlpha = alpha;
        curAlpha = alpha;
      }
      const dw = d.scale === 1 ? DECAL_W : Math.round(DECAL_W * d.scale);
      const dh = d.scale === 1 ? DECAL_H : Math.round(DECAL_H * d.scale);
      ctx.drawImage(stamp, sx - (dw >> 1), sy - (dh >> 1), dw, dh);
    }

    if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
    if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    for (let i = this.livePool.length - 1; i >= 0; i--) {
      const e = this.livePool[i];
      e.age += dt;
      if (e.follow) {
        if (!Number.isFinite(e.follow.x) || !Number.isFinite(e.follow.y)) {
          this._removeLiveAt(i);
          continue;
        }
        e.x = e.follow.x + e.offsetX;
        e.y = e.follow.y + e.offsetY;
        const placed = this._applyPivot(e.x, e.y, e.pivot[0], e.pivot[1], e.flip, e.angle);
        e.fx.options.x = placed.x;
        e.fx.options.y = placed.y;
        e.fx.options.flip = e.flip;
        e.fx.options.angle = e.angle;
      }
      try {
        e.fx.update(dt * e.durationScale);
        if (e.fx.done() || (e.maxLife !== null && e.age >= e.maxLife)) {
          this._removeLiveAt(i);
        }
      } catch (err) {
        console.warn(`[VfxManager] Evicted faulty live FX "${e.modId}" during update:`, err);
        this._removeLiveAt(i);
      }
    }

    for (let i = this.pooledCount - 1; i >= 0; i--) {
      const f = this.pooledFx[i]!;
      if (!f.active || !f.atlas) {
        this._deactivatePooledAt(i);
        continue;
      }
      f.t += dt * f.speed;
      if (f.follow) {
        f.x = f.follow.x + f.offsetX;
        f.y = f.follow.y + f.offsetY;
      }
      if (!f.atlas.loop && f.t >= f.atlas.duration) {
        this._deactivatePooledAt(i);
      }
    }

    for (let i = this.textCount - 1; i >= 0; i--) {
      const t = this.textPool[i]!;
      if (!t.active) {
        this._deactivateTextAt(i);
        continue;
      }
      t.life += dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy += 65 * dt;
      if (t.life >= t.maxLife) {
        this._deactivateTextAt(i);
      }
    }

    const drag = 1 - Math.min(1, 4 * dt);
    for (let i = this.dotCount - 1; i >= 0; i--) {
      const d = this.dotPool[i]!;
      if (!d.active) {
        this._deactivateDotAt(i);
        continue;
      }
      d.life += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= drag;
      d.vy *= drag;
      if (d.life >= d.maxLife) {
        this._deactivateDotAt(i);
      }
    }

    if (this.decalActiveCount > 0) {
      let active = 0;
      for (let i = 0; i < MAX_DECALS; i++) {
        const dec = this.decalPool[i]!;
        if (!dec.active) continue;
        dec.life += dt;
        if (dec.life >= dec.maxLife) {
          dec.active = false;
        } else {
          active++;
        }
      }
      this.decalActiveCount = active;
    }
  }

  drawLayer(ctx: CanvasRenderingContext2D, camX: number, camY: number, layer: "back" | "front") {
    if (!Number.isFinite(camX) || !Number.isFinite(camY)) return;
    const ox = Math.round(camX);
    const oy = Math.round(camY);

    // 1. Pooled baked pixelfx (strictly viewport-culled, batched into 1 color pass + 1 lighter pass!)
    let lightCount = 0;
    if (this.pooledCount > 0) {
      const prevSmooth = ctx.imageSmoothingEnabled;
      const prevAlpha = ctx.globalAlpha;
      let curAlpha = prevAlpha;
      if (prevSmooth) ctx.imageSmoothingEnabled = false;

      for (let i = 0; i < this.pooledCount; i++) {
        const f = this.pooledFx[i]!;
        if (!f.active || !f.atlas || f.layer !== layer) continue;
        const sx = f.x - ox;
        const sy = f.y - oy;
        if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
        if (sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > this.w + CULL_MARGIN || sy > this.h + CULL_MARGIN) continue;

        const atlas = f.atlas;
        if (!isCanvasDrawable(atlas.colorCanvas)) continue;
        const rawIdx = Math.floor(f.t * atlas.fps);
        const idx = atlas.loop
          ? ((rawIdx % atlas.count) + atlas.count) % atlas.count
          : Math.min(atlas.count - 1, Math.max(0, rawIdx));
        const gx = (idx % atlas.cols) * atlas.fw;
        const gy = Math.floor(idx / atlas.cols) * atlas.fh;
        const scale = f.scale;
        const dw = scale === 1 ? atlas.fw : Math.round(atlas.fw * scale);
        const dh = scale === 1 ? atlas.fh : Math.round(atlas.fh * scale);
        if (dw <= 0 || dh <= 0) continue;
        const px = scale === 1 ? atlas.pivotX : Math.round(atlas.pivotX * scale);
        const py = scale === 1 ? atlas.pivotY : Math.round(atlas.pivotY * scale);
        const rsx = Math.round(sx);
        const rsy = Math.round(sy);

        if (f.angle !== 0 || f.flip) {
          const savedAlpha = curAlpha;
          ctx.save();
          ctx.translate(rsx, rsy);
          if (f.angle !== 0) ctx.rotate(f.angle);
          if (f.flip) ctx.scale(-1, 1);
          if (f.alpha !== curAlpha) {
            ctx.globalAlpha = f.alpha;
            curAlpha = f.alpha;
          }
          ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
          ctx.restore();
          curAlpha = savedAlpha;
        } else {
          if (f.alpha !== curAlpha) {
            ctx.globalAlpha = f.alpha;
            curAlpha = f.alpha;
          }
          ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, rsx - px, rsy - py, dw, dh);
        }

        if (isCanvasDrawable(atlas.lightCanvas)) {
          const lSlot = this.layerLights[lightCount++]!;
          lSlot.canvas = atlas.lightCanvas;
          lSlot.sx = gx;
          lSlot.sy = gy;
          lSlot.sw = atlas.fw;
          lSlot.sh = atlas.fh;
          lSlot.dx = f.angle !== 0 || f.flip ? -px : rsx - px;
          lSlot.dy = f.angle !== 0 || f.flip ? -py : rsy - py;
          lSlot.dw = dw;
          lSlot.dh = dh;
          lSlot.tx = rsx;
          lSlot.ty = rsy;
          lSlot.angle = f.angle;
          lSlot.flip = f.flip;
          lSlot.alpha = f.alpha;
        }
      }

      if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
      if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;

      if (lightCount > 0) {
        drawBatchedLightList(ctx, this.layerLights, lightCount);
      }
    }

    // 2. Live pixelfx (only draw those overlapping viewport & actually implementing this layer)
    let anyLive = false;
    const isBack = layer === "back";
    const frame = isBack ? this.frameBack : this.frameFront;
    const surface = isBack ? this.backSurface : this.frontSurface;
    for (let i = this.livePool.length - 1; i >= 0; i--) {
      const e = this.livePool[i];
      if (isBack && e.fx.hasBack === false) continue;
      const sx = e.x - ox, sy = e.y - oy;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
        this._removeLiveAt(i);
        continue;
      }
      if (sx < -220 || sy < -220 || sx > this.w + 220 || sy > this.h + 220) continue;
      if (!anyLive) {
        clearFrameDirty(frame);
        frame.ox = ox;
        frame.oy = oy;
        anyLive = true;
      }
      try {
        e.fx.draw(frame, layer);
      } catch (err) {
        console.warn(`[VfxManager] Evicted faulty live FX "${e.modId}" during draw:`, err);
        this._removeLiveAt(i);
      }
    }
    if (anyLive) this._blitFrame(ctx, frame, surface);

    if (layer === "front") {
      this._drawDotsAndTexts(ctx, ox, oy);
    }
  }

  /**
   * Draws only the color pass of an atlas sprite and queues its additive light pass
   * for a single batched `flushBatchedLights(ctx)` flush.
   */
  drawAtlasColorOnly(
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
    if (!atlas || !isCanvasDrawable(atlas.colorCanvas)) return;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(t)) return;
    if (sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > this.w + CULL_MARGIN || sy > this.h + CULL_MARGIN) return;
    const rawIdx = Math.floor(t * atlas.fps);
    const idx = atlas.loop
      ? ((rawIdx % atlas.count) + atlas.count) % atlas.count
      : Math.min(atlas.count - 1, Math.max(0, rawIdx));
    const gx = (idx % atlas.cols) * atlas.fw;
    const gy = Math.floor(idx / atlas.cols) * atlas.fh;
    const dw = scale === 1 ? atlas.fw : Math.round(atlas.fw * scale);
    const dh = scale === 1 ? atlas.fh : Math.round(atlas.fh * scale);
    if (dw <= 0 || dh <= 0) return;
    const px = scale === 1 ? atlas.pivotX : Math.round(atlas.pivotX * scale);
    const py = scale === 1 ? atlas.pivotY : Math.round(atlas.pivotY * scale);
    const rsx = Math.round(sx);
    const rsy = Math.round(sy);

    const prevSmooth = ctx.imageSmoothingEnabled;
    if (prevSmooth) ctx.imageSmoothingEnabled = false;

    if (angle !== 0 || flip) {
      ctx.save();
      ctx.translate(rsx, rsy);
      if (angle !== 0) ctx.rotate(angle);
      if (flip) ctx.scale(-1, 1);
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
      ctx.restore();
    } else {
      const prevAlpha = ctx.globalAlpha;
      if (prevAlpha !== alpha) ctx.globalAlpha = alpha;
      ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, rsx - px, rsy - py, dw, dh);
      if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
    }

    if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;

    if (isCanvasDrawable(atlas.lightCanvas)) {
      const lSlot = this._allocExternalLightSlot();
      if (lSlot) {
        lSlot.canvas = atlas.lightCanvas;
        lSlot.sx = gx;
        lSlot.sy = gy;
        lSlot.sw = atlas.fw;
        lSlot.sh = atlas.fh;
        lSlot.dx = angle !== 0 || flip ? -px : rsx - px;
        lSlot.dy = angle !== 0 || flip ? -py : rsy - py;
        lSlot.dw = dw;
        lSlot.dh = dh;
        lSlot.tx = rsx;
        lSlot.ty = rsy;
        lSlot.angle = angle;
        lSlot.flip = flip;
        lSlot.alpha = alpha;
      }
    }
  }

  flushBatchedLights(ctx: CanvasRenderingContext2D): void {
    const count = this.externalLightCount;
    if (count === 0) return;
    drawBatchedLightList(ctx, this.externalLights, count);
    this.externalLightCount = 0;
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
    if (!atlas || !isCanvasDrawable(atlas.colorCanvas)) return;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(t)) return;
    if (sx < -CULL_MARGIN || sy < -CULL_MARGIN || sx > this.w + CULL_MARGIN || sy > this.h + CULL_MARGIN) return;
    const rawIdx = Math.floor(t * atlas.fps);
    const idx = atlas.loop
      ? ((rawIdx % atlas.count) + atlas.count) % atlas.count
      : Math.min(atlas.count - 1, Math.max(0, rawIdx));
    const gx = (idx % atlas.cols) * atlas.fw;
    const gy = Math.floor(idx / atlas.cols) * atlas.fh;
    const dw = scale === 1 ? atlas.fw : Math.round(atlas.fw * scale);
    const dh = scale === 1 ? atlas.fh : Math.round(atlas.fh * scale);
    if (dw <= 0 || dh <= 0) return;
    const px = scale === 1 ? atlas.pivotX : Math.round(atlas.pivotX * scale);
    const py = scale === 1 ? atlas.pivotY : Math.round(atlas.pivotY * scale);
    const rsx = Math.round(sx);
    const rsy = Math.round(sy);
    const drawLight = isCanvasDrawable(atlas.lightCanvas);

    if (angle !== 0 || flip) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(rsx, rsy);
      if (angle !== 0) ctx.rotate(angle);
      if (flip) ctx.scale(-1, 1);
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
      if (drawLight) {
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(atlas.lightCanvas, gx, gy, atlas.fw, atlas.fh, -px, -py, dw, dh);
      }
      ctx.restore();
    } else {
      const prevSmooth = ctx.imageSmoothingEnabled;
      const prevComp = ctx.globalCompositeOperation;
      const prevAlpha = ctx.globalAlpha;
      const dx = rsx - px;
      const dy = rsy - py;
      if (prevSmooth) ctx.imageSmoothingEnabled = false;
      if (prevAlpha !== alpha) ctx.globalAlpha = alpha;
      ctx.drawImage(atlas.colorCanvas, gx, gy, atlas.fw, atlas.fh, dx, dy, dw, dh);
      if (drawLight) {
        if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(atlas.lightCanvas, gx, gy, atlas.fw, atlas.fh, dx, dy, dw, dh);
        if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
      }
      if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
      if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
    }
  }

  private _blitFrame(ctx: CanvasRenderingContext2D, frame: PixelfxFrame, surface: LayerBlitSurface) {
    const fw = frame.w;
    const fh = frame.h;
    const hasColor = frame.cx0 <= frame.cx1 && frame.cy0 <= frame.cy1;
    const hasLight = frame.lx0 <= frame.lx1 && frame.ly0 <= frame.ly1;
    if (!hasColor && !hasLight) return;

    const prevSmooth = ctx.imageSmoothingEnabled;
    if (prevSmooth) ctx.imageSmoothingEnabled = false;

    if (hasColor && surface.colorCtx && surface.colorImg && surface.colorU32 && isCanvasDrawable(surface.colorCanvas)) {
      const rx = Math.max(0, frame.cx0) | 0;
      const ry = Math.max(0, frame.cy0) | 0;
      const rw = Math.min(fw, frame.cx1 + 1) - rx;
      const rh = Math.min(fh, frame.cy1 + 1) - ry;
      if (rw > 0 && rh > 0) {
        if (rx === 0 && rw === fw) {
          const start = ry * fw;
          const end = (ry + rh) * fw;
          surface.colorU32.set(frame.color.subarray(start, end), start);
        } else {
          for (let y = ry; y < ry + rh; y++) {
            const rowStart = y * fw + rx;
            surface.colorU32.set(frame.color.subarray(rowStart, rowStart + rw), rowStart);
          }
        }
        surface.colorCtx.putImageData(surface.colorImg, 0, 0, rx, ry, rw, rh);
        ctx.drawImage(surface.colorCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
      }
    }

    if (hasLight && surface.lightCtx && surface.lightImg && surface.lightU32 && isCanvasDrawable(surface.lightCanvas)) {
      const lx = Math.max(0, frame.lx0) | 0;
      const ly = Math.max(0, frame.ly0) | 0;
      const lw = Math.min(fw, frame.lx1 + 1) - lx;
      const lh = Math.min(fh, frame.ly1 + 1) - ly;
      if (lw > 0 && lh > 0) {
        const lSrc = frame.light;
        const lDst = surface.lightU32;
        if (lx === 0 && lw === fw) {
          const start = ly * fw;
          const end = (ly + lh) * fw;
          for (let i = start; i < end; i++) {
            const px = lSrc[i];
            const r = px & 255;
            const g = (px >>> 8) & 255;
            const b = (px >>> 16) & 255;
            const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
            if (a === 0) {
              lDst[i] = 0;
            } else {
              const inv = 255 / a;
              lDst[i] =
                ((a << 24) |
                  (Math.min(255, (b * inv + 0.5) | 0) << 16) |
                  (Math.min(255, (g * inv + 0.5) | 0) << 8) |
                  Math.min(255, (r * inv + 0.5) | 0)) >>>
                0;
            }
          }
        } else {
          for (let y = ly; y < ly + lh; y++) {
            const rowStart = y * fw + lx;
            const rowEnd = rowStart + lw;
            for (let i = rowStart; i < rowEnd; i++) {
              const px = lSrc[i];
              const r = px & 255;
              const g = (px >>> 8) & 255;
              const b = (px >>> 16) & 255;
              const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
              if (a === 0) {
                lDst[i] = 0;
              } else {
                const inv = 255 / a;
                lDst[i] =
                  ((a << 24) |
                    (Math.min(255, (b * inv + 0.5) | 0) << 16) |
                    (Math.min(255, (g * inv + 0.5) | 0) << 8) |
                    Math.min(255, (r * inv + 0.5) | 0)) >>>
                  0;
              }
            }
          }
        }
        surface.lightCtx.putImageData(surface.lightImg, 0, 0, lx, ly, lw, lh);
        const prevComp = ctx.globalCompositeOperation;
        if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(surface.lightCanvas, lx, ly, lw, lh, lx, ly, lw, lh);
        if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
      }
    }

    if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
  }

  private _drawDotsAndTexts(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
    let lastDotColor = "";
    for (let i = 0; i < this.dotCount; i++) {
      const d = this.dotPool[i]!;
      if (!d.active) continue;
      const sx = Math.round(d.x - ox), sy = Math.round(d.y - oy);
      if (sx < -4 || sy < -4 || sx > this.w + 4 || sy > this.h + 4) continue;
      if (1 - d.life / d.maxLife < 0.25 && ((Math.floor(d.life * 30) + i) & 1)) continue;
      if (d.color !== lastDotColor) {
        lastDotColor = d.color;
        ctx.fillStyle = d.color;
      }
      ctx.fillRect(sx, sy, d.size, d.size);
    }

    for (let i = 0; i < this.textCount; i++) {
      const t = this.textPool[i]!;
      if (!t.active) continue;
      const sy = Math.round(t.y - oy);
      if (sy < -12 || sy > this.h + 12) continue;
      const approxCx = Math.round(t.x - ox);
      if (approxCx < -120 || approxCx > this.w + 120) continue;
      if (1 - t.life / t.maxLife < 0.2 && ((Math.floor(t.life * 24) + i) & 1)) continue;

      const font = t.crit ? "big" : "mini";
      const fg = t.life < 0.06 ? "#ffffff" : t.color;
      const stamp = getDamageTextStamp(t.text, font, fg, t.outline);
      if (!isCanvasDrawable(stamp.canvas)) continue;
      const jitterX = t.crit && t.life < 0.2 ? Math.round((Math.random() - 0.5) * 2) : 0;
      const px = Math.round(t.x - ox - stamp.tw * 0.5) + jitterX;
      if (px + stamp.tw < -8 || px > this.w + 8) continue;
      ctx.drawImage(stamp.canvas, px - 2, sy - 5);
    }
  }
}
