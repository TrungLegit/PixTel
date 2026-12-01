export interface GameServerConfig {
  id: string;
  name: string;
  capacity: number;
  maintenance: boolean;
}

export const GAME_SERVERS: readonly GameServerConfig[] = [
  { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên", capacity: 50, maintenance: false },
  { id: "aethel-2", name: "Aethel-2 · Thạch Anh", capacity: 50, maintenance: false },
  { id: "aethel-3", name: "Aethel-3 · Hổ Phách", capacity: 50, maintenance: false },
  { id: "aethel-4", name: "Aethel-4 · Vô Sắc", capacity: 50, maintenance: false },
  { id: "aethel-5", name: "Aethel-5 · Tinh Vân", capacity: 50, maintenance: false },
];
