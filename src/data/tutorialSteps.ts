export interface BeginnerStepDef {
  id: string;
  title: string;
  keyBadge: string;
  desc: string;
  touchInstruction?: string;
  touchGoalText?: string;
}

export type TutorialStep = BeginnerStepDef;

export const BEGINNER_PRACTICE_STEPS: readonly BeginnerStepDef[] = [
  {
    id: "move",
    title: "Di Chuyển",
    keyBadge: "W A S D",
    desc: "Đi vào vòng sáng xanh phía trước.",
    touchGoalText: "🕹 JOYSTICK",
    touchInstruction: "Kéo Joystick đi vào vòng sáng xanh.",
  },
  {
    id: "combo3",
    title: "Đánh Thường ×3",
    keyBadge: "LMB ×3",
    desc: "Đánh trúng Mộc Nhân 3 nhịp liên tiếp.",
    touchGoalText: "⚔ ĐÁNH ×3",
    touchInstruction: "Chạm ⚔ ĐÁNH 3 nhịp vào Mộc Nhân.",
  },
  {
    id: "charge",
    title: "Tụ Lực Phá Giáp",
    keyBadge: "GIỮ LMB",
    desc: "Giữ Chuột Trái rồi thả để phá Giáp Trắng.",
    touchGoalText: "⚔ GIỮ → THẢ",
    touchInstruction: "Giữ nút ⚔ đến khi sáng rồi thả ra.",
  },
  {
    id: "dash",
    title: "Lướt Né Đòn",
    keyBadge: "SPACE",
    desc: "Nhấn Space lướt thoát khỏi vòng đỏ.",
    touchGoalText: "💨 LƯỚT",
    touchInstruction: "Chạm 💨 LƯỚT thoát khỏi vòng đỏ.",
  },
  {
    id: "skill_e",
    title: "Kỹ Năng Vũ Khí [E]",
    keyBadge: "E / RMB",
    desc: "Ngắm vào vòng mục tiêu và tung chiêu [E].",
    touchGoalText: "⚡ KÉO / CHẠM [E]",
    touchInstruction: "Kéo ngắm hoặc chạm nút ⚡ vào 3 mục tiêu.",
  },
  {
    id: "world_ui",
    title: "Hồi Máu [1] & Thực Chiến",
    keyBadge: "1 → ⚔ → F",
    desc: "Bấm [1] uống thuốc, hạ Slime và bước vào Cổng!",
    touchGoalText: "🧪 → ⚔ → 🌀",
    touchInstruction: "Chạm 🧪 hồi máu, hạ Slime rồi vào Cổng!",
  },
];
