/** Mỗi dải màu đi từ tối tới sáng, 5 bậc. */
export type Ramp = [string, string, string, string, string];

export const HIDES: { name: string; r: Ramp }[] = [
  { name: 'Huyết', r: ['#2a0f12', '#4d1a1b', '#7a2a24', '#a94634', '#d47a55'] },
  { name: 'Rêu', r: ['#141c12', '#26361f', '#40562f', '#657d45', '#97a868'] },
  { name: 'Vực', r: ['#0e1a26', '#193246', '#28536a', '#42808f', '#7fb4b3'] },
  { name: 'Tro', r: ['#1b1a1d', '#322f34', '#524d52', '#7b7474', '#aaa29a'] },
  { name: 'Hổ phách', r: ['#26170c', '#4a2c12', '#7d4c1a', '#b57a2c', '#e0b35a'] },
  { name: 'Tím độc', r: ['#1c1226', '#352045', '#573467', '#825589', '#b48bb0'] },
  { name: 'Xương', r: ['#2e2820', '#574c3a', '#8a7b5e', '#bbaa86', '#e2d6b5'] },
  { name: 'Than', r: ['#0c0c0f', '#1a1b20', '#2d2f36', '#484b52', '#6f7476'] },
];

export const BONE: Ramp = ['#3b3328', '#6b5f49', '#9e8f70', '#cbbd99', '#efe6c8'];
export const STONE: Ramp = ['#1d1c20', '#35343a', '#525157', '#767377', '#9f9a96'];
export const SNOWY: Ramp = ['#4a5660', '#7d8b94', '#a9b6bb', '#d0d9d8', '#f1f4ee'];
export const DEAD: Ramp = ['#1a2019', '#303a2d', '#4c5844', '#717d62', '#9ca286'];

export const TEAM = ['#d2553a', '#4fa3a8'] as const;
export const TEAM_NAME = ['Đỏ', 'Lam'] as const;
