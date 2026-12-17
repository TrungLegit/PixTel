export interface PixelfxFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
  cx0: number;
  cy0: number;
  cx1: number;
  cy1: number;
  lx0: number;
  ly0: number;
  lx1: number;
  ly1: number;
}

export interface PixelfxMeta {
  name?: string;
  desc?: string;
  tags?: string[];
  size?: number[];
  origin?: number[];
  duration?: number;
  loop?: boolean;
  fps?: number;
  bg?: string;
  actor?: number;
  options?: Record<string, unknown>;
}

export interface PixelfxModule {
  meta?: PixelfxMeta;
  create?: (opts: any) => {
    update?: (dt: number, opts?: any) => void;
    draw: (p: any, t?: any, opts?: any) => void;
    drawBack?: (p: any, t?: any, opts?: any) => void;
  };
  draw?: (p: any, t: any, opts?: any) => void;
  drawBack?: (p: any, t?: any, opts?: any) => void;
}

export interface PixelfxInstance {
  meta: PixelfxMeta;
  options: Record<string, unknown>;
  readonly hasBack?: boolean;
  readonly t: number;
  update(dt: number): void;
  draw(frame: PixelfxFrame, layer?: "back" | "front" | null): void;
  stop(): void;
  done(): boolean;
}

export interface PixelfxActor {
  mask: { w: number; h: number; data: Uint8Array };
  pixels: Uint32Array;
  x: number;
  y: number;
  w: number;
  h: number;
  head?: [number, number];
  chest?: [number, number];
}

export interface PixelfxPosedTheme {
  bareHands?: boolean;
  gender?: "male" | "female";
  headgear?:
    | "hair"
    | "plume_helm"
    | "wizard_hat"
    | "assassin_hood"
    | "tinker_goggles"
    | "ranger_circlet"
    | "halo_crown"
    | "gear_hood"
    | "gear_visor"
    | "gear_crest"
    | "gear_crown"
    | "gear_halo"
    | "dragon_helm"
    | "royal_crown"
    | "antler_crest";
  backAccessory?:
    | "none"
    | "cape"
    | "scarf"
    | "volt_pack"
    | "chroma_halo"
    | "quiver_cloak"
    | "prism_wings"
    | "warden_roots"
    | "amber_thrusters"
    | "b1_crimson_ward";
  armorShape?: "tunic" | "mail" | "plate" | "aegis" | "mantle" | "leather" | "robe";
  bootsShape?: "greaves" | "treads" | "void_step" | "strider";
  shielded?: boolean;
  asymmetricPauldron?: boolean;
  haloPhase?: number;
  featherEmpowered?: boolean;
  mageOrbElementColor?: number;
  weaponTier?: number;
  weaponCursed?: boolean;
  eyeBlink?: boolean;
  sprintBoost?: boolean;
  shell?: number[];
  core?: number[];
  head?: number[];
  face?: number[];
  boots?: number[];
  cloak?: number[];
  hair?: number[];
  shield?: number[];
  ink?: number;
  seam?: number;
  mark?: number;
  eye?: number;
  helmetAccent?: number;
  armorAccent?: number;
  weaponColors?: Record<string, number>;
}

export interface PixelfxPosedSprite {
  n: number;
  xs: Int16Array;
  ys: Int16Array;
  color: Uint32Array;
  src: Int16Array;
  ink: Uint8Array;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  glows?: { x: number; y: number; color: number; radius: number }[];
}
